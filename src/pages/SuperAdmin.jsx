import { useState, useEffect, useCallback } from 'react';
import { databaseService } from '../lib/databaseService';
import { ShieldAlert, Users, LifeBuoy, CheckCircle2, Edit3, Save, PackagePlus, Trash2, Key, DownloadCloud } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { ref as dbRef, get as dbGet, set as dbSet } from 'firebase/database';
import { sendPasswordResetEmail } from 'firebase/auth';
import * as XLSX from 'xlsx';

const SuperAdmin = () => {
  const [users, setUsers] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [globalMeds, setGlobalMeds] = useState([]);
  const [activeTab, setActiveTab] = useState('users');
  const [editingSub, setEditingSub] = useState(null);

  // Global Med form state
  const [newMed, setNewMed] = useState({ name: '', company: '', price: '' });
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [otaForm, setOtaForm] = useState({ latestVersion: '1.0.3', apkUrl: '', exeUrl: '', notes: '', forceUpdate: false });
  const fetchData = useCallback(async () => {
    const allUsers = await databaseService.getAllUsers();
    setUsers(allUsers);

    const allTickets = await databaseService.getSupportTickets();
    setTickets(allTickets);

    const allGlobals = await databaseService.getGlobalMedicines();
    setGlobalMeds(allGlobals);

    const otaSnap = await dbGet(dbRef(db, 'appConfig/appUpdate')).catch(() => null);
    if (otaSnap && otaSnap.exists()) {
      setOtaForm(prev => ({ ...prev, ...otaSnap.val() }));
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  const handleUpdateSubscription = async (uid) => {
    if (!editingSub || editingSub.uid !== uid) return;
    try {
      await databaseService.updateProfile(uid, {
        'subscription/status': editingSub.status,
        'subscription/expiryDate': editingSub.expiryDate,
        'subscription/plan': editingSub.plan
      });
      alert('Subscription updated successfully!');
      setEditingSub(null);
      fetchData(); // reload
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  const handleSendPasswordReset = async (email) => {
    if (!email) return;
    if (window.confirm(`Send password reset link to ${email}?`)) {
      try {
        await sendPasswordResetEmail(auth, email);
        alert(`Password reset link sent to ${email} successfully!`);
      } catch (error) {
        alert('Failed to send reset link: ' + error.message);
      }
    }
  };

  const handleCloseTicket = async (ticketId) => {
    try {
      await databaseService.updateSupportTicket(ticketId, { status: 'closed' });
      fetchData();
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  const handleAddGlobalMed = async (e) => {
    e.preventDefault();
    if (!newMed.name || !newMed.price) return;
    try {
      await databaseService.addGlobalMedicine({
        name: newMed.name,
        company: newMed.company || '',
        price: parseFloat(newMed.price) || 0,
        taxRate: 0,
        isGlobal: true // to help identify in UI
      });
      setNewMed({ name: '', company: '', price: '' });
      fetchData();
      alert('Global medicine added!');
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteGlobalMed = async (id) => {
    if (window.confirm("Are you sure? This will not affect users who already copied it.")) {
      await databaseService.deleteGlobalMedicine(id);
      fetchData();
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    setUploadProgress({ current: 0, total: 0 });
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(sheet);

      if (jsonData.length === 0) {
        alert('File is empty or could not be read!');
        setIsUploading(false);
        return;
      }

      const medicinesToAdd = [];
      for (const row of jsonData) {
        const name = row.Name || row.name || row.Medicine || row.medicine;
        if (!name) continue;

        const company = row.Company || row.company || row.Manufacturer || row.manufacturer || '';
        const price = parseFloat(row.Price || row.price || row.MRP || row.mrp || row.Rate || row.rate) || 0;

        medicinesToAdd.push({
          name: String(name).trim(),
          company: String(company).trim(),
          price: price,
          taxRate: 0,
          isGlobal: true
        });
      }

      if (medicinesToAdd.length > 0) {
        setUploadProgress({ current: 0, total: medicinesToAdd.length });
        await databaseService.addMultipleGlobalMedicines(medicinesToAdd, (current, total) => {
          setUploadProgress({ current, total });
        });
        alert(`Successfully added ${medicinesToAdd.length} global medicines!`);
        fetchData();
      } else {
        alert('No valid medicine rows found in the file.');
      }
    } catch (err) {
      alert('Error reading file: ' + err.message);
    } finally {
      setIsUploading(false);
      setUploadProgress({ current: 0, total: 0 });
      e.target.value = ''; // Reset input
    }
  };

  return (
    <div style={{ paddingBottom: '2rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
        <ShieldAlert size={36} color="var(--danger-color)" />
        <h1 style={{ margin: 0, color: 'var(--danger-color)' }}>Super Admin Dashboard</h1>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
        <button 
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('users')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Users size={18} /> Manage Users
        </button>
        <button 
          className={`btn ${activeTab === 'tickets' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('tickets')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <LifeBuoy size={18} /> Support Tickets ({tickets.filter(t => t.status === 'open').length} Open)
        </button>
        <button 
          className={`btn ${activeTab === 'globals' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('globals')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <PackagePlus size={18} /> Global Dictionary
        </button>
        <button 
          className={`btn ${activeTab === 'updates' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('updates')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <DownloadCloud size={18} /> Push App Update
        </button>
      </div>

      {/* Users Tab */}
      {activeTab === 'users' && (
        <div className="glass-panel" style={{ padding: '1.5rem', overflowX: 'auto' }}>
          <h3>All Registered Pharmacies</h3>
          <table className="data-table">
            <thead>
              <tr>
                <th>Email / Store</th>
                <th>Phone</th>
                <th>Sub Status</th>
                <th>Plan Type</th>
                <th>Sub Expiry</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const sub = u.profile.subscription || {};
                const isEditing = editingSub && editingSub.uid === u.uid;

                return (
                  <tr key={u.uid}>
                    <td>
                      <strong>{u.profile.email || 'No Email'}</strong><br/>
                      <small>{u.profile.storeName || 'No Store Name'}</small>
                    </td>
                    <td>{u.profile.phone || 'N/A'}</td>
                    <td>
                      {isEditing ? (
                        <select 
                          className="input-field" 
                          value={editingSub.status} 
                          onChange={(e) => setEditingSub({...editingSub, status: e.target.value})}
                          style={{ padding: '0.2rem', margin: 0 }}
                        >
                          <option value="inactive">Inactive</option>
                          <option value="active">Active</option>
                        </select>
                      ) : (
                        <span className={`badge ${sub.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                          {sub.status || 'inactive'}
                        </span>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <select 
                          className="input-field" 
                          value={editingSub.plan} 
                          onChange={(e) => setEditingSub({...editingSub, plan: e.target.value})}
                          style={{ padding: '0.2rem', margin: 0, minWidth: '100px' }}
                        >
                          <option value="Trial">Trial</option>
                          <option value="1 Year">1 Year</option>
                          <option value="2 Year">2 Year</option>
                          <option value="3 Year">3 Year</option>
                          <option value="5 Year">5 Year</option>
                        </select>
                      ) : (
                        <span style={{ fontWeight: '500', color: 'var(--primary-color)' }}>
                          {sub.plan || 'Trial'}
                        </span>
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <input 
                          type="date" 
                          className="input-field" 
                          value={editingSub.expiryDate ? editingSub.expiryDate.split('T')[0] : ''}
                          onChange={(e) => setEditingSub({...editingSub, expiryDate: new Date(e.target.value).toISOString()})}
                          style={{ padding: '0.2rem', margin: 0 }}
                        />
                      ) : (
                        sub.expiryDate ? new Date(sub.expiryDate).toLocaleDateString() : 'N/A'
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {isEditing ? (
                          <>
                            <button className="btn btn-primary" style={{ padding: '0.3rem 0.5rem' }} onClick={() => handleUpdateSubscription(u.uid)}>
                              <Save size={14} />
                            </button>
                            <button className="btn btn-secondary" style={{ padding: '0.3rem 0.5rem' }} onClick={() => setEditingSub(null)}>Cancel</button>
                          </>
                        ) : (
                          <button className="btn btn-secondary" style={{ padding: '0.3rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }} onClick={() => {
                            setEditingSub({
                              uid: u.uid,
                              status: sub.status || 'inactive',
                              plan: sub.plan || 'Trial',
                              expiryDate: sub.expiryDate || new Date().toISOString()
                            });
                          }}>
                            <Edit3 size={14} /> Edit Sub
                          </button>
                        )}
                        <button 
                          title="Send Password Reset Email"
                          className="btn" 
                          style={{ padding: '0.3rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.2rem', color: 'var(--danger-color)', border: '1px solid var(--danger-color)' }} 
                          onClick={() => handleSendPasswordReset(u.profile.email)}
                        >
                          <Key size={14} /> Reset Pass
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tickets Tab */}
      {activeTab === 'tickets' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {tickets.length === 0 ? <p>No support tickets yet.</p> : null}
          
          {tickets.map(t => (
            <div key={t.id} className="glass-panel" style={{ padding: '1.5rem', borderLeft: t.status === 'open' ? '4px solid var(--danger-color)' : '4px solid var(--success-color)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <div>
                  <h4 style={{ margin: '0 0 0.5rem 0' }}>{t.storeName} ({t.userEmail})</h4>
                  <small style={{ color: 'var(--text-secondary)' }}>Phone: {t.phone} | Date: {new Date(t.date).toLocaleString()}</small>
                </div>
                {t.status === 'open' ? (
                  <button className="btn btn-success" onClick={() => handleCloseTicket(t.id)} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CheckCircle2 size={16} /> Mark as Solved
                  </button>
                ) : (
                  <span className="badge badge-success">Solved</span>
                )}
              </div>
              <div style={{ background: 'var(--background-color)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                {t.message}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Global Dictionary Tab */}
      {activeTab === 'globals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <h3 style={{ marginTop: 0 }}>Add New Global Medicine</h3>
            <p style={{ color: 'var(--text-secondary)' }}>These medicines will appear in EVERY user's search. If they bill it or restock it, a private copy is made for them.</p>
            <form onSubmit={handleAddGlobalMed} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div className="input-group" style={{ flex: 1, minWidth: '200px', marginBottom: 0 }}>
                <label className="input-label">Medicine Name</label>
                <input type="text" required className="input-field" value={newMed.name} onChange={e => setNewMed({...newMed, name: e.target.value})} />
              </div>
              <div className="input-group" style={{ flex: 1, minWidth: '150px', marginBottom: 0 }}>
                <label className="input-label">Company</label>
                <input type="text" className="input-field" value={newMed.company} onChange={e => setNewMed({...newMed, company: e.target.value})} />
              </div>
              <div className="input-group" style={{ width: '120px', marginBottom: 0 }}>
                <label className="input-label">Default MRP</label>
                <input type="number" required step="0.01" className="input-field" value={newMed.price} onChange={e => setNewMed({...newMed, price: e.target.value})} />
              </div>
              <button type="submit" className="btn btn-primary" style={{ padding: '10px 20px' }}>Add to Global</button>
            </form>
            
            <hr style={{ margin: '1.5rem 0', borderColor: 'var(--border-color)' }} />
            
            <h4 style={{ marginTop: 0 }}>Bulk Upload (CSV or XLS/XLSX)</h4>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Upload an Excel or CSV file. The first row should contain headers like <strong>Name</strong>, <strong>Company</strong>, and <strong>Price</strong>.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <input 
                type="file" 
                accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
                onChange={handleFileUpload} 
                disabled={isUploading}
                style={{ padding: '0.5rem', border: '1px solid var(--border-color)', borderRadius: '4px' }}
              />
              {isUploading && (
                <div style={{ color: 'var(--primary-color)', display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontWeight: 'bold' }}>Uploading...</span>
                  {uploadProgress.total > 0 && (
                    <span style={{ fontSize: '0.9rem' }}>
                      {uploadProgress.current} / {uploadProgress.total} items ({(uploadProgress.current / uploadProgress.total * 100).toFixed(0)}%)
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="glass-panel" style={{ padding: '1.5rem', overflowX: 'auto' }}>
            <h3 style={{ marginTop: 0 }}>Global Medicines List ({globalMeds.length})</h3>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Company</th>
                  <th>MRP</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {globalMeds.map(m => (
                  <tr key={m.id}>
                    <td><strong>{m.name}</strong></td>
                    <td>{m.company}</td>
                    <td>₹{m.price?.toFixed(2)}</td>
                    <td>
                      <button className="btn" style={{ padding: '0.3rem', color: 'var(--danger-color)' }} onClick={() => handleDeleteGlobalMed(m.id)}>
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
                {globalMeds.length === 0 && (
                  <tr><td colSpan="4" style={{ textAlign: 'center' }}>No global medicines added yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Push App Update Tab */}
      {activeTab === 'updates' && (
        <div className="glass-panel" style={{ padding: '1.5rem', maxWidth: '600px' }}>
          <h3 style={{ marginTop: 0 }}>Notify All Phones & Desktops of New Update</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Upload your APK to Google Drive / GitHub Releases / website, paste the download link below, and bump the version (e.g. <code>1.0.4</code>). Every user's app will immediately show an update popup.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await dbSet(dbRef(db, 'appConfig/appUpdate'), {
                  ...otaForm,
                  updatedAt: new Date().toISOString()
                });
                alert(`Update v${otaForm.latestVersion} pushed to all users!`);
              } catch (err) {
                alert('Failed to push update: ' + err.message);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}
          >
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">New Version (e.g. 1.0.4)</label>
              <input required type="text" className="input-field" value={otaForm.latestVersion} onChange={e => setOtaForm({ ...otaForm, latestVersion: e.target.value })} />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Android APK Download Link</label>
              <input required type="url" placeholder="https://drive.google.com/... or https://github.com/.../app.apk" className="input-field" value={otaForm.apkUrl} onChange={e => setOtaForm({ ...otaForm, apkUrl: e.target.value })} />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Windows EXE Link (Optional)</label>
              <input type="url" placeholder="https://..." className="input-field" value={otaForm.exeUrl || ''} onChange={e => setOtaForm({ ...otaForm, exeUrl: e.target.value })} />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">What's New / Update Message</label>
              <textarea rows="3" className="input-field" placeholder="e.g. Added Bill Photo OCR and Thermal Print" value={otaForm.notes} onChange={e => setOtaForm({ ...otaForm, notes: e.target.value })} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={!!otaForm.forceUpdate} onChange={e => setOtaForm({ ...otaForm, forceUpdate: e.target.checked })} />
              <span>Force Update (hide Close button)</span>
            </label>
            <button type="submit" className="btn btn-primary">
              <DownloadCloud size={18} /> Publish Update Alert to All Users
            </button>
          </form>
        </div>
      )}

    </div>
  );
};

export default SuperAdmin;
