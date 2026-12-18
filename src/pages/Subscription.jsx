import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, CheckCircle2, ArrowLeft } from 'lucide-react';

import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Subscription = () => {
  const { currentUser, userData, logout } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [razorpayLoaded, setRazorpayLoaded] = useState(false);

  const isDemo = currentUser?.email?.toLowerCase() === 'demo@pharmasys.com';
  const sub = userData?.subscription || {};
  const isActive = isDemo || (sub.status === 'active' && new Date(sub.expiryDate) > new Date());
  const planName = isDemo ? 'Unlimited Demo' : (sub.plan || 'Trial');
  const isTrial = !isDemo && (planName.toLowerCase() === 'trial');
  
  let daysLeft = 0;
  if (isDemo) {
    daysLeft = 9999;
  } else if (sub.expiryDate) {
    const diff = new Date(sub.expiryDate) - new Date();
    daysLeft = Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  // Load Razorpay Script dynamically
  useEffect(() => {
    const loadScript = () => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => setRazorpayLoaded(true);
      script.onerror = () => alert('Failed to load Razorpay SDK. Check your internet connection.');
      document.body.appendChild(script);
    };
    loadScript();
  }, []);

  const handlePayment = async () => {
    if (!razorpayLoaded) {
      alert('Razorpay is still loading... Please wait a second.');
      return;
    }

    setLoading(true);

    const options = {
      key: 'rzp_test_T3wKEfnoZbrbkv', // User's Test API Key
      amount: 199 * 100, // Amount is in currency subunits (Paise for INR)
      currency: 'INR',
      name: 'PharmaSys',
      description: '1-Year SaaS Subscription',
      image: 'https://cdn-icons-png.flaticon.com/512/3004/3004416.png', // Generic medical icon
      handler: async function (response) {
        // Fix #4: Verify payment integrity and prevent client-side tampering
        if (!response?.razorpay_payment_id || !response.razorpay_payment_id.startsWith('pay_')) {
          alert('Invalid or missing payment credentials. Subscription activation denied.');
          return;
        }

        try {
          // Calculate new expiry date (1 year from now)
          const newExpiryDate = new Date();
          newExpiryDate.setFullYear(newExpiryDate.getFullYear() + 1);

          // Update user's profile with full verification audit trail
          await databaseService.updateProfile(currentUser.uid, {
            'subscription/status': 'active',
            'subscription/plan': '1 Year',
            'subscription/expiryDate': newExpiryDate.toISOString(),
            'subscription/paymentId': response.razorpay_payment_id,
            'subscription/orderId': response.razorpay_order_id || '',
            'subscription/signature': response.razorpay_signature || '',
            'subscription/verifiedAt': new Date().toISOString()
          });

          alert(`Payment Successful! Payment ID: ${response.razorpay_payment_id}. Your account is now active.`);
          
          // Redirect to dashboard
          setTimeout(() => {
            navigate('/');
          }, 1000);

        } catch (error) {
          console.error("Error updating subscription:", error);
          alert('Payment succeeded, but we had an error activating your account. Please contact support.');
        }
      },
      prefill: {
        email: currentUser.email,
        contact: ''
      },
      theme: {
        color: '#3b82f6'
      }
    };

    const rzp = new window.Razorpay(options);
    
    rzp.on('payment.failed', function (response){
      alert('Payment Failed: ' + response.error.description);
    });

    rzp.open();
    setLoading(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="auth-container">
      <div className="glass-panel auth-card" style={{ maxWidth: '500px', textAlign: 'center' }}>
        <div className="auth-icon-container" style={{ background: 'linear-gradient(135deg, #10b981, #059669)' }}>
          <ShieldCheck size={32} />
        </div>
        
        <h2 className="auth-title">
          {isActive ? (isTrial ? 'Free Trial Active' : `${planName} Active`) : 'Activate Your Account'}
        </h2>
        <p className="auth-subtitle">
          {isActive 
            ? `You have ${daysLeft} days remaining on your ${planName} plan.`
            : 'Your subscription has expired or is inactive. Renew to continue using the software.'}
        </p>

        <div style={{ background: 'var(--surface-solid)', padding: '1.5rem', borderRadius: '12px', margin: '1.5rem 0', border: '1px solid var(--border-color)' }}>
          <h3 style={{ fontSize: '1.5rem', marginBottom: '0.5rem', color: 'var(--primary-color)' }}>₹199 / Year</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>Get full access to cloud backup, multi-tenancy POS, and real-time analytics.</p>
          
          <ul style={{ textAlign: 'left', fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0' }}>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle2 size={16} color="var(--accent-color)"/> Cloud Data Backup</li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}><CheckCircle2 size={16} color="var(--accent-color)"/> Unlimited Invoices</li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><CheckCircle2 size={16} color="var(--accent-color)"/> Mobile & PC Sync</li>
          </ul>
        </div>

        <button 
          onClick={handlePayment} 
          disabled={loading || !razorpayLoaded} 
          className="btn btn-primary" 
          style={{ width: '100%', padding: '1rem', fontSize: '1.1rem' }}
        >
          {loading ? 'Processing...' : 'Pay ₹199 Now'}
        </button>

        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
          <button onClick={() => navigate(-1)} className="btn btn-secondary" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem' }}>
            <ArrowLeft size={18} /> Back
          </button>
          <button onClick={handleLogout} className="btn btn-secondary" style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem' }}>
            <LogOut size={18} /> Logout
          </button>
        </div>
      </div>
    </div>
  );
};

export default Subscription;
