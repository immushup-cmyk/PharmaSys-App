import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { databaseService } from '../lib/databaseService';
import { ShoppingCart, Plus, Minus, Trash2, Search, CheckCircle2, Send, X, Save } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import html2pdf from 'html2pdf.js';

const Billing = () => {
  const [searchResults, setSearchResults] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [profile, setProfile] = useState({});
  const [invoiceCounter, setInvoiceCounter] = useState(1);
  const { currentUser } = useAuth();
  
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);

  const [globalMeds, setGlobalMeds] = useState([]);
  
  // New Customer Modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({ name: '', phone: '', email: '', address: '' });

  useEffect(() => {
    const fetchData = async () => {
      if (!currentUser) return;
      const allCust = await databaseService.getCustomers(currentUser.uid);
      const allInvoices = await databaseService.getInvoices(currentUser.uid);
      const allMeds = await databaseService.getMedicines(currentUser.uid);
      const allGlobals = await databaseService.getGlobalMedicines();
      const profileData = await databaseService.getProfile(currentUser.uid);

      setCustomers(allCust);
      setMedicines(allMeds);
      setGlobalMeds(allGlobals);
      setProfile(profileData);
      setInvoiceCounter(allInvoices.length + 1);
    };
    fetchData();
  }, [currentUser]);

  useEffect(() => {
    if (search.trim() === '') {
      setSearchResults([]);
      return;
    }
    const query = search.toLowerCase();
    
    const localNames = new Set(medicines.map(m => m.name.toLowerCase()));
    const uniqueGlobalMeds = globalMeds
      .filter(g => !localNames.has(g.name.toLowerCase()))
      .map(g => ({ ...g, isGlobalTemp: true, stock: 0 }));

    const combined = [...medicines, ...uniqueGlobalMeds];

    const results = combined.filter(m => 
      (m.name || '').toLowerCase().includes(query) || 
      (m.company || '').toLowerCase().includes(query)
    ).slice(0, 10);
    setSearchResults(results);
  }, [search, medicines, globalMeds]);

  const addToCart = (med) => {
    const existing = cart.find(item => item.id === med.id);
    if (existing) {
      if (existing.quantity >= med.stock) {
        alert('Not enough stock! Current stock: ' + med.stock);
        return;
      }
      setCart(cart.map(item => item.id === med.id ? { ...item, quantity: item.quantity + 1 } : item));
    } else {
      if (med.stock < 1) {
        alert('Item is Out of Stock! Please update inventory first.');
        return;
      }
      setCart([...cart, { ...med, quantity: 1 }]);
    }
    setSearch('');
  };

  const updateQuantity = (id, delta) => {
    setCart(cart.map(item => {
      if (item.id === id) {
        const newQ = item.quantity + delta;
        if (newQ > item.stock) {
          alert('Cannot add more! Only ' + item.stock + ' units available in stock.');
          return item;
        }
        return newQ > 0 ? { ...item, quantity: newQ } : item;
      }
      return item;
    }));
  };

  const removeFromCart = (id) => setCart(cart.filter(item => item.id !== id));

  // Calculations
  const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const discountAmount = subtotal * (discountPercent / 100);
  const totalAfterDiscount = subtotal - discountAmount;
  
  // Calculate Tax (Tax is applied to the discounted price proportionally)
  const taxAmount = cart.reduce((acc, item) => {
    const itemTotal = item.price * item.quantity;
    const itemDiscount = itemTotal * (discountPercent / 100);
    const itemTaxableValue = itemTotal - itemDiscount;
    const itemTax = itemTaxableValue * ((item.taxRate || 0) / 100);
    return acc + itemTax;
  }, 0);

  const grandTotal = totalAfterDiscount + taxAmount;
  const currentCustomer = customers.find(c => c.id === selectedCustomerId);

  const processCheckoutDB = async () => {
    if (!currentUser) return;
    
    // Update stock in Firestore and RAM
    const updatedMeds = [...medicines];
    for (const item of cart) {
      await databaseService.updateMedicine(currentUser.uid, item.id, { stock: item.stock - item.quantity });
      const medIdx = updatedMeds.findIndex(m => m.id === item.id);
      if (medIdx > -1) updatedMeds[medIdx].stock -= item.quantity;
    }
    setMedicines(updatedMeds);

    await databaseService.addInvoice(currentUser.uid, {
      date: new Date().toISOString(),
      subtotal,
      discountPercent,
      discountAmount,
      taxAmount,
      total: grandTotal,
      customerId: currentCustomer ? currentCustomer.id : null,
      customerName: currentCustomer ? currentCustomer.name : 'Walk-in Customer',
      items: cart
    });

    if (currentCustomer) {
      const updatedTotal = (currentCustomer.totalPurchases || 0) + grandTotal;
      await databaseService.updateCustomer(currentUser.uid, currentCustomer.id, {
        totalPurchases: updatedTotal
      });
      // Update local customer list safely
      setCustomers(customers.map(c => c.id === currentCustomer.id ? { ...c, totalPurchases: updatedTotal } : c));
    }
  };

  const resetCart = () => {
    setCart([]);
    setSelectedCustomerId('');
    setDiscountPercent(0);
    setInvoiceCounter(invoiceCounter + 1);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    await processCheckoutDB();
    
    setTimeout(() => { window.print(); }, 100);
    resetCart();
  };

  const handleWhatsAppShare = async () => {
    if (cart.length === 0) return;
    
    const invoiceElement = document.getElementById('invoice-print-area');
    if (!invoiceElement) return;

    await processCheckoutDB();
    
    const fileName = `Invoice_INV-${invoiceCounter.toString().padStart(5, '0')}.pdf`;
    
    // PDF Generation Options
    const opt = {
      margin: 0.5,
      filename: fileName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
    };

    if (Capacitor.isNativePlatform()) {
      try {
        // Show loading indicator
        const btn = document.getElementById('whatsapp-btn');
        const oldText = btn.innerHTML;
        btn.innerHTML = 'Generating PDF...';
        btn.disabled = true;

        // Generate PDF as Base64 for Native FileSystem
        const pdfBase64 = await html2pdf().set(opt).from(invoiceElement).outputPdf('datauristring');
        
        // Remove the "data:application/pdf;base64," prefix
        const base64Data = pdfBase64.split(',')[1];

        // Save to cache directory
        const savedFile = await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Cache
        });

        // Open Native Share Sheet
        await Share.share({
          title: `Invoice ${fileName}`,
          text: `Please find the attached invoice from ${profile.storeName || 'our Pharmacy'}.`,
          url: savedFile.uri,
          dialogTitle: 'Share Invoice PDF via WhatsApp'
        });

        btn.innerHTML = oldText;
        btn.disabled = false;
      } catch (error) {
        console.error("Error sharing PDF on Android", error);
        alert('Failed to generate or share PDF.');
      }
    } else {
      // Desktop / Web View
      // Generate and Download PDF
      await html2pdf().set(opt).from(invoiceElement).save();
      
      // Open WhatsApp Web with text instructions
      const waMsg = `Hello! Your invoice (PDF) has been generated. Please find the attached document.`;
      let waUrl = `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
      
      if (currentCustomer && currentCustomer.phone) {
        let phone = currentCustomer.phone.replace(/[^0-9]/g, '');
        if (phone.length === 10) phone = '91' + phone; 
        waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(waMsg)}`;
      }
      
      setTimeout(() => {
        alert('PDF has been downloaded to your computer! WhatsApp Web will now open. Please manually drag & drop the downloaded PDF into the chat window to send it.');
        window.open(waUrl, '_blank');
      }, 500);
    }
    
    resetCart();
  };

  const handleAddCustomer = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const newId = await databaseService.addCustomer(currentUser.uid, {
      ...newCustomerForm,
      totalPurchases: 0
    });
    const allCust = await databaseService.getCustomers(currentUser.uid);
    setCustomers(allCust);
    setSelectedCustomerId(newId);
    setIsCustomerModalOpen(false);
    setNewCustomerForm({ name: '', phone: '', email: '', address: '' });
  };

  return (
    <div style={{ display: 'flex', gap: '2rem', height: '100%', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} className="no-print">
        <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
          <ShoppingCart color="var(--primary-color)" size={28} /> Advanced POS Billing
        </h1>
      </div>

      <div className="billing-layout" style={{ display: 'flex', gap: '2rem', flex: 1 }}>
        {/* Left Panel: Search & POS */}
        <div style={{ flex: 1.2, display: 'flex', flexDirection: 'column', gap: '1rem' }} className="no-print">
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <div style={{ position: 'relative' }}>
              <Search size={20} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-secondary)' }} />
              <input 
                type="text" 
                className="input-field" 
                placeholder="Search medicines by name..." 
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: '2.5rem', width: '100%', fontSize: '1.1rem' }}
                autoFocus
              />
            </div>
            
            {searchResults.length > 0 && (
              <div style={{ marginTop: '1rem', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius)', overflow: 'hidden' }}>
                {searchResults.map(med => (
                  <div key={med.id} onClick={() => addToCart(med)} style={{
                    padding: '1rem', borderBottom: '1px solid var(--border-color)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', background: 'var(--surface-color)'
                  }}>
                    <div>
                      <strong style={{ display: 'block', fontSize: '1.1rem' }}>
                        {med.name} {med.isGlobalTemp && <span className="badge badge-warning" style={{ fontSize: '0.7rem', marginLeft: '0.5rem' }}>Global</span>}
                      </strong>
                      <small style={{ color: 'var(--text-secondary)' }}>
                        {med.company} • Stock: {med.stock} {med.expiryDate && `• Exp: ${new Date(med.expiryDate).toLocaleDateString()}`}
                      </small>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <strong style={{ color: 'var(--primary-color)' }}>₹{med.price?.toFixed(2)}</strong>
                      <small style={{ display: 'block', color: 'var(--text-secondary)' }}>GST: {med.taxRate || 0}%</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', gap: '1rem', flexDirection: 'column' }}>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="input-label">Select Customer</label>
                <button type="button" className="btn" style={{ padding: 0, backgroundColor: 'transparent', color: 'var(--primary-color)', fontSize: '0.85rem' }} onClick={() => setIsCustomerModalOpen(true)}>
                  + Add New
                </button>
              </div>
              <select className="input-field" value={selectedCustomerId} onChange={e => {
                  if (e.target.value === 'add_new') setIsCustomerModalOpen(true);
                  else setSelectedCustomerId(e.target.value);
                }}>
                <option value="">Walk-in Customer</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                ))}
                <option disabled>──────────</option>
                <option value="add_new">+ Add New Customer</option>
              </select>
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Discount (%)</label>
              <input type="number" min="0" max="100" className="input-field" value={discountPercent} onChange={e => setDiscountPercent(e.target.value)} />
            </div>
            
            {/* Quick Cart Edit inside Panel */}
            <div style={{ marginTop: '1rem', flex: 1, overflowY: 'auto', maxHeight: '200px' }}>
              {cart.map(item => (
                <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', padding: '0.5rem 0' }}>
                  <div style={{ fontWeight: '500' }}>{item.name}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button className="btn" style={{ padding: '0.2rem' }} onClick={() => updateQuantity(item.id, -1)}><Minus size={14}/></button>
                    <span style={{ fontWeight: 'bold' }}>{item.quantity}</span>
                    <button className="btn" style={{ padding: '0.2rem' }} onClick={() => updateQuantity(item.id, 1)}><Plus size={14}/></button>
                    <button className="btn" style={{ color: 'var(--danger-color)', padding: '0.2rem' }} onClick={() => removeFromCart(item.id)}><Trash2 size={14} /></button>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <button 
                className="btn btn-primary" 
                style={{ flex: 1, padding: '1rem', fontSize: '1rem' }}
                disabled={cart.length === 0}
                onClick={handleCheckout}
                title="Saves invoice and opens Print dialog"
              >
                <CheckCircle2 size={18} style={{ marginRight: '0.5rem' }} /> Print
              </button>
              <button 
                id="whatsapp-btn"
                className="btn" 
                style={{ flex: 1, padding: '1rem', fontSize: '1rem', backgroundColor: '#25D366', color: 'white' }}
                disabled={cart.length === 0}
                onClick={handleWhatsAppShare}
                title="Generates PDF and opens Share Menu / WhatsApp"
              >
                <Send size={18} style={{ marginRight: '0.5rem' }} /> WhatsApp
              </button>
            </div>
          </div>
        </div>

        {/* Right Panel: Professional GST Invoice Print Area */}
        <div style={{ flex: 1.8, display: 'flex', flexDirection: 'column', overflowX: 'auto' }} className="glass-panel print-area invoice-box">
          <div id="invoice-print-area" style={{ padding: '1.5rem', background: '#fff', color: '#000', fontFamily: '"Courier New", Courier, monospace', border: '1px solid #ccc', minWidth: '100%', fontSize: '0.85rem' }}>
            
            {/* INVOICE HEADER */}
            <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '0.8rem', marginBottom: '0.8rem' }}>
              <h2 style={{ margin: 0, textTransform: 'uppercase', fontSize: '1.4rem', letterSpacing: '1px' }}>{profile.storeName || 'YOUR PHARMACY NAME'}</h2>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>{profile.address || 'Please set your address in Settings'}</p>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>Phone: {profile.phone || 'Not Set'} | Email: {profile.email || 'Not Set'}</p>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem', fontWeight: 'bold' }}>
                GSTIN: {profile.gstin || 'Not Set'} | D.L. No.: {profile.dlNumber || 'Not Set'}
              </p>
            </div>

            {/* INVOICE META */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid #000', paddingBottom: '0.8rem' }}>
              <div>
                <strong style={{ display: 'block', marginBottom: '0.2rem' }}>Billed To:</strong>
                <div>{currentCustomer ? currentCustomer.name : 'Walk-in Customer'}</div>
                {currentCustomer && currentCustomer.phone && <div>Ph: {currentCustomer.phone}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong style={{ display: 'block', marginBottom: '0.2rem', fontSize: '1rem' }}>TAX INVOICE</strong>
                <div>Invoice No: <strong>INV-{invoiceCounter.toString().padStart(5, '0')}</strong></div>
                <div>Date: {new Date().toLocaleDateString()}</div>
                <div>Time: {new Date().toLocaleTimeString()}</div>
              </div>
            </div>

            {/* ITEMS TABLE */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #000', borderTop: '2px solid #000' }}>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderRight: '1px solid #ccc' }}>S.N</th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderRight: '1px solid #ccc' }}>Product Description</th>
                  <th style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>Qty</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right', borderRight: '1px solid #ccc' }}>Rate</th>
                  <th style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>GST</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr><td colSpan="6" style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>-- No Items --</td></tr>
                ) : (
                  cart.map((item, idx) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ padding: '0.5rem', borderRight: '1px solid #ccc' }}>{idx + 1}</td>
                      <td style={{ padding: '0.5rem', borderRight: '1px solid #ccc' }}>
                        <strong>{item.name}</strong><br/>
                        <small>{item.company}</small>
                      </td>
                      <td style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>{item.quantity}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', borderRight: '1px solid #ccc' }}>{item.price.toFixed(2)}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>{item.taxRate || 0}%</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 'bold' }}>{(item.price * item.quantity).toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {/* SUMMARY & TOTALS */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '2px solid #000', paddingTop: '0.8rem', marginTop: 'auto' }}>
              <table style={{ width: '250px' }}>
                <tbody>
                  <tr>
                    <td style={{ padding: '0.3rem 0' }}>Sub Total:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>₹{subtotal.toFixed(2)}</td>
                  </tr>
                  {discountPercent > 0 && (
                    <tr>
                      <td style={{ padding: '0.3rem 0' }}>Discount ({discountPercent}%):</td>
                      <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>- ₹{discountAmount.toFixed(2)}</td>
                    </tr>
                  )}
                  <tr>
                    <td style={{ padding: '0.3rem 0' }}>GST Tax:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>+ ₹{taxAmount.toFixed(2)}</td>
                  </tr>
                  <tr style={{ borderTop: '2px solid #000', fontSize: '1.1rem', fontWeight: 'bold' }}>
                    <td style={{ padding: '0.5rem 0' }}>Grand Total:</td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right' }}>₹{grandTotal.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* FOOTER & TERMS */}
            <div style={{ marginTop: '1.5rem', borderTop: '1px dashed #ccc', paddingTop: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '0.75rem' }}>
              <div>
                <strong>Terms & Conditions:</strong>
                <ol style={{ margin: '0.5rem 0', paddingLeft: '1.2rem' }}>
                  {(profile.invoiceTerms !== undefined ? profile.invoiceTerms : '1. Goods once sold will not be taken back or exchanged.\n2. All disputes subject to local jurisdiction.\n3. Please consult your physician before use.')
                    .split('\n')
                    .filter(term => term.trim() !== '')
                    .map((term, index) => {
                      const cleanTerm = term.replace(/^\d+[\.\)]\s*/, '');
                      return <li key={index}>{cleanTerm}</li>;
                  })}
                </ol>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ height: '50px' }}></div>
                <div style={{ borderTop: '1px solid #000', paddingTop: '0.5rem' }}>Authorized Signatory</div>
              </div>
            </div>
            <div style={{ textAlign: 'center', marginTop: '0.8rem', fontWeight: 'bold', fontSize: '0.8rem' }}>
              *** WISH YOU A SPEEDY RECOVERY ***
            </div>

          </div>
        </div>
      </div>

      {/* Add New Customer Modal */}
      {isCustomerModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000,
          display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
        }}>
          <div className="glass-panel" style={{ width: '400px', padding: '2rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: 0 }}>Quick Add Customer</h3>
              <button className="btn" style={{ padding: '0.2rem', backgroundColor: 'transparent', border: 'none' }} onClick={() => setIsCustomerModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleAddCustomer} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Customer Name</label>
                <input required type="text" className="input-field" value={newCustomerForm.name} onChange={e => setNewCustomerForm({...newCustomerForm, name: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Phone Number</label>
                <input type="text" className="input-field" value={newCustomerForm.phone} onChange={e => setNewCustomerForm({...newCustomerForm, phone: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Email (Optional)</label>
                <input type="email" className="input-field" value={newCustomerForm.email} onChange={e => setNewCustomerForm({...newCustomerForm, email: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Address (Optional)</label>
                <input type="text" className="input-field" value={newCustomerForm.address} onChange={e => setNewCustomerForm({...newCustomerForm, address: e.target.value})} />
              </div>
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsCustomerModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}><Save size={18} /> Save & Select</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Billing;
