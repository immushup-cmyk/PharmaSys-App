import { useState, useEffect, useCallback } from 'react';
import { Truck, Plus, Edit2, Trash2, X, Save, FilePlus } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const EMPTY_PO_ITEM = { name: '', qty: 1, buyPrice: '', mrp: '', batchNo: '', expiryDate: '' };

const Suppliers = () => {
  const { currentUser, checkAdminAccess } = useAuth();
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [settleModal, setSettleModal] = useState(null); // { sup, amount }
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [existingMeds, setExistingMeds] = useState([]);
  const [purchaseForm, setPurchaseForm] = useState({ supplierId: '', paidAmount: '', items: [{ ...EMPTY_PO_ITEM }] });
  
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    phone: '',
    balance: 0
  });

  const loadSuppliers = useCallback(async () => {
    if (!currentUser) return;
    const all = await databaseService.getSuppliers(currentUser.uid);
    setSuppliers(all);
  }, [currentUser]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const filtered = suppliers.filter(s => 
    (s.name || '').toLowerCase().includes(search.toLowerCase()) || 
    (s.company || '').toLowerCase().includes(search.toLowerCase()) ||
    (s.phone || '').toLowerCase().includes(search.toLowerCase())
  );

  const openModal = (sup = null) => {
    if (sup) {
      setEditingId(sup.id);
      setFormData({ name: sup.name, company: sup.company, phone: sup.phone, balance: sup.balance ?? 0 });
    } else {
      setEditingId(null);
      setFormData({ name: '', company: '', phone: '', balance: 0 });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    
    const parsedBalance = parseFloat(formData.balance) || 0;
    if (editingId) {
      await databaseService.updateSupplier(currentUser.uid, editingId, {
        name: formData.name,
        company: formData.company,
        phone: formData.phone,
        balance: parsedBalance
      });
    } else {
      await databaseService.addSupplier(currentUser.uid, {
        name: formData.name,
        company: formData.company,
        phone: formData.phone,
        balance: parsedBalance
      });
    }
    setIsModalOpen(false);
    loadSuppliers();
  };

  const handleDelete = async (id) => {
    if (!currentUser) return;
    if (!checkAdminAccess()) return;
    if(window.confirm('Are you sure you want to delete this supplier?')) {
      await databaseService.deleteSupplier(currentUser.uid, id);
      loadSuppliers();
    }
  };

  const handleSettleBalance = async (e) => {
    e.preventDefault();
    if (!currentUser || !settleModal) return;
    const paid = parseFloat(settleModal.amount) || 0;
    if (paid <= 0) return;
    const newBalance = Math.max(0, Number(((settleModal.sup.balance || 0) - paid).toFixed(2)));
    await databaseService.updateSupplier(currentUser.uid, settleModal.sup.id, { balance: newBalance });
    setSettleModal(null);
    loadSuppliers();
  };

  const openPurchaseModal = async (supplierId = '') => {
    if (!currentUser) return;
    const meds = await databaseService.getMedicines(currentUser.uid);
    setExistingMeds(meds);
    setPurchaseForm({
      supplierId: supplierId || (suppliers[0]?.id || ''),
      paidAmount: '',
      items: [{ ...EMPTY_PO_ITEM }]
    });
    setPurchaseModalOpen(true);
  };

  const handleSavePurchaseBill = async (e) => {
    e.preventDefault();
    if (!currentUser || !purchaseForm.supplierId) return;
    const validItems = purchaseForm.items.filter(it => it.name.trim() && (parseInt(it.qty, 10) || 0) > 0);
    if (validItems.length === 0) {
      alert('Add at least one medicine with valid quantity.');
      return;
    }

    const sup = suppliers.find(s => s.id === purchaseForm.supplierId);
    let billTotal = 0;

    for (const item of validItems) {
      const qty = parseInt(item.qty, 10) || 0;
      const buyPrice = parseFloat(item.buyPrice) || 0;
      const mrp = parseFloat(item.mrp) || buyPrice;
      billTotal += qty * buyPrice;

      const match = existingMeds.find(m => (m.name || '').trim().toLowerCase() === item.name.trim().toLowerCase());
      if (match) {
        await databaseService.updateMedicine(currentUser.uid, match.id, {
          stock: (match.stock || 0) + qty,
          buyPrice: buyPrice || match.buyPrice || 0,
          mrp: mrp || match.mrp || match.price || 0,
          price: mrp || match.price || 0,
          batchNo: item.batchNo || match.batchNo || '',
          expiryDate: item.expiryDate || match.expiryDate || '',
          lastPurchasedDate: new Date().toISOString()
        });
      } else {
        await databaseService.addMedicine(currentUser.uid, {
          name: item.name.trim(),
          company: sup?.company || sup?.name || '',
          category: 'All Drugs',
          stock: qty,
          buyPrice,
          mrp,
          price: mrp,
          batchNo: item.batchNo || '',
          expiryDate: item.expiryDate || '',
          taxRate: 12,
          lastPurchasedDate: new Date().toISOString()
        });
      }
    }

    const paid = parseFloat(purchaseForm.paidAmount) || 0;
    const unpaid = Math.max(0, Number((billTotal - paid).toFixed(2)));
    if (sup && unpaid > 0) {
      await databaseService.updateSupplier(currentUser.uid, sup.id, {
        balance: Number(((sup.balance || 0) + unpaid).toFixed(2))
      });
    }

    setPurchaseModalOpen(false);
    loadSuppliers();
    alert(`Purchase Bill saved! Stock updated for ${validItems.length} item(s). Added ₹${unpaid.toFixed(2)} to supplier balance.`);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <Truck color="var(--accent-color)" size={28} /> Wholesale Suppliers
          </h1>
          <p style={{ margin: 0, marginTop: '0.5rem' }}>Manage your distributors and outstanding ledger.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={() => openPurchaseModal()}><FilePlus size={18} /> New Purchase Bill</button>
          <button className="btn btn-primary" onClick={() => openModal()}><Plus size={18} /> Add Supplier</button>
        </div>
      </div>

      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '2rem' }}>
        <input 
          type="text" 
          className="input-field" 
          placeholder="Search supplier by name, company or phone..." 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: '300px' }}
        />
      </div>

      <div className="data-table-container glass-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Distributor Name</th>
              <th>Company/Brand</th>
              <th>Phone Number</th>
              <th>Ledger Balance (₹)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(sup => (
              <tr key={sup.id}>
                <td style={{ fontWeight: '600' }}>{sup.name}</td>
                <td>{sup.company}</td>
                <td>{sup.phone || 'N/A'}</td>
                <td>
                  <span style={{ color: (sup.balance || 0) > 0 ? 'var(--danger-color)' : 'var(--success-color)', fontWeight: 'bold' }}>
                    ₹{Number(sup.balance || 0).toFixed(2)}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {(sup.balance || 0) > 0 && (
                      <button className="btn" title="Pay Supplier" style={{ padding: '0.3rem 0.6rem', backgroundColor: '#10b981', color: 'white', fontSize: '0.75rem', fontWeight: 'bold' }} onClick={() => setSettleModal({ sup, amount: Number((sup.balance || 0).toFixed(2)) })}>
                        Pay ₹
                      </button>
                    )}
                    <button className="btn" style={{ padding: '0.4rem', color: 'var(--primary-color)' }} onClick={() => openModal(sup)}>
                      <Edit2 size={16} />
                    </button>
                    <button className="btn" style={{ padding: '0.4rem', color: 'var(--danger-color)' }} onClick={() => handleDelete(sup.id)}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '400px', padding: '2rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0 }}>{editingId ? 'Edit Supplier' : 'Add Supplier'}</h2>
              <button className="btn" style={{ padding: '0.2rem' }} onClick={() => setIsModalOpen(false)}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Agency / Distributor Name</label>
                <input required type="text" className="input-field" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Primary Brand (Optional)</label>
                <input type="text" className="input-field" value={formData.company} onChange={e => setFormData({...formData, company: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Phone Number</label>
                <input type="text" className="input-field" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Outstanding Balance (₹)</label>
                <input required type="number" step="0.01" className="input-field" value={formData.balance} onChange={e => setFormData({...formData, balance: e.target.value})} />
              </div>
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}><Save size={18} /> Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay Supplier Modal */}
      {settleModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '360px', padding: '1.8rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Pay Supplier</h3>
              <button className="btn" style={{ padding: '0.2rem' }} onClick={() => setSettleModal(null)}><X size={20} /></button>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Distributor: <strong>{settleModal.sup.name}</strong><br />
              Pending Payable: <strong style={{ color: 'var(--danger-color)' }}>₹{Number(settleModal.sup.balance || 0).toFixed(2)}</strong>
            </p>
            <form onSubmit={handleSettleBalance} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Amount Paid (₹)</label>
                <input required type="number" step="0.01" min="0.01" max={Number((settleModal.sup.balance || 0).toFixed(2))} className="input-field" value={settleModal.amount} onChange={e => setSettleModal({ ...settleModal, amount: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setSettleModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1, backgroundColor: '#10b981', borderColor: '#10b981' }}>Confirm</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Purchase Bill Modal */}
      {purchaseModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '92%', maxWidth: '820px', maxHeight: '85vh', overflowY: 'auto', padding: '1.8rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem' }}>
              <h2 style={{ margin: 0 }}>New Purchase Bill (Stock + Ledger)</h2>
              <button className="btn" style={{ padding: '0.2rem' }} onClick={() => setPurchaseModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSavePurchaseBill} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Select Supplier</label>
                  <select required className="input-field" value={purchaseForm.supplierId} onChange={e => setPurchaseForm({ ...purchaseForm, supplierId: e.target.value })}>
                    <option value="">-- Choose Supplier --</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{s.name} ({s.company || 'Distributor'})</option>)}
                  </select>
                </div>
                <div className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">Paid Now (₹) — Leave blank if on credit</label>
                  <input type="number" step="0.01" min="0" className="input-field" placeholder="0.00" value={purchaseForm.paidAmount} onChange={e => setPurchaseForm({ ...purchaseForm, paidAmount: e.target.value })} />
                </div>
              </div>

              <datalist id="purchase-med-list">
                {existingMeds.map(m => <option key={m.id} value={m.name} />)}
              </datalist>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {purchaseForm.items.map((it, idx) => (
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 0.7fr 0.9fr 0.9fr 0.9fr 1.1fr auto', gap: '0.5rem', alignItems: 'center' }}>
                    <input required list="purchase-med-list" className="input-field" placeholder="Medicine Name" value={it.name} onChange={e => {
                      const next = [...purchaseForm.items];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setPurchaseForm({ ...purchaseForm, items: next });
                    }} />
                    <input required type="number" min="1" className="input-field" placeholder="Qty" value={it.qty} onChange={e => {
                      const next = [...purchaseForm.items];
                      next[idx] = { ...next[idx], qty: e.target.value };
                      setPurchaseForm({ ...purchaseForm, items: next });
                    }} />
                    <input required type="number" step="0.01" min="0" className="input-field" placeholder="Buy ₹" value={it.buyPrice} onChange={e => {
                      const next = [...purchaseForm.items];
                      next[idx] = { ...next[idx], buyPrice: e.target.value };
                      setPurchaseForm({ ...purchaseForm, items: next });
                    }} />
                    <input type="number" step="0.01" min="0" className="input-field" placeholder="MRP ₹" value={it.mrp} onChange={e => {
                      const next = [...purchaseForm.items];
                      next[idx] = { ...next[idx], mrp: e.target.value };
                      setPurchaseForm({ ...purchaseForm, items: next });
                    }} />
                    <input type="text" className="input-field" placeholder="Batch" value={it.batchNo} onChange={e => {
                      const next = [...purchaseForm.items];
                      next[idx] = { ...next[idx], batchNo: e.target.value };
                      setPurchaseForm({ ...purchaseForm, items: next });
                    }} />
                    <input type="date" className="input-field" value={it.expiryDate} onChange={e => {
                      const next = [...purchaseForm.items];
                      next[idx] = { ...next[idx], expiryDate: e.target.value };
                      setPurchaseForm({ ...purchaseForm, items: next });
                    }} />
                    {purchaseForm.items.length > 1 && (
                      <button type="button" className="btn" style={{ padding: '0.35rem', color: 'var(--danger-color)' }} onClick={() => {
                        setPurchaseForm({ ...purchaseForm, items: purchaseForm.items.filter((_, i) => i !== idx) });
                      }}><Trash2 size={16} /></button>
                    )}
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setPurchaseForm({ ...purchaseForm, items: [...purchaseForm.items, { ...EMPTY_PO_ITEM }] })}>
                  <Plus size={16} /> Add Row
                </button>
                <div style={{ fontWeight: 'bold', fontSize: '1.05rem' }}>
                  Bill Total: ₹{purchaseForm.items.reduce((s, it) => s + ((parseInt(it.qty, 10) || 0) * (parseFloat(it.buyPrice) || 0)), 0).toFixed(2)}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setPurchaseModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}><Save size={18} /> Save Purchase Bill</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Suppliers;
