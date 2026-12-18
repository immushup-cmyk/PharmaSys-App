import { useState, useEffect } from 'react';
import { AlertCircle, PackageCheck } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Orders = () => {
  const { currentUser } = useAuth();
  const [lowStockMeds, setLowStockMeds] = useState([]);

  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });

  useEffect(() => {
    const fetchLowStock = async () => {
      if (!currentUser) return;
      const allMeds = await databaseService.getMedicines(currentUser.uid);
      const lowStock = allMeds.filter(m => (m.stock > 0 || m.buyPrice > 0) && m.stock < 100).map(m => ({
        ...m,
        orderQuantity: Math.max(50, 100 - m.stock),
        isSelected: true
      }));
      setLowStockMeds(lowStock);
    };
    fetchLowStock();
  }, [currentUser]);

  const totalValueToOrder = lowStockMeds
    .filter(m => m.isSelected)
    .reduce((acc, med) => acc + ((med.buyPrice || med.price) * (med.orderQuantity || 0)), 0);

  const handleQuantityChange = (id, newQty) => {
    setLowStockMeds(lowStockMeds.map(m => m.id === id ? { ...m, orderQuantity: Math.max(0, parseInt(newQty, 10) || 0) } : m));
  };

  const handleToggleSelect = (id) => {
    setLowStockMeds(lowStockMeds.map(m => m.id === id ? { ...m, isSelected: !m.isSelected } : m));
  };

  const handleToggleSelectAll = (checked) => {
    setLowStockMeds(lowStockMeds.map(m => ({ ...m, isSelected: checked })));
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedMeds = [...lowStockMeds].sort((a, b) => {
    let aValue = a[sortConfig.key];
    let bValue = b[sortConfig.key];
    
    if (sortConfig.key === 'cost') {
      aValue = (a.orderQuantity || 0) * (a.buyPrice || a.price);
      bValue = (b.orderQuantity || 0) * (b.buyPrice || b.price);
    }

    if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
    if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
    return 0;
  });

  const allSelected = lowStockMeds.length > 0 && lowStockMeds.every(m => m.isSelected);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <AlertCircle color="var(--warning-color)" size={28} /> Auto Order List
          </h1>
          <p style={{ margin: 0, marginTop: '0.5rem' }}>Items below minimum stock threshold (300 units).</p>
        </div>
        <button className="btn btn-primary" onClick={() => window.print()}><PackageCheck size={18} /> Print Purchase Order</button>
      </div>

      <div className="data-table-container glass-panel print-area">
        <table className="data-table">
          <thead>
            <tr>
              <th className="no-print" style={{ width: '40px', textAlign: 'center' }}>
                <input 
                  type="checkbox" 
                  checked={allSelected} 
                  onChange={e => handleToggleSelectAll(e.target.checked)} 
                  style={{ transform: 'scale(1.2)' }}
                />
              </th>
              <th onClick={() => handleSort('name')} style={{ cursor: 'pointer' }}>Medicine Name {sortConfig.key === 'name' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
              <th onClick={() => handleSort('company')} style={{ cursor: 'pointer' }}>Company {sortConfig.key === 'company' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
              <th onClick={() => handleSort('stock')} style={{ cursor: 'pointer' }}>Current Stock {sortConfig.key === 'stock' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
              <th>Required to fill (Min 300)</th>
              <th onClick={() => handleSort('cost')} style={{ cursor: 'pointer' }}>Est. Cost (₹) {sortConfig.key === 'cost' ? (sortConfig.direction === 'asc' ? '↑' : '↓') : ''}</th>
            </tr>
          </thead>
          <tbody>
            {sortedMeds.map(med => (
              <tr key={med.id} className={!med.isSelected ? 'no-print' : ''} style={!med.isSelected ? { opacity: 0.5, backgroundColor: 'rgba(0,0,0,0.02)' } : {}}>
                <td className="no-print" style={{ textAlign: 'center' }}>
                  <input 
                    type="checkbox" 
                    checked={med.isSelected} 
                    onChange={() => handleToggleSelect(med.id)} 
                    style={{ transform: 'scale(1.2)' }}
                  />
                </td>
                <td style={{ fontWeight: '600' }}>{med.name}</td>
                <td>{med.company}</td>
                <td><span className="badge badge-danger">{med.stock}</span></td>
                <td style={{ fontWeight: 'bold' }}>
                  <input 
                    type="number" 
                    min="0" 
                    className="input-field no-print" 
                    style={{ width: '80px', padding: '0.2rem 0.5rem', textAlign: 'center' }} 
                    value={med.orderQuantity} 
                    onChange={e => handleQuantityChange(med.id, e.target.value)} 
                  />
                  <span className="print-only">{med.orderQuantity} units</span>
                </td>
                <td>₹{((med.orderQuantity || 0) * (med.buyPrice || med.price)).toFixed(2)}</td>
              </tr>
            ))}
            {lowStockMeds.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                  All items are well stocked. No orders needed.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        
        {lowStockMeds.length > 0 && (
          <div style={{ padding: '1.5rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', fontSize: '1.1rem', fontWeight: 'bold' }}>
            Estimated Total Order Cost: <span style={{ color: 'var(--primary-color)', marginLeft: '1rem' }}>₹{totalValueToOrder.toFixed(2)}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default Orders;
