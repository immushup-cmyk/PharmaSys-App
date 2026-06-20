const fs = require('fs');

const files = [
  'src/pages/Inventory.jsx',
  'src/pages/Dashboard.jsx',
  'src/pages/Billing.jsx',
  'src/pages/Orders.jsx',
  'src/pages/Customers.jsx',
  'src/pages/Suppliers.jsx',
  'src/pages/Returns.jsx'
];

files.forEach(file => {
  if (fs.existsSync(file)) {
    let content = fs.readFileSync(file, 'utf8');
    content = content.replace(/firestoreService/g, 'databaseService');
    content = content.replace(/import \{ databaseService \} from '\.\.\/lib\/databaseService';\nimport \{ databaseService \} from '\.\.\/lib\/databaseService';/g, "import { databaseService } from '../lib/databaseService';");
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Updated ${file}`);
  }
});
