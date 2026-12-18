import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  RotateCcw, 
  Users, 
  Truck, 
  Settings,
  LogOut,
  CreditCard,
  LifeBuoy,
  ShieldAlert,
  IndianRupee,
  Moon,
  Sun,
  FileSpreadsheet
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSuperAdminUser } from '../App';

const Sidebar = ({ isOpen, setIsOpen }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { userData, currentUser, logout } = useAuth(); // getting profile info
  const [theme, setTheme] = useState(document.documentElement.getAttribute('data-theme') || 'light');

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    document.documentElement.setAttribute('data-theme', newTheme);
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (error) {
      console.error("Logout error", error);
    }
  };

  const isAdmin = isSuperAdminUser(currentUser, userData);

  const menuItems = [
    { path: '/dashboard', id: 'tour-dashboard', icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
    { path: '/inventory', id: 'tour-inventory', icon: <Package size={20} />, label: 'Inventory' },
    { path: '/billing', id: 'tour-billing', icon: <ShoppingCart size={20} />, label: 'Billing / POS' },
    { path: '/orders', icon: <ShoppingCart size={20} />, label: 'Auto Orders' },
    { path: '/returns', icon: <RotateCcw size={20} />, label: 'Returns' },
    { path: '/customers', icon: <Users size={20} />, label: 'Customers' },
    { path: '/suppliers', icon: <Truck size={20} />, label: 'Suppliers' },
    { path: '/expenses', icon: <IndianRupee size={20} />, label: 'Expenses' },
    { path: '/tax-returns', icon: <FileSpreadsheet size={20} />, label: 'Tax & Returns' },
    { path: '/settings', icon: <Settings size={20} />, label: 'Settings' },
    { path: '/support', icon: <LifeBuoy size={20} />, label: 'Help & Support' }
  ];

  const storeName = userData?.storeName || 'PharmaSys';

  return (
    <div className={`glass-panel no-print sidebar ${isOpen ? 'open' : ''}`}>
      <div style={{ marginBottom: '2rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
        <img src="./logo.png" alt="PharmaSys Logo" style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }} />
        <h2 style={{ color: 'var(--primary-color)', fontSize: '1.2rem', fontWeight: '800', margin: 0 }}>
          {storeName.toUpperCase()}
        </h2>
      </div>

      <nav style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        gap: '0.5rem', 
        flex: 1, 
        overflowY: 'auto',
        overflowX: 'hidden',
        paddingRight: '0.5rem',
        marginBottom: '1rem'
      }} className="sidebar-nav">
        {menuItems.map((item) => (
          <Link
            key={item.label}
            id={item.id}
            to={item.path}
            onClick={() => {
              if (setIsOpen) setIsOpen(false);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.8rem',
              padding: '0.8rem 1rem',
              borderRadius: '8px',
              textDecoration: 'none',
              color: location.pathname === item.path ? 'white' : 'var(--text-secondary)',
              backgroundColor: location.pathname === item.path ? 'var(--primary-color)' : 'transparent',
              fontWeight: location.pathname === item.path ? '600' : '500',
              transition: 'all 0.2s ease',
              boxShadow: location.pathname === item.path ? '0 4px 14px 0 rgba(59, 130, 246, 0.39)' : 'none'
            }}
          >
            {item.icon}
            {item.label}
          </Link>
        ))}

        {/* Super Admin Conditional Link */}
        {isAdmin && (
          <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
            <Link
              to="/superadmin"
              onClick={() => setIsOpen && setIsOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.8rem',
                padding: '0.8rem 1rem',
                borderRadius: '8px',
                textDecoration: 'none',
                color: 'white',
                backgroundColor: 'var(--danger-color)',
                fontWeight: 'bold',
                transition: 'all 0.2s ease',
                boxShadow: '0 4px 14px 0 rgba(239, 68, 68, 0.39)'
              }}
            >
              <ShieldAlert size={20} />
              👑 Super Admin
            </Link>
          </div>
        )}
      </nav>

      <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <button 
          id="tour-theme"
          onClick={toggleTheme}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', background: 'transparent', border: 'none', color: 'var(--text-secondary)', padding: '0.5rem', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', fontSize: '1rem' }} 
          className="hover-bg"
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
        </button>
        <Link to="/subscription" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none', color: 'var(--text-secondary)', padding: '0.5rem', borderRadius: '8px' }} className="hover-bg">
          <CreditCard size={18} /> Manage Subscription
        </Link>
        <button 
          onClick={handleLogout} 
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', width: '100%', background: 'transparent', border: 'none', color: 'var(--danger-color)', padding: '0.5rem', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', fontSize: '1rem' }} 
          className="hover-bg"
        >
          <LogOut size={18} /> Logout
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
