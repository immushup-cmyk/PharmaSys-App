const fs = require('fs');

// 1. Fix Inventory.jsx
let inv = fs.readFileSync('src/pages/Inventory.jsx', 'utf8');
// Rename costPrice to buyPrice
inv = inv.replace(/costPrice/g, 'buyPrice');
// Remove isPro condition from table header
inv = inv.replace(/\{isPro && <th>Cost Price \(₹\)<\/th>\}/g, '<th>Buy Price (₹)</th>');
inv = inv.replace(/\{isPro && <td style=\{\{ color: 'var\(--text-secondary\)' \}\}>₹\{\(med\.buyPrice \|\| 0\)\.toFixed\(2\)\}<\/td>\}/g, "<td style={{ color: 'var(--text-secondary)' }}>₹{(med.buyPrice || 0).toFixed(2)}</td>");
// Remove isPro condition from form input
inv = inv.replace(/\{isPro && \(\s*<div className="input-group" style=\{\{ flex: '1 1 100px', marginBottom: 0 \}\}>\s*<label className="input-label">Cost Price \(₹\)<\/label>\s*<input required type="number" step="0\.01" min="0" className="input-field" value=\{formData\.buyPrice\} onChange=\{e => setFormData\(\{\.\.\.formData, buyPrice: e\.target\.value\}\)\} \/>\s*<\/div>\s*\)\}/g, `<div className="input-group" style={{ flex: '1 1 100px', marginBottom: 0 }}>
                    <label className="input-label">Buy Price (₹)</label>
                    <input required type="number" step="0.01" min="0" className="input-field" value={formData.buyPrice} onChange={e => setFormData({...formData, buyPrice: e.target.value})} />
                  </div>`);
// Update filter logic
inv = inv.replace(
  `const filteredMeds = search.trim() === '' \n      ? allMeds \n      : allMeds.filter(m => m.name.toLowerCase().includes(search.toLowerCase()) || m.company.toLowerCase().includes(search.toLowerCase()));`,
  `const filteredMeds = search.trim() === '' \n      ? allMeds.filter(m => m.stock > 0) \n      : allMeds.filter(m => m.name.toLowerCase().includes(search.toLowerCase()) || m.company.toLowerCase().includes(search.toLowerCase()));`
);
fs.writeFileSync('src/pages/Inventory.jsx', inv, 'utf8');

// 2. Fix Dashboard.jsx (Low Stock logic)
let dash = fs.readFileSync('src/pages/Dashboard.jsx', 'utf8');
dash = dash.replace(
  `const lowStock = allMeds.filter(m => m.stock < 100).length;`,
  `const lowStock = allMeds.filter(m => m.stock > 0 && m.stock < 100).length;`
);
fs.writeFileSync('src/pages/Dashboard.jsx', dash, 'utf8');

// 3. Fix Orders.jsx (Auto Order logic)
let ord = fs.readFileSync('src/pages/Orders.jsx', 'utf8');
ord = ord.replace(
  `const lowStock = allMeds.filter(m => m.stock < 300);`,
  `const lowStock = allMeds.filter(m => m.stock > 0 && m.stock < 300);`
);
fs.writeFileSync('src/pages/Orders.jsx', ord, 'utf8');

// 4. Fix Billing.jsx (Search logic)
let bill = fs.readFileSync('src/pages/Billing.jsx', 'utf8');
bill = bill.replace(
  `const results = medicines.filter(m => (m.name || '').toLowerCase().includes(query)).slice(0, 10);`,
  `const results = medicines.filter(m => m.stock > 0 && (m.name || '').toLowerCase().includes(query)).slice(0, 10);`
);
fs.writeFileSync('src/pages/Billing.jsx', bill, 'utf8');

console.log('All files updated successfully!');
