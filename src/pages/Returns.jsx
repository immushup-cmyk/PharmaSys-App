import { useState, useEffect } from 'react';
import { ArrowLeftRight, Trash2 } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Returns = () => {
  const { currentUser } = useAuth();
  const [returnMeds, setReturnMeds] = useState([]);

  const fetchReturns = async () => {
    if (!currentUser) return;
    
    // Check if expiry is within 30 days
    const today = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(today.getDate() + 30);
    const thirtyDaysStr = thirtyDaysFromNow.toISOString().split('T')[0];

    const allMeds = await databaseService.getMedicines(currentUser.uid);
    
    // Filter out items that have no expiry date and are expiring soon
    const validExpiring = allMeds.filter(m => {
      if (!m.expiryDate) return false;
      return m.expiryDate <= thirtyDaysStr;
    });

    setReturnMeds(validExpiring);
  };

  useEffect(() => {
    fetchReturns();
  }, [currentUser]);

  const handleReturnToCompany = async (id) => {
    if (!currentUser) return;
    if (window.confirm('Are you sure you want to process this return to the company? This will remove the stock from inventory.')) {
      await databaseService.updateMedicine(currentUser.uid, id, { stock: 0 });
      fetchReturns();
      alert('Return processed successfully! Stock is now 0.');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <ArrowLeftRight color="var(--danger-color)" size={28} /> Sell Returns (Company Returns)
          </h1>
          <p style={{ margin: 0, marginTop: '0.5rem' }}>Medicines expiring within 30 days or already expired.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => window.print()}>Print Return List</button>
      </div>

      <div className="data-table-container glass-panel print-area">
        <table className="data-table">
          <thead>
            <tr>
              <th>Medicine Name</th>
              <th>Company</th>
              <th>Current Stock</th>
              <th>Expiry Date</th>
              <th>Status</th>
              <th className="no-print">Action</th>
            </tr>
          </thead>
          <tbody>
            {returnMeds.map(med => {
              const expDate = new Date(med.expiryDate);
              const isExpired = expDate < new Date();
              
              return (
                <tr key={med.id}>
                  <td style={{ fontWeight: '600' }}>{med.name}</td>
                  <td>{med.company}</td>
                  <td>{med.stock} units</td>
                  <td style={{ fontWeight: 'bold', color: 'var(--danger-color)' }}>
                    {expDate.toLocaleDateString()}
                  </td>
                  <td>
                    <span className={`badge ${isExpired ? 'badge-danger' : 'badge-warning'}`}>
                      {isExpired ? 'Expired' : 'Expiring Soon'}
                    </span>
                  </td>
                  <td className="no-print">
                    {med.stock > 0 ? (
                      <button className="btn btn-primary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }} onClick={() => handleReturnToCompany(med.id)}>
                        Process Return
                      </button>
                    ) : (
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Returned</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {returnMeds.length === 0 && (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                  No items expiring soon.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Returns;
