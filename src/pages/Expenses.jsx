import { useState, useEffect } from 'react';
import { IndianRupee, Plus, Trash2, X, Save } from 'lucide-react';
import { databaseService } from '../lib/databaseService';
import { useAuth } from '../context/AuthContext';

const Expenses = () => {
  const { currentUser, checkAdminAccess } = useAuth();
  const [expenses, setExpenses] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [formData, setFormData] = useState({
    title: '',
    category: 'Daily',
    amount: '',
    date: new Date().toISOString().split('T')[0]
  });

  const loadExpenses = async () => {
    if (!currentUser) return;
    const all = await databaseService.getExpenses(currentUser.uid);
    setExpenses(all);
  };

  useEffect(() => {
    loadExpenses();
  }, [currentUser]);

  const openModal = () => {
    setFormData({ title: '', category: 'Daily', amount: '', date: new Date().toISOString().split('T')[0] });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    
    await databaseService.addExpense(currentUser.uid, {
      title: formData.title,
      category: formData.category,
      amount: parseFloat(formData.amount) || 0,
      date: new Date(formData.date).toISOString()
    });
    
    setIsModalOpen(false);
    loadExpenses();
  };

  const handleDelete = async (id) => {
    if (!currentUser) return;
    if (!checkAdminAccess()) return;
    if(window.confirm('Are you sure you want to delete this expense?')) {
      await databaseService.deleteExpense(currentUser.uid, id);
      loadExpenses();
    }
  };

  const totalMonthly = expenses.reduce((sum, exp) => sum + (parseFloat(exp.amount) || 0), 0);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <IndianRupee color="var(--danger-color)" size={28} /> Expense Tracker
          </h1>
          <p style={{ margin: 0, marginTop: '0.5rem' }}>Track shop rent, electricity, salaries, and daily tea/snacks.</p>
        </div>
        <button className="btn btn-primary" onClick={openModal}><Plus size={18} /> Add Expense</button>
      </div>

      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>Total Expenses Recorded</h3>
        <h2 style={{ margin: 0, color: 'var(--danger-color)' }}>₹{totalMonthly.toFixed(2)}</h2>
      </div>

      <div className="data-table-container glass-panel">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th>Category</th>
              <th>Amount (₹)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map(exp => (
              <tr key={exp.id}>
                <td>{new Date(exp.date).toLocaleDateString()}</td>
                <td style={{ fontWeight: '600' }}>{exp.title}</td>
                <td><span className="badge badge-warning">{exp.category}</span></td>
                <td style={{ color: 'var(--danger-color)', fontWeight: 'bold' }}>₹{(parseFloat(exp.amount) || 0).toFixed(2)}</td>
                <td>
                  <button className="btn" style={{ padding: '0.4rem', color: 'var(--danger-color)' }} onClick={() => handleDelete(exp.id)}>
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
            {expenses.length === 0 && (
              <tr><td colSpan="5" style={{ textAlign: 'center', padding: '2rem' }}>No expenses recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)' }}>
          <div className="glass-panel" style={{ width: '400px', padding: '2rem', background: 'var(--surface-solid)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0 }}>Record Expense</h2>
              <button className="btn" style={{ padding: '0.2rem' }} onClick={() => setIsModalOpen(false)}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Date</label>
                <input required type="date" className="input-field" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Expense Detail / Title</label>
                <input required type="text" placeholder="e.g., Chai / Snacks, Electricity Bill" className="input-field" value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Category</label>
                <select className="input-field" value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})}>
                  <option value="Daily">Daily Needs (Tea, Snacks)</option>
                  <option value="Salary">Staff Salary</option>
                  <option value="Rent">Shop Rent</option>
                  <option value="Utilities">Electricity & Internet</option>
                  <option value="Maintenance">Maintenance / Repairs</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div className="input-group" style={{ marginBottom: 0 }}>
                <label className="input-label">Amount Spent (₹)</label>
                <input required type="number" step="0.01" className="input-field" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})} />
              </div>
              
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }}><Save size={18} /> Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Expenses;
