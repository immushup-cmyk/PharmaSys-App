import { useState, useEffect } from 'react';
import { ArrowLeftRight, RotateCcw } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Returns = () => {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState('company'); // 'company' | 'customer'
  const [returnMeds, setReturnMeds] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [invSearch, setInvSearch] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [returnQtys, setReturnQtys] = useState({});

  const fetchReturns = async () => {
    if (!currentUser) return;
    
    // Check if expiry is within 30 days
    const today = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(today.getDate() + 30);
    const thirtyDaysStr = thirtyDaysFromNow.toISOString().split('T')[0];

    const [allMeds, allInvoices] = await Promise.all([
      databaseService.getMedicines(currentUser.uid),
      databaseService.getInvoices(currentUser.uid)
    ]);
    
    // Filter out items that have no expiry date and are expiring soon
    const validExpiring = allMeds.filter(m => {
      if (!m.expiryDate) return false;
      return m.expiryDate <= thirtyDaysStr;
    });

    setReturnMeds(validExpiring);
    setInvoices(allInvoices.sort((a, b) => new Date(b.date) - new Date(a.date)));
  };

  useEffect(() => {
    fetchReturns();
  }, [currentUser]);

  const handleReturnToCompany = async (med) => {
    if (!currentUser) return;
    const returnVal = (med.buyPrice || med.price || 0) * (med.stock || 0);
    if (window.confirm(`Are you sure you want to return ${med.stock} units of ${med.name} (Value: ₹${returnVal.toFixed(2)})? This will remove stock and record a Purchase Return Debit Note.`)) {
      await databaseService.updateMedicine(currentUser.uid, med.id, { stock: 0 });
      // Record a Purchase Return debit note in expense ledger
      await databaseService.addExpense(currentUser.uid, {
        date: new Date().toISOString(),
        category: 'Purchase Return',
        title: `Returned ${med.stock} units of ${med.name} (${med.company || 'Generic'}) - Expired/Expiring`,
        amount: -returnVal
      });
      fetchReturns();
      alert(`Return processed! Stock set to 0 and Debit Note of ₹${returnVal.toFixed(2)} recorded.`);
    }
  };

  const handleSelectInvoice = (inv) => {
    setSelectedInvoice(inv);
    const initial = {};
    (inv.items || []).forEach((it, idx) => { initial[idx] = 0; });
    setReturnQtys(initial);
  };

  const handleCustomerReturn = async () => {
    if (!currentUser || !selectedInvoice) return;
    const itemsToReturn = (selectedInvoice.items || [])
      .map((it, idx) => ({ ...it, returnQty: parseInt(returnQtys[idx], 10) || 0 }))
      .filter(it => it.returnQty > 0 && it.returnQty <= (it.quantity || 0));

    if (itemsToReturn.length === 0) {
      alert('Enter a valid return quantity for at least one item.');
      return;
    }

    const refundTotal = itemsToReturn.reduce((sum, it) => {
      const disc = it.discountPercent ?? it.discount ?? 0;
      const unitPrice = (it.price || 0) * (1 - disc / 100);
      return sum + unitPrice * it.returnQty;
    }, 0);

    if (!window.confirm(`Process Customer Return / Credit Note of ₹${refundTotal.toFixed(2)}? Stock will be restored.`)) return;

    const allMeds = await databaseService.getMedicines(currentUser.uid);
    for (const item of itemsToReturn) {
      const med = allMeds.find(m => m.id === item.id || m.name === item.name);
      if (med) {
        await databaseService.updateMedicine(currentUser.uid, med.id, {
          stock: (med.stock || 0) + item.returnQty
        });
      }
    }

    if (selectedInvoice.customerId) {
      const allCusts = await databaseService.getCustomers(currentUser.uid);
      const cust = allCusts.find(c => c.id === selectedInvoice.customerId);
      if (cust && (cust.balance || 0) > 0) {
        const newBal = Math.max(0, Number(((cust.balance || 0) - refundTotal).toFixed(2)));
        await databaseService.updateCustomer(currentUser.uid, cust.id, { balance: newBal });
      }
    }

    await databaseService.addExpense(currentUser.uid, {
      date: new Date().toISOString(),
      category: 'Sales Return (Credit Note)',
      title: `Return from ${selectedInvoice.customerName || 'Walk-in'} (${selectedInvoice.invoiceNumber || selectedInvoice.id})`,
      amount: Number(refundTotal.toFixed(2))
    });

    setSelectedInvoice(null);
    setReturnQtys({});
    fetchReturns();
    alert(`Customer Return processed! Stock restored and Credit Note of ₹${refundTotal.toFixed(2)} recorded.`);
  };

  const filteredInvoices = invoices.filter(inv => {
    const q = invSearch.toLowerCase();
    return !q ||
      (inv.invoiceNumber || '').toLowerCase().includes(q) ||
      (inv.customerName || '').toLowerCase().includes(q) ||
      (inv.customerPhone || '').includes(q);
  }).slice(0, 25);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <ArrowLeftRight color="var(--danger-color)" size={28} /> Returns & Credit Notes
          </h1>
          <p style={{ margin: 0, marginTop: '0.5rem' }}>Manage supplier expiry returns and customer sales returns.</p>
        </div>
        <button className="btn btn-secondary" onClick={() => window.print()}>Print Return List</button>
      </div>

      <div className="no-print" style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
        <button className={`btn ${activeTab === 'company' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setActiveTab('company')}>
          Company Returns ({returnMeds.length})
        </button>
        <button className={`btn ${activeTab === 'customer' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setActiveTab('customer')}>
          <RotateCcw size={16} /> Customer Sales Return
        </button>
      </div>

      {activeTab === 'company' ? (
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
                      <button className="btn btn-primary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }} onClick={() => handleReturnToCompany(med)}>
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
      ) : (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          {!selectedInvoice ? (
            <>
              <input
                type="text"
                className="input-field"
                placeholder="Search invoice by INV number, customer name, or phone..."
                value={invSearch}
                onChange={e => setInvSearch(e.target.value)}
                style={{ width: '100%', maxWidth: '400px', marginBottom: '1rem' }}
              />
              <div className="data-table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Invoice No</th>
                      <th>Date</th>
                      <th>Customer</th>
                      <th>Total (₹)</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvoices.map(inv => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: '600' }}>{inv.invoiceNumber || `INV-${String(inv.id).padStart(5, '0')}`}</td>
                        <td>{new Date(inv.date).toLocaleDateString()}</td>
                        <td>{inv.customerName || 'Walk-in'}</td>
                        <td>₹{(inv.total || 0).toFixed(2)}</td>
                        <td>
                          <button className="btn btn-primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }} onClick={() => handleSelectInvoice(inv)}>
                            Select Items
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredInvoices.length === 0 && (
                      <tr><td colSpan="5" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>No matching invoices found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ margin: 0 }}>Return Items from {selectedInvoice.invoiceNumber || selectedInvoice.id} ({selectedInvoice.customerName || 'Walk-in'})</h3>
                <button className="btn btn-secondary" onClick={() => setSelectedInvoice(null)}>Back to Invoices</button>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Sold Qty</th>
                    <th>Unit Price (₹)</th>
                    <th>Return Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {(selectedInvoice.items || []).map((it, idx) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: '600' }}>{it.name}</td>
                      <td>{it.quantity}</td>
                      <td>₹{((it.price || 0) * (1 - (it.discountPercent ?? it.discount ?? 0) / 100)).toFixed(2)}</td>
                      <td>
                        <input
                          type="number"
                          min="0"
                          max={it.quantity}
                          className="input-field"
                          style={{ width: '90px', padding: '0.3rem' }}
                          value={returnQtys[idx] ?? 0}
                          onChange={e => setReturnQtys({ ...returnQtys, [idx]: Math.min(it.quantity, Math.max(0, parseInt(e.target.value, 10) || 0)) })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.2rem' }}>
                <button className="btn btn-primary" onClick={handleCustomerReturn}>
                  <RotateCcw size={16} /> Process Customer Return & Restore Stock
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Returns;
