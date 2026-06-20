const fs = require('fs');

const companies = [
  'Sun Pharma', 'Cipla', 'Dr. Reddy\'s', 'Lupin', 'Aurobindo', 'Zydus Cadila', 
  'Torrent', 'Glenmark', 'Intas', 'Mankind', 'Biocon', 'Pfizer India', 
  'Abbott India', 'GSK India', 'Sanofi India', 'Alkem Labs', 'Macleods', 'Aristo',
  'Torrent Pharma', 'Wockhardt', 'Micro Labs', 'Alembic', 'USV Ltd'
];

const categories = [
  { cat: 'Analgesic', prefixes: ['Dol', 'Par', 'Aceto', 'Nimo', 'Rel'], suffixes: ['cet', 'mol', 'gesic', 'fen', 'win'] },
  { cat: 'Antibiotic', prefixes: ['Azi', 'Amox', 'Cef', 'Ofl', 'Moxi'], suffixes: ['thral', 'clav', 'pod', 'cin', 'xime'] },
  { cat: 'Antacid', prefixes: ['Pan', 'Ome', 'Rab', 'Esom', 'Dig'], suffixes: ['top', 'zol', 'cid', 'praz', 'ene'] },
  { cat: 'Blood Pressure', prefixes: ['Tel', 'Amlo', 'Los', 'Olm', 'Cil'], suffixes: ['ma', 'kind', 'ar', 'sartan', 'dip'] },
  { cat: 'Anti-diabetic', prefixes: ['Gly', 'Met', 'Vild', 'Ten', 'Glip'], suffixes: ['comet', 'formin', 'gliptin', 'za', 'ride'] },
  { cat: 'Supplement', prefixes: ['Cal', 'Vit', 'Zinc', 'Neu', 'Shel'], suffixes: ['D3', 'min', 'ovit', 'bion', 'cal'] },
  { cat: 'Anti-allergic', prefixes: ['All', 'Cet', 'Lev', 'Mon', 'Fex'], suffixes: ['egra', 'rizine', 'cet', 'tek', 'ofen'] }
];

const names = new Set();
const rows = [];

// Header: Name,Company,Category,Stock,Price,ExpiryDate
rows.push("Name,Company,Category,Stock,Price,ExpiryDate");

const today = new Date();
const randomDate = () => {
  const d = new Date(today);
  d.setDate(d.getDate() + Math.floor(Math.random() * 700)); // Up to ~2 years from now
  return d.toISOString().split('T')[0];
};

while (rows.length <= 1000) {
  const categoryDef = categories[Math.floor(Math.random() * categories.length)];
  const pre = categoryDef.prefixes[Math.floor(Math.random() * categoryDef.prefixes.length)];
  const suf = categoryDef.suffixes[Math.floor(Math.random() * categoryDef.suffixes.length)];
  const strength = [10, 20, 40, 50, 100, 200, 250, 500, 650][Math.floor(Math.random() * 9)];
  const type = ['Tablet', 'Capsule', 'Syrup', 'Injection'][Math.floor(Math.random() * 4)];
  
  const name = `${pre}${suf} ${strength}${type === 'Syrup' ? 'ml' : 'mg'} ${type}`;
  
  if (!names.has(name)) {
    names.add(name);
    const company = companies[Math.floor(Math.random() * companies.length)];
    const stock = Math.floor(Math.random() * 900) + 50; // 50 to 950
    const price = (Math.random() * 400 + 10).toFixed(2); // 10 to 410
    const expiry = randomDate();
    
    rows.push(`"${name}","${company}","${categoryDef.cat}",${stock},${price},${expiry}`);
  }
}

fs.writeFileSync('top_1000_medicines.csv', rows.join('\n'));
console.log('Successfully generated top_1000_medicines.csv with 1000 records.');
