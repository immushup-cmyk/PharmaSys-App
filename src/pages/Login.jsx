import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { signInWithEmailAndPassword, sendPasswordResetEmail, RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { databaseService } from '../lib/databaseService';
import { Lock, Mail, AlertCircle, Phone } from 'lucide-react';

const Login = () => {
  const [loginMode, setLoginMode] = useState('email'); // 'email' | 'phone'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Failed to login. Check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    const digits = phone.replace(/[^0-9+]/g, '');
    const formattedPhone = digits.startsWith('+') ? digits : (digits.length === 10 ? `+91${digits}` : `+${digits}`);
    if (formattedPhone.length < 11) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }

    setLoading(true);
    try {
      if (!window.recaptchaVerifier) {
        window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'invisible' });
      }
      const result = await signInWithPhoneNumber(auth, formattedPhone, window.recaptchaVerifier);
      setConfirmationResult(result);
    } catch (err) {
      if (window.recaptchaVerifier) {
        window.recaptchaVerifier.clear();
        window.recaptchaVerifier = null;
      }
      setError(err.message || 'Failed to send OTP. Ensure Phone Auth is enabled in Firebase Console.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!confirmationResult || !otp.trim()) return;
    setError('');
    setLoading(true);
    try {
      const cred = await confirmationResult.confirm(otp.trim());
      const user = cred.user;
      const existingProfile = await databaseService.getProfile(user.uid).catch(() => null);
      if (!existingProfile || !existingProfile.subscription) {
        const trialEndDate = new Date();
        trialEndDate.setDate(trialEndDate.getDate() + 7);
        await databaseService.createProfile(user.uid, {
          storeName: 'My Medical Store',
          phone: user.phoneNumber || phone,
          email: '',
          role: 'user',
          createdAt: new Date().toISOString(),
          subscription: {
            status: 'active',
            plan: 'trial',
            price: 0,
            expiryDate: trialEndDate.toISOString()
          }
        });
      }
      navigate('/');
    } catch (err) {
      setError(err.message || 'Invalid OTP. Please try again.');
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

      {/* Login Form (Right Side) */}
      <div className="auth-form-wrapper">
        <div className="glass-panel auth-card">
          <div className="auth-header">
          <div className="auth-icon-container" style={{ background: 'transparent', boxShadow: 'none' }}>
            <img src="./logo.png" alt="Logo" style={{ width: '32px', height: '32px', borderRadius: '8px', objectFit: 'cover' }} />
          </div>
          <h2 className="auth-title" style={{ fontSize: '1.5rem', marginBottom: '0.2rem' }}>Welcome Back</h2>
          <p className="auth-subtitle">Sign in to your shop's dashboard</p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
          <button
            type="button"
            className={`btn ${loginMode === 'email' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem' }}
            onClick={() => { setLoginMode('email'); setError(''); }}
          >
            Email Login
          </button>
          <button
            type="button"
            className={`btn ${loginMode === 'phone' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem' }}
            onClick={() => { setLoginMode('phone'); setError(''); }}
          >
            Phone OTP
          </button>
        </div>

        {loginMode === 'phone' ? (
          <form onSubmit={confirmationResult ? handleVerifyOtp : handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {error && (
              <div className="error-banner">
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{error}</span>
              </div>
            )}

            <div className="input-group">
              <label className="input-label">Mobile Number</label>
              <div style={{ position: 'relative' }}>
                <Phone size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
                <input
                  type="tel"
                  required
                  disabled={!!confirmationResult}
                  className="input-field"
                  style={{ width: '100%', paddingLeft: '2.5rem' }}
                  placeholder="10-digit mobile or +91..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            {confirmationResult && (
              <div className="input-group">
                <label className="input-label">Enter 6-Digit OTP</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  className="input-field"
                  style={{ width: '100%', letterSpacing: '4px', fontWeight: 'bold', textAlign: 'center' }}
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
              </div>
            )}

            <div id="recaptcha-container" />

            <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '0.8rem' }} disabled={loading}>
              {loading ? 'Please wait...' : (confirmationResult ? 'Verify & Sign In' : 'Send OTP')}
            </button>

            {confirmationResult && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%', padding: '0.5rem', fontSize: '0.85rem' }}
                onClick={() => { setConfirmationResult(null); setOtp(''); setError(''); }}
              >
                Change Number
              </button>
            )}
          </form>
        ) : (
        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {error && (
            <div className="error-banner">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{error}</span>
            </div>
          )}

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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="input-label">Password</label>
              <button
                type="button"
                className="auth-link"
                style={{ fontSize: '0.85rem', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                onClick={async () => {
                  const targetEmail = email.trim() || window.prompt('Enter your registered email address for password reset:');
                  if (!targetEmail) return;
                  try {
                    await sendPasswordResetEmail(auth, targetEmail.trim());
                    alert(`Password reset link sent to ${targetEmail.trim()}. Check your inbox/spam folder.`);
                  } catch (err) {
                    setError(err.message || 'Failed to send password reset email.');
                  }
                }}
              >
                Forgot password?
              </button>
            </div>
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
            {loading ? 'Signing in...' : 'Sign In'}
          </button>

          <button 
            type="button" 
            className="btn btn-secondary" 
            style={{ width: '100%', padding: '0.8rem', backgroundColor: 'transparent', color: 'var(--text-primary)', border: '1px solid var(--border-color)', marginTop: '0.5rem' }}
            disabled={loading}
            onClick={async () => {
              setError('');
              setLoading(true);
              try {
                await signInWithEmailAndPassword(auth, 'demo@pharmasys.com', 'demo123');
                navigate('/');
              } catch {
                setError('Failed to login with demo account.');
              } finally {
                setLoading(false);
              }
            }}
          >
            🚀 Quick Demo Login
          </button>
        </form>
        )}

        <div className="auth-divider">New to PharmaSys?</div>

        <div className="auth-footer" style={{ marginTop: '0.5rem' }}>
          <Link to="/register" className="btn btn-secondary" style={{ width: '100%', padding: '0.6rem' }}>
            Create an Account
          </Link>
        </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
