const fs = require('fs');

function updateFile(file) {
  if (!fs.existsSync(file)) return;
  let content = fs.readFileSync(file, 'utf8');
  // We want to change `m.stock > 0` to `(m.stock > 0 || m.buyPrice > 0)` 
  // to ensure that items that hit exactly 0 stock but have a buy price don't disappear.
  content = content.replace(/m\.stock > 0 && m\.stock < 100/g, '(m.stock > 0 || m.buyPrice > 0) && m.stock < 100');
  content = content.replace(/m\.stock > 0 && m\.stock < 300/g, '(m.stock > 0 || m.buyPrice > 0) && m.stock < 300');
  content = content.replace(/m\.stock > 0 \?\n/g, '(m.stock > 0 || m.buyPrice > 0) ?\n'); // wait, the syntax was: allMeds.filter(m => m.stock > 0)
  content = content.replace(/allMeds\.filter\(m => m\.stock > 0\)/g, 'allMeds.filter(m => (m.stock > 0 || m.buyPrice > 0))');
  content = content.replace(/medicines\.filter\(m => m\.stock > 0 &&/g, 'medicines.filter(m => (m.stock > 0 || m.buyPrice > 0) &&');
  fs.writeFileSync(file, content, 'utf8');
  console.log(`Updated ${file}`);
}

['src/pages/Inventory.jsx', 'src/pages/Dashboard.jsx', 'src/pages/Orders.jsx', 'src/pages/Billing.jsx'].forEach(updateFile);
