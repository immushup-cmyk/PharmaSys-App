import { useState, useEffect } from 'react';
import { IndianRupee, Package, ShoppingCart, TrendingUp, Users, Printer } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Dashboard = () => {
  const { currentUser } = useAuth();
  const [stats, setStats] = useState({
    totalSales: 0,
    totalOrders: 0,
    totalMedicines: 0,
    lowStock: 0,
    totalCustomers: 0
  });

  const [recentInvoices, setRecentInvoices] = useState([]);
  const [salesData, setSalesData] = useState([]);
  const [taxData, setTaxData] = useState({ totalTax: 0, totalDiscount: 0 });
  const [printInvoice, setPrintInvoice] = useState(null);
  const [profile, setProfile] = useState({});
  const [taxData, setTaxData] = useState({ totalTax: 0, totalDiscount: 0 });

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

  useEffect(() => {
    const fetchStats = async () => {
      if (!currentUser) return;
      
      const invoices = await databaseService.getInvoices(currentUser.uid);
      const medicines = await databaseService.getMedicines(currentUser.uid);
      const customers = await databaseService.getCustomers(currentUser.uid);
      const profileData = await databaseService.getProfile(currentUser.uid);
      setProfile(profileData);

      const totalSales = invoices.reduce((acc, inv) => acc + (inv.total || 0), 0);
      const totalTax = invoices.reduce((acc, inv) => acc + (inv.taxAmount || 0), 0);
      const totalDiscount = invoices.reduce((acc, inv) => acc + (inv.discountAmount || 0), 0);
      
      const lowStockCount = medicines.filter(m => (m.stock > 0 || m.buyPrice > 0) && m.stock < 300).length;

      setStats({
        totalSales,
        totalOrders: invoices.length,
        totalMedicines: medicines.length,
        lowStock: lowStockCount,
        totalCustomers: customers.length
      });

      setTaxData({ totalTax, totalDiscount });

      // Get recent 5 invoices (already ordered desc from service)
      setRecentInvoices(invoices.slice(0, 5));

      // Mocking Last 7 Days Sales Data for Chart
      const mockSalesData = [
        { name: 'Mon', sales: totalSales * 0.1 },
        { name: 'Tue', sales: totalSales * 0.15 },
        { name: 'Wed', sales: totalSales * 0.05 },
        { name: 'Thu', sales: totalSales * 0.2 },
        { name: 'Fri', sales: totalSales * 0.25 },
        { name: 'Sat', sales: totalSales * 0.15 },
        { name: 'Sun', sales: totalSales * 0.1 } 
      ];
      setSalesData(mockSalesData);
    };

    fetchStats();
  }, [currentUser]);

  const pieData = [
    { name: 'Net Revenue', value: stats.totalSales - taxData.totalTax },
    { name: 'GST Collected', value: taxData.totalTax }
  ];

  const handleReprint = (inv) => {
    setPrintInvoice(inv);
    setTimeout(() => window.print(), 200);
  };

  return (
    <div className={printInvoice ? 'no-print-wrapper' : ''}>
      <h1 style={{ marginBottom: '2rem' }}>PRO Analytics Dashboard</h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ background: 'rgba(59, 130, 246, 0.1)', padding: '1rem', borderRadius: '50%', color: 'var(--primary-color)' }}>
            <IndianRupee size={28} />
          </div>
          <div>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Total Sales Revenue</p>
            <h2 style={{ margin: '0.2rem 0 0 0' }}>₹{stats.totalSales.toFixed(2)}</h2>
          </div>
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

      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <h3 style={{ marginTop: 0, marginBottom: '1.5rem' }}>Recent Invoices</h3>
        {recentInvoices.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice ID</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Subtotal (₹)</th>
                <th>GST Tax (₹)</th>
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
                  <td>₹{(inv.subtotal || 0).toFixed(2)}</td>
                  <td style={{ color: 'var(--warning-color)' }}>₹{(inv.taxAmount || 0).toFixed(2)}</td>
                  <td style={{ fontWeight: 'bold' }}>₹{inv.total.toFixed(2)}</td>
                  <td className="no-print">
                    <button className="btn" style={{ padding: '0.2rem', color: 'var(--primary-color)', background: 'transparent', border: 'none' }} onClick={() => handleReprint(inv)} title="Reprint Invoice">
                      <Printer size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p style={{ color: 'var(--text-secondary)' }}>No recent invoices found. Go to POS to generate a bill.</p>
        )}
      </div>

      {printInvoice && (
        <div className="print-area invoice-box print-only">
          <div id="invoice-print-area" style={{ padding: '1.5rem', background: '#fff', color: '#000', fontFamily: '"Courier New", Courier, monospace', border: '1px solid #ccc', minWidth: '100%', fontSize: '0.85rem' }}>
            {/* INVOICE HEADER */}
            <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '0.8rem', marginBottom: '0.8rem' }}>
              <h2 style={{ margin: 0, textTransform: 'uppercase', fontSize: '1.4rem', letterSpacing: '1px' }}>{profile?.storeName || 'YOUR PHARMACY NAME'}</h2>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>{profile?.address || 'Please set your address in Settings'}</p>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem' }}>Phone: {profile?.phone || 'Not Set'} | Email: {profile?.email || 'Not Set'}</p>
              <p style={{ margin: '0.2rem 0', fontSize: '0.8rem', fontWeight: 'bold' }}>
                GSTIN: {profile?.gstin || 'Not Set'} | D.L. No.: {profile?.dlNumber || 'Not Set'}
              </p>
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
      )}
    </div>
  );
};

export default Dashboard;
