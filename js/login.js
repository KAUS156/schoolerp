/*
==========================================================
HPS UNIFIED LOGIN - js/login.js
Admin -> admin.html
Teacher -> attendance.html
Firebase-driven | Auth-safe | Null-safe | No emoji
==========================================================
*/

import { db, auth } from "../firebase.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  getDocs,
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const DEFAULT_LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <defs>
      <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0b2d5c"/>
        <stop offset="100%" stop-color="#1d4ed8"/>
      </linearGradient>
      <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f5d77a"/>
        <stop offset="100%" stop-color="#c9a227"/>
      </linearGradient>
    </defs>
    <circle cx="100" cy="100" r="92" fill="url(#g1)" stroke="url(#g2)" stroke-width="6"/>
    <circle cx="100" cy="100" r="80" fill="none" stroke="#f5d77a" stroke-width="2" stroke-dasharray="4 4"/>
    <path d="M55 120 L100 60 L145 120 Z" fill="url(#g2)"/>
    <rect x="72" y="120" width="56" height="12" fill="#f5d77a"/>
    <rect x="80" y="136" width="40" height="8" fill="#ffffff" opacity="0.85"/>
    <circle cx="100" cy="100" r="10" fill="#ffffff" opacity="0.9"/>
    <text x="100" y="172" text-anchor="middle" fill="#f5d77a" font-family="Georgia,serif" font-size="15" font-weight="bold">HPS</text>
  </svg>
  `);

let selectedRole = "admin";

// =====================================================
// SAFE HELPERS
// =====================================================

function $(id) {
  return document.getElementById(id);
}

function showMessage(text, type = "error") {
  const box = $("message");
  if (!box) {
    console.log(type.toUpperCase() + ":", text);
    return;
  }
  box.textContent = text;
  box.className = "message show " + type;
}

function clearMessage() {
  const box = $("message");
  if (!box) return;
  box.textContent = "";
  box.className = "message";
}

function getField(data, fields) {
  if (!data) return "";
  for (const f of fields) {
    if (data[f] !== undefined && data[f] !== null && data[f] !== "") {
      return data[f];
    }
  }
  return "";
}

function normalize(str) {
  return String(str || "").trim().toLowerCase();
}

// =====================================================
// ENSURE AUTH (anonymous if none)
// =====================================================

async function ensureAuth() {
  if (auth.currentUser) return auth.currentUser;

  try {
    const result = await signInAnonymously(auth);
    return result.user;
  } catch (err) {
    console.warn("Anonymous auth failed:", err.message);
    return null;
  }
}

// =====================================================
// ROLE TABS
// =====================================================

function initRoleTabs() {
  document.querySelectorAll(".role-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".role-tab").forEach((b) =>
        b.classList.remove("active")
      );
      btn.classList.add("active");
      selectedRole = btn.dataset.role || "admin";

      const label = $("userIdLabel");
      const input = $("loginId");

      if (selectedRole === "teacher") {
        if (label) label.textContent = "Teacher ID / Email";
        if (input) input.placeholder = "teacher01 or email";
      } else {
        if (label) label.textContent = "Admin Email";
        if (input) input.placeholder = "Enter admin email";
      }

      clearMessage();
    });
  });
}

// =====================================================
// FIND ROLE IN FIRESTORE (users / admins / staff)
// =====================================================

async function findUserRoleInFirestore(email) {
  const target = normalize(email);
  if (!target) return null;

  await ensureAuth();

  const collectionsToCheck = ["users", "admins", "staff"];

  for (const colName of collectionsToCheck) {
    try {
      // 1) Document ID = email (lowercase)
      try {
        const docRef = doc(db, colName, target);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          const role = normalize(
            data.role || data.userType || data.type || "admin"
          );
          return { role: role || "admin", data };
        }
      } catch (e) {
        // ignore doc-id lookup errors
      }

      // 2) Query all docs and match email field
      const snap = await getDocs(collection(db, colName));
      for (const d of snap.docs) {
        const data = d.data();
        const emailVal = normalize(
          getField(data, ["email", "emailAddress", "userEmail"])
        );
        if (emailVal === target) {
          const role = normalize(
            data.role || data.userType || data.type || "admin"
          );
          return { role: role || "admin", data };
        }
      }
    } catch (e) {
      console.warn("Role lookup skipped for", colName, e.message);
    }
  }

  return null;
}

// =====================================================
// ADMIN LOGIN (Firebase Auth)
// =====================================================

async function attemptAdminLogin(email, password) {
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return cred.user;
  } catch (err) {
    console.warn("Admin Auth failed:", err.message);
    return null;
  }
}

// =====================================================
// TEACHER LOGIN (Firestore teachers collection)
// =====================================================

async function attemptTeacherLogin(loginId, password) {
  const lower = normalize(loginId);

  await ensureAuth();

  try {
    const snapshot = await getDocs(collection(db, "teachers"));

    for (const docSnap of snapshot.docs) {
      const t = docSnap.data();

      const candidates = [
        t.loginId,
        t.username,
        t.email,
        t.emailAddress,
        t.teacherId,
        docSnap.id
      ]
        .filter(Boolean)
        .map(normalize);

      if (!candidates.includes(lower)) continue;

      const storedPass = String(t.password || "");
      if (storedPass && storedPass === password) {
        return {
          id: docSnap.id,
          teacherName:
            getField(t, ["teacherName", "name", "fullName"]) || loginId,
          loginId: t.loginId || loginId,
          className: t.className || t.class || t.assignedClass || "",
          section: t.section || "",
          email: t.email || ""
        };
      }
    }
  } catch (err) {
    console.warn("Teacher lookup failed:", err.message);
  }

  return null;
}

// =====================================================
// LOGIN SUBMIT
// =====================================================

function initLoginForm() {
  const form = $("loginForm");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearMessage();

    const loginId = $("loginId").value.trim();
    const password = $("loginPassword").value;

    if (!loginId || !password) {
      showMessage("Please enter ID and Password.", "error");
      return;
    }

    const btn = $("loginBtn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Logging in...";
    }

    try {
      // ============================
      // ADMIN LOGIN
      // ============================
      if (selectedRole === "admin") {
        const user = await attemptAdminLogin(loginId, password);

        if (!user) {
          showMessage("Invalid Admin email or password.", "error");
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Login";
          }
          return;
        }

        // Role verify from Firestore
        const roleInfo = await findUserRoleInFirestore(user.email || loginId);

        if (roleInfo && roleInfo.role === "teacher") {
          await signOut(auth);
          showMessage(
            "Yeh account Teacher role ka hai. Teacher Login tab use karein.",
            "error"
          );
          if (btn) {
            btn.disabled = false;
            btn.textContent = "Login";
          }
          return;
        }

        sessionStorage.setItem("adminLoggedIn", "true");
        sessionStorage.setItem("adminEmail", user.email || loginId);
        sessionStorage.removeItem("teacherLoggedIn");

        showMessage("Admin login successful. Redirecting...", "success");

        setTimeout(() => {
          window.location.href = "./admin.html";
        }, 700);
        return;
      }

      // ============================
      // TEACHER LOGIN
      // ============================
      const teacher = await attemptTeacherLogin(loginId, password);

      if (!teacher) {
        showMessage("Invalid Teacher ID or Password.", "error");
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Login";
        }
        return;
      }

      sessionStorage.setItem("teacherLoggedIn", "true");
      sessionStorage.setItem("teacherId", teacher.id);
      sessionStorage.setItem("teacherName", teacher.teacherName);
      sessionStorage.setItem("teacherLoginId", teacher.loginId);
      sessionStorage.setItem("teacherClass", teacher.className || "");
      sessionStorage.setItem("teacherSection", teacher.section || "");
      sessionStorage.setItem("teacherEmail", teacher.email || "");

      await ensureAuth();

      showMessage("Teacher login successful. Redirecting...", "success");

      setTimeout(() => {
        window.location.href = "./teacher.html";
      }, 700);

    } catch (error) {
      console.error("Login error:", error);
      showMessage("Login failed: " + error.message, "error");
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Login";
      }
    }
  });
}

// =====================================================
// LOAD LOGO FROM WEBSITE_SETTINGS
// =====================================================

async function loadLogo() {
  const img = $("schoolLogo");
  if (img) img.src = DEFAULT_LOGO;

  await ensureAuth();

  try {
    const snap = await getDocs(collection(db, "website_settings"));
    if (!snap.empty) {
      const data = snap.docs[0].data();
      const url = getField(data, ["logo", "logoUrl", "schoolLogo", "image"]);
      if (url && /^(https?:\/\/|data:image\/)/i.test(String(url)) && img) {
        img.src = String(url);
      }
    }
  } catch (err) {
    console.warn("Logo load skipped:", err.message);
  }
}

// =====================================================
// AUTO REDIRECT IF SESSION EXISTS
// =====================================================

function checkExistingSession() {
  if (sessionStorage.getItem("adminLoggedIn") === "true") {
    window.location.replace("./admin.html");
    return;
  }

  if (sessionStorage.getItem("teacherLoggedIn") === "true") {
    window.location.replace("./teacher.html");
    return;
  }
}

// =====================================================
// INIT
// =====================================================

document.addEventListener("DOMContentLoaded", () => {
  initRoleTabs();
  initLoginForm();
  loadLogo();
  checkExistingSession();
});

// =====================================================
// AUTH STATE WATCH (auto redirect for logged-in admin)
// =====================================================

onAuthStateChanged(auth, async (user) => {
  if (!user || !user.email) return;

  // Only handle real email users (not anonymous)
  const isAnonymous = user.isAnonymous === true;
  if (isAnonymous) return;

  const roleInfo = await findUserRoleInFirestore(user.email);

  if (roleInfo && roleInfo.role === "teacher") {
    return;
  }

  sessionStorage.setItem("adminLoggedIn", "true");
  sessionStorage.setItem("adminEmail", user.email);
  window.location.replace("./admin.html");
});