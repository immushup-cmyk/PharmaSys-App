import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { databaseService } from '../lib/databaseService';
import { ShoppingCart, Plus, Minus, Trash2, Search, CheckCircle2, Send, X, Save, Clock, Edit2, Camera } from 'lucide-react';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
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
  const [doctorName, setDoctorName] = useState('');
  const [receiptFormat, setReceiptFormat] = useState('a4'); // 'a4' | 'thermal'
  const [expiryWarning, setExpiryWarning] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [loyaltyDiscount, setLoyaltyDiscount] = useState(0);
  const [amountPaid, setAmountPaid] = useState('');
  const [heldBills, setHeldBills] = useState([]);
  const [lastOrder, setLastOrder] = useState(null);
  const [globalMeds, setGlobalMeds] = useState([]);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [originalInvoice, setOriginalInvoice] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  
  // New Customer Modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({ name: '', phone: '', email: '', address: '', gstNo: '', dlNumber: '' });
  const [isRecentBillsModalOpen, setIsRecentBillsModalOpen] = useState(false);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchInputRef = useRef(null);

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
      const maxInvNum = Math.max(0, ...allInvoices.map(i => i.invoiceNumber || 0));
      setInvoiceCounter(maxInvNum + 1);
      setRecentInvoices(allInvoices.slice(0, 20));

      // Check for edit param
      const searchParams = new URLSearchParams(location.search);
      const editId = searchParams.get('edit');
      if (editId) {
        const invToEdit = allInvoices.find(inv => inv.id === editId);
        if (invToEdit) {
          setEditingInvoiceId(editId);
          setOriginalInvoice(invToEdit);
          setCart((invToEdit.items || []).map(item => ({
            ...item,
            discountPercent: Number(item.discountPercent) || 0,
            expiryDate: item.expiryDate || '',
            batchNo: item.batchNo || ''
          })));
          setSelectedCustomerId(invToEdit.customerId || '');
          setDoctorName(invToEdit.doctorName || '');
          // Approximate bill-level discount back to percentage
          if (invToEdit.subtotal > 0 && invToEdit.discountPercent !== undefined) {
            setDiscountPercent(invToEdit.discountPercent);
          } else if (invToEdit.subtotal > 0 && invToEdit.discountAmount > 0) {
            setDiscountPercent((invToEdit.discountAmount / invToEdit.subtotal) * 100);
          }
          setLoyaltyDiscount(invToEdit.loyaltyDiscount || 0);
          setAmountPaid(invToEdit.amountPaid !== undefined ? invToEdit.amountPaid : invToEdit.total);
        } else {
          alert('Invoice not found for editing.');
          navigate('/billing');
        }
      }
    };
    
    fetchData();
    
    const handleSync = () => fetchData();
    window.addEventListener('local-db-synced', handleSync);
    return () => window.removeEventListener('local-db-synced', handleSync);
  }, [currentUser, location.search, navigate]);

  useEffect(() => {
    if (search.trim() === '') {
      setSearchResults([]);
      return;
    }
    const query = search.toLowerCase();
    
    const localNames = new Set(medicines.map(m => (m.name || '').toLowerCase()));
    const uniqueGlobalMeds = globalMeds
      .filter(g => !localNames.has((g.name || '').toLowerCase()))
      .map(g => ({ ...g, isGlobalTemp: true, stock: 0 }));

    const combined = [...medicines, ...uniqueGlobalMeds];

    const results = combined.filter(m => 
      (m.name || '').toLowerCase().includes(query) || 
      (m.company || '').toLowerCase().includes(query) ||
      (m.composition && m.composition.toLowerCase().includes(query))
    );

    // Smart Substitutes: If top result is Out of Stock, find alternatives with same salt
    let finalResults = [];
    if (results.length > 0) {
      finalResults = results.slice(0, 10);
      const topMatch = results[0];
      if (topMatch.stock === 0 && topMatch.composition) {
        const substitutes = combined.filter(m => 
          m.id !== topMatch.id && 
          m.stock > 0 && 
          m.composition && 
          m.composition.toLowerCase() === topMatch.composition.toLowerCase()
        ).slice(0, 3).map(m => ({ ...m, isSubstitute: true, substituteFor: topMatch.name }));
        
        finalResults = [...finalResults, ...substitutes];
      }
    }
    
    setSearchResults(finalResults.slice(0, 10)); // Ensure max 10
    setSelectedIndex(0);
  }, [search, medicines, globalMeds]);

  const addToCart = (med) => {
    if (med.expiryDate) {
      const expDate = new Date(med.expiryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (expDate < today) {
        alert(`WARNING: This medicine is EXPIRED! (${med.name} expired on ${expDate.toLocaleDateString()}). Please check the inventory.`);
        return;
      }
      const thirtyDays = new Date(today);
      thirtyDays.setDate(today.getDate() + 30);
      if (expDate <= thirtyDays) {
        setExpiryWarning(`Near-Expiry Alert: ${med.name} expires on ${expDate.toLocaleDateString()}`);
      } else {
        setExpiryWarning('');
      }
    } else {
      setExpiryWarning('');
    }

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
      setCart([...cart, { 
        ...med, 
        quantity: 1, 
        discountPercent: 0,
        expiryDate: med.expiryDate || '',
        batchNo: med.batchNo || ''
      }]);
    }
    setSearch('');
  };

  const updateItemDiscount = (id, disc) => {
    const val = Math.max(0, Math.min(100, parseFloat(disc) || 0));
    setCart(cart.map(item => item.id === id ? { ...item, discountPercent: val } : item));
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

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // F2 to focus search
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } 
      // F4 to print
      else if (e.key === 'F4') {
        e.preventDefault();
        const printBtn = document.getElementById('print-checkout-btn');
        if(printBtn && !printBtn.disabled) printBtn.click();
      } 
      // F6 to WhatsApp
      else if (e.key === 'F6') {
        e.preventDefault();
        const waBtn = document.getElementById('whatsapp-btn');
        if(waBtn && !waBtn.disabled) waBtn.click();
      } 
      // Alt+C for Customer
      else if (e.key === 'c' && e.altKey) {
        e.preventDefault();
        setIsCustomerModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Calculations
  const currentCustomer = customers.find(c => c.id === selectedCustomerId);
  // Ensure loyalty discount only applies when a valid customer is selected and does not exceed available points
  const effectiveLoyaltyDiscount = currentCustomer ? Math.min(Number(loyaltyDiscount) || 0, Math.floor(currentCustomer.loyaltyPoints || 0)) : 0;
  
  const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

  // Sum of individual item-level discounts
  const itemDiscountsTotal = cart.reduce((acc, item) => {
    const itemTotal = item.price * item.quantity;
    return acc + (itemTotal * ((Number(item.discountPercent) || 0) / 100));
  }, 0);

  // Bill-level discount on the remaining subtotal after item discounts
  const billDiscountPercent = parseFloat(discountPercent) || 0;
  const billDiscountAmount = Math.max(0, subtotal - itemDiscountsTotal) * (billDiscountPercent / 100);
  const totalDiscountAmount = itemDiscountsTotal + billDiscountAmount;
  
  const totalAfterDiscount = Math.max(0, subtotal - totalDiscountAmount - effectiveLoyaltyDiscount);
  
  // Calculate Tax (Tax is applied to the discounted price proportionally)
  const taxAmount = cart.reduce((acc, item) => {
    const itemTotal = item.price * item.quantity;
    const itemDisc = itemTotal * ((Number(item.discountPercent) || 0) / 100);
    const itemAfterItemDisc = itemTotal - itemDisc;
    const billDiscPortion = itemAfterItemDisc * (billDiscountPercent / 100);
    const itemTaxableValue = Math.max(0, itemAfterItemDisc - billDiscPortion);
    const itemTax = itemTaxableValue * ((item.taxRate || 0) / 100);
    return acc + itemTax;
  }, 0);

  const grandTotal = totalAfterDiscount + taxAmount;
  const paid = amountPaid === '' ? grandTotal : parseFloat(amountPaid) || 0;
  const dueAmount = Math.max(0, grandTotal - paid);

  const processCheckoutDB = async () => {
    if (!currentUser) return;
    
    const { db: localDb } = await import('../db');

    // Fix #2 & #3: Wrap all writes in a single Dexie transaction for atomicity,
    // and use .modify() for atomic stock decrements to prevent race conditions.
    let custTotalAdjustment = grandTotal;
    let custPointsAdjustment = (grandTotal / 100) - effectiveLoyaltyDiscount;
    let custBalanceAdjustment = dueAmount;

    if (editingInvoiceId && originalInvoice) {
      custTotalAdjustment -= originalInvoice.total || 0;
      const oldEarned = (originalInvoice.total || 0) / 100;
      const oldUsed = originalInvoice.loyaltyDiscount || 0;
      custPointsAdjustment -= (oldEarned - oldUsed);
      custBalanceAdjustment -= (originalInvoice.dueAmount || 0);
    }

    // Fix #8: Compute next invoice number from persisted invoiceNumber field
    const allInvs = await databaseService.getInvoices(currentUser.uid);
    const nextInvoiceNum = Math.max(0, ...allInvs.map(i => i.invoiceNumber || 0)) + 1;
    const invoiceNumber = editingInvoiceId ? (originalInvoice.invoiceNumber || nextInvoiceNum) : nextInvoiceNum;

    let newInvoiceKey = null;
    if (!editingInvoiceId) {
      const { ref, push } = await import('firebase/database');
      const { db: firebaseDb } = await import('../lib/firebase');
      newInvoiceKey = push(ref(firebaseDb, `users/${currentUser.uid}/invoices`)).key;
    }

    const invoiceData = {
      date: editingInvoiceId ? originalInvoice.date : new Date().toISOString(),
      invoiceNumber,
      subtotal,
      discountPercent: billDiscountPercent,
      discountAmount: totalDiscountAmount,
      itemDiscountsTotal,
      billDiscountAmount,
      loyaltyDiscount: effectiveLoyaltyDiscount,
      taxAmount,
      total: grandTotal,
      amountPaid: paid,
      dueAmount: dueAmount,
      customerId: currentCustomer ? currentCustomer.id : null,
      customerName: currentCustomer ? currentCustomer.name : 'Walk-in Customer',
      doctorName: doctorName.trim() || '',
      items: cart.map(item => ({ 
        ...item, 
        buyPrice: item.buyPrice || 0,
        discountPercent: Number(item.discountPercent) || 0,
        expiryDate: item.expiryDate || '',
        batchNo: item.batchNo || ''
      }))
    };

    await localDb.transaction('rw', [localDb.medicines, localDb.invoices, localDb.customers], async () => {
      // Revert old stock if editing
      if (editingInvoiceId && originalInvoice) {
        for (const oldItem of (originalInvoice.items || [])) {
          await localDb.medicines.where('id').equals(oldItem.id).modify(m => { m.stock += oldItem.quantity; });
        }

        // Fix #12: Revert original customer's ledger when customer changes
        if (originalInvoice.customerId && originalInvoice.customerId !== (currentCustomer?.id || null)) {
          const origTotal = originalInvoice.total || 0;
          const origPoints = (origTotal / 100) - (originalInvoice.loyaltyDiscount || 0);
          const origDue = originalInvoice.dueAmount || 0;
          await localDb.customers.where('id').equals(originalInvoice.customerId).modify(c => {
            c.totalPurchases = (c.totalPurchases || 0) - origTotal;
            c.loyaltyPoints = (c.loyaltyPoints || 0) - origPoints;
            c.balance = (c.balance || 0) - origDue;
          });
          // Reset adjustments since we handled the original customer separately
          custTotalAdjustment = grandTotal;
          custPointsAdjustment = (grandTotal / 100) - loyaltyDiscount;
          custBalanceAdjustment = dueAmount;
        }
      }

      // Fix #3: Atomic stock decrement directly in DB
      for (const item of cart) {
        await localDb.medicines.where('id').equals(item.id).modify(m => { m.stock -= item.quantity; });
      }

      // Save invoice
      if (editingInvoiceId) {
        await localDb.invoices.update(editingInvoiceId, invoiceData);
      } else {
        await localDb.invoices.put({ id: newInvoiceKey, ...invoiceData });
      }

      // Update customer stats
      if (currentCustomer) {
        await localDb.customers.where('id').equals(currentCustomer.id).modify(c => {
          c.totalPurchases = (c.totalPurchases || 0) + custTotalAdjustment;
          c.loyaltyPoints = (c.loyaltyPoints || 0) + custPointsAdjustment;
          c.balance = (c.balance || 0) + custBalanceAdjustment;
          c.lastPurchaseDate = new Date().toISOString();
        });
      }
    });

    // Sync to Firebase (fire-and-forget)
    if (editingInvoiceId) {
      databaseService.updateInvoice(currentUser.uid, editingInvoiceId, invoiceData).catch(console.error);
    } else if (newInvoiceKey) {
      const { ref, set } = await import('firebase/database');
      const { db: firebaseDb } = await import('../lib/firebase');
      set(ref(firebaseDb, `users/${currentUser.uid}/invoices/${newInvoiceKey}`), invoiceData).catch(console.error);
    }
    if (currentCustomer) {
      const freshCust = await localDb.customers.get(currentCustomer.id);
      if (freshCust) {
        databaseService.updateCustomer(currentUser.uid, currentCustomer.id, {
          totalPurchases: freshCust.totalPurchases,
          loyaltyPoints: freshCust.loyaltyPoints,
          balance: freshCust.balance,
          lastPurchaseDate: freshCust.lastPurchaseDate
        }).catch(console.error);
      }
    }
    for (const item of cart) {
      const freshMed = await localDb.medicines.get(item.id);
      if (freshMed) {
        databaseService.updateMedicine(currentUser.uid, item.id, { stock: freshMed.stock }).catch(console.error);
      }
    }
    if (!editingInvoiceId && profile.area) {
      databaseService.recordAreaSales(profile.area, cart).catch(console.error);
    }

    // Refresh local state
    const refreshedMeds = await databaseService.getMedicines(currentUser.uid);
    setMedicines(refreshedMeds);
    if (currentCustomer) {
      const allCust = await databaseService.getCustomers(currentUser.uid);
      setCustomers(allCust);
    }
    setInvoiceCounter(invoiceNumber + 1);
  };

  const handleHoldBill = () => {
    if (cart.length === 0) return;
    const newHold = {
      id: Date.now(),
      cart,
      selectedCustomerId,
      discountPercent,
      loyaltyDiscount,
      amountPaid,
      time: new Date().toLocaleTimeString()
    };
    setHeldBills([...heldBills, newHold]);
    resetCart();
  };

  const resumeHeldBill = (heldBill) => {
    setCart(heldBill.cart);
    setSelectedCustomerId(heldBill.selectedCustomerId);
    setDiscountPercent(heldBill.discountPercent);
    setLoyaltyDiscount(heldBill.loyaltyDiscount);
    setAmountPaid(heldBill.amountPaid || '');
    setHeldBills(heldBills.filter(b => b.id !== heldBill.id));
  };

  const resetCart = () => {
    setCart([]);
    setSelectedCustomerId('');
    setDoctorName('');
    setExpiryWarning('');
    setDiscountPercent(0);
    setLoyaltyDiscount(0);
    setAmountPaid('');
    if (!editingInvoiceId) setInvoiceCounter(invoiceCounter + 1);
    setEditingInvoiceId(null);
    setOriginalInvoice(null);
  };

  const getPdfOptions = (fileName) => (
    receiptFormat === 'thermal' ? {
      margin: 2,
      filename: fileName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: [80, 220], orientation: 'portrait' }
    } : {
      margin: 0.5,
      filename: fileName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
    }
  );

  const triggerPrint = async (fileName) => {
    if (Capacitor.isNativePlatform()) {
      const invoiceElement = document.getElementById('invoice-print-area');
      if (!invoiceElement) return;
      try {
        const opt = getPdfOptions(fileName);
        const pdfBase64 = await html2pdf().set(opt).from(invoiceElement).outputPdf('datauristring');
        const base64Data = pdfBase64.split(',')[1];
        const savedFile = await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Cache
        });
        await Share.share({
          title: `Invoice ${fileName}`,
          text: `Please find the attached invoice.`,
          url: savedFile.uri,
          dialogTitle: 'Share / Print Invoice PDF'
        });
      } catch (error) {
        console.error("Error generating PDF on Android", error);
        alert('Failed to generate PDF for print.');
      }
    } else {
      setTimeout(() => { window.print(); }, 100);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    await processCheckoutDB();
    
    const currentId = editingInvoiceId ? (originalInvoice?.invoiceNumber || originalInvoice?.id || invoiceCounter) : invoiceCounter;
    const fileName = `Invoice_INV-${currentId.toString().padStart(5, '0')}.pdf`;
    
    if (editingInvoiceId) {
      await triggerPrint(fileName);
      alert('Invoice updated successfully!');
      navigate('/dashboard');
    } else {
      await triggerPrint(fileName);
      resetCart();
    }
  };

  const handleWhatsAppShare = async () => {
    if (cart.length === 0) return;
    
    const invoiceElement = document.getElementById('invoice-print-area');
    if (!invoiceElement) return;

    await processCheckoutDB();
    
    const currentId = editingInvoiceId ? (originalInvoice?.invoiceNumber || originalInvoice?.id || invoiceCounter) : invoiceCounter;
    const fileName = `Invoice_INV-${currentId.toString().padStart(5, '0')}.pdf`;
    
    // PDF Generation Options
    const opt = getPdfOptions(fileName);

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
    
    if (editingInvoiceId) {
      alert('Invoice updated successfully!');
      navigate('/dashboard');
    } else {
      resetCart();
    }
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
    setNewCustomerForm({ name: '', phone: '', email: '', address: '', gstNo: '', dlNumber: '' });
  };

  const handleEditRecentBill = (invToEdit) => {
    setEditingInvoiceId(invToEdit.id);
    setOriginalInvoice(invToEdit);
    setCart((invToEdit.items || []).map(item => ({
      ...item,
      discountPercent: Number(item.discountPercent) || 0,
      expiryDate: item.expiryDate || '',
      batchNo: item.batchNo || ''
    })));
    setSelectedCustomerId(invToEdit.customerId || '');
    if (invToEdit.subtotal > 0 && invToEdit.discountPercent !== undefined) {
      setDiscountPercent(invToEdit.discountPercent);
    } else if (invToEdit.subtotal > 0 && invToEdit.discountAmount > 0) {
      setDiscountPercent((invToEdit.discountAmount / invToEdit.subtotal) * 100);
    } else {
      setDiscountPercent(0);
    }
    setLoyaltyDiscount(invToEdit.loyaltyDiscount || 0);
    setAmountPaid(invToEdit.amountPaid !== undefined ? invToEdit.amountPaid : invToEdit.total);
    setIsRecentBillsModalOpen(false);
  };

  const handleDeleteRecentBill = async (invToDelete) => {
    const displayNum = String(invToDelete.invoiceNumber || invToDelete.id).padStart(5, '0');
    if (window.confirm(`Are you sure you want to delete Invoice INV-${displayNum}? This action cannot be undone.`)) {
      const { db: localDb } = await import('../db');
      
      // Fix #9: Restore inventory stock and revert customer debt & loyalty points before deleting invoice
      await localDb.transaction('rw', [localDb.medicines, localDb.invoices, localDb.customers], async () => {
        // 1. Restore medicine stock
        for (const item of (invToDelete.items || [])) {
          if (item.id) {
            await localDb.medicines.where('id').equals(item.id).modify(m => {
              m.stock += (item.quantity || 0);
            });
          }
        }
        
        // 2. Revert customer ledger
        if (invToDelete.customerId) {
          const invTotal = invToDelete.total || 0;
          const invPoints = (invTotal / 100) - (invToDelete.loyaltyDiscount || 0);
          const invDue = invToDelete.dueAmount || 0;
          await localDb.customers.where('id').equals(invToDelete.customerId).modify(c => {
            c.totalPurchases = Math.max(0, (c.totalPurchases || 0) - invTotal);
            c.loyaltyPoints = Math.max(0, (c.loyaltyPoints || 0) - invPoints);
            c.balance = Math.max(0, (c.balance || 0) - invDue);
          });
        }

        // 3. Delete invoice from localDb
        await localDb.invoices.delete(invToDelete.id);
      });

      // Sync changes to Firebase
      databaseService.deleteInvoice(currentUser.uid, invToDelete.id).catch(console.error);
      for (const item of (invToDelete.items || [])) {
        if (item.id) {
          const freshMed = await localDb.medicines.get(item.id);
          if (freshMed) {
            databaseService.updateMedicine(currentUser.uid, item.id, { stock: freshMed.stock }).catch(console.error);
          }
        }
      }
      if (invToDelete.customerId) {
        const freshCust = await localDb.customers.get(invToDelete.customerId);
        if (freshCust) {
          databaseService.updateCustomer(currentUser.uid, invToDelete.customerId, {
            totalPurchases: freshCust.totalPurchases,
            loyaltyPoints: freshCust.loyaltyPoints,
            balance: freshCust.balance
          }).catch(console.error);
        }
      }

      setRecentInvoices(recentInvoices.filter(inv => inv.id !== invToDelete.id));
      const refreshedMeds = await databaseService.getMedicines(currentUser.uid);
      setMedicines(refreshedMeds);
      if (invToDelete.customerId) {
        const allCust = await databaseService.getCustomers(currentUser.uid);
        setCustomers(allCust);
      }
      if (editingInvoiceId === invToDelete.id) {
        resetCart();
      }
    }
  };

  return (
    <div style={{ display: 'flex', gap: '2rem', height: '100%', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }} className="no-print">
        <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
          <ShoppingCart color="var(--primary-color)" size={28} /> Advanced POS Billing
        </h1>
        <button className="btn btn-secondary" onClick={() => setIsRecentBillsModalOpen(true)}>
          <Clock size={20} /> Recent Bills
        </button>
      </div>

      <div className="billing-layout" style={{ display: 'flex', gap: '2rem', flex: 1 }}>
        {/* Left Panel: Search & POS */}
        <div style={{ flex: 1.2, display: 'flex', flexDirection: 'column', gap: '1rem' }} className="no-print">
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={20} style={{ position: 'absolute', left: '12px', top: '12px', color: 'var(--text-secondary)' }} />
                <input 
                  ref={searchInputRef}
                  type="text" 
                  className="input-field" 
                  placeholder="Search medicines (F2) ..." 
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (searchResults.length === 0) return;
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setSelectedIndex(prev => (prev < searchResults.length - 1 ? prev + 1 : prev));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setSelectedIndex(prev => (prev > 0 ? prev - 1 : 0));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      addToCart(searchResults[selectedIndex]);
                    }
                  }}
                  style={{ paddingLeft: '2.5rem', width: '100%', fontSize: '1.1rem' }}
                  autoFocus
                />
              </div>
              <button type="button" className="btn btn-secondary" title="Scan Barcode with Camera" onClick={() => setIsScannerOpen(true)} style={{ padding: '0.65rem 0.75rem', flexShrink: 0 }}>
                <Camera size={18} />
              </button>
            </div>
            
            {searchResults.length > 0 && (
              <div style={{ marginTop: '1rem', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius)', overflow: 'hidden' }}>
                {searchResults.map((med, index) => (
                  <div key={med.id} onClick={() => addToCart(med)} style={{
                    padding: '1rem', borderBottom: '1px solid var(--border-color)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', 
                    background: index === selectedIndex ? 'rgba(59, 130, 246, 0.1)' : 'var(--surface-color)'
                  }}>
                    <div>
                      <strong style={{ display: 'block', fontSize: '1.1rem', color: index === selectedIndex ? 'var(--primary-color)' : 'inherit' }}>
                        {med.name} 
                        {med.isGlobalTemp && <span className="badge badge-warning" style={{ fontSize: '0.7rem', marginLeft: '0.5rem' }}>Global</span>}
                        {med.isSubstitute && <span className="badge badge-success" style={{ fontSize: '0.7rem', marginLeft: '0.5rem', backgroundColor: '#10b981', color: 'white', padding: '0.1rem 0.3rem', borderRadius: '4px' }}>Substitute for {med.substituteFor}</span>}
                      </strong>
                      <small style={{ color: 'var(--text-secondary)' }}>
                        {med.company} • Stock: {med.stock} {med.rackNo && <span style={{ color: 'var(--primary-color)', fontWeight: 'bold' }}>• {med.rackNo}</span>} {med.expiryDate && `• Exp: ${new Date(med.expiryDate).toLocaleDateString()}`}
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
                <button type="button" className="btn" style={{ padding: 0, backgroundColor: 'transparent', color: 'var(--primary-color)', fontSize: '0.85rem' }} onClick={() => setIsCustomerModalOpen(true)} title="Shortcut: Alt+C">
                  + Add New (Alt+C)
                </button>
              </div>
              <select className="input-field" value={selectedCustomerId} onChange={e => {
                  if (e.target.value === 'add_new') {
                    setIsCustomerModalOpen(true);
                  } else {
                    setSelectedCustomerId(e.target.value);
                    if (!e.target.value) setLoyaltyDiscount(0);
                  }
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
              <label className="input-label">Doctor / Rx Name (Optional)</label>
              <input type="text" className="input-field" placeholder="e.g. Dr. Sharma" value={doctorName} onChange={e => setDoctorName(e.target.value)} />
            </div>
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Discount (%)</label>
              <input type="number" min="0" max="100" className="input-field" value={discountPercent} onChange={e => setDiscountPercent(e.target.value)} />
            </div>
            {currentCustomer && (
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label" style={{ color: 'var(--success-color)' }}>Redeem Points (Max: {Math.floor(currentCustomer.loyaltyPoints || 0)})</label>
                <input type="number" min="0" max={Math.floor(currentCustomer.loyaltyPoints || 0)} className="input-field" value={loyaltyDiscount} onChange={e => setLoyaltyDiscount(Math.min(e.target.value, Math.floor(currentCustomer.loyaltyPoints || 0)))} />
              </div>
            )}
            
            <div className="input-group" style={{ marginBottom: 0 }}>
              <label className="input-label">Amount Paid (₹) {amountPaid === '' && '(Full)'}</label>
              <input type="number" min="0" step="0.01" className="input-field" value={amountPaid} onChange={e => setAmountPaid(e.target.value)} placeholder={`Default: ₹${grandTotal.toFixed(2)}`} />
            </div>

            {lastOrder && lastOrder.items && (
              <button 
                className="btn btn-secondary" 
                onClick={() => setCart(lastOrder.items)}
                style={{ backgroundColor: 'var(--surface-color)', borderColor: 'var(--primary-color)', color: 'var(--primary-color)' }}
                title={`Repeat order from ${new Date(lastOrder.date).toLocaleDateString()}`}
              >
                🔄 Repeat Last Order ({lastOrder.items.length} items)
              </button>
            )}
            
            {/* Quick Cart Edit inside Panel */}
            <div style={{ marginTop: '1rem', flex: 1, overflowY: 'auto' }}>
              {cart.map(item => {
                const itemTotal = (item.price || 0) * item.quantity;
                const itemDiscAmount = itemTotal * ((item.discountPercent || 0) / 100);
                return (
                  <div key={item.id} style={{ borderBottom: '1px solid var(--border-color)', padding: '0.6rem 0', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: '600' }}>{item.name}</div>
                        <small style={{ color: 'var(--text-secondary)' }}>
                          ₹{(item.price || 0).toFixed(2)} {item.expiryDate && `• Exp: ${new Date(item.expiryDate).toLocaleDateString()}`}
                        </small>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <button className="btn" style={{ padding: '0.2rem' }} onClick={() => updateQuantity(item.id, -1)}><Minus size={14}/></button>
                        <span style={{ fontWeight: 'bold', minWidth: '1.2rem', textAlign: 'center' }}>{item.quantity}</span>
                        <button className="btn" style={{ padding: '0.2rem' }} onClick={() => updateQuantity(item.id, 1)}><Plus size={14}/></button>
                        <button className="btn" style={{ color: 'var(--danger-color)', padding: '0.2rem' }} onClick={() => removeFromCart(item.id)}><Trash2 size={14} /></button>
                      </div>
                    </div>
                    {/* Item-level discount input */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Item Discount:</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                        <input 
                          type="number" 
                          min="0" 
                          max="100" 
                          step="0.5"
                          placeholder="0" 
                          value={item.discountPercent || ''} 
                          onChange={(e) => updateItemDiscount(item.id, e.target.value)} 
                          className="input-field" 
                          style={{ width: '60px', padding: '0.2rem 0.4rem', fontSize: '0.85rem', textAlign: 'right' }} 
                        />
                        <span>%</span>
                        {item.discountPercent > 0 && (
                          <span style={{ color: 'var(--success-color)', fontSize: '0.75rem', fontWeight: 'bold' }}>
                            (-₹{itemDiscAmount.toFixed(2)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
              {!editingInvoiceId && (
                <button 
                  className="btn btn-secondary" 
                  style={{ flex: 1, padding: '1rem', fontSize: '1rem', backgroundColor: 'var(--warning-color)', color: 'white', borderColor: 'var(--warning-color)' }}
                  disabled={cart.length === 0}
                  onClick={handleHoldBill}
                  title="Save this bill to process later"
                >
                  ⏸️ Hold Bill
                </button>
              )}
              <button 
                id="print-checkout-btn"
                className="btn btn-primary" 
                style={{ flex: 1, padding: '1rem', fontSize: '1rem', backgroundColor: editingInvoiceId ? 'var(--warning-color)' : 'var(--primary-color)' }}
                disabled={cart.length === 0}
                onClick={handleCheckout}
                title="Saves invoice and opens Print dialog (F4)"
              >
                <CheckCircle2 size={18} style={{ marginRight: '0.5rem' }} /> {editingInvoiceId ? 'Update Bill' : 'Print (F4)'}
              </button>
              {!editingInvoiceId && (
                <button 
                  id="whatsapp-btn"
                  className="btn" 
                  style={{ flex: 1, padding: '1rem', fontSize: '1rem', backgroundColor: '#25D366', color: 'white' }}
                  disabled={cart.length === 0}
                  onClick={handleWhatsAppShare}
                  title="Generates PDF and opens Share Menu / WhatsApp (F6)"
                >
                  <Send size={18} style={{ marginRight: '0.5rem' }} /> WhatsApp (F6)
                </button>
              )}
            </div>
            
            {heldBills.length > 0 && (
              <div style={{ marginTop: '1rem', border: '1px solid var(--warning-color)', padding: '1rem', borderRadius: 'var(--border-radius)', backgroundColor: 'rgba(245, 158, 11, 0.1)' }}>
                <h4 style={{ margin: '0 0 0.5rem 0', color: 'var(--warning-color)' }}>Held Bills ({heldBills.length})</h4>
                <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto' }}>
                  {heldBills.map(hb => (
                    <button key={hb.id} className="btn" style={{ fontSize: '0.85rem', whiteSpace: 'nowrap', backgroundColor: 'var(--surface-solid)' }} onClick={() => resumeHeldBill(hb)}>
                      Resume Bill - {hb.time} ({hb.cart.length} items)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Professional GST Invoice Print Area */}
        <div style={{ flex: 1.8, display: 'flex', flexDirection: 'column', overflowX: 'auto' }} className="glass-panel print-area invoice-box">
          {expiryWarning && (
            <div className="no-print" style={{ marginBottom: '0.75rem', padding: '0.6rem 0.9rem', background: 'rgba(245, 158, 11, 0.15)', border: '1px solid #f59e0b', borderRadius: '6px', color: '#b45309', fontSize: '0.85rem', fontWeight: '600' }}>
              ⚠ {expiryWarning}
            </div>
          )}
          <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginBottom: '0.6rem' }}>
            <button type="button" className={`btn ${receiptFormat === 'a4' ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }} onClick={() => setReceiptFormat('a4')}>
              A4 Invoice
            </button>
            <button type="button" className={`btn ${receiptFormat === 'thermal' ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '0.3rem 0.7rem', fontSize: '0.8rem' }} onClick={() => setReceiptFormat('thermal')}>
              80mm Thermal
            </button>
          </div>
          {receiptFormat === 'thermal' && (
            <style>{`@media print { @page { size: 80mm auto; margin: 2mm; } #invoice-print-area { width: 76mm !important; padding: 2mm !important; font-size: 10px !important; border: none !important; } }`}</style>
          )}
          <div id="invoice-print-area" style={{
            padding: receiptFormat === 'thermal' ? '0.6rem' : '1.5rem',
            background: '#fff',
            color: '#000',
            fontFamily: '"Courier New", Courier, monospace',
            border: '1px solid #ccc',
            width: receiptFormat === 'thermal' ? '302px' : '100%',
            margin: receiptFormat === 'thermal' ? '0 auto' : undefined,
            fontSize: receiptFormat === 'thermal' ? '0.72rem' : '0.85rem'
          }}>
            
            {/* INVOICE HEADER */}
            <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '0.8rem', marginBottom: '0.8rem' }}>
              <h2 style={{ margin: 0, textTransform: 'uppercase', fontSize: '1.4rem', letterSpacing: '1px' }}>{profile.storeName || 'YOUR PHARMACY NAME'}</h2>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>{profile.address || 'Please set your address in Settings'}</p>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>Phone: {profile.phone || 'Not Set'} | Email: {profile.email || 'Not Set'}</p>
            </div>

            {/* INVOICE META */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid #000', paddingBottom: '0.8rem' }}>
              <div>
                <strong style={{ display: 'block', marginBottom: '0.2rem' }}>Billed To:</strong>
                <div>{currentCustomer ? currentCustomer.name : 'Walk-in Customer'}</div>
                {currentCustomer && currentCustomer.phone && <div>Ph: {currentCustomer.phone}</div>}
                {currentCustomer && currentCustomer.gstNo && <div>GST: {currentCustomer.gstNo}</div>}
                {currentCustomer && currentCustomer.dlNumber && <div>DL: {currentCustomer.dlNumber}</div>}
                {doctorName.trim() && <div>Dr: {doctorName.trim()}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong style={{ display: 'block', marginBottom: '0.2rem', fontSize: '1rem' }}>TAX INVOICE</strong>
                <div>Invoice No: <strong>INV-{(editingInvoiceId ? (originalInvoice?.invoiceNumber || invoiceCounter) : invoiceCounter).toString().padStart(5, '0')}</strong></div>
                <div>GSTIN: {profile.gstin || 'Not Set'}</div>
                <div>D.L. No.: {profile.dlNumber || 'Not Set'}</div>
                <div>Date: {new Date().toLocaleDateString()}</div>
                <div>Time: {new Date().toLocaleTimeString()}</div>
              </div>
            </div>

            {/* ITEMS TABLE */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #000', borderTop: '2px solid #000' }}>
                  <th style={{ padding: '0.4rem', textAlign: 'left', borderRight: '1px solid #ccc' }}>S.N</th>
                  <th style={{ padding: '0.4rem', textAlign: 'left', borderRight: '1px solid #ccc' }}>Product Description</th>
                  <th style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>Exp.</th>
                  <th style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>MRP</th>
                  <th style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>Qty</th>
                  <th style={{ padding: '0.4rem', textAlign: 'right', borderRight: '1px solid #ccc' }}>Rate</th>
                  <th style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>Disc.%</th>
                  <th style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>GST</th>
                  <th style={{ padding: '0.4rem', textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr><td colSpan="9" style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>-- No Items --</td></tr>
                ) : (
                  cart.map((item, idx) => {
                    const gross = (item.price || 0) * item.quantity;
                    const itemDiscAmt = gross * ((item.discountPercent || 0) / 100);
                    const netLineAmt = gross - itemDiscAmt;
                    const formattedExpiry = item.expiryDate 
                      ? new Date(item.expiryDate).toLocaleDateString('en-GB', { month: '2-digit', year: '2-digit' }) 
                      : '-';

                    return (
                      <tr key={item.id} style={{ borderBottom: '1px solid #eee' }}>
                        <td style={{ padding: '0.4rem', borderRight: '1px solid #ccc' }}>{idx + 1}</td>
                        <td style={{ padding: '0.4rem', borderRight: '1px solid #ccc' }}>
                          <strong>{item.name}</strong><br/>
                          <small>{item.company}{item.batchNo ? ` • B: ${item.batchNo}` : ''}</small>
                        </td>
                        <td style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc', fontSize: '0.8rem' }}>
                          {formattedExpiry}
                        </td>
                        <td style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>
                          {Number(item.mrp || item.price || 0).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>{item.quantity}</td>
                        <td style={{ padding: '0.4rem', textAlign: 'right', borderRight: '1px solid #ccc' }}>{(item.price || 0).toFixed(2)}</td>
                        <td style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc', color: item.discountPercent > 0 ? '#16a34a' : 'inherit' }}>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.5"
                            placeholder="0"
                            value={item.discountPercent || ''}
                            onChange={(e) => updateItemDiscount(item.id, e.target.value)}
                            className="no-print"
                            style={{ width: '48px', padding: '0.15rem 0.25rem', textAlign: 'center', border: '1px solid #cbd5e1', borderRadius: '4px', fontSize: '0.8rem' }}
                          />
                          <span className="print-only">
                            {item.discountPercent > 0 ? `${item.discountPercent}%` : '-'}
                          </span>
                        </td>
                        <td style={{ padding: '0.4rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>{item.taxRate || 0}%</td>
                        <td style={{ padding: '0.4rem', textAlign: 'right', fontWeight: 'bold' }}>{netLineAmt.toFixed(2)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {/* SUMMARY & TOTALS */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '2px solid #000', paddingTop: '0.8rem', marginTop: 'auto' }}>
              <table style={{ width: '280px' }}>
                <tbody>
                  <tr>
                    <td style={{ padding: '0.3rem 0' }}>Sub Total:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>₹{subtotal.toFixed(2)}</td>
                  </tr>
                  {itemDiscountsTotal > 0 && (
                    <tr>
                      <td style={{ padding: '0.3rem 0' }}>Item Discounts:</td>
                      <td style={{ padding: '0.3rem 0', textAlign: 'right', color: 'green' }}>- ₹{itemDiscountsTotal.toFixed(2)}</td>
                    </tr>
                  )}
                  {billDiscountAmount > 0 && (
                    <tr>
                      <td style={{ padding: '0.3rem 0' }}>Bill Discount ({discountPercent}%):</td>
                      <td style={{ padding: '0.3rem 0', textAlign: 'right', color: 'green' }}>- ₹{billDiscountAmount.toFixed(2)}</td>
                    </tr>
                  )}
                  {effectiveLoyaltyDiscount > 0 && (
                    <tr>
                      <td style={{ padding: '0.3rem 0' }}>Points Redeemed:</td>
                      <td style={{ padding: '0.3rem 0', textAlign: 'right', color: 'green' }}>- ₹{Number(effectiveLoyaltyDiscount).toFixed(2)}</td>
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
                  <tr>
                    <td style={{ padding: '0.3rem 0' }}>Amount Paid:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>₹{paid.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '0.3rem 0', color: dueAmount > 0 ? '#ef4444' : 'inherit' }}>Balance Due:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right', color: dueAmount > 0 ? '#ef4444' : 'inherit', fontWeight: dueAmount > 0 ? 'bold' : 'normal' }}>₹{dueAmount.toFixed(2)}</td>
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
                      const cleanTerm = term.replace(/^\d+[.)]\s*/, '');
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
        <div className="modal-overlay">
          <div className="modal-content glass-panel" style={{ width: '90%', maxWidth: '400px', background: 'var(--surface-solid)' }}>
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
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">GST No (Optional)</label>
                <input type="text" className="input-field" value={newCustomerForm.gstNo} onChange={e => setNewCustomerForm({...newCustomerForm, gstNo: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">DL No (Optional)</label>
                <input type="text" className="input-field" value={newCustomerForm.dlNumber} onChange={e => setNewCustomerForm({...newCustomerForm, dlNumber: e.target.value})} />
              </div>
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsCustomerModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}><Save size={18} /> Save & Select</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Recent Bills Modal */}
      {isRecentBillsModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content glass-panel" style={{ width: '90%', maxWidth: '600px', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={20} /> Recent Bills (Last 20)
              </h3>
              <button className="btn" style={{ padding: '0.2rem', backgroundColor: 'transparent', border: 'none' }} onClick={() => setIsRecentBillsModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            
            <div className="data-table-container">
              {recentInvoices.length > 0 ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Invoice ID</th>
                      <th>Date</th>
                      <th>Customer</th>
                      <th>Total (₹)</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentInvoices.map(inv => (
                      <tr key={inv.id}>
                        <td>INV-{String(inv.invoiceNumber || inv.id).padStart(5, '0')}</td>
                        <td>{new Date(inv.date).toLocaleDateString()}</td>
                        <td>{inv.customerName || 'Walk-in'}</td>
                        <td style={{ fontWeight: 'bold' }}>₹{inv.total.toFixed(2)}</td>
                        <td style={{ display: 'flex', gap: '0.5rem' }}>
                          <button 
                            className="btn btn-secondary" 
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
                            onClick={() => handleEditRecentBill(inv)}
                          >
                            <Edit2 size={14} /> Edit
                          </button>
                          <button 
                            className="btn btn-secondary" 
                            style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem', color: 'var(--danger-color)', borderColor: 'var(--danger-color)' }}
                            onClick={() => handleDeleteRecentBill(inv)}
                          >
                            <Trash2 size={14} /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p style={{ color: 'var(--text-secondary)' }}>No recent bills found.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {isScannerOpen && (
        <BarcodeScannerModal
          onDetected={(code) => {
            setIsScannerOpen(false);
            const exact = medicines.find(m => (m.batchNo && m.batchNo.toLowerCase() === code.toLowerCase()) || m.id === code || (m.name && m.name.toLowerCase() === code.toLowerCase()));
            if (exact) {
              addToCart(exact);
            } else {
              setSearch(code);
            }
          }}
          onClose={() => setIsScannerOpen(false)}
        />
      )}
    </div>
  );
};

export default Billing;
