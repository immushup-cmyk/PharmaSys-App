import { useState, useEffect, useRef } from 'react';
import { Search, Plus, Trash2, Edit2, X, Save, PackagePlus, FileUp, AlertTriangle, AlertCircle, Clock, Pill, Box, Calendar, Menu, Grid } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Inventory = ({ isPro }) => {
  const { currentUser } = useAuth();
  const [medicines, setMedicines] = useState([]);
  const [allLoadedMeds, setAllLoadedMeds] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All Drugs');
  
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const itemsPerPage = 50;
  
  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isRestockOpen, setIsRestockOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [restockAmount, setRestockAmount] = useState(0);
  const [restockExpiry, setRestockExpiry] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    company: '',
    category: '',
    stock: 0,
    price: 0,
    buyPrice: 0,
    expiryDate: '',
    taxRate: 12
  });

  const fileInputRef = useRef(null);

  const categories = ['All Drugs', 'Antibiotics', 'Analgesics', 'Cardiovascular', 'Vitamins', 'Supplements'];

  const loadMedicines = async () => {
    if (!currentUser) return;
    
    // Only load the user's actual inventory
    const allMeds = await databaseService.getMedicines(currentUser.uid);
    setAllLoadedMeds(allMeds);
  };

  useEffect(() => {
    loadMedicines();
  }, [currentUser]);

  useEffect(() => {
    let filteredMeds = allLoadedMeds;
    
    if (search.trim() === '') {
      filteredMeds = allLoadedMeds.filter(m => (m.stock > 0 || m.buyPrice > 0 || m.price > 0));
    } else {
      filteredMeds = allLoadedMeds.filter(m => 
        m.name.toLowerCase().includes(search.toLowerCase()) || 
        (m.company && m.company.toLowerCase().includes(search.toLowerCase())) ||
        (m.id && String(m.id).toLowerCase().includes(search.toLowerCase()))
      );
    }

    if (categoryFilter !== 'All Drugs') {
      filteredMeds = filteredMeds.filter(m => m.category && m.category.toLowerCase().includes(categoryFilter.toLowerCase()));
    }
      
    setTotalCount(filteredMeds.length);
    
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedMeds = filteredMeds.slice(startIndex, startIndex + itemsPerPage);
    setMedicines(paginatedMeds);
  }, [allLoadedMeds, search, categoryFilter, currentPage]);

  const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));

  useEffect(() => {
    setCurrentPage(1);
  }, [search, categoryFilter]);

  // KPI Calculations (based on owned meds only)
  const ownedMeds = allLoadedMeds.filter(m => !m.isGlobalTemp);
  const totalStockUnits = ownedMeds.reduce((acc, med) => acc + (parseInt(med.stock) || 0), 0);
  const lowStockItems = ownedMeds.filter(m => m.stock > 0 && m.stock < 100).length;
  const outOfStockItems = ownedMeds.filter(m => m.stock === 0).length;
  
  const now = new Date();
  const thirtyDaysFromNow = new Date();
  thirtyDaysFromNow.setDate(now.getDate() + 30);
  const expiringSoonItems = ownedMeds.filter(m => {
    if (!m.expiryDate) return false;
    const expDate = new Date(m.expiryDate);
    return expDate > now && expDate <= thirtyDaysFromNow;
  }).length;

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this item?')) {
      await databaseService.deleteMedicine(currentUser.uid, id);
      loadMedicines();
    }
  };

  const openModal = (med = null) => {
    if (med) {
      setEditingId(med.isGlobalTemp ? null : med.id);
      setFormData({
        name: med.name,
        company: med.company || '',
        category: med.category || '',
        stock: med.isGlobalTemp ? 0 : med.stock,
        price: med.price || 0,
        buyPrice: med.buyPrice || 0,
        expiryDate: med.expiryDate || '',
        taxRate: med.taxRate || 0
      });
    } else {
      setEditingId(null);
      setFormData({ name: '', company: '', category: '', stock: 0, price: 0, buyPrice: 0, expiryDate: '', taxRate: 12 });
    }
    setIsModalOpen(true);
  };

  const openRestock = (med) => {
    setEditingId(med.id);
    setRestockAmount('');
    setRestockExpiry(med.expiryDate || '');
    setIsRestockOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      ...formData,
      stock: parseInt(formData.stock),
      price: parseFloat(formData.price),
      buyPrice: parseFloat(formData.buyPrice || 0),
      taxRate: parseFloat(formData.taxRate)
    };

    if (editingId) {
      await databaseService.updateMedicine(currentUser.uid, editingId, payload);
    } else {
      payload.lastPurchasedDate = new Date().toISOString();
      await databaseService.addMedicine(currentUser.uid, payload);
    }
    setIsModalOpen(false);
    loadMedicines();
  };

  const handleRestock = async (e) => {
    e.preventDefault();
    if (editingId && restockAmount > 0) {
      const med = medicines.find(m => m.id === editingId);
      if (med) {
        if (med.isGlobalTemp) {
          await databaseService.addMedicine(currentUser.uid, {
            name: med.name,
            company: med.company || '',
            category: med.category || '',
            stock: parseInt(restockAmount),
            price: med.price || 0,
            buyPrice: med.buyPrice || 0,
            taxRate: med.taxRate || 0,
            expiryDate: restockExpiry,
            lastPurchasedDate: new Date().toISOString()
          });
        } else if (restockExpiry && med.expiryDate && restockExpiry !== med.expiryDate) {
          // Expiry is different, so we create a new batch (new record)
          await databaseService.addMedicine(currentUser.uid, {
            name: med.name,
            company: med.company || '',
            category: med.category || '',
            stock: parseInt(restockAmount),
            price: med.price || 0,
            buyPrice: med.buyPrice || 0,
            taxRate: med.taxRate || 0,
            expiryDate: restockExpiry,
            lastPurchasedDate: new Date().toISOString()
          });
        } else {
          // Same expiry or one is missing, just update current stock
          await databaseService.updateMedicine(currentUser.uid, editingId, {
            stock: med.stock + parseInt(restockAmount),
            expiryDate: restockExpiry || med.expiryDate, // Update if it was empty
            lastPurchasedDate: new Date().toISOString()
          });
        }
        setIsRestockOpen(false);
        loadMedicines();
        alert('Stock successfully updated!');
      }
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const csvText = event.target.result;
      const lines = csvText.split('\n');
      const newMeds = [];
      
      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const cols = lines[i].split(',');
        if (cols.length >= 5) {
          newMeds.push({
            name: cols[0].trim(),
            company: cols[1].trim(),
            category: cols[2].trim(),
            stock: parseInt(cols[3].trim()) || 0,
            price: parseFloat(cols[4].trim()) || 0,
            expiryDate: cols[5] ? cols[5].trim() : '',
            lastPurchasedDate: new Date().toISOString()
          });
        }
      }
      
      if (newMeds.length > 0) {
        for (const med of newMeds) {
           await databaseService.addMedicine(currentUser.uid, med);
        }
        loadMedicines();
        alert(`Successfully imported ${newMeds.length} medicines to Cloud!`);
      } else {
        alert("No valid data found in CSV.");
      }
      
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div style={{ position: 'relative', minHeight: '100%', paddingBottom: '2rem' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ marginBottom: '0.2rem' }}>Inventory Management</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Track and manage pharmaceutical stock levels across all units.</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <input 
            type="file" 
            accept=".csv" 
            style={{ display: 'none' }} 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
          />
          <button className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} style={{ backgroundColor: 'var(--surface-solid)' }}>
            <FileUp size={18} /> Export CSV
          </button>
          <button className="btn btn-primary" onClick={() => openModal()}><Plus size={18} /> Add New Item</button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-header">
            <div className="kpi-icon-box"><Box size={18} /></div>
            <span className="kpi-badge badge-light-green">+2%</span>
          </div>
          <div className="kpi-title">Total Stock Units</div>
          <div className="kpi-value">{totalStockUnits.toLocaleString()}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-header">
            <div className="kpi-icon-box" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: 'var(--warning-color)' }}><AlertTriangle size={18} /></div>
            <span className="kpi-badge badge-light-orange">Alert</span>
          </div>
          <div className="kpi-title">Low Stock Items</div>
          <div className="kpi-value">{lowStockItems}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-header">
            <div className="kpi-icon-box" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger-color)' }}><AlertCircle size={18} /></div>
            <span className="kpi-badge badge-light-red">Critical</span>
          </div>
          <div className="kpi-title">Out of Stock</div>
          <div className="kpi-value">{outOfStockItems}</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-header">
            <div className="kpi-icon-box" style={{ backgroundColor: 'rgba(139, 92, 246, 0.1)', color: 'var(--secondary-color)' }}><Calendar size={18} /></div>
            <span className="kpi-badge badge-light-blue" style={{ backgroundColor: 'rgba(139, 92, 246, 0.1)', color: 'var(--secondary-color)' }}>30 Days</span>
          </div>
          <div className="kpi-title">Expiring Soon</div>
          <div className="kpi-value">{expiringSoonItems}</div>
        </div>
      </div>

      {/* Filters and View Controls */}
      <div className="filter-bar">
        <div className="filter-pills">
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginRight: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Search size={16} /> Filters:
          </span>
          {categories.map(cat => (
            <button 
              key={cat} 
              className={`pill-btn ${categoryFilter === cat ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-secondary)' }} />
            <input 
              type="text" 
              className="input-field" 
              placeholder="Search drug, SKU..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: '2rem', paddingRight: '1rem', width: '250px', borderRadius: '20px' }}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            View: 
            <div style={{ display: 'flex', border: '1px solid var(--border-color)', borderRadius: '6px', overflow: 'hidden' }}>
              <button className="btn" style={{ padding: '0.3rem', borderRadius: 0, backgroundColor: 'var(--surface-color)' }}><Menu size={16} /></button>
              <button className="btn" style={{ padding: '0.3rem', borderRadius: 0, backgroundColor: 'transparent' }}><Grid size={16} /></button>
            </div>
          </div>
        </div>
      </div>

      {/* Rich Data Table */}
      <div className="data-table-container glass-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Medication Name</th>
              <th>SKU / ID</th>
              <th>Category</th>
              <th>Stock Level</th>
              <th>Exp. Date</th>
              <th>Supplier</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {medicines.map(med => {
              const sku = med.id ? String(med.id).substring(0, 8).toUpperCase() : 'N/A';
              const maxStock = 1000;
              const stockVal = parseInt(med.stock) || 0;
              const stockPercent = Math.min((stockVal / maxStock) * 100, 100).toFixed(0);
              
              let stockStatus = 'IN STOCK';
              let statusClass = 'text-green';
              let barColor = 'bg-green';
              
              if (stockVal === 0) {
                stockStatus = 'OUT OF STOCK';
                statusClass = 'text-red';
                barColor = 'bg-red';
              } else if (stockVal < 100) {
                stockStatus = 'LOW STOCK';
                statusClass = 'text-orange';
                barColor = 'bg-orange';
              }

              return (
                <tr key={med.id}>
                  <td>
                    <div className="med-cell-content">
                      <div className="med-icon-wrapper">
                        {med.category?.toLowerCase().includes('syrup') ? <Pill size={20} /> : <Box size={20} />}
                      </div>
                      <div className="med-details">
                        <span className="med-title">{med.name} {med.isGlobalTemp && <span className="kpi-badge badge-light-orange" style={{ fontSize: '0.6rem', padding: '0.1rem 0.4rem', marginLeft: '0.4rem' }}>Global</span>}</span>
                        <span className="med-subtitle">{med.company || 'Generic'} • {med.buyPrice > 0 ? `₹${med.buyPrice.toFixed(2)}` : 'No Cost'}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="sku-text">{sku}</span>
                  </td>
                  <td>
                    <span className="kpi-badge badge-gray">{med.category || 'Uncategorized'}</span>
                  </td>
                  <td>
                    <div className="stock-progress-container">
                      <div className="stock-progress-text">
                        <span className={statusClass}>{stockVal} Units</span>
                        <span className={statusClass}>{stockPercent}%</span>
                      </div>
                      <div className="stock-progress-bar-bg">
                        <div className={`stock-progress-bar-fill ${barColor}`} style={{ width: `${stockPercent}%` }}></div>
                      </div>
                      <span className={`stock-status-label ${statusClass}`}>{stockStatus}</span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', fontSize: '0.85rem' }}>
                      {med.expiryDate ? (
                        <>
                          <span style={{ color: 'var(--text-primary)' }}>{new Date(med.expiryDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        </>
                      ) : (
                        <span style={{ color: 'var(--text-secondary)' }}>N/A</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{med.company || 'Unknown Supplier'}</span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: '0.2rem', justifyContent: 'flex-end' }}>
                      <button title="Restock (Purchase)" className="btn" style={{ padding: '0.4rem', color: 'var(--text-secondary)', backgroundColor: 'transparent', border: 'none' }} onClick={() => openRestock(med)}>
                        <PackagePlus size={16} />
                      </button>
                      <button title="Edit Details" className="btn" style={{ padding: '0.4rem', color: 'var(--text-secondary)', backgroundColor: 'transparent', border: 'none' }} onClick={() => openModal(med)}>
                        <Edit2 size={16} />
                      </button>
                      <button title="Delete" className="btn" style={{ padding: '0.4rem', color: 'var(--text-secondary)', backgroundColor: 'transparent', border: 'none' }} onClick={() => handleDelete(med.id)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {medicines.length === 0 && (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                  <Box size={48} style={{ opacity: 0.2, margin: '0 auto 1rem auto', display: 'block' }} />
                  <p>No medicines found matching the filters.</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div style={{ padding: '1rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, totalCount)} of {totalCount} entries
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button 
                className="btn btn-secondary" 
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem', borderRadius: '4px' }}
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => p - 1)}
              >
                Previous
              </button>
              <button 
                className="btn btn-secondary" 
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem', borderRadius: '4px' }}
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '90%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto', padding: '2rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0 }}>{editingId ? 'Edit Item' : 'Add New Item'}</h2>
              <button className="btn" style={{ padding: '0.2rem', backgroundColor: 'transparent', border: 'none' }} onClick={() => setIsModalOpen(false)}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Medication Name</label>
                <input required type="text" className="input-field" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Company / Supplier</label>
                <input required type="text" className="input-field" value={formData.company} onChange={e => setFormData({...formData, company: e.target.value})} />
              </div>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <div className="input-group" style={{ flex: '1 1 180px', marginBottom: 0 }}>
                  <label className="input-label">Category</label>
                  <input required type="text" className="input-field" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} />
                </div>
                <div className="input-group" style={{ flex: '1 1 180px', marginBottom: 0 }}>
                  <label className="input-label">Expiry Date</label>
                  <input type="date" className="input-field" value={formData.expiryDate} onChange={e => setFormData({...formData, expiryDate: e.target.value})} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <div className="input-group" style={{ flex: '1 1 100px', marginBottom: 0 }}>
                  <label className="input-label">Initial Stock Qty</label>
                  <input required type="number" min="0" className="input-field" value={formData.stock} onChange={e => setFormData({...formData, stock: e.target.value})} />
                </div>
                <div className="input-group" style={{ flex: '1 1 100px', marginBottom: 0 }}>
                    <label className="input-label">Buy Price (₹)</label>
                    <input required type="number" step="0.01" min="0" className="input-field" value={formData.buyPrice} onChange={e => setFormData({...formData, buyPrice: e.target.value})} />
                  </div>
                <div className="input-group" style={{ flex: '1 1 100px', marginBottom: 0 }}>
                  <label className="input-label">Sell Price (₹)</label>
                  <input required type="number" step="0.01" min="0" className="input-field" value={formData.price} onChange={e => setFormData({...formData, price: e.target.value})} />
                </div>
                <div className="input-group" style={{ flex: '1 1 100px', marginBottom: 0 }}>
                  <label className="input-label">GST Tax (%)</label>
                  <select className="input-field" value={formData.taxRate} onChange={e => setFormData({...formData, taxRate: e.target.value})}>
                    <option value="0">0% (Exempt)</option>
                    <option value="5">5% (Essential)</option>
                    <option value="12">12% (Standard)</option>
                    <option value="18">18% (Supplements)</option>
                    <option value="28">28% (Luxury)</option>
                  </select>
                </div>
              </div>
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}><Save size={18} /> Save Item</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {isRestockOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '90%', maxWidth: '350px', padding: '2rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: 0 }}>Restock Item</h3>
              <button className="btn" style={{ padding: '0.2rem', backgroundColor: 'transparent', border: 'none' }} onClick={() => setIsRestockOpen(false)}><X size={20} /></button>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Add new stock to the current inventory level.
            </p>
            <form onSubmit={handleRestock} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Units Arrived</label>
                <input required autoFocus type="number" min="1" className="input-field" value={restockAmount} onChange={e => setRestockAmount(e.target.value)} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Expiry Date (Optional)</label>
                <input type="date" className="input-field" value={restockExpiry} onChange={e => setRestockExpiry(e.target.value)} />
                <small style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>If the expiry date is different, it will create a new batch in inventory.</small>
              </div>
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsRestockOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}><PackagePlus size={18} /> Add Stock</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
