import { db as firebaseDb } from './firebase';
import { db as localDb } from '../db';
import { ref, set, get, push, child, update, remove } from 'firebase/database';

// Helper to convert RTDB object to array with IDs
const toArray = (snapshot) => {
  if (!snapshot.exists()) return [];
  const data = snapshot.val();
  return Object.keys(data).map(key => ({ id: key, ...data[key] }));
};

export const databaseService = {

  // --- BACKGROUND SYNC --- //
  async syncFromFirebase(userId) {
    if (!userId) return;
    try {
      const [medSnap, custSnap, suppSnap, expSnap, invSnap, profSnap] = await Promise.all([
        get(child(ref(firebaseDb), `users/${userId}/medicines`)),
        get(child(ref(firebaseDb), `users/${userId}/customers`)),
        get(child(ref(firebaseDb), `users/${userId}/suppliers`)),
        get(child(ref(firebaseDb), `users/${userId}/expenses`)),
        get(child(ref(firebaseDb), `users/${userId}/invoices`)),
        get(child(ref(firebaseDb), `users/${userId}/profile`))
      ]);
      
      const meds = toArray(medSnap);
      const custs = toArray(custSnap);
      const supps = toArray(suppSnap);
      const exps = toArray(expSnap);
      const invs = toArray(invSnap);
      const prof = profSnap.exists() ? { id: userId, ...profSnap.val() } : null;

      // Fix #1: Non-destructive merge — bulkPut upserts without clearing, preserving offline records
      await localDb.transaction('rw', localDb.medicines, localDb.customers, localDb.suppliers, localDb.expenses, localDb.invoices, localDb.profile, async () => {
        if (meds.length) await localDb.medicines.bulkPut(meds);
        if (custs.length) await localDb.customers.bulkPut(custs);
        if (supps.length) await localDb.suppliers.bulkPut(supps);
        if (exps.length) await localDb.expenses.bulkPut(exps);
        if (invs.length) await localDb.invoices.bulkPut(invs);
        if (prof) await localDb.profile.put(prof);
      });
      console.log('Successfully synced local database with Firebase.');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('local-db-synced'));
      }
    } catch (e) {
      console.error('Background sync failed:', e);
    }
  },

  // --- MEDICINES --- //
  async getMedicines(userId) {
    const meds = await localDb.medicines.toArray();
    return meds.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  },
  
  async addMedicine(userId, data) {
    const newRef = push(ref(firebaseDb, `users/${userId}/medicines`));
    const item = { id: newRef.key, ...data };
    await localDb.medicines.put(item);
    set(newRef, data).catch(e => console.error(e));
    return newRef.key;
  },

  async updateMedicine(userId, id, data) {
    await localDb.medicines.update(id, data);
    update(ref(firebaseDb, `users/${userId}/medicines/${id}`), data).catch(e => console.error(e));
  },

  async deleteMedicine(userId, id) {
    await localDb.medicines.delete(id);
    remove(ref(firebaseDb, `users/${userId}/medicines/${id}`)).catch(e => console.error(e));
  },

  // --- CUSTOMERS --- //
  async getCustomers(userId) {
    const custs = await localDb.customers.toArray();
    return custs.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  },
  
  async addCustomer(userId, data) {
    const newRef = push(ref(firebaseDb, `users/${userId}/customers`));
    const item = { id: newRef.key, ...data };
    await localDb.customers.put(item);
    set(newRef, data).catch(e => console.error(e));
    return newRef.key;
  },

  async updateCustomer(userId, id, data) {
    await localDb.customers.update(id, data);
    update(ref(firebaseDb, `users/${userId}/customers/${id}`), data).catch(e => console.error(e));
  },

  async deleteCustomer(userId, id) {
    await localDb.customers.delete(id);
    remove(ref(firebaseDb, `users/${userId}/customers/${id}`)).catch(e => console.error(e));
  },

  // --- SUPPLIERS --- //
  async getSuppliers(userId) {
    const supps = await localDb.suppliers.toArray();
    return supps.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  },
  
  async addSupplier(userId, data) {
    const newRef = push(ref(firebaseDb, `users/${userId}/suppliers`));
    const item = { id: newRef.key, ...data };
    await localDb.suppliers.put(item);
    set(newRef, data).catch(e => console.error(e));
    return newRef.key;
  },

  async updateSupplier(userId, id, data) {
    await localDb.suppliers.update(id, data);
    update(ref(firebaseDb, `users/${userId}/suppliers/${id}`), data).catch(e => console.error(e));
  },

  async deleteSupplier(userId, id) {
    await localDb.suppliers.delete(id);
    remove(ref(firebaseDb, `users/${userId}/suppliers/${id}`)).catch(e => console.error(e));
  },

  // --- EXPENSES --- //
  async getExpenses(userId, limitCount = null) {
    try {
      if (limitCount && Number.isInteger(limitCount)) {
        return await localDb.expenses.orderBy('date').reverse().limit(limitCount).toArray();
      }
      return await localDb.expenses.orderBy('date').reverse().toArray();
    } catch (e) {
      const exps = await localDb.expenses.toArray();
      const sorted = exps.sort((a, b) => new Date(b.date) - new Date(a.date));
      return limitCount ? sorted.slice(0, limitCount) : sorted;
    }
  },
  
  async addExpense(userId, data) {
    const newRef = push(ref(firebaseDb, `users/${userId}/expenses`));
    const item = { id: newRef.key, ...data };
    await localDb.expenses.put(item);
    set(newRef, data).catch(e => console.error(e));
    return newRef.key;
  },

  async deleteExpense(userId, id) {
    await localDb.expenses.delete(id);
    remove(ref(firebaseDb, `users/${userId}/expenses/${id}`)).catch(e => console.error(e));
  },

  // --- INVOICES / BILLING --- //
  async addInvoice(userId, data) {
    const newRef = push(ref(firebaseDb, `users/${userId}/invoices`));
    const item = { id: newRef.key, ...data };
    await localDb.invoices.put(item);
    set(newRef, data).catch(e => console.error(e));
    return newRef.key;
  },
  
  async getInvoices(userId, limitCount = null) {
    try {
      if (limitCount && Number.isInteger(limitCount)) {
        return await localDb.invoices.orderBy('date').reverse().limit(limitCount).toArray();
      }
      return await localDb.invoices.orderBy('date').reverse().toArray();
    } catch (e) {
      const invs = await localDb.invoices.toArray();
      const sorted = invs.sort((a, b) => new Date(b.date) - new Date(a.date));
      return limitCount ? sorted.slice(0, limitCount) : sorted;
    }
  },

  async getInvoiceById(userId, invoiceId) {
    const inv = await localDb.invoices.get(invoiceId);
    if (inv) return inv;
    // Fallback to firebase if not found locally
    const snapshot = await get(child(ref(firebaseDb), `users/${userId}/invoices/${invoiceId}`));
    if (snapshot.exists()) return { id: invoiceId, ...snapshot.val() };
    return null;
  },

  async updateInvoice(userId, invoiceId, data) {
    await localDb.invoices.update(invoiceId, data);
    update(ref(firebaseDb, `users/${userId}/invoices/${invoiceId}`), data).catch(e => console.error(e));
  },

  async deleteInvoice(userId, invoiceId) {
    await localDb.invoices.delete(invoiceId);
    remove(ref(firebaseDb, `users/${userId}/invoices/${invoiceId}`)).catch(e => console.error(e));
  },

  // --- PROFILE / SETTINGS --- //
  async getProfile(userId) {
    const prof = await localDb.profile.get(userId);
    if (prof) return prof;
    // Fallback to firebase if local is empty
    const snapshot = await get(child(ref(firebaseDb), `users/${userId}/profile`));
    if (snapshot.exists()) {
      const data = { id: userId, ...snapshot.val() };
      await localDb.profile.put(data);
      return data;
    }
    return {};
  },

  async createProfile(userId, data) {
    const item = { id: userId, ...data };
    await localDb.profile.put(item);
    set(ref(firebaseDb, `users/${userId}/profile`), data).catch(e => console.error(e));
  },

  async updateProfile(userId, data) {
    await localDb.profile.update(userId, data);
    update(ref(firebaseDb, `users/${userId}/profile`), data).catch(e => console.error(e));
  },

  // ---- SUPER ADMIN & SUPPORT FEATURES ---- //
  // These remain strictly Firebase-bound because they cross user boundaries
  async addSupportTicket(userId, userEmail, storeName, phone, message) {
    const newRef = push(ref(firebaseDb, `support_tickets`));
    await set(newRef, {
      userId, userEmail, storeName, phone, message,
      status: 'open', date: new Date().toISOString()
    });
    return newRef.key;
  },

  async getSupportTickets() {
    const snapshot = await get(ref(firebaseDb, `support_tickets`));
    return toArray(snapshot).sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  async updateSupportTicket(ticketId, data) {
    await update(ref(firebaseDb, `support_tickets/${ticketId}`), data);
  },

  async getAllUsers() {
    const snapshot = await get(ref(firebaseDb, `users`));
    if (!snapshot.exists()) return [];
    const usersObj = snapshot.val();
    return Object.keys(usersObj).map(uid => ({
      uid, profile: usersObj[uid].profile || {}
    }));
  },

  // ---- GLOBAL DICTIONARY FEATURES ---- //
  // We keep global dictionary Firebase-only for now, or sync it separately if desired.
  // Given its size, we can just fetch from Firebase.
  async getGlobalMedicines() {
    const snapshot = await get(ref(firebaseDb, `global_medicines`));
    return toArray(snapshot).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  },

  async addGlobalMedicine(data) {
    const newRef = push(ref(firebaseDb, `global_medicines`));
    await set(newRef, data);
    return newRef.key;
  },

  async addMultipleGlobalMedicines(medicinesArray, onProgress) {
    const total = medicinesArray.length;
    let current = 0;
    const chunkSize = 250; 
    for (let i = 0; i < total; i += chunkSize) {
      const chunk = medicinesArray.slice(i, i + chunkSize);
      const chunkUpdates = {};
      chunk.forEach(med => {
        const newRefKey = push(ref(firebaseDb, `global_medicines`)).key;
        chunkUpdates[newRefKey] = med;
      });
      await update(ref(firebaseDb, 'global_medicines'), chunkUpdates);
      current += chunk.length;
      if (onProgress) onProgress(current, total);
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  },

  async updateGlobalMedicine(id, data) {
    await update(ref(firebaseDb, `global_medicines/${id}`), data);
  },

  async deleteGlobalMedicine(id) {
    await remove(ref(firebaseDb, `global_medicines/${id}`));
  },

  // ---- AREA WISE ANALYTICS ---- //
  async recordAreaSales(area, cartItems) {
    if (!area) return;
    const cleanArea = area.replace(/[.#$[\]]/g, '').trim().toUpperCase();
    if (!cleanArea) return;
    
    try {
      const updates = {};
      const areaRef = ref(firebaseDb, `public_analytics/top_selling/${cleanArea}`);
      const snap = await get(areaRef);
      const currentData = snap.exists() ? snap.val() : {};
      
      cartItems.forEach(item => {
        const safeName = (item.name || 'Unknown').replace(/[.#$[\]]/g, '').toUpperCase();
        if (safeName) {
          const currentQty = currentData[safeName]?.count || 0;
          updates[safeName] = { 
            name: item.name, 
            count: currentQty + parseInt(item.quantity || 1),
            lastUpdated: new Date().toISOString()
          };
        }
      });
      
      await update(areaRef, updates);
    } catch (e) {
      console.error('Failed to record area sales:', e);
    }
  },

  async getTopSellingInArea(area) {
    if (!area) return [];
    const cleanArea = area.replace(/[.#$[\]]/g, '').trim().toUpperCase();
    try {
      const snap = await get(ref(firebaseDb, `public_analytics/top_selling/${cleanArea}`));
      if (!snap.exists()) return [];
      const data = snap.val();
      return Object.values(data).sort((a, b) => b.count - a.count).slice(0, 10);
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  
  async getAllAreas() {
    try {
      const snap = await get(ref(firebaseDb, `public_analytics/top_selling`));
      if (!snap.exists()) return [];
      return Object.keys(snap.val());
    } catch (e) {
      return [];
    }
  }
};
