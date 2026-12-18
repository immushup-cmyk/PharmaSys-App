import { createContext, useContext, useEffect, useState } from "react";
import { auth, db } from "../lib/firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { ref, onValue } from "firebase/database";
import { databaseService } from "../lib/databaseService";
import { clearLocalDatabase } from "../db";

export const hashPin = async (pin) => {
  if (!pin) return '';
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(`PHARMASYS_PIN_SALT_${pin}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return pin;
  }
};

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [userData, setUserData] = useState(null); // Contains subscription info
  const [loading, setLoading] = useState(true);
  const [sessionRole, setSessionRole] = useState('cashier'); // 'cashier' or 'admin'

  useEffect(() => {
    let unsubscribeProfile;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      
      if (user) {
        try {
          // 1. Try to load local profile
          const localProfile = await databaseService.getProfile(user.uid).catch(() => null);
          if (localProfile && Object.keys(localProfile).length > 0) {
            setUserData(prev => prev || localProfile);
          }

          // 2. Check if local DB is empty (e.g. after clearing data)
          const meds = await databaseService.getMedicines(user.uid).catch(() => []);
          
          if (meds.length === 0) {
            // If empty, wait for sync to complete (max 5 seconds to avoid infinite hang if offline)
            await Promise.race([
              databaseService.syncFromFirebase(user.uid),
              new Promise(resolve => setTimeout(resolve, 5000))
            ]).catch(console.error);
          } else {
            // Otherwise sync in background silently
            databaseService.syncFromFirebase(user.uid).catch(console.error);
          }
        } catch(e) {
          console.error("Initialization error", e);
        }
        
        // UNBLOCK UI
        setLoading(false);

        // Listen to extra user details (subscription, store name) from RTDB in real-time
        const profileRef = ref(db, `users/${user.uid}/profile`);
        unsubscribeProfile = onValue(profileRef, (snapshot) => {
          if (snapshot.exists()) {
            setUserData(snapshot.val());
          } else {
            setUserData(null);
          }
        });
      } else {
        if (unsubscribeProfile) {
          unsubscribeProfile();
        }
        setUserData(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, []);

  const logout = async () => {
    try {
      await clearLocalDatabase();
    } catch (e) {
      console.error(e);
    }
    return signOut(auth);
  };

  const checkAdminAccess = async () => {
    if (sessionRole === 'admin') return true;
    if (!userData?.adminPin) {
      // If no PIN set, owner hasn't restricted anything yet
      setSessionRole('admin');
      return true;
    }
    const pin = window.prompt("Enter Admin PIN to access this feature:");
    if (!pin) return false;
    const inputHash = await hashPin(pin);
    if (inputHash === userData.adminPin || pin === userData.adminPin) {
      setSessionRole('admin');
      return true;
    }
    alert("Incorrect PIN. Access Denied.");
    return false;
  };

  const value = {
    currentUser,
    userData,
    loading,
    logout,
    sessionRole,
    checkAdminAccess
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
