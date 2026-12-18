import Dexie from 'dexie';

export const db = new Dexie('UniversalMedicalStoreDB');

// Use string 'id' as primary key for all tables synced with Firebase
db.version(4).stores({
  medicines: 'id, name, company',
  invoices: 'id, date, customerId',
  customers: 'id, name, phone',
  suppliers: 'id, name, company',
  expenses: 'id, date',
  profile: 'id'
});

export const clearLocalDatabase = async () => {
  try {
    await Promise.all([
      db.medicines.clear(),
      db.invoices.clear(),
      db.customers.clear(),
      db.suppliers.clear(),
      db.expenses.clear(),
      db.profile.clear()
    ]);
    console.log('Local database cleared successfully.');
  } catch (error) {
    console.error('Error clearing local database:', error);
  }
};
