// firebase.js

import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


const firebaseConfig = {
  apiKey: "AIzaSyDjpJ1OI7lm2xjKKDNJCGVXw20r1hRb-zM",
  authDomain: "queen-stale.firebaseapp.com",
  projectId: "queen-stale",
  storageBucket: "queen-stale.firebasestorage.app",
  messagingSenderId: "944912801136",
  appId: "1:944912801136:web:f762992516682b7a4583b5"
};


const app = initializeApp(firebaseConfig);

const auth = getAuth(app);

const db = getFirestore(app);

const authPersistence = setPersistence(
  auth,
  browserLocalPersistence
);


export {
  app,
  auth,
  db,
  authPersistence
};