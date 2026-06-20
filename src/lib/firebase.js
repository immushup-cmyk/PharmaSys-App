import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { getAnalytics } from "firebase/analytics";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDLvKWAfsdl7ZRszt0GnK3CJ6HLZAMSOqA",
  authDomain: "univecel-medical-sysytem.firebaseapp.com",
  projectId: "univecel-medical-sysytem",
  storageBucket: "univecel-medical-sysytem.firebasestorage.app",
  messagingSenderId: "92883147910",
  appId: "1:92883147910:web:66bf173c2b52ea2f5c8507",
  measurementId: "G-K05KNKZ3C5",
  databaseURL: "https://univecel-medical-sysytem-default-rtdb.firebaseio.com"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Services
export const auth = getAuth(app);
export const db = getDatabase(app);

// Initialize Analytics safely (in case it's not supported in some environments like Electron)
let analytics = null;
try {
  if (typeof window !== "undefined") {
    analytics = getAnalytics(app);
  }
} catch (e) {
  console.log("Analytics not supported in this environment");
}

export { analytics };
export default app;
