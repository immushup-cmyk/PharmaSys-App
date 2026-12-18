import { useState, useEffect, useRef } from 'react';
import { databaseService } from '../lib/databaseService';
import { useAuth, hashPin } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Save, ShieldCheck, Cloud, AlertCircle, CreditCard, CheckCircle2, DownloadCloud, RefreshCw, Upload, Download } from 'lucide-react';
import { db as localDb } from '../db';

const Settings = () => {
  const { currentUser, userData } = useAuth();
  const navigate = useNavigate();

  // General Profile State
  const [profile, setProfile] = useState({
    storeName: '',
    address: '',
    phone: '',
    email: '',
    gstin: '',
    dlNumber: '',
    invoiceTerms: '',
    adminPin: ''
  });

  const [theme, setTheme] = useState('light');
  const [currency, setCurrency] = useState('₹');
  const backupInputRef = useRef(null);

  useEffect(() => {
    const loadSettings = async () => {
      if (!currentUser) return;
      
      const data = await databaseService.getProfile(currentUser.uid);
      if (data) {
        setProfile({
          storeName: data.storeName || '',
          address: data.address || '',
          phone: data.phone || '',
          email: data.email || currentUser.email || '',
          gstin: data.gstin || '',
          dlNumber: data.dlNumber || '',
          invoiceTerms: data.invoiceTerms !== undefined ? data.invoiceTerms : '1. Goods once sold will not be taken back or exchanged.\n2. All disputes subject to local jurisdiction.\n3. Please consult your physician before use.',
          adminPin: data.adminPin || ''
        });
      }
      
      // Load UI preferences from local storage
      const savedTheme = localStorage.getItem('theme') || 'light';
      const savedCurrency = localStorage.getItem('currency') || '₹';
      setTheme(savedTheme);
      setCurrency(savedCurrency);
      document.documentElement.setAttribute('data-theme', savedTheme);
    };
    loadSettings();
  }, [currentUser]);

  const handleSaveProfile = async () => {
    if (!currentUser) return;
    try {
      const profileToSave = { ...profile };
      // Hash admin PIN if provided and not already a 64-char sha256 hex string
      if (profileToSave.adminPin && profileToSave.adminPin.length !== 64) {
        profileToSave.adminPin = await hashPin(profileToSave.adminPin);
      }
      await databaseService.updateProfile(currentUser.uid, profileToSave);
      alert('Pharmacy Profile saved to Cloud successfully!');
      window.location.reload();
    } catch (error) {
      alert('Failed to save profile: ' + error.message);
    }
  };

  const handleSaveGeneral = () => {
    localStorage.setItem('theme', theme);
    localStorage.setItem('currency', currency);
    document.documentElement.setAttribute('data-theme', theme);
    alert('General settings saved!');
  };

  const handleCheckForUpdates = async () => {
    try {
      if (window.electron && typeof window.electron.send === 'function') {
        window.electron.send('check-for-updates');
        alert('Checking for updates in the background. You will be notified if a new version is available.');
      } else if (window.require) {
        const { ipcRenderer } = window.require('electron');
        ipcRenderer.send('check-for-updates');
        alert('Checking for updates in the background. You will be notified if a new version is available.');
      } else {
        const { ref, get } = await import('firebase/database');
        const { db } = await import('../lib/firebase');
        const { APP_VERSION, isNewerVersion, fetchLatestGitHubUpdate } = await import('../components/UpdateNotifier');
        const ghUpdate = await fetchLatestGitHubUpdate();
        if (ghUpdate && ghUpdate.apkUrl) {
          if (window.confirm(`Update v${ghUpdate.latestVersion} is available on GitHub!\n\n${ghUpdate.notes || ''}\n\nDownload now?`)) {
            window.open(ghUpdate.apkUrl, '_blank');
          }
          return;
        }
        const snap = await get(ref(db, 'appConfig/appUpdate'));
        if (snap.exists() && isNewerVersion(snap.val().latestVersion, APP_VERSION)) {
          const info = snap.val();
          if (info.apkUrl && window.confirm(`Update v${info.latestVersion} is available!\n\n${info.notes || ''}\n\nDownload now?`)) {
            window.open(info.apkUrl, '_blank');
          }
        } else {
          alert(`You are already on the latest version (v${APP_VERSION}).`);
        }
      }
    } catch {
      alert('Cannot check for updates right now.');
    }
  };

  const isDemo = currentUser?.email?.toLowerCase() === 'demo@pharmasys.com';
  const isPro = isDemo || userData?.subscription?.status === 'active';

  const handleExportFullBackup = async () => {
    const [medicines, invoices, customers, suppliers, expenses, prof] = await Promise.all([
      localDb.medicines.toArray(),
      localDb.invoices.toArray(),
      localDb.customers.toArray(),
      localDb.suppliers.toArray(),
      localDb.expenses.toArray(),
      localDb.profile.toArray(),
    ]);
    const payload = {
      app: 'PharmaSys',
      exportedAt: new Date().toISOString(),
      medicines, invoices, customers, suppliers, expenses, profile: prof
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PharmaSys_Backup_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRestoreFullBackup = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data.app !== 'PharmaSys') {
        alert('Invalid backup file.');
        return;
      }
      if (!window.confirm('Restore data from this backup? Existing records with matching IDs will be updated.')) return;
      if (Array.isArray(data.medicines) && data.medicines.length) await localDb.medicines.bulkPut(data.medicines);
      if (Array.isArray(data.invoices) && data.invoices.length) await localDb.invoices.bulkPut(data.invoices);
      if (Array.isArray(data.customers) && data.customers.length) await localDb.customers.bulkPut(data.customers);
      if (Array.isArray(data.suppliers) && data.suppliers.length) await localDb.suppliers.bulkPut(data.suppliers);
      if (Array.isArray(data.expenses) && data.expenses.length) await localDb.expenses.bulkPut(data.expenses);
      if (Array.isArray(data.profile) && data.profile.length) await localDb.profile.bulkPut(data.profile);
      window.dispatchEvent(new Event('local-db-synced'));
      alert('Backup restored successfully!');
    } catch (err) {
      alert('Failed to restore backup: ' + err.message);
    } finally {
      if (backupInputRef.current) backupInputRef.current.value = '';
    }
  };
  const expiryDate = isDemo ? '2099-12-31T23:59:59.000Z' : userData?.subscription?.expiryDate;
  const planLabel = isDemo ? 'UNLIMITED DEMO' : (userData?.subscription?.plan || 'YEARLY').toUpperCase() + ' PRO';

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', paddingBottom: '2rem' }}>
      <h1 style={{ marginBottom: '2rem' }}>System Settings</h1>

      {/* Cloud Subscription Banner */}
      <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem', border: isPro ? '1px solid var(--success-color)' : '1px solid var(--danger-color)' }}>
        <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: isPro ? 'var(--success-color)' : 'var(--danger-color)' }}>
          <ShieldCheck size={24} /> SaaS Cloud Subscription
        </h3>
        
        {isPro ? (
          <div>
            <p style={{ color: 'var(--success-color)', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem' }}>
              <CheckCircle2 size={20} /> Subscription Active
            </p>
            <div style={{ background: 'var(--surface-color)', padding: '1rem', borderRadius: '8px', marginTop: '1rem' }}>
              <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-secondary)' }}>Account Email: <strong>{userData?.email || currentUser?.email}</strong></p>
              <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-secondary)' }}>Plan: <strong>{planLabel}</strong></p>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Valid Until: <strong style={{ color: 'var(--primary-color)' }}>{expiryDate ? new Date(expiryDate).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric'}) : 'N/A'}</strong></p>
            </div>
            {/* If expiry is within 30 days, we can show a renew button, but for now we'll just show it always */}
            <button className="btn btn-secondary" onClick={() => navigate('/subscription')} style={{ marginTop: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CreditCard size={18} /> Manage / Renew Subscription
            </button>
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: '1.5rem', padding: '1.5rem', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '8px', border: '1px solid var(--danger-color)' }}>
              <p style={{ margin: '0 0 0.5rem 0', color: 'var(--danger-color)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 'bold' }}>
                <AlertCircle size={18} /> Subscription Inactive or Expired
              </p>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                Your Cloud CRM & POS features have been locked. Please activate your yearly subscription to continue managing your pharmacy online seamlessly.
              </p>
            </div>
            <button className="btn btn-primary" onClick={() => navigate('/subscription')} style={{ fontSize: '1.1rem', padding: '1rem 2rem' }}>
              Activate PRO Account
            </button>
          </div>
        )}
      </div>

      {/* Pharmacy Profile */}
      <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <h3 style={{ marginTop: 0, marginBottom: '1.5rem' }}>Pharmacy Profile (Invoice Details)</h3>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>These details will be printed on your customer invoices.</p>
        
        <div className="responsive-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
          <div className="input-group" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
            <label className="input-label">Pharmacy / Store Name</label>
            <input type="text" className="input-field" value={profile.storeName} onChange={e => setProfile({...profile, storeName: e.target.value})} />
          </div>
          <div className="input-group" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
            <label className="input-label">Store Address</label>
            <textarea className="input-field" rows="2" value={profile.address} onChange={e => setProfile({...profile, address: e.target.value})} />
          </div>
          <div className="input-group" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
            <label className="input-label">Area / City (For Local Analytics)</label>
            <input type="text" className="input-field" placeholder="e.g. Mumbai, Delhi, Andheri West" value={profile.area || ''} onChange={e => setProfile({...profile, area: e.target.value})} />
          </div>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Phone Number</label>
            <input type="text" className="input-field" value={profile.phone} onChange={e => setProfile({...profile, phone: e.target.value})} />
          </div>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Email Address</label>
            <input type="email" className="input-field" value={profile.email} onChange={e => setProfile({...profile, email: e.target.value})} />
          </div>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label className="input-label">GSTIN Number</label>
            <input type="text" className="input-field" value={profile.gstin} onChange={e => setProfile({...profile, gstin: e.target.value})} />
          </div>
          <div className="input-group" style={{ marginBottom: 0 }}>
            <label className="input-label">Drug License (DL) Number</label>
            <input type="text" className="input-field" value={profile.dlNumber} onChange={e => setProfile({...profile, dlNumber: e.target.value})} />
          </div>
          <div className="input-group" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
            <label className="input-label">Invoice Terms & Conditions</label>
            <textarea className="input-field" rows="4" placeholder="Enter terms line by line" value={profile.invoiceTerms} onChange={e => setProfile({...profile, invoiceTerms: e.target.value})} />
            <small style={{ color: 'var(--text-secondary)', display: 'block', marginTop: '0.5rem' }}>Write each condition on a new line.</small>
          </div>
        </div>

        <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-color)' }}>
          <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: 0, color: 'var(--danger-color)' }}>
            <ShieldCheck size={20} /> Security & Access Control
          </h4>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Set a PIN to lock Dashboard, Settings, and Delete options. Cashiers won't be able to access them without this PIN. Leave blank to disable security.
          </p>
          <div className="input-group" style={{ maxWidth: '300px' }}>
            <label className="input-label">Admin PIN (e.g. 1234)</label>
            <input type="password" placeholder="Leave blank to disable" className="input-field" value={profile.adminPin} onChange={e => setProfile({...profile, adminPin: e.target.value})} />
          </div>
        </div>

        <button className="btn btn-primary" onClick={handleSaveProfile} style={{ marginTop: '1.5rem' }}>
          <Save size={18} /> Save Profile to Cloud
        </button>
      </div>

      {/* Cloud Sync Status */}
      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '2rem' }}>
        <h3 style={{ marginTop: 0, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Cloud size={20} /> Cloud Sync Status
        </h3>
        <p style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)' }}>
          <CheckCircle2 size={18} color="var(--accent-color)" />
          Auto Cloud Sync is <strong>Active</strong>.
        </p>
      </div>

      {/* General Settings */}
      <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <h3 style={{ marginTop: 0, marginBottom: '1.5rem' }}>UI Preferences</h3>
        <div className="input-group">
          <label className="input-label">Theme</label>
          <select className="input-field" value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="light">Light Mode</option>
            <option value="dark">Dark Mode</option>
          </select>
        </div>
        <div className="input-group">
          <label className="input-label">Currency Symbol</label>
          <input type="text" className="input-field" value={currency} onChange={(e) => setCurrency(e.target.value)} />
        </div>
        <button className="btn btn-primary" onClick={handleSaveGeneral}>
          <Save size={18} /> Save Preferences
        </button>
      </div>

      {/* Software Update */}
      <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <h3 style={{ marginTop: 0, marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <DownloadCloud size={20} /> Software Update
        </h3>
        <p style={{ color: 'var(--text-secondary)' }}>Check if a newer version of PharmaSys is available. We recommend staying up-to-date.</p>
        <button className="btn btn-secondary" onClick={handleCheckForUpdates} style={{ marginTop: '1rem', display: 'flex', alignItems: 'center' }}>
          <RefreshCw size={18} style={{ marginRight: '0.5rem' }} /> Check for Updates
        </button>
      </div>

      {/* Full JSON Backup & Restore */}
      <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <h3 style={{ marginTop: 0, marginBottom: '1rem' }}>Full Data Backup & Restore (.json)</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Download a complete offline backup of your medicines, invoices, customers, suppliers, and expenses, or restore from a saved file.
        </p>
        <input ref={backupInputRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleRestoreFullBackup} />
        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={handleExportFullBackup}>
            <Download size={18} /> Export Full Backup
          </button>
          <button className="btn btn-secondary" onClick={() => backupInputRef.current?.click()}>
            <Upload size={18} /> Restore Backup
          </button>
        </div>
      </div>

    </div>
  );
};

export default Settings;
