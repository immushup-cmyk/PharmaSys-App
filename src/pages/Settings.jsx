import { useState, useEffect } from 'react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Save, ShieldCheck, Cloud, AlertCircle, CreditCard, CheckCircle2, DownloadCloud, RefreshCw } from 'lucide-react';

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
    invoiceTerms: ''
  });

  const [theme, setTheme] = useState('light');
  const [currency, setCurrency] = useState('₹');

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
          invoiceTerms: data.invoiceTerms !== undefined ? data.invoiceTerms : '1. Goods once sold will not be taken back or exchanged.\n2. All disputes subject to local jurisdiction.\n3. Please consult your physician before use.'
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
      await databaseService.updateProfile(currentUser.uid, profile);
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

  const handleCheckForUpdates = () => {
    try {
      if (window.require) {
        const { ipcRenderer } = window.require('electron');
        ipcRenderer.send('check-for-updates');
        alert('Checking for updates in the background. You will be notified if a new version is available.');
      } else {
        alert('App updates can only be checked in the installed desktop version.');
      }
    } catch (e) {
      alert('Cannot check for updates right now.');
    }
  };

  const isPro = userData?.subscription?.status === 'active';
  const expiryDate = userData?.subscription?.expiryDate;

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
              <p style={{ margin: '0 0 0.5rem 0', color: 'var(--text-secondary)' }}>Plan: <strong>{(userData?.subscription?.plan || 'YEARLY').toUpperCase()} PRO</strong></p>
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

    </div>
  );
};

export default Settings;
