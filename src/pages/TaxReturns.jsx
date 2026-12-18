import { useState, useEffect } from 'react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';
import { FileSpreadsheet, Download, FileText, Calendar } from 'lucide-react';
import * as XLSX from 'xlsx';

const TaxReturns = () => {
  const { currentUser } = useAuth();
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
  });
  const [invoices, setInvoices] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [profile, setProfile] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    const fetchData = async () => {
      if (!currentUser) return;
      const invData = await databaseService.getInvoices(currentUser.uid);
      const expData = await databaseService.getExpenses(currentUser.uid);
      const custData = await databaseService.getCustomers(currentUser.uid);
      const profData = await databaseService.getProfile(currentUser.uid);
      
      setInvoices(invData);
      setExpenses(expData);
      setCustomers(custData);
      setProfile(profData);
      setLoading(false);
    };
    
    fetchData();
  }, [currentUser]);

  const getFilteredData = () => {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const filteredInvoices = invoices.filter(inv => {
      const invDate = new Date(inv.date);
      return invDate >= start && invDate <= end;
    });

    const filteredExpenses = expenses.filter(exp => {
      const expDate = new Date(exp.date);
      return expDate >= start && expDate <= end;
    });

    return { filteredInvoices, filteredExpenses };
  };

  const generateITReturn = () => {
    if (!startDate || !endDate) {
      alert("Please select a date range first.");
      return;
    }
    const { filteredInvoices, filteredExpenses } = getFilteredData();

    // Summary Calculations
    const totalSales = filteredInvoices.reduce((acc, inv) => acc + (inv.total || 0), 0);
    const totalTaxCollected = filteredInvoices.reduce((acc, inv) => acc + (inv.taxAmount || 0), 0);
    const totalExpenses = filteredExpenses.reduce((acc, exp) => acc + (exp.amount || 0), 0);
    
    // Fix #10: Include wholesale Cost of Goods Sold (COGS) to calculate true Net Profit
    const totalCOGS = filteredInvoices.reduce((acc, inv) => 
      acc + (inv.items || []).reduce((s, it) => s + ((it.buyPrice || 0) * (it.quantity || 1)), 0), 0
    );
    const netSales = totalSales - totalTaxCollected;
    const grossProfit = netSales - totalCOGS;
    const netProfit = grossProfit - totalExpenses;

    const summaryData = [
      { Metric: "Start Date", Value: startDate },
      { Metric: "End Date", Value: endDate },
      { Metric: "Total Sales (Gross)", Value: totalSales },
      { Metric: "Total GST Collected", Value: totalTaxCollected },
      { Metric: "Net Sales (Excl. Tax)", Value: netSales },
      { Metric: "Cost of Goods Sold (Wholesale Inventory Cost)", Value: totalCOGS },
      { Metric: "Gross Profit", Value: grossProfit },
      { Metric: "Total Expenses (Rent, Utilities, Staff)", Value: totalExpenses },
      { Metric: "True Net Profit / Loss", Value: netProfit }
    ];

    const salesData = filteredInvoices.map(inv => ({
      "Date": new Date(inv.date).toLocaleDateString(),
      "Invoice No": inv.id,
      "Customer Name": inv.customerName || "Walk-in",
      "Subtotal": inv.subtotal || 0,
      "Discount": (inv.discountAmount || 0) + (inv.loyaltyDiscount || 0),
      "Tax Amount": inv.taxAmount || 0,
      "Total Amount": inv.total || 0
    }));

    const expenseData = filteredExpenses.map(exp => ({
      "Date": new Date(exp.date).toLocaleDateString(),
      "Description": exp.description || exp.category,
      "Amount": exp.amount || 0
    }));

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet(summaryData);
    const wsSales = XLSX.utils.json_to_sheet(salesData);
    const wsExpenses = XLSX.utils.json_to_sheet(expenseData);

    XLSX.utils.book_append_sheet(wb, wsSummary, "IT Return Summary");
    XLSX.utils.book_append_sheet(wb, wsSales, "Sales Transactions");
    XLSX.utils.book_append_sheet(wb, wsExpenses, "Expense Transactions");

    XLSX.writeFile(wb, `IT_Return_Report_${startDate}_to_${endDate}.xlsx`);
  };

  const generateGSTReturn = () => {
    if (!startDate || !endDate) {
      alert("Please select a date range first.");
      return;
    }
    const { filteredInvoices } = getFilteredData();

    // Map customer data for easy lookup
    const customerMap = {};
    customers.forEach(c => {
      customerMap[c.id] = c;
    });

    const b2bSales = [];
    const b2cSales = [];

    filteredInvoices.forEach(inv => {
      const cust = inv.customerId ? customerMap[inv.customerId] : null;
      const isB2B = cust && cust.gstNo && cust.gstNo.trim() !== '';
      const invoiceDate = new Date(inv.date).toLocaleDateString();

      // Aggregate item level tax to determine taxable value per invoice
      // If needed, we can expand it item by item. Here we will do invoice level.
      const taxableValue = (inv.total || 0) - (inv.taxAmount || 0);
      const cgst = (inv.taxAmount || 0) / 2;
      const sgst = (inv.taxAmount || 0) / 2;

      const record = {
        "Invoice No": inv.id,
        "Invoice Date": invoiceDate,
        "Customer Name": inv.customerName || "Walk-in",
        "GSTIN/UIN of Recipient": isB2B ? cust.gstNo : "",
        "Invoice Value": inv.total || 0,
        "Taxable Value": taxableValue,
        "Total Tax": inv.taxAmount || 0,
        "CGST": cgst,
        "SGST": sgst,
        "Place Of Supply": cust && cust.address ? cust.address : ""
      };

      if (isB2B) {
        b2bSales.push(record);
      } else {
        b2cSales.push(record);
      }
    });

    const wb = XLSX.utils.book_new();
    const wsB2B = XLSX.utils.json_to_sheet(b2bSales);
    const wsB2C = XLSX.utils.json_to_sheet(b2cSales);

    XLSX.utils.book_append_sheet(wb, wsB2B, "B2B Invoices");
    XLSX.utils.book_append_sheet(wb, wsB2C, "B2C Invoices");

    XLSX.writeFile(wb, `GST_Return_Report_${startDate}_to_${endDate}.xlsx`);
  };

  const generateScheduleHRegister = () => {
    if (!startDate || !endDate) {
      alert("Please select a date range first.");
      return;
    }
    const { filteredInvoices } = getFilteredData();
    const rows = [];
    filteredInvoices.forEach(inv => {
      const dateStr = new Date(inv.date).toLocaleDateString();
      const invNo = inv.invoiceNumber || `INV-${String(inv.id).padStart(5, '0')}`;
      (inv.items || []).forEach(it => {
        rows.push({
          "Date": dateStr,
          "Invoice No": invNo,
          "Patient / Customer": inv.customerName || 'Walk-in',
          "Doctor / Rx Name": inv.doctorName || 'N/A',
          "Medicine Name": it.name,
          "Batch No": it.batchNo || '',
          "Expiry Date": it.expiryDate || '',
          "Qty": it.quantity || 1,
          "Amount (₹)": Number(((it.price || 0) * (it.quantity || 1) * (1 - (it.discountPercent || 0) / 100)).toFixed(2))
        });
      });
    });

    if (rows.length === 0) {
      alert("No sales records found in this date range.");
      return;
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Schedule H & Rx Register");
    XLSX.writeFile(wb, `Schedule_H_Rx_Register_${startDate}_to_${endDate}.xlsx`);
  };

  const generateGSTJSON = () => {
    if (!startDate || !endDate) {
      alert("Please select a date range first.");
      return;
    }
    const { filteredInvoices } = getFilteredData();

    const customerMap = {};
    customers.forEach(c => {
      customerMap[c.id] = c;
    });

    const b2bList = [];
    const b2csList = [];
    const b2bGroups = {};
    const b2csRateMap = {}; // Aggregate B2CS sales by standard GST tax slab (Fix #11)
    const pos = (profile?.gstin && profile.gstin.length >= 2) ? profile.gstin.substring(0, 2) : "01";

    filteredInvoices.forEach(inv => {
      const cust = inv.customerId ? customerMap[inv.customerId] : null;
      const isB2B = cust && cust.gstNo && cust.gstNo.trim() !== '';
      const invoiceDate = new Date(inv.date).toLocaleDateString('en-GB').replace(/\//g, '-');
      const invoiceNo = String(inv.invoiceNumber || inv.id);

      if (isB2B) {
        const gstin = cust.gstNo.trim();
        if (!b2bGroups[gstin]) b2bGroups[gstin] = [];

        // Group invoice items into statutory tax slabs
        const slabItems = {};
        const items = inv.items && inv.items.length > 0 ? inv.items : [{ price: inv.total || 0, quantity: 1, taxRate: 0 }];
        const discountRatio = inv.subtotal > 0 ? (1 - ((inv.discountAmount || 0) + (inv.loyaltyDiscount || 0)) / inv.subtotal) : 1;

        items.forEach(item => {
          const slab = Math.round(Number(item.taxRate) || 0);
          const itemTotal = (item.price || 0) * (item.quantity || 1) * Math.max(0, discountRatio);
          const taxable = slab > 0 ? (itemTotal / (1 + (slab / 100))) : itemTotal;
          const tax = itemTotal - taxable;

          if (!slabItems[slab]) slabItems[slab] = { txval: 0, tax: 0 };
          slabItems[slab].txval += taxable;
          slabItems[slab].tax += tax;
        });

        const itms = Object.keys(slabItems).map((slabStr, idx) => {
          const slab = Number(slabStr);
          const halfTax = slabItems[slabStr].tax / 2;
          return {
            "num": idx + 1,
            "itm_det": {
              "txval": parseFloat(slabItems[slabStr].txval.toFixed(2)),
              "rt": slab,
              "camt": parseFloat(halfTax.toFixed(2)),
              "samt": parseFloat(halfTax.toFixed(2)),
              "csamt": 0
            }
          };
        });

        b2bGroups[gstin].push({
          "inum": invoiceNo,
          "idt": invoiceDate,
          "val": parseFloat((inv.total || 0).toFixed(2)),
          "pos": pos,
          "rchrg": "N",
          "inv_typ": "R",
          "itms": itms.length > 0 ? itms : [
            {
              "num": 1,
              "itm_det": {
                "txval": parseFloat(((inv.total || 0) - (inv.taxAmount || 0)).toFixed(2)),
                "rt": 0,
                "camt": 0,
                "samt": 0,
                "csamt": 0
              }
            }
          ]
        });
      } else {
        // Retail B2CS: Aggregate by statutory tax rate slab and place of supply
        const items = inv.items && inv.items.length > 0 ? inv.items : [{ price: inv.total || 0, quantity: 1, taxRate: 0 }];
        const discountRatio = inv.subtotal > 0 ? (1 - ((inv.discountAmount || 0) + (inv.loyaltyDiscount || 0)) / inv.subtotal) : 1;

        items.forEach(item => {
          const slab = Math.round(Number(item.taxRate) || 0);
          const itemTotal = (item.price || 0) * (item.quantity || 1) * Math.max(0, discountRatio);
          const taxable = slab > 0 ? (itemTotal / (1 + (slab / 100))) : itemTotal;
          const tax = itemTotal - taxable;

          if (!b2csRateMap[slab]) b2csRateMap[slab] = { txval: 0, camt: 0, samt: 0 };
          b2csRateMap[slab].txval += taxable;
          b2csRateMap[slab].camt += (tax / 2);
          b2csRateMap[slab].samt += (tax / 2);
        });
      }
    });

    // Populate statutory GSTR-1 b2cs table
    Object.keys(b2csRateMap).forEach(slabStr => {
      const slab = Number(slabStr);
      const data = b2csRateMap[slabStr];
      b2csList.push({
        "sply_ty": "INTRA",
        "txval": parseFloat(data.txval.toFixed(2)),
        "typ": "OE",
        "rt": slab,
        "camt": parseFloat(data.camt.toFixed(2)),
        "samt": parseFloat(data.samt.toFixed(2)),
        "csamt": 0,
        "pos": pos
      });
    });

    for (const gstin in b2bGroups) {
      b2bList.push({
        "ctin": gstin,
        "inv": b2bGroups[gstin]
      });
    }

    const startD = new Date(startDate);
    const fp = `${(startD.getMonth() + 1).toString().padStart(2, '0')}${startD.getFullYear()}`;

    const payload = {
      "gstin": profile?.gstin || "ENTER_YOUR_GSTIN",
      "fp": fp,
      "gt": 0,
      "cur_gt": 0,
      "b2b": b2bList,
      "b2cs": b2csList
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(payload, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `GSTR1_Payload_${startDate}_to_${endDate}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  if (loading) {
    return <div style={{ padding: '2rem' }}>Loading data...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
          <FileSpreadsheet color="var(--primary-color)" size={28} /> Tax & Returns Filing
        </h1>
      </div>

      <div className="glass-panel" style={{ padding: '2rem' }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
          <Calendar size={20} color="var(--secondary-color)" /> Select Return Period
        </h3>
        
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
          <div className="input-group" style={{ flex: 1, minWidth: '200px' }}>
            <label className="input-label">Start Date</label>
            <input 
              type="date" 
              className="input-field" 
              value={startDate} 
              onChange={e => setStartDate(e.target.value)} 
            />
          </div>
          <div className="input-group" style={{ flex: 1, minWidth: '200px' }}>
            <label className="input-label">End Date</label>
            <input 
              type="date" 
              className="input-field" 
              value={endDate} 
              onChange={e => setEndDate(e.target.value)} 
            />
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem' }}>
        
        {/* IT Return Card */}
        <div className="kpi-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', borderTop: '4px solid #10b981' }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, color: '#10b981' }}>
            <FileText size={24} /> Income Tax Return
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.6' }}>
            Generate a detailed summary of your business performance including Gross Sales, Net Profit, and Itemized Expenses. Perfect for sharing with your CA for annual or quarterly IT returns.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: '1rem' }}>
            <button 
              className="btn btn-primary" 
              style={{ width: '100%', backgroundColor: '#10b981', display: 'flex', justifyContent: 'center' }}
              onClick={generateITReturn}
            >
              <Download size={18} style={{ marginRight: '0.5rem' }} /> Download IT Report (Excel)
            </button>
          </div>
        </div>

        {/* GST Return Card */}
        <div className="kpi-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', borderTop: '4px solid #ef4444' }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, color: '#ef4444' }}>
            <FileSpreadsheet size={24} /> GST Return (GSTR-1 / 3B)
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.6' }}>
            Export your sales data accurately segregated into B2B and B2C transactions. You can download a readable Excel file or generate the direct JSON payload to skip the GST Offline Tool entirely.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <button 
              className="btn btn-secondary" 
              style={{ width: '100%', borderColor: '#ef4444', color: '#ef4444', display: 'flex', justifyContent: 'center' }}
              onClick={generateGSTReturn}
            >
              <FileSpreadsheet size={18} style={{ marginRight: '0.5rem' }} /> Download Excel Report
            </button>
            <button 
              className="btn btn-primary" 
              style={{ width: '100%', backgroundColor: '#ef4444', display: 'flex', justifyContent: 'center' }}
              onClick={generateGSTJSON}
            >
              <Download size={18} style={{ marginRight: '0.5rem' }} /> Download JSON (Direct Upload)
            </button>
          </div>
        </div>

        {/* Schedule H / Rx Register Card */}
        <div className="kpi-card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem', borderTop: '4px solid #3b82f6' }}>
          <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0, color: '#3b82f6' }}>
            <FileSpreadsheet size={24} /> Schedule H / Rx Register
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.6' }}>
            Export a Drug Inspector compliance register containing Date, Patient Name, Doctor/Rx Name, Medicine, Batch No, Expiry Date, and Quantity sold.
          </p>
          <div style={{ marginTop: 'auto', paddingTop: '1rem' }}>
            <button 
              className="btn btn-primary" 
              style={{ width: '100%', backgroundColor: '#3b82f6', display: 'flex', justifyContent: 'center' }}
              onClick={generateScheduleHRegister}
            >
              <Download size={18} style={{ marginRight: '0.5rem' }} /> Download Rx Register (Excel)
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default TaxReturns;
