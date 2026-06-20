import { useState, useEffect } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Inventory from './pages/Inventory';
import Billing from './pages/Billing';
import Settings from './pages/Settings';
import Orders from './pages/Orders';
import Returns from './pages/Returns';
import Customers from './pages/Customers';
import Suppliers from './pages/Suppliers';
import Subscription from './pages/Subscription';
import Login from './pages/Login';
import Register from './pages/Register';
import Support from './pages/Support';
import SuperAdmin from './pages/SuperAdmin';
import './index.css';
import { MoreVertical, Lock } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';

export const ADMIN_EMAILS = ['sanan@gmail.com', 'admin@univecel.com', 'univecel@gmail.com', 'admin@gmail.com'];

// Protect routes so only logged in users can see them
const PrivateRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return <div>Loading Auth...</div>;
  if (!currentUser) return <Navigate to="/login" replace />;
  return children;
};

// Protect routes so only ADMIN users can see them
const AdminRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return <div>Loading Auth...</div>;
  if (!currentUser) return <Navigate to="/login" replace />;
  
  if (!ADMIN_EMAILS.includes(currentUser.email?.toLowerCase())) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

// Protect routes so only users with an ACTIVE subscription can see them
const SubscriptionRoute = ({ children }) => {
  const { currentUser, userData, loading } = useAuth();
  if (loading) return <div>Loading Subscription info...</div>;
  if (!currentUser) return <Navigate to="/login" replace />;
  
  // Admins bypass subscription block
  if (ADMIN_EMAILS.includes(currentUser.email?.toLowerCase())) {
    return children;
  }
  
  // Check if subscription is valid
  const hasActiveSubscription = userData?.subscription?.status === 'active' && 
                                new Date(userData?.subscription?.expiryDate) > new Date();

  if (!hasActiveSubscription) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', width: '100%', background: 'linear-gradient(135deg, #111827, #374151)' }}>
        
        {/* Advertisement Card - Compact Horizontal */}
        <div style={{ position: 'relative', background: '#ffffff', borderRadius: '16px', overflow: 'hidden', maxWidth: '550px', width: '95%', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', animation: 'popIn 0.5s ease-out' }}>
          
          {/* Top Graphic Banner - VERY SLIM */}
          <div style={{ background: 'linear-gradient(to right, #ef4444, #f97316)', padding: '0.8rem 1.5rem', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: '900', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem', letterSpacing: '1px' }}>
              <span>⚡</span> FLASH SALE: 90% OFF
            </div>
            <div style={{ background: 'rgba(255,255,255,0.25)', padding: '0.2rem 0.6rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', backdropFilter: 'blur(4px)' }}>
              TRIAL EXPIRED
            </div>
          </div>
          
          {/* Content Area - FLEX ROW */}
          <div style={{ display: 'flex', padding: '1.5rem', gap: '1.5rem', flexWrap: 'wrap' }}>
            
            {/* Left Side: Offer & Action */}
            <div style={{ flex: '1 1 200px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <h2 style={{ fontSize: '1.1rem', color: '#1f2937', margin: '0 0 0.4rem 0', fontWeight: '800' }}>1-Year Premium Plan</h2>
              <p style={{ color: '#6b7280', fontSize: '0.8rem', marginBottom: '1rem', lineHeight: '1.4' }}>Keep your pharmacy running smoothly with unlimited cloud sync.</p>
              
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '1.2rem' }}>
                <span style={{ color: '#10b981', fontSize: '2.5rem', fontWeight: '900', lineHeight: 1 }}>₹199</span>
                <span style={{ textDecoration: 'line-through', color: '#94a3b8', fontSize: '0.9rem', fontWeight: '600' }}>₹1999/yr</span>
              </div>
              
              <button 
                onClick={() => window.location.href = '#/subscription'} 
                style={{ width: '100%', padding: '0.8rem', background: '#10b981', color: 'white', border: 'none', borderRadius: '8px', fontSize: '1rem', fontWeight: '800', cursor: 'pointer', boxShadow: '0 4px 14px 0 rgba(16, 185, 129, 0.4)', transition: 'all 0.2s', textTransform: 'uppercase' }}
                onMouseOver={(e) => { e.target.style.transform = 'translateY(-2px)'; e.target.style.background = '#059669'; }}
                onMouseOut={(e) => { e.target.style.transform = 'translateY(0)'; e.target.style.background = '#10b981'; }}
              >
                Claim Offer 🚀
              </button>
            </div>
            
            {/* Right Side: Features & Timer */}
            <div style={{ flex: '1 1 200px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: '12px', padding: '1rem' }}>
              <ul style={{ listStyle: 'none', padding: 0, margin: '0', textAlign: 'left' }}>
                <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.8rem', color: '#475569', fontSize: '0.85rem', fontWeight: '600' }}>
                  <div style={{ background: '#dcfce7', color: '#16a34a', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>✔</div> Unlimited Devices
                </li>
                <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.8rem', color: '#475569', fontSize: '0.85rem', fontWeight: '600' }}>
                  <div style={{ background: '#dcfce7', color: '#16a34a', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>✔</div> Cloud Auto-Backup
                </li>
                <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#475569', fontSize: '0.85rem', fontWeight: '600' }}>
                  <div style={{ background: '#dcfce7', color: '#16a34a', borderRadius: '50%', width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>✔</div> Premium Features
                </li>
              </ul>
              
              <div style={{ marginTop: '1rem', padding: '0.5rem', background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '6px', fontSize: '0.75rem', color: '#ef4444', fontWeight: '700', textAlign: 'center', animation: 'pulse 2s infinite' }}>
                 ⏳ Offer ends in 24h
              </div>
            </div>

          </div>
        </div>
        
        <style>
          {`
            @keyframes popIn {
              0% { opacity: 0; transform: scale(0.9) translateY(20px); }
              100% { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes pulse {
              0% { opacity: 1; }
              50% { opacity: 0.6; }
              100% { opacity: 1; }
            }
          `}
        </style>
      </div>
    );
  }
  
  return children;
};

// Layout for inside the app (with sidebar)
const AppLayout = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { userData } = useAuth();
  
  const storeName = userData?.storeName || 'PharmaSys';

  return (
    <div className="app-container">
      {isSidebarOpen && (
        <div className="sidebar-overlay open" onClick={() => setIsSidebarOpen(false)}></div>
      )}
      <Sidebar isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <div className="mobile-header no-print">
          <h2 style={{ fontSize: '1.2rem', margin: 0, color: 'var(--primary-color)' }}>{storeName.toUpperCase()}</h2>
          <button className="mobile-menu-btn" onClick={() => setIsSidebarOpen(true)}>
            <MoreVertical size={28} />
          </button>
        </div>
        <main className="main-content">
          {children}
        </main>
      </div>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/subscription" element={
          <PrivateRoute>
            <Subscription />
          </PrivateRoute>
        } />

          {/* Protected Routes (Require Login) */}
          <Route path="/" element={<Navigate to="/inventory" replace />} />
          
          <Route path="/dashboard" element={<PrivateRoute><SubscriptionRoute><AppLayout><Dashboard /></AppLayout></SubscriptionRoute></PrivateRoute>} />
          <Route path="/inventory" element={<PrivateRoute><SubscriptionRoute><AppLayout><Inventory /></AppLayout></SubscriptionRoute></PrivateRoute>} />
          <Route path="/billing" element={<PrivateRoute><SubscriptionRoute><AppLayout><Billing /></AppLayout></SubscriptionRoute></PrivateRoute>} />
          <Route path="/orders" element={<PrivateRoute><SubscriptionRoute><AppLayout><Orders /></AppLayout></SubscriptionRoute></PrivateRoute>} />
          <Route path="/returns" element={<PrivateRoute><SubscriptionRoute><AppLayout><Returns /></AppLayout></SubscriptionRoute></PrivateRoute>} />
          <Route path="/customers" element={<PrivateRoute><SubscriptionRoute><AppLayout><Customers /></AppLayout></SubscriptionRoute></PrivateRoute>} />
          <Route path="/suppliers" element={<PrivateRoute><SubscriptionRoute><AppLayout><Suppliers /></AppLayout></SubscriptionRoute></PrivateRoute>} />
          <Route path="/settings" element={<PrivateRoute><AppLayout><Settings /></AppLayout></PrivateRoute>} />
          
          <Route path="/support" element={<PrivateRoute><AppLayout><Support /></AppLayout></PrivateRoute>} />
          <Route path="/superadmin" element={<AdminRoute><AppLayout><SuperAdmin /></AppLayout></AdminRoute>} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
