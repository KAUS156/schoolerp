// js/students.js

import { db, auth } from "../firebase.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

// =====================================================
// STATE
// =====================================================

let students = [];
let feeDemands = [];
let feePayments = [];
let filteredStudents = [];
let selectedStudent = null;

const SESSION = "2026-27";

// =====================================================
// SAFE ELEMENT HELPER
// =====================================================

function $(id) {
  return document.getElementById(id);
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function addEvent(id, event, handler) {
  const el = $(id);
  if (el) el.addEventListener(event, handler);
}

// =====================================================
// HELPERS
// =====================================================

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function money(v) {
  return "Rs " + num(v).toLocaleString("en-IN");
}

function escapeHTML(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function norm(v) {
  return String(v || "").trim().toLowerCase();
}

function studentName(s) {
  return s?.studentName || s?.name || s?.fullName || "";
}

function studentFather(s) {
  return s?.fatherName || s?.father || s?.guardianName || s?.guardian || "";
}

function admissionNo(s) {
  return String(
    s?.admissionNumber || s?.admissionNo || s?.admission || ""
  ).trim();
}

function studentClass(s) {
  return String(s?.className || s?.class || s?.admissionClass || "").trim();
}

function studentSection(s) {
  return String(s?.section || "").trim();
}

function isActive(s) {
  return (
    s?.active !== false &&
    s?.deleted !== true &&
    norm(s?.status) !== "deleted"
  );
}

function formatDate(value) {
  if (!value) return "-";
  try {
    let d;
    if (typeof value === "object" && typeof value.toDate === "function") {
      d = value.toDate();
    } else if (value instanceof Date) {
      d = value;
    } else {
      d = new Date(value);
    }
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  } catch {
    return String(value);
  }
}

// =====================================================
// FEE DUE CALCULATION
// =====================================================

function isActiveStudentId(studentId) {
  return students.some((s) => String(s.id) === String(studentId));
}

function getValidDemands() {
  return feeDemands.filter((d) => isActiveStudentId(d.studentId));
}

function getStudentFeeSummary(studentId) {
  const demands = getValidDemands().filter(
    (d) => String(d.studentId) === String(studentId)
  );

  const totalDemand = demands.reduce((s, d) => s + num(d.amount), 0);
  const totalPaid = demands.reduce((s, d) => s + num(d.paid), 0);
  const due = Math.max(0, totalDemand - totalPaid);

  return { totalDemand, totalPaid, due, count: demands.length };
}

// =====================================================
// LOAD DATA
// =====================================================

async function loadData() {
  setTableLoading(true);

  try {
    const [studentsSnap, demandsSnap, paymentsSnap] = await Promise.all([
      getDocs(collection(db, "students")),
      getDocs(collection(db, "feeDemands")),
      getDocs(collection(db, "feePayments"))
    ]);

    students = studentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    feeDemands = demandsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    feePayments = paymentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    populateClassFilter();
    applyFilters();
    updateStats();
  } catch (err) {
    console.error("Students load error:", err);
    setTableEmpty("Students load nahi ho paye: " + err.message);
  }
}

function setTableLoading(show) {
  const tbody = $("studentsTable");
  if (!tbody) return;
  if (show) {
    tbody.innerHTML = `<tr><td colspan="8" class="loading">Loading students...</td></tr>`;
  }
}

function setTableEmpty(message) {
  const tbody = $("studentsTable");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="8" class="empty">${escapeHTML(message)}</td></tr>`;
}

// =====================================================
// CLASS FILTER
// =====================================================

function populateClassFilter() {
  const select = $("classFilter");
  if (!select) return;

  const previous = select.value;
  const classes = [
    ...new Set(
      students
        .filter(isActive)
        .map((s) => studentClass(s))
        .filter(Boolean)
    )
  ].sort((a, b) =>
    String(a).localeCompare(String(b), undefined, { numeric: true })
  );

  select.innerHTML = `<option value="">All Classes</option>`;
  classes.forEach((cls) => {
    const option = document.createElement("option");
    option.value = cls;
    option.textContent = cls;
    select.appendChild(option);
  });

  if (previous && [...select.options].some((o) => o.value === previous)) {
    select.value = previous;
  }
}

// =====================================================
// FILTERS
// =====================================================

function applyFilters() {
  const classFilter = $("classFilter")?.value || "";
  const admissionSearch = norm($("admissionSearch")?.value || "");
  const nameSearch = norm($("nameSearch")?.value || "");

  filteredStudents = students
    .filter(isActive)
    .filter((s) => {
      const cls = studentClass(s);
      const adm = norm(admissionNo(s));
      const name = norm(studentName(s));
      const father = norm(studentFather(s));

      if (classFilter && norm(cls) !== norm(classFilter)) return false;
      if (admissionSearch && !adm.includes(admissionSearch)) return false;
      if (nameSearch && !name.includes(nameSearch) && !father.includes(nameSearch))
        return false;

      return true;
    })
    .sort((a, b) =>
      studentName(a).localeCompare(studentName(b), undefined, {
        numeric: true
      })
    );

  renderStudents();
  updateStats();
}

// =====================================================
// RENDER TABLE
// =====================================================

function renderStudents() {
  const tbody = $("studentsTable");
  if (!tbody) return;

  setText("resultCount", ` (${filteredStudents.length})`);

  if (!filteredStudents.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">Koi student nahi mila.</td></tr>`;
    return;
  }

  tbody.innerHTML = filteredStudents
    .map((s) => {
      const summary = getStudentFeeSummary(s.id);
      const adm = admissionNo(s);
      const cls = studentClass(s);
      const section = studentSection(s);
      const name = studentName(s);
      const father = studentFather(s);
      const mobile = s.mobile || s.phone || s.contact || "-";

      return `
<tr>
  <td><span class="admission">${escapeHTML(adm || "-")}</span></td>
  <td><span class="student-name">${escapeHTML(name || "Unnamed")}</span></td>
  <td>${escapeHTML(father || "-")}</td>
  <td>${escapeHTML(cls || "-")}${section ? " / " + escapeHTML(section) : ""}</td>
  <td>${escapeHTML(s.session || SESSION)}</td>
  <td>${escapeHTML(mobile || "-")}</td>
  <td><strong>${money(summary.due)}</strong></td>
  <td>
    <button class="view-btn" onclick="viewStudentProfile('${escapeHTML(s.id)}')">View</button>
  </td>
</tr>`;
    })
    .join("");
}

// =====================================================
// STATS
// =====================================================

function updateStats() {
  const classFilter = $("classFilter")?.value || "";
  const total = students.filter(isActive).length;
  const active = students.filter(isActive).length;

  let totalDue = 0;
  filteredStudents.forEach((s) => {
    totalDue += getStudentFeeSummary(s.id).due;
  });

  setText("totalStudents", total);
  setText("selectedClass", classFilter || "All");
  setText("activeStudents", active);
  setText("totalDue", money(totalDue));
}

// =====================================================
// PROFILE
// =====================================================

window.viewStudentProfile = function (studentId) {
  const student = students.find((s) => String(s.id) === String(studentId));
  if (!student) return;

  selectedStudent = student;

  const profile = $("profile");
  if (profile) profile.style.display = "block";

  const summary = getStudentFeeSummary(student.id);

  setText("profileName", studentName(student) || "Unnamed");
  setText("profileAdmission", "Admission: " + (admissionNo(student) || "-"));

  const photo = $("profilePhoto");
  if (photo) {
    photo.src = student.photoUrl || student.photo || student.image || "";
  }

  setText("pFather", studentFather(student) || "-");
  setText("pMother", student.motherName || student.mother || "-");
  setText("pDob", student.dob || student.dateOfBirth || "-");
  setText("pGender", student.gender || "-");
  setText("pClass", studentClass(student) || "-");
  setText("pSession", student.session || SESSION);
  setText("pMobile", student.mobile || student.phone || student.contact || "-");
  setText("pEmail", student.email || "-");
  setText("pCategory", student.category || student.caste || "-");
  setText("pAdmissionDate", formatDate(student.admissionDate || student.createdAt));
  setText("pTotalFee", money(summary.totalDemand));
  setText("pPaidFee", money(summary.totalPaid));
  setText("pDueFee", money(summary.due));
  setText("pPaymentMode", student.paymentMode || "-");
  setText("pAddress", student.address || "-");

  profile?.scrollIntoView({ behavior: "smooth", block: "start" });
};

// =====================================================
// EVENTS (null-safe)
// =====================================================

addEvent("classFilter", "change", applyFilters);
addEvent("admissionSearch", "input", applyFilters);
addEvent("nameSearch", "input", applyFilters);
addEvent("refreshBtn", "click", loadData);
addEvent("closeProfile", "click", () => {
  const profile = $("profile");
  if (profile) profile.style.display = "none";
  selectedStudent = null;
});

// =====================================================
// AUTH + INIT
// =====================================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    // Agar login nahi hai to bhi data load kar sakte hain (public view),
    // lekin yahan redirect nahi kar rahe taaki error na aaye.
    console.warn("No auth user. Loading students anyway.");
  }
  await loadData();
});