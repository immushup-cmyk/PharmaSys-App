import Dexie from 'dexie';

export const db = new Dexie('UniversalMedicalStoreDB');

// Declare tables, IDs and indexes
db.version(3).stores({
  medicines: '++id, name, company, category, stock, expiryDate, lastPurchasedDate, taxRate',
  companies: '++id, name',
  invoices: '++id, date, total, customerName, customerId',
  customers: '++id, name, phone, balance, totalPurchases',
  suppliers: '++id, name, company, phone, balance',
  settings: 'key, value'
});

// Seed data
export const seedDatabase = async () => {
  const medicineCount = await db.medicines.count();
  if (medicineCount > 0) return; // Already seeded

  console.log('Seeding local offline database with preloaded data...');

  const companies = [
    { name: 'Sun Pharma' }, { name: 'Cipla' }, { name: 'Dr. Reddy\'s' }, 
    { name: 'Lupin' }, { name: 'Aurobindo' }, { name: 'Zydus Cadila' }, 
    { name: 'Torrent' }, { name: 'Glenmark' }, { name: 'Intas' }, 
    { name: 'Mankind' }
  ];
  await db.companies.bulkAdd(companies);

  const defaultCustomers = [
    { name: 'Walking Customer', phone: '', balance: 0, totalPurchases: 0 },
    { name: 'Rahul Sharma', phone: '9876543210', balance: 500, totalPurchases: 1200 },
    { name: 'Amit Singh', phone: '9123456780', balance: 0, totalPurchases: 450 }
  ];
  await db.customers.bulkAdd(defaultCustomers);

  const defaultSuppliers = [
    { name: 'Sanjay Distributors', company: 'Sun Pharma', phone: '8888888888', balance: 15000 },
    { name: 'Metro Pharma Agency', company: 'Multi-Brand', phone: '7777777777', balance: 5000 }
  ];
  await db.suppliers.bulkAdd(defaultSuppliers);

  // Preloaded medicines sample (Top Indian Medicines)
  const today = new Date();
  const nextYear = new Date();
  nextYear.setFullYear(today.getFullYear() + 1);
  const expiryDefault = nextYear.toISOString().split('T')[0];

  const medicines = [
    { name: 'Dolo 650 Tablet', company: 'Micro Labs', category: 'Analgesic', stock: 1200, price: 30.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Calpol 500 Tablet', company: 'GSK India', category: 'Analgesic', stock: 800, price: 15.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Azithral 500 Tablet', company: 'Alembic', category: 'Antibiotic', stock: 250, price: 119.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Augmentin 625 Duo Tablet', company: 'GSK India', category: 'Antibiotic', stock: 400, price: 200.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Pan 40 Tablet', company: 'Alkem Labs', category: 'Antacid', stock: 600, price: 130.00, taxRate: 5, expiryDate: expiryDefault },
    { name: 'Allegra 120mg Tablet', company: 'Sanofi India', category: 'Antihistamine', stock: 350, price: 180.00, taxRate: 5, expiryDate: expiryDefault },
    { name: 'Glycomet 500 Tablet', company: 'USV Ltd', category: 'Anti-diabetic', stock: 1500, price: 40.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Thyronorm 50mcg Tablet', company: 'Abbott India', category: 'Thyroid', stock: 800, price: 150.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Telma 40 Tablet', company: 'Glenmark', category: 'Blood Pressure', stock: 600, price: 210.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Ecosprin 75 Tablet', company: 'USV Ltd', category: 'Blood Thinner', stock: 2000, price: 5.00, taxRate: 12, expiryDate: expiryDefault },
    { name: 'Becosules Capsule', company: 'Pfizer India', category: 'Supplement', stock: 1500, price: 45.00, taxRate: 18, expiryDate: expiryDefault },
    { name: 'Volini Gel 30g', company: 'Sun Pharma', category: 'Pain Relief', stock: 300, price: 95.00, taxRate: 18, expiryDate: expiryDefault }
  ];
  await db.medicines.bulkAdd(medicines);
  
  // Default Settings
  await db.settings.put({ key: 'theme', value: 'light' });
  await db.settings.put({ key: 'storeName', value: 'My Universal Pharmacy' });
  await db.settings.put({ key: 'currency', value: '₹' });
  
  console.log('Database successfully seeded with PRO models!');
};
