import { useState } from 'react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';
import { LifeBuoy, Send, MessageSquare } from 'lucide-react';

const Support = () => {
  const { currentUser, userData } = useAuth();
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!message.trim()) return;

    setIsSubmitting(true);
    try {
      await databaseService.addSupportTicket(
        currentUser.uid,
        currentUser.email,
        userData?.storeName || 'Unknown Store',
        userData?.phone || 'Not Provided',
        message
      );
      alert('Support ticket submitted successfully! Our team will contact you soon.');
      setMessage('');
    } catch (error) {
      alert('Failed to submit ticket: ' + error.message);
    }
    setIsSubmitting(false);
  };

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '2rem' }}>
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <LifeBuoy size={48} color="var(--primary-color)" style={{ marginBottom: '1rem' }} />
        <h1>Help & Support</h1>
        <p style={{ color: 'var(--text-secondary)' }}>Are you facing any issues with the software? Let us know and we will fix it for you immediately.</p>
      </div>

      <div className="glass-panel" style={{ padding: '2rem' }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: 0 }}>
          <MessageSquare size={20} /> Describe your problem
        </h3>
        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <textarea 
              className="input-field" 
              rows="6" 
              placeholder="e.g. My payment was deducted but subscription is still inactive..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
            />
          </div>
          <button 
            type="submit" 
            className="btn btn-primary" 
            style={{ width: '100%', padding: '1rem', display: 'flex', justifyContent: 'center', gap: '0.5rem' }}
            disabled={isSubmitting}
          >
            <Send size={18} /> {isSubmitting ? 'Sending...' : 'Submit Support Ticket'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Support;
