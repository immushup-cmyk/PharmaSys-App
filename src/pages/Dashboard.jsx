import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, ShoppingCart, TrendingUp, Users, Printer, Edit } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Dashboard = () => {
  const { currentUser, checkAdminAccess } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalSales: 0,
    totalOrders: 0,
    totalMedicines: 0,
    lowStock: 0,
    totalCustomers: 0,
    netProfit: 0
  });

  const [allInvoices, setAllInvoices] = useState([]);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [trendingMeds, setTrendingMeds] = useState([]);
  const [salesData, setSalesData] = useState([]);
  const [taxData, setTaxData] = useState({ totalTax: 0, totalDiscount: 0 });
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [printInvoice, setPrintInvoice] = useState(null);
  const [profile, setProfile] = useState({});
  const [availableAreas, setAvailableAreas] = useState([]);
  const [selectedArea, setSelectedArea] = useState('');
  const [areaTrendingMeds, setAreaTrendingMeds] = useState([]);

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

  useEffect(() => {
    const fetchStats = async () => {
      if (!currentUser) return;
      const allCust = await databaseService.getCustomers(currentUser.uid);
      const invoices = await databaseService.getInvoices(currentUser.uid);
      const medicines = await databaseService.getMedicines(currentUser.uid);
      const expenses = await databaseService.getExpenses(currentUser.uid);
      const profileData = await databaseService.getProfile(currentUser.uid);
      setProfile(profileData);

      const areas = await databaseService.getAllAreas();
      setAvailableAreas(areas);
      if (profileData?.area && areas.includes(profileData.area.toUpperCase())) {
        setSelectedArea(profileData.area.toUpperCase());
      } else if (areas.length > 0) {
        setSelectedArea(areas[0]);
      }

      const totalSales = invoices.reduce((acc, inv) => acc + (inv.total || 0), 0);
      const totalTax = invoices.reduce((acc, inv) => acc + (inv.taxAmount || 0), 0);
      const totalDiscount = invoices.reduce((acc, inv) => acc + (inv.discountAmount || 0), 0);
      
      const totalCost = invoices.reduce((acc, inv) => {
         const invCost = (inv.items || []).reduce((sum, item) => sum + ((item.buyPrice || 0) * item.quantity), 0);
         return acc + invCost;
      }, 0);
      
      const expTotal = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
      setTotalExpenses(expTotal);
      
      // True Net Profit = Gross Profit (Sales - Cost) - Expenses
      const netProfit = (totalSales - totalCost) - expTotal;

      const lowStockCount = medicines.filter(m => (m.stock > 0 || m.buyPrice > 0) && m.stock < 100).length;

      setStats({
        totalSales,
        totalOrders: invoices.length,
        totalMedicines: medicines.length,
        lowStock: lowStockCount,
        totalCustomers: allCust.length,
        netProfit
      });

      setTaxData({ totalTax, totalDiscount });
      
      setAllInvoices(invoices);

      // Get recent 5 invoices (already ordered desc from service)
      setRecentInvoices(invoices.slice(0, 5));

      // Phase 8: Predictive Analytics - Trending Meds
      const itemSales = {};
      invoices.forEach(inv => {
        if (inv.items) {
          inv.items.forEach(item => {
            if (!itemSales[item.id]) itemSales[item.id] = { name: item.name, company: item.company, totalSold: 0 };
            itemSales[item.id].totalSold += item.quantity;
          });
        }
      });
      const topMeds = Object.values(itemSales).sort((a, b) => b.totalSold - a.totalSold).slice(0, 5);
      setTrendingMeds(topMeds);

      // Real Last 7 Days Sales Trend from actual invoices
      const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const last7Days = [];
      const now = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(now.getDate() - i);
        const dateKey = d.toISOString().split('T')[0];
        const dayName = daysOfWeek[d.getDay()];
        
        // Sum invoices on this calendar day
        const daySales = invoices.reduce((sum, inv) => {
          if (inv.date && inv.date.startsWith(dateKey)) {
            return sum + (Number(inv.total) || 0);
          }
          return sum;
        }, 0);

        last7Days.push({ name: `${dayName} (${d.getDate()})`, sales: parseFloat(daySales.toFixed(2)) });
      }
      setSalesData(last7Days);
    };

    fetchStats();
    
    // Auto-refresh when background sync completes
    const handleSync = () => fetchStats();
    window.addEventListener('local-db-synced', handleSync);
    return () => window.removeEventListener('local-db-synced', handleSync);
  }, [currentUser]);

  useEffect(() => {
    const fetchAreaTrending = async () => {
      if (selectedArea) {
        const data = await databaseService.getTopSellingInArea(selectedArea);
        setAreaTrendingMeds(data);
      }
    };
    fetchAreaTrending();
  }, [selectedArea]);

  const pieData = [
    { name: 'Net Revenue', value: stats.totalSales - taxData.totalTax },
    { name: 'GST Collected', value: taxData.totalTax }
  ];

  const handleReprint = (inv) => {
    setPrintInvoice(inv);
    setTimeout(() => window.print(), 200);
  };

  const downloadGSTReport = () => {
    if (allInvoices.length === 0) {
      alert("No invoices found for GST Report.");
      return;
    }
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Invoice ID,Date,Customer,Subtotal,Discount,GST Tax,Total Amount\n";
    allInvoices.forEach(inv => {
      const id = `INV-${inv.id.toString().padStart(4, '0')}`;
      const date = new Date(inv.date).toLocaleDateString();
      const cust = inv.customerName || 'Walk-in';
      csvContent += `${id},${date},${cust},${inv.subtotal.toFixed(2)},${(inv.discountAmount||0).toFixed(2)},${(inv.taxAmount||0).toFixed(2)},${inv.total.toFixed(2)}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `GST_Report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className={printInvoice ? 'no-print-wrapper' : ''}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1 style={{ margin: 0 }}>PRO Analytics Dashboard</h1>
        <button className="btn btn-primary" onClick={downloadGSTReport} style={{ backgroundColor: '#8b5cf6', borderColor: '#8b5cf6' }}>
          Download GST Report
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="stat-card glass-panel" style={{ borderBottom: '4px solid #10b981', padding: '1.5rem' }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>True Net Profit</p>
          <h2 style={{ margin: '0.2rem 0 0 0', color: '#10b981' }}>₹{stats.netProfit.toFixed(2)}</h2>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>After ₹{totalExpenses.toFixed(2)} Expenses</span>
        </div>
        
        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '1rem', borderRadius: '50%', color: 'var(--success-color)' }}>
            <ShoppingCart size={28} />
          </div>
          <div>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Total Orders</p>
            <h2 style={{ margin: '0.2rem 0 0 0' }}>{stats.totalOrders}</h2>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ background: 'rgba(245, 158, 11, 0.1)', padding: '1rem', borderRadius: '50%', color: 'var(--warning-color)' }}>
            <Package size={28} />
          </div>
          <div>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Low Stock Items</p>
            <h2 style={{ margin: '0.2rem 0 0 0' }}>{stats.lowStock}</h2>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ background: 'rgba(139, 92, 246, 0.1)', padding: '1rem', borderRadius: '50%', color: '#8b5cf6' }}>
            <Users size={28} />
          </div>
          <div>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Registered Customers</p>
            <h2 style={{ margin: '0.2rem 0 0 0' }}>{stats.totalCustomers}</h2>
          </div>
        </div>
      </div>

      <div className="responsive-grid-2-1" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem', marginBottom: '2rem' }}>
        {/* Weekly Sales Bar Chart */}
        <div className="glass-panel" style={{ padding: '2rem' }}>
          <h3 style={{ marginTop: 0, marginBottom: '2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={20} color="var(--primary-color)"/> Weekly Sales Trend
          </h3>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <BarChart data={salesData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                <XAxis dataKey="name" stroke="var(--text-secondary)" />
                <YAxis stroke="var(--text-secondary)" />
                <RechartsTooltip contentStyle={{ backgroundColor: 'var(--surface-color)', border: 'none', borderRadius: '8px' }} />
                <Bar dataKey="sales" fill="var(--primary-color)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Tax vs Revenue Pie Chart */}
        <div className="glass-panel" style={{ padding: '2rem', display: 'flex', flexDirection: 'column' }}>
          <h3 style={{ marginTop: 0, marginBottom: '1rem' }}>Revenue Breakdown</h3>
          <div style={{ width: '100%', flex: 1, minHeight: '250px' }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip contentStyle={{ backgroundColor: 'var(--surface-color)', border: 'none', borderRadius: '8px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', marginTop: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
              <div style={{ width: 12, height: 12, backgroundColor: COLORS[0], borderRadius: '50%' }}></div> Net Rev
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
              <div style={{ width: 12, height: 12, backgroundColor: COLORS[1], borderRadius: '50%' }}></div> GST Tax
            </div>
          </div>
      </div>
      </div>

      <div className="glass-panel" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            🔥 Trending in Area
          </h3>
          <select 
            className="input-field" 
            style={{ width: 'auto', minWidth: '200px', marginBottom: 0 }} 
            value={selectedArea} 
            onChange={e => setSelectedArea(e.target.value)}
          >
            <option value="" disabled>Select Area</option>
            {availableAreas.map(area => (
              <option key={area} value={area}>{area}</option>
            ))}
          </select>
        </div>
        
        {availableAreas.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No area data available yet. Sales in your area will appear here.
          </div>
        ) : areaTrendingMeds.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No top selling medicines found for {selectedArea}.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
            {areaTrendingMeds.map((med, idx) => (
              <div key={idx} style={{ padding: '1rem', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius)', backgroundColor: 'var(--surface-color)', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#f59e0b', width: '30px', textAlign: 'center' }}>
                  #{idx + 1}
                </div>
                <div>
                  <div style={{ fontWeight: 'bold' }}>{med.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Sold: {med.count} units</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="responsive-grid-2-1" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem', marginBottom: '2rem' }}>
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h3 style={{ marginTop: 0, marginBottom: '1.5rem' }}>Recent Invoices (Activity Log)</h3>
          {recentInvoices.length > 0 ? (
            <div className="data-table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Invoice ID</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Total Amount (₹)</th>
                    <th className="no-print">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {recentInvoices.map(inv => (
                    <tr key={inv.id}>
                      <td>INV-{inv.id.toString().padStart(4, '0')}</td>
                      <td>{new Date(inv.date).toLocaleString()}</td>
                      <td>{inv.customerName}</td>
                      <td style={{ fontWeight: 'bold' }}>₹{inv.total.toFixed(2)}</td>
                      <td className="no-print">
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button className="btn" style={{ padding: '0.2rem', color: 'var(--primary-color)', background: 'transparent', border: 'none' }} onClick={() => handleReprint(inv)} title="Reprint Invoice">
                            <Printer size={18} />
                          </button>
                          <button className="btn" style={{ padding: '0.2rem', color: 'var(--warning-color)', background: 'transparent', border: 'none' }} onClick={() => { if(checkAdminAccess()) navigate(`/billing?edit=${inv.id}`) }} title="Edit Invoice">
                            <Edit size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)' }}>No recent invoices found. Go to POS to generate a bill.</p>
          )}
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', background: 'var(--surface-color)' }}>
          <h3 style={{ marginTop: 0, marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={20} color="var(--primary-color)"/> Predictive Restocking
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>AI top-selling insights</p>
          {trendingMeds.map((med, idx) => (
             <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.8rem 0', borderBottom: '1px solid var(--border-color)' }}>
               <div>
                 <strong>{med.name}</strong><br/>
                 <small style={{ color: 'var(--text-secondary)' }}>{med.company}</small>
               </div>
               <div style={{ textAlign: 'right' }}>
                 <strong style={{ color: 'var(--success-color)' }}>{med.totalSold} sold</strong><br/>
                 <small style={{ color: 'var(--primary-color)', cursor: 'pointer' }}>+ Order</small>
               </div>
             </div>
          ))}
          {trendingMeds.length === 0 && <p style={{ color: 'var(--text-secondary)' }}>No sales data yet.</p>}
        </div>
      </div>

      {printInvoice && (
        <div className="print-area invoice-box print-only">
          <div id="invoice-print-area" style={{ padding: '1.5rem', background: '#fff', color: '#000', fontFamily: '"Courier New", Courier, monospace', border: '1px solid #ccc', minWidth: '100%', fontSize: '0.85rem' }}>
            {/* INVOICE HEADER */}
            <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '0.8rem', marginBottom: '0.8rem' }}>
              <h2 style={{ margin: 0, textTransform: 'uppercase', fontSize: '1.4rem', letterSpacing: '1px' }}>{profile?.storeName || 'YOUR PHARMACY NAME'}</h2>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>{profile?.address || 'Please set your address in Settings'}</p>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>Phone: {profile?.phone || 'Not Set'} | Email: {profile?.email || 'Not Set'}</p>
            </div>

            {/* INVOICE META */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem', borderBottom: '1px solid #000', paddingBottom: '0.8rem' }}>
              <div>
                <strong style={{ display: 'block', marginBottom: '0.2rem' }}>Billed To:</strong>
                <div>{printInvoice.customerName || 'Walk-in Customer'}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong style={{ display: 'block', marginBottom: '0.2rem', fontSize: '1rem' }}>TAX INVOICE (REPRINT)</strong>
                <div>Invoice No: <strong>INV-{printInvoice.id.toString().padStart(5, '0')}</strong></div>
                <div>GSTIN: {profile?.gstin || 'Not Set'}</div>
                <div>D.L. No.: {profile?.dlNumber || 'Not Set'}</div>
                <div>Date: {new Date(printInvoice.date).toLocaleDateString()}</div>
                <div>Time: {new Date(printInvoice.date).toLocaleTimeString()}</div>
              </div>
            </div>

            {/* ITEMS TABLE */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #000', borderTop: '2px solid #000' }}>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderRight: '1px solid #ccc', color: '#000', background: 'transparent' }}>S.N</th>
                  <th style={{ padding: '0.5rem', textAlign: 'left', borderRight: '1px solid #ccc', color: '#000', background: 'transparent' }}>Product Description</th>
                  <th style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc', color: '#000', background: 'transparent' }}>Qty</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right', borderRight: '1px solid #ccc', color: '#000', background: 'transparent' }}>Rate</th>
                  <th style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc', color: '#000', background: 'transparent' }}>GST</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right', color: '#000', background: 'transparent' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {(!printInvoice.items || printInvoice.items.length === 0) ? (
                  <tr><td colSpan="6" style={{ padding: '2rem', textAlign: 'center', color: '#888' }}>-- No Items --</td></tr>
                ) : (
                  printInvoice.items.map((item, idx) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid #eee' }}>
                      <td style={{ padding: '0.5rem', borderRight: '1px solid #ccc' }}>{idx + 1}</td>
                      <td style={{ padding: '0.5rem', borderRight: '1px solid #ccc' }}>
                        <strong>{item.name}</strong><br/>
                        <small>{item.company}</small>
                      </td>
                      <td style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>{item.quantity}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', borderRight: '1px solid #ccc' }}>{item.price?.toFixed(2)}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'center', borderRight: '1px solid #ccc' }}>{item.taxRate || 0}%</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 'bold' }}>{((item.price || 0) * (item.quantity || 0)).toFixed(2)}</td>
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
                    <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>₹{(printInvoice.subtotal || 0).toFixed(2)}</td>
                  </tr>
                  {(printInvoice.discountPercent > 0 || printInvoice.discountAmount > 0) && (
                    <tr>
                      <td style={{ padding: '0.3rem 0' }}>Discount ({printInvoice.discountPercent || 0}%):</td>
                      <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>- ₹{(printInvoice.discountAmount || 0).toFixed(2)}</td>
                    </tr>
                  )}
                  <tr>
                    <td style={{ padding: '0.3rem 0' }}>GST Tax:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>+ ₹{(printInvoice.taxAmount || 0).toFixed(2)}</td>
                  </tr>
                  <tr style={{ borderTop: '2px solid #000', fontSize: '1.1rem', fontWeight: 'bold' }}>
                    <td style={{ padding: '0.5rem 0' }}>Grand Total:</td>
                    <td style={{ padding: '0.5rem 0', textAlign: 'right' }}>₹{(printInvoice.total || 0).toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '0.3rem 0' }}>Amount Paid:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right' }}>₹{(printInvoice.amountPaid !== undefined ? printInvoice.amountPaid : (printInvoice.total || 0)).toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td style={{ padding: '0.3rem 0', color: (printInvoice.dueAmount || 0) > 0 ? '#ef4444' : 'inherit' }}>Balance Due:</td>
                    <td style={{ padding: '0.3rem 0', textAlign: 'right', color: (printInvoice.dueAmount || 0) > 0 ? '#ef4444' : 'inherit', fontWeight: (printInvoice.dueAmount || 0) > 0 ? 'bold' : 'normal' }}>₹{(printInvoice.dueAmount || 0).toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* FOOTER & TERMS */}
            <div style={{ marginTop: '1.5rem', borderTop: '1px dashed #ccc', paddingTop: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '0.75rem' }}>
              <div>
                <strong>Terms & Conditions:</strong>
                <ol style={{ margin: '0.5rem 0', paddingLeft: '1.2rem' }}>
                  {(profile?.invoiceTerms !== undefined ? profile.invoiceTerms : '1. Goods once sold will not be taken back or exchanged.\n2. All disputes subject to local jurisdiction.\n3. Please consult your physician before use.')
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
      )}
    </div>
  );
};

export default Dashboard;
