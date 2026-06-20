import { useState, useEffect } from 'react';
import { Truck, Plus, Edit2, Trash2, X, Save } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Suppliers = () => {
  const { currentUser } = useAuth();
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    phone: '',
    balance: 0
  });

  const loadSuppliers = async () => {
    if (!currentUser) return;
    const all = await databaseService.getSuppliers(currentUser.uid);
    setSuppliers(all);
  };

  useEffect(() => {
    loadSuppliers();
  }, [currentUser]);

  const filtered = suppliers.filter(s => 
    (s.name || '').toLowerCase().includes(search.toLowerCase()) || 
    (s.company || '').toLowerCase().includes(search.toLowerCase()) ||
    (s.phone || '').toLowerCase().includes(search.toLowerCase())
  );

  const openModal = (sup = null) => {
    if (sup) {
      setEditingId(sup.id);
      setFormData({ name: sup.name, company: sup.company, phone: sup.phone, balance: sup.balance });
    } else {
      setEditingId(null);
      setFormData({ name: '', company: '', phone: '', balance: 0 });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    
    if (editingId) {
      await databaseService.updateSupplier(currentUser.uid, editingId, {
        name: formData.name,
        company: formData.company,
        phone: formData.phone,
        balance: parseFloat(formData.balance)
      });
    } else {
      await databaseService.addSupplier(currentUser.uid, {
        name: formData.name,
        company: formData.company,
        phone: formData.phone,
        balance: parseFloat(formData.balance)
      });
    }
    setIsModalOpen(false);
    loadSuppliers();
  };

  const handleDelete = async (id) => {
    if (!currentUser) return;
    if(window.confirm('Are you sure you want to delete this supplier?')) {
      await databaseService.deleteSupplier(currentUser.uid, id);
      loadSuppliers();
    }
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
        <button className="btn btn-primary" onClick={() => openModal()}><Plus size={18} /> Add Supplier</button>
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
                  <span style={{ color: sup.balance > 0 ? 'var(--danger-color)' : 'var(--success-color)', fontWeight: 'bold' }}>
                    ₹{sup.balance.toFixed(2)}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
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
    </div>
  );
};

export default Suppliers;
