import { useState, useEffect } from 'react';
import { AlertCircle, PackageCheck } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Orders = () => {
  const { currentUser } = useAuth();
  const [lowStockMeds, setLowStockMeds] = useState([]);

  useEffect(() => {
    const fetchLowStock = async () => {
      if (!currentUser) return;
      const allMeds = await databaseService.getMedicines(currentUser.uid);
      const lowStock = allMeds.filter(m => (m.stock > 0 || m.buyPrice > 0) && m.stock < 300).map(m => ({
        ...m,
        orderQuantity: 300 - m.stock
      }));
      setLowStockMeds(lowStock);
    };
    fetchLowStock();
  }, [currentUser]);

  const totalValueToOrder = lowStockMeds.reduce((acc, med) => acc + ((med.buyPrice || med.price) * (med.orderQuantity || 0)), 0);

  const handleQuantityChange = (id, newQty) => {
    setLowStockMeds(lowStockMeds.map(m => m.id === id ? { ...m, orderQuantity: Number(newQty) } : m));
  };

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
              <th>Medicine Name</th>
              <th>Company</th>
              <th>Current Stock</th>
              <th>Required to fill (Min 300)</th>
              <th>Est. Cost (₹)</th>
            </tr>
          </thead>
          <tbody>
            {lowStockMeds.map(med => (
              <tr key={med.id}>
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
                <td colSpan="5" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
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
