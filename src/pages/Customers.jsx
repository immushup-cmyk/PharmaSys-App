import { useState, useEffect, useCallback } from 'react';
import { Users, Plus, Edit2, Trash2, X, Save, MessageCircle, FileText } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import html2pdf from 'html2pdf.js';

const Customers = () => {
  const { currentUser, checkAdminAccess } = useAuth();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [customerHistory, setCustomerHistory] = useState([]);
  const [selectedCustomerForHistory, setSelectedCustomerForHistory] = useState(null);
  const [profile, setProfile] = useState({});
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [settleModal, setSettleModal] = useState(null); // { cust, amount }
  
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    gstNo: '',
    dlNumber: '',
    balance: 0
  });

  const loadCustomers = useCallback(async () => {
    if (!currentUser) return;
    const [all, prof] = await Promise.all([
      databaseService.getCustomers(currentUser.uid),
      databaseService.getProfile(currentUser.uid)
    ]);
    setCustomers(all);
    if (prof) setProfile(prof);
  }, [currentUser]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const now = new Date();
  const twentyFiveDaysAgo = new Date();
  twentyFiveDaysAgo.setDate(now.getDate() - 25);

  const filtered = customers.filter(c => {
    const matchesSearch = (c.name || '').toLowerCase().includes(search.toLowerCase()) || (c.phone || '').includes(search);
    if (!matchesSearch) return false;
    
    if (filterType === 'Refill') {
      if (!c.lastPurchaseDate) return false;
      const lastPurchase = new Date(c.lastPurchaseDate);
      return lastPurchase <= twentyFiveDaysAgo;
    }
    return true;
  });

  const openModal = (cust = null) => {
    if (cust) {
      setEditingId(cust.id);
      setFormData({ name: cust.name, phone: cust.phone, address: cust.address || '', gstNo: cust.gstNo || '', dlNumber: cust.dlNumber || '', balance: cust.balance });
    } else {
      setEditingId(null);
      setFormData({ name: '', phone: '', address: '', gstNo: '', dlNumber: '', balance: 0 });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    
    if (editingId) {
      await databaseService.updateCustomer(currentUser.uid, editingId, {
        name: formData.name,
        phone: formData.phone,
        address: formData.address,
        gstNo: formData.gstNo,
        dlNumber: formData.dlNumber,
        balance: parseFloat(formData.balance) || 0
      });
    } else {
      await databaseService.addCustomer(currentUser.uid, {
        name: formData.name,
        phone: formData.phone,
        address: formData.address,
        gstNo: formData.gstNo,
        dlNumber: formData.dlNumber,
        balance: parseFloat(formData.balance) || 0,
        loyaltyPoints: 0,
        totalPurchases: 0,
        lastPurchaseDate: new Date().toISOString()
      });
    }
    setIsModalOpen(false);
    loadCustomers();
  };

  const handleDelete = async (id) => {
    if (!currentUser) return;
    if (!checkAdminAccess()) return;
    if(window.confirm('Are you sure you want to delete this customer?')) {
      await databaseService.deleteCustomer(currentUser.uid, id);
      loadCustomers();
    }
  };

  const handleSettleBalance = async (e) => {
    e.preventDefault();
    if (!currentUser || !settleModal) return;
    const paid = parseFloat(settleModal.amount) || 0;
    if (paid <= 0) return;
    const newBalance = Math.max(0, Number(((settleModal.cust.balance || 0) - paid).toFixed(2)));
    await databaseService.updateCustomer(currentUser.uid, settleModal.cust.id, { balance: newBalance });
    setSettleModal(null);
    loadCustomers();
  };

  const generateStatementHtml = (cust, history, storeProfile) => {
    const totalBilled = history.reduce((sum, inv) => sum + (inv.total || 0), 0);
    const totalPaid = history.reduce((sum, inv) => sum + (inv.amountPaid !== undefined ? inv.amountPaid : inv.total || 0), 0);
    const rows = history.map(inv => {
      const invNo = inv.invoiceNumber || `INV-${String(inv.id).padStart(5, '0')}`;
      const dt = new Date(inv.date).toLocaleDateString();
      const tot = (inv.total || 0).toFixed(2);
      const paid = (inv.amountPaid !== undefined ? inv.amountPaid : inv.total || 0).toFixed(2);
      const due = (inv.dueAmount || 0).toFixed(2);
      return `<tr>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${invNo}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">${dt}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: right;">₹${tot}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #16a34a;">₹${paid}</td>
        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: right; color: #dc2626; font-weight: bold;">₹${due}</td>
      </tr>`;
    }).join('');

    return `
      <div style="font-family: Arial, sans-serif; padding: 24px; color: #1e293b; max-width: 800px; margin: 0 auto; background: #ffffff;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0284c7; padding-bottom: 16px; margin-bottom: 20px;">
          <div>
            <h1 style="margin: 0; font-size: 22px; color: #0f172a;">${storeProfile.storeName || 'Medical Store'}</h1>
            <p style="margin: 4px 0; font-size: 12px; color: #64748b;">${storeProfile.address || ''}</p>
            <p style="margin: 2px 0; font-size: 12px; color: #64748b;">Phone: ${storeProfile.phone || ''} | DL: ${storeProfile.dlNumber || 'N/A'}</p>
            ${storeProfile.gstNumber ? `<p style="margin: 2px 0; font-size: 12px; color: #64748b;">GSTIN: ${storeProfile.gstNumber}</p>` : ''}
          </div>
          <div style="text-align: right;">
            <div style="background: #e0f2fe; color: #0284c7; font-weight: bold; padding: 6px 12px; border-radius: 4px; font-size: 14px; display: inline-block;">
              ACCOUNT STATEMENT
            </div>
            <p style="margin: 6px 0 0 0; font-size: 12px; color: #64748b;">Date: ${new Date().toLocaleDateString()}</p>
          </div>
        </div>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; margin-bottom: 20px;">
          <h3 style="margin: 0 0 8px 0; font-size: 14px; color: #334155;">Customer Details</h3>
          <p style="margin: 2px 0; font-size: 13px;"><strong>Name:</strong> ${cust.name}</p>
          <p style="margin: 2px 0; font-size: 13px;"><strong>Phone:</strong> ${cust.phone || 'N/A'}</p>
          ${cust.address ? `<p style="margin: 2px 0; font-size: 13px;"><strong>Address:</strong> ${cust.address}</p>` : ''}
          ${cust.gstNo ? `<p style="margin: 2px 0; font-size: 13px;"><strong>GST No:</strong> ${cust.gstNo}</p>` : ''}
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px;">
          <thead>
            <tr style="background: #f1f5f9; text-align: left;">
              <th style="padding: 8px; border-bottom: 2px solid #cbd5e1;">Invoice No</th>
              <th style="padding: 8px; border-bottom: 2px solid #cbd5e1;">Date</th>
              <th style="padding: 8px; border-bottom: 2px solid #cbd5e1; text-align: right;">Total Amount</th>
              <th style="padding: 8px; border-bottom: 2px solid #cbd5e1; text-align: right;">Paid</th>
              <th style="padding: 8px; border-bottom: 2px solid #cbd5e1; text-align: right;">Due</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="5" style="text-align: center; padding: 16px; color: #94a3b8;">No purchase transactions found.</td></tr>'}
          </tbody>
        </table>

        <div style="display: flex; justify-content: flex-end; margin-top: 10px;">
          <div style="width: 260px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; font-size: 13px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span>Total Billed:</span>
              <strong>₹${totalBilled.toFixed(2)}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #16a34a;">
              <span>Total Paid:</span>
              <strong>₹${totalPaid.toFixed(2)}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; padding-top: 6px; border-top: 2px solid #cbd5e1; color: #dc2626; font-size: 15px;">
              <span>Total Pending:</span>
              <strong>₹${(cust.balance || 0).toFixed(2)}</strong>
            </div>
          </div>
        </div>

        <div style="margin-top: 30px; padding-top: 12px; border-top: 1px solid #e2e8f0; text-align: center; font-size: 11px; color: #94a3b8;">
          Thank you for choosing ${storeProfile.storeName || 'our pharmacy'}! Please clear your pending balance at your earliest convenience.
        </div>
      </div>
    `;
  };

  const sendReminder = async (cust) => {
    if (!cust.phone) {
      alert("No phone number available for this customer.");
      return;
    }
    
    setIsGeneratingPdf(true);
    let customerInvoices = [];
    let recordsText = '';
    
    try {
      const allInvoices = await databaseService.getInvoices(currentUser.uid);
      customerInvoices = allInvoices.filter(inv => 
        (inv.customerId && inv.customerId === cust.id) ||
        (inv.customerPhone && inv.customerPhone.includes(cust.phone)) ||
        (inv.customerName && cust.name && inv.customerName.toLowerCase() === cust.name.toLowerCase())
      ).sort((a, b) => new Date(b.date) - new Date(a.date));
      
      if (customerInvoices.length > 0) {
        recordsText = '\n\n*Recent Transactions:*\n';
        const recent = customerInvoices.slice(0, 5);
        recent.forEach(inv => {
          const date = new Date(inv.date).toLocaleDateString();
          recordsText += `• ${date} - ${inv.invoiceNumber || ('INV-' + String(inv.id).padStart(5, '0'))} : ₹${(inv.total || 0).toFixed(2)} (Due: ₹${(inv.dueAmount || 0).toFixed(2)})\n`;
        });
        if (customerInvoices.length > 5) {
          recordsText += `...and ${customerInvoices.length - 5} more transactions in attached PDF statement.\n`;
        }
      }
    } catch (err) {
      console.error("Failed to load records for reminder", err);
    }

    const cleanCustName = cust.name.replace(/[^a-zA-Z0-9]/g, '_');
    const fileName = `Statement_${cleanCustName}.pdf`;
    const cleanPhone = cust.phone.replace(/[^0-9]/g, '');
    const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const storeTitle = profile.storeName || 'Medical Store';
    
    const message = `Hello *${cust.name}*,\nThis is a payment reminder from *${storeTitle}*.\nYour total outstanding balance is: *₹${(cust.balance || 0).toFixed(2)}*.${recordsText}\nPlease find your complete statement PDF attached. Kindly make the payment soon.\nThank you!`;
    const whatsappUrl = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(message)}`;

    // Create a temporary DOM element for PDF generation
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = generateStatementHtml(cust, customerInvoices, profile);
    tempDiv.style.position = 'absolute';
    tempDiv.style.left = '-9999px';
    document.body.appendChild(tempDiv);

    const pdfOpt = {
      margin: 0.3,
      filename: fileName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
    };

    try {
      if (Capacitor.isNativePlatform()) {
        const pdfBase64 = await html2pdf().set(pdfOpt).from(tempDiv).outputPdf('datauristring');
        const base64Data = pdfBase64.split(',')[1];
        const savedFile = await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Cache
        });

        await Share.share({
          title: `Account Statement - ${cust.name}`,
          text: message,
          url: savedFile.uri,
          dialogTitle: 'Send Statement & Reminder via WhatsApp'
        });
      } else {
        await html2pdf().set(pdfOpt).from(tempDiv).save();
        window.open(whatsappUrl, '_blank');
      }
    } catch (error) {
      console.error("Failed to generate or share statement", error);
      window.open(whatsappUrl, '_blank');
    } finally {
      document.body.removeChild(tempDiv);
      setIsGeneratingPdf(false);
    }
  };

  const openHistory = async (cust) => {
    setSelectedCustomerForHistory(cust);
    if (!currentUser) return;
    try {
      const allInvoices = await databaseService.getInvoices(currentUser.uid);
      const history = allInvoices.filter(inv => 
        (inv.customerId && inv.customerId === cust.id) ||
        (inv.customerPhone && inv.customerPhone.includes(cust.phone)) ||
        (inv.customerName && cust.name && inv.customerName.toLowerCase() === cust.name.toLowerCase())
      ).sort((a, b) => new Date(b.date) - new Date(a.date));
      setCustomerHistory(history);
      setHistoryModalOpen(true);
    } catch (err) {
      console.error("Failed to fetch customer history", err);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <Users color="var(--primary-color)" size={28} /> CRM & Khata Book
          </h1>
          <p style={{ margin: 0, marginTop: '0.5rem' }}>Manage your regular customers and their outstanding balances.</p>
        </div>
        <button className="btn btn-primary" onClick={() => openModal()}><Plus size={18} /> Add Customer</button>
      </div>

      <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
        <button 
          className={`btn ${filterType === 'All' ? 'btn-primary' : 'btn-secondary'}`} 
          onClick={() => setFilterType('All')}
        >
          All Customers ({customers.length})
        </button>
        <button 
          className={`btn ${filterType === 'Refill' ? 'btn-primary' : 'btn-secondary'}`} 
          onClick={() => setFilterType('Refill')}
          style={{ backgroundColor: filterType === 'Refill' ? 'var(--warning-color)' : '', borderColor: filterType === 'Refill' ? 'var(--warning-color)' : '', color: filterType === 'Refill' ? '#fff' : '' }}
        >
          Need Refill Reminders ({customers.filter(c => c.lastPurchaseDate && new Date(c.lastPurchaseDate) <= twentyFiveDaysAgo).length})
        </button>
      </div>

      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '2rem' }}>
        <input 
          type="text" 
          className="input-field" 
          placeholder="Search customer by name or phone..." 
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: '300px' }}
        />
      </div>

      <div className="data-table-container glass-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Customer Name</th>
              <th>Phone Number</th>
              <th>Address</th>
              <th>GST No</th>
              <th>DL No</th>
              <th>Total Purchases (₹)</th>
              <th>Pending Khata</th>
              <th>Loyalty Pts</th>
              <th>Last Purchase</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(cust => (
              <tr key={cust.id}>
                <td style={{ fontWeight: '600' }}>{cust.name}</td>
                <td>{cust.phone || 'N/A'}</td>
                <td>{cust.address || 'N/A'}</td>
                <td>{cust.gstNo || 'N/A'}</td>
                <td>{cust.dlNumber || 'N/A'}</td>
                <td>₹{(cust.totalPurchases || 0).toFixed(2)}</td>
                <td>
                  <span style={{ color: (cust.balance || 0) > 0 ? 'var(--danger-color)' : 'var(--success-color)', fontWeight: 'bold' }}>
                    ₹{(cust.balance || 0).toFixed(2)}
                  </span>
                </td>
                <td>
                  <span className="badge badge-success" style={{ backgroundColor: '#10b981', color: 'white', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>⭐ {Math.floor(cust.loyaltyPoints || 0)} Pts</span>
                </td>
                <td>
                  <span style={{ color: cust.lastPurchaseDate && new Date(cust.lastPurchaseDate) <= twentyFiveDaysAgo ? 'var(--warning-color)' : 'var(--text-secondary)' }}>
                    {cust.lastPurchaseDate ? new Date(cust.lastPurchaseDate).toLocaleDateString() : 'N/A'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {cust.balance > 0 && (
                      <>
                        <button className="btn" title="Receive Payment" style={{ padding: '0.3rem 0.6rem', backgroundColor: '#10b981', color: 'white', fontSize: '0.75rem', fontWeight: 'bold' }} onClick={() => setSettleModal({ cust, amount: Number((cust.balance || 0).toFixed(2)) })}>
                          Pay ₹
                        </button>
                        <button className="btn" title="Send WhatsApp Reminder with Statement PDF" style={{ padding: '0.4rem', color: '#10b981' }} disabled={isGeneratingPdf} onClick={() => sendReminder(cust)}>
                          <MessageCircle size={16} />
                        </button>
                      </>
                    )}
                    <button className="btn" title="View Payment History" style={{ padding: '0.4rem', color: '#8b5cf6' }} onClick={() => openHistory(cust)}>
                      <FileText size={16} />
                    </button>
                    <button className="btn" style={{ padding: '0.4rem', color: 'var(--primary-color)' }} onClick={() => openModal(cust)}>
                      <Edit2 size={16} />
                    </button>
                    <button className="btn" style={{ padding: '0.4rem', color: 'var(--danger-color)' }} onClick={() => handleDelete(cust.id)}>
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
              <h2 style={{ margin: 0 }}>{editingId ? 'Edit Customer' : 'Add Customer'}</h2>
              <button className="btn" style={{ padding: '0.2rem' }} onClick={() => setIsModalOpen(false)}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Name</label>
                <input required type="text" className="input-field" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Phone Number</label>
                <input type="text" className="input-field" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Address</label>
                <input type="text" className="input-field" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">GST No</label>
                <input type="text" className="input-field" value={formData.gstNo} onChange={e => setFormData({...formData, gstNo: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Drug License No (DL No)</label>
                <input type="text" className="input-field" value={formData.dlNumber} onChange={e => setFormData({...formData, dlNumber: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Initial Pending Balance (₹)</label>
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

      {/* History Modal */}
      {historyModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '90%', maxWidth: '600px', maxHeight: '80vh', padding: '2rem', background: 'var(--surface-solid)', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0 }}>Payment History - {selectedCustomerForHistory?.name}</h2>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <button 
                  className="btn btn-secondary" 
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }} 
                  disabled={isGeneratingPdf}
                  onClick={() => selectedCustomerForHistory && sendReminder(selectedCustomerForHistory)}
                  title="Send via WhatsApp with Statement PDF"
                >
                  <MessageCircle size={16} color="#10b981" /> Send WhatsApp PDF
                </button>
                <button className="btn" style={{ padding: '0.2rem' }} onClick={() => setHistoryModalOpen(false)}><X size={20} /></button>
              </div>
            </div>
            
            <div className="data-table-container" style={{ flex: 1, overflowY: 'auto' }}>
              {customerHistory.length > 0 ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Invoice ID</th>
                      <th>Date</th>
                      <th>Total Amount (₹)</th>
                      <th>Amount Paid (₹)</th>
                      <th>Due (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customerHistory.map(inv => (
                      <tr key={inv.id}>
                        <td>{inv.invoiceNumber || `INV-${String(inv.id).padStart(5, '0')}`}</td>
                        <td>{new Date(inv.date).toLocaleString()}</td>
                        <td>₹{(inv.total || 0).toFixed(2)}</td>
                        <td style={{ color: 'var(--success-color)' }}>₹{(inv.amountPaid !== undefined ? inv.amountPaid : inv.total || 0).toFixed(2)}</td>
                        <td style={{ color: (inv.dueAmount || 0) > 0 ? 'var(--danger-color)' : 'inherit' }}>
                          ₹{(inv.dueAmount || 0).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                  No payment history found for this customer.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settle Payment Modal */}
      {settleModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '360px', padding: '1.8rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Receive Payment</h3>
              <button className="btn" style={{ padding: '0.2rem' }} onClick={() => setSettleModal(null)}><X size={20} /></button>
            </div>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Customer: <strong>{settleModal.cust.name}</strong><br />
              Pending Balance: <strong style={{ color: 'var(--danger-color)' }}>₹{(settleModal.cust.balance || 0).toFixed(2)}</strong>
            </p>
            <form onSubmit={handleSettleBalance} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Amount Received (₹)</label>
                <input required type="number" step="0.01" min="0.01" max={Number((settleModal.cust.balance || 0).toFixed(2))} className="input-field" value={settleModal.amount} onChange={e => setSettleModal({ ...settleModal, amount: e.target.value })} />
              </div>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setSettleModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1, backgroundColor: '#10b981', borderColor: '#10b981' }}>Confirm</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Customers;
