import { useState } from 'react';
import { ADMIN_EMAILS } from '../App';
import { Link, useNavigate } from 'react-router-dom';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { databaseService } from '../lib/databaseService';
import { Lock, Mail, AlertCircle, User } from 'lucide-react';

const Register = () => {
  const [storeName, setStoreName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    
    // Check if email is valid before proceeding
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Please enter a valid email address (e.g. user@gmail.com).');
      return;
    }

    // Fix #7: Prevent unauthorized registration with administrative accounts
    if (ADMIN_EMAILS.includes(email.toLowerCase().trim())) {
      setError('This email address is restricted and cannot be registered via public signup.');
      return;
    }

    setLoading(true);
    
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      
      // Calculate 7 days from now for the free trial
      const trialEndDate = new Date();
      trialEndDate.setDate(trialEndDate.getDate() + 7);

      // Setup Initial Store Profile in RTDB with unprivileged user role
      await databaseService.createProfile(user.uid, {
        storeName: storeName,
        email: email,
        role: 'user',
        createdAt: new Date().toISOString(),
        subscription: {
          status: 'active',
          plan: 'trial',
          price: 0,
          expiryDate: trialEndDate.toISOString()
        }
      });
      
      alert('Welcome! Your 7-Days Free Trial has been activated successfully.');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Failed to register account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      {/* Branding Section (Left Side) */}
      <div className="auth-branding">
        <div className="branding-logo">
          <img src="./logo.png" alt="PharmaSys Logo" style={{ width: '48px', height: '48px', borderRadius: '12px', objectFit: 'cover' }} />
          <h1 style={{ color: 'white', fontSize: '3rem', fontWeight: 'bold', margin: 0 }}>PharmaSys</h1>
        </div>
        <p style={{ color: 'rgba(255,255,255,0.9)', fontSize: '1.2rem', marginTop: '1rem', maxWidth: '450px', lineHeight: '1.6' }}>
          Advanced Medical Store Management System. Manage your inventory, billing, and taxes effortlessly in one place.
        </p>
      </div>

      {/* Registration Form (Right Side) */}
      <div className="auth-form-wrapper">
        <div className="glass-panel auth-card">
          <div className="auth-header">
          <div className="auth-icon-container" style={{ background: 'transparent', boxShadow: 'none' }}>
            <img src="./logo.png" alt="Logo" style={{ width: '32px', height: '32px', borderRadius: '8px', objectFit: 'cover' }} />
          </div>
          <h2 className="auth-title" style={{ fontSize: '1.5rem', marginBottom: '0.2rem' }}>Create Account</h2>
          <p className="auth-subtitle">Get started with PharmaSys</p>
        </div>

        <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {error && (
            <div className="error-banner">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{error}</span>
            </div>
          )}

          <div className="input-group">
            <label className="input-label">Store Name</label>
            <div style={{ position: 'relative' }}>
              <User size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
              <input
                type="text"
                required
                className="input-field"
                style={{ width: '100%', paddingLeft: '2.5rem' }}
                placeholder="e.g. My Pharmacy"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
              />
            </div>
          </div>

          <div className="input-group">
            <label className="input-label">Email Address</label>
            <div style={{ position: 'relative' }}>
              <Mail size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
              <input
                type="email"
                required
                className="input-field"
                style={{ width: '100%', paddingLeft: '2.5rem' }}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="input-group">
            <label className="input-label">Password</label>
            <div style={{ position: 'relative' }}>
              <Lock size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
              <input
                type="password"
                required
                className="input-field"
                style={{ width: '100%', paddingLeft: '2.5rem' }}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <button 
            type="submit" 
            className="btn btn-primary" 
            style={{ width: '100%', marginTop: '0.5rem', padding: '0.8rem' }}
            disabled={loading}
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <div className="auth-footer">
          <span style={{ color: 'var(--text-secondary)' }}>Already have an account? </span>
          <Link to="/login" className="auth-link">Log in instead</Link>
        </div>
        </div>
      </div>
    </div>
  );
};

export default Register;
