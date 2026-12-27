/*
==========================================================
PRIYAM SCHOOL 369 - LANDING PAGE LOGIC
- Click to Login -> login.html
- Logo load from Firestore website_settings (optional)
==========================================================
*/

import { db, auth } from "../firebase.js";

import {
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const FALLBACK_LOGO =
  "https://ui-avatars.com/api/?name=PS&background=ffffff&color=0b2d5c&bold=true&size=128";

// =====================================================
// LOGIN REDIRECT
// =====================================================

window.goToLogin = function () {
  window.location.href = "./login.html";
};

// =====================================================
// ENSURE AUTH (for Firestore read)
// =====================================================

async function ensureAuth() {
  if (auth.currentUser) return auth.currentUser;
  try {
    const result = await signInAnonymously(auth);
    return result.user;
  } catch (err) {
    console.warn("Anonymous auth skipped:", err.message);
    return null;
  }
}

// =====================================================
// LOAD LOGO FROM FIRESTORE
// =====================================================

async function loadSchoolLogo() {
  const img = document.getElementById("schoolLogo");
  if (img) img.src = FALLBACK_LOGO;

  await ensureAuth();

  try {
    const snap = await getDocs(collection(db, "website_settings"));
    if (!snap.empty) {
      const data = snap.docs[0].data();
      const url =
        data.logo ||
        data.logoUrl ||
        data.schoolLogo ||
        data.image ||
        "";
      if (url && /^(https?:\/\/|data:image\/)/i.test(String(url)) && img) {
        img.src = String(url);
      }
    }
  } catch (err) {
    console.warn("Logo load skipped:", err.message);
  }
}

// =====================================================
// INIT
// =====================================================

document.addEventListener("DOMContentLoaded", () => {
  loadSchoolLogo();
});