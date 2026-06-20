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
  ShieldCheck,
  LifeBuoy,
  ShieldAlert
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { signOut } from 'firebase/auth';
import { useAuth } from '../context/AuthContext';
import { ADMIN_EMAILS } from '../App';

const Sidebar = ({ isOpen, setIsOpen }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { userData, currentUser } = useAuth(); // getting profile info

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error("Logout error", error);
    }
  };

  const isAdmin = currentUser && ADMIN_EMAILS.includes(currentUser.email?.toLowerCase());

  const menuItems = [
    { path: '/dashboard', icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
    { path: '/inventory', icon: <Package size={20} />, label: 'Inventory' },
    { path: '/billing', icon: <ShoppingCart size={20} />, label: 'Billing / POS' },
    { path: '/orders', icon: <ShoppingCart size={20} />, label: 'Auto Orders' },
    { path: '/returns', icon: <RotateCcw size={20} />, label: 'Returns' },
    { path: '/customers', icon: <Users size={20} />, label: 'Customers' },
    { path: '/suppliers', icon: <Truck size={20} />, label: 'Suppliers' },
    { path: '/settings', icon: <Settings size={20} />, label: 'Settings' },
    { path: '/support', icon: <LifeBuoy size={20} />, label: 'Help & Support' }
  ];

  const storeName = userData?.storeName || 'PharmaSys';

  return (
    <div className={`glass-panel no-print sidebar ${isOpen ? 'open' : ''}`}>
      <div style={{ marginBottom: '2rem', textAlign: 'center' }}>
        <h2 style={{ color: 'var(--primary-color)', fontSize: '1.2rem', fontWeight: '800' }}>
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
            to={item.path}
            onClick={() => setIsOpen && setIsOpen(false)}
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
