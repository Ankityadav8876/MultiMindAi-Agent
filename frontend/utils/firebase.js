// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider} from "firebase/auth";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
   authDomain: "multimindai-f5ee5.firebaseapp.com",
  projectId: "multimindai-f5ee5",
  storageBucket: "multimindai-f5ee5.firebasestorage.app",
  messagingSenderId: "496080549533",
  appId: "1:496080549533:web:cc2b0c061d1d5964f84674"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig)
export const auth=getAuth(app)
export const googleProvider=new GoogleAuthProvider()