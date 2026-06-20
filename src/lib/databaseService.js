import { db } from './firebase';
import { ref, set, get, push, child, update, remove } from 'firebase/database';

// Helper to convert RTDB object to array with IDs
const toArray = (snapshot) => {
  if (!snapshot.exists()) return [];
  const data = snapshot.val();
  return Object.keys(data).map(key => ({ id: key, ...data[key] }));
};

export const databaseService = {
  // Medicines
  async getMedicines(userId) {
    const snapshot = await get(child(ref(db), `users/${userId}/medicines`));
    return toArray(snapshot).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  },
  
  async addMedicine(userId, data) {
    const newRef = push(ref(db, `users/${userId}/medicines`));
    await set(newRef, data);
    return newRef.key;
  },

  async updateMedicine(userId, id, data) {
    const itemRef = ref(db, `users/${userId}/medicines/${id}`);
    await update(itemRef, data);
  },

  async deleteMedicine(userId, id) {
    const itemRef = ref(db, `users/${userId}/medicines/${id}`);
    await remove(itemRef);
  },

  // Customers
  async getCustomers(userId) {
    const snapshot = await get(child(ref(db), `users/${userId}/customers`));
    return toArray(snapshot).sort((a, b) => a.name.localeCompare(b.name));
  },
  
  async addCustomer(userId, data) {
    const newRef = push(ref(db, `users/${userId}/customers`));
    await set(newRef, data);
    return newRef.key;
  },

  async updateCustomer(userId, id, data) {
    const itemRef = ref(db, `users/${userId}/customers/${id}`);
    await update(itemRef, data);
  },

  async deleteCustomer(userId, id) {
    const itemRef = ref(db, `users/${userId}/customers/${id}`);
    await remove(itemRef);
  },

  // Suppliers
  async getSuppliers(userId) {
    const snapshot = await get(child(ref(db), `users/${userId}/suppliers`));
    return toArray(snapshot).sort((a, b) => a.name.localeCompare(b.name));
  },
  
  async addSupplier(userId, data) {
    const newRef = push(ref(db, `users/${userId}/suppliers`));
    await set(newRef, data);
    return newRef.key;
  },

  async updateSupplier(userId, id, data) {
    const itemRef = ref(db, `users/${userId}/suppliers/${id}`);
    await update(itemRef, data);
  },

  async deleteSupplier(userId, id) {
    const itemRef = ref(db, `users/${userId}/suppliers/${id}`);
    await remove(itemRef);
  },

  // Invoices / Billing
  async addInvoice(userId, data) {
    const newRef = push(ref(db, `users/${userId}/invoices`));
    await set(newRef, data);
    return newRef.key;
  },
  
  async getInvoices(userId) {
    const snapshot = await get(child(ref(db), `users/${userId}/invoices`));
    const arr = toArray(snapshot);
    // Sort descending by date
    return arr.sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  // Profile / Settings
  async getProfile(userId) {
    const snapshot = await get(child(ref(db), `users/${userId}/profile`));
    if (snapshot.exists()) {
      return { id: userId, ...snapshot.val() };
    }
    return {};
  },

  async createProfile(userId, data) {
    await set(ref(db, `users/${userId}/profile`), data);
  },

  async updateProfile(userId, data) {
    await update(ref(db, `users/${userId}/profile`), data);
  },

  // ---- SUPER ADMIN & SUPPORT FEATURES ---- //

  async addSupportTicket(userId, userEmail, storeName, phone, message) {
    const newRef = push(ref(db, `support_tickets`));
    await set(newRef, {
      userId,
      userEmail,
      storeName,
      phone,
      message,
      status: 'open',
      date: new Date().toISOString()
    });
    return newRef.key;
  },

  async getSupportTickets() {
    const snapshot = await get(ref(db, `support_tickets`));
    return toArray(snapshot).sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  async updateSupportTicket(ticketId, data) {
    await update(ref(db, `support_tickets/${ticketId}`), data);
  },

  async getAllUsers() {
    const snapshot = await get(ref(db, `users`));
    if (!snapshot.exists()) return [];
    const usersObj = snapshot.val();
    
    // We only want their profile data
    return Object.keys(usersObj).map(uid => ({
      uid,
      profile: usersObj[uid].profile || {}
    }));
  },

  // ---- GLOBAL DICTIONARY FEATURES ---- //

  async getGlobalMedicines() {
    const snapshot = await get(ref(db, `global_medicines`));
    return toArray(snapshot).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  },

  async addGlobalMedicine(data) {
    const newRef = push(ref(db, `global_medicines`));
    await set(newRef, data);
    return newRef.key;
  },

  async addMultipleGlobalMedicines(medicinesArray, onProgress) {
    const total = medicinesArray.length;
    let current = 0;
    const chunkSize = 250; // Smaller chunk size to prevent connection drops

    for (let i = 0; i < total; i += chunkSize) {
      const chunk = medicinesArray.slice(i, i + chunkSize);
      const chunkUpdates = {};
      chunk.forEach(med => {
        const newRefKey = push(ref(db, `global_medicines`)).key;
        chunkUpdates[newRefKey] = med;
      });
      
      try {
        await update(ref(db, 'global_medicines'), chunkUpdates);
      } catch (err) {
        console.error("Error uploading chunk at index " + i, err);
        throw err;
      }
      
      current += chunk.length;
      if (onProgress) {
        onProgress(current, total);
      }
      
      // Small delay to allow the browser to render the progress update
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  },

  async updateGlobalMedicine(id, data) {
    await update(ref(db, `global_medicines/${id}`), data);
  },

  async deleteGlobalMedicine(id) {
    await remove(ref(db, `global_medicines/${id}`));
  }
};
