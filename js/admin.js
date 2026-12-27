// js/admin.js
// Priyam School 369 - Admin Dashboard
// Collection automatically deducts from Demand
// Only ACTIVE students' data counted

import { auth, db } from "../firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const loading = document.getElementById("loading");
const dashboard = document.getElementById("dashboard");
const logoutButton = document.getElementById("logoutButton");
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

function money(value) { return "Rs " + Number(value || 0).toLocaleString("en-IN"); }
function shortMoney(value) {
  const n = Number(value || 0), abs = Math.abs(n);
  if (abs >= 10000000) return "Rs " + (n / 10000000).toFixed(2).replace(/\.00$/, "") + "Cr";
  if (abs >= 100000) return "Rs " + (n / 100000).toFixed(2).replace(/\.00$/, "") + "L";
  if (abs >= 1000) return "Rs " + (n / 1000).toFixed(1).replace(/\.0$/, "") + "K";
  return money(n);
}
function number(value) { return Number(value || 0).toLocaleString("en-IN"); }
function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function getField(data, fields) {
  if (!data) return "";
  for (const f of fields) if (data[f] !== undefined && data[f] !== null && data[f] !== "") return data[f];
  return "";
}
function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}
function dateKey(value) {
  if (!value) return "";
  try {
    if (typeof value === "object" && typeof value.toDate === "function") {
      const d = value.toDate();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    if (value instanceof Date) return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
    const s = String(value).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const d = new Date(s);
    if (!isNaN(d.getTime())) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return "";
  } catch { return ""; }
}
function isTodayValue(value) { return value ? dateKey(value) === todayString() : false; }
function calculatePercentage(num, den) { return den ? Math.round((num / den) * 100) : 0; }
async function getCollection(name) {
  try {
    const snap = await getDocs(collection(db, name));
    return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (e) { console.error(`Collection ${name} error:`, e); return []; }
}

/* =====================================================
   ACTIVE STUDENT CHECK
===================================================== */

function isActiveStudent(s) {
  if (!s) return false;
  return s.active !== false && s.deleted !== true &&
    String(s.status || "").toLowerCase() !== "deleted";
}
function studentId(s) { return String(s?.id || ""); }
function studentAdmission(s) { return String(getField(s, ["admissionNumber", "admissionNo", "admission", "admission_no"]) || "").trim(); }
function studentName(s) { return getField(s, ["studentName", "name", "fullName", "student_name"]) || "Unnamed Student"; }
function studentClass(s) { return getField(s, ["className", "class", "standard", "admissionClass"]) || "-"; }
function studentRoll(s) { return getField(s, ["rollNo", "roll", "rollNumber"]) || "-"; }
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }

/* =====================================================
   FEE CALCULATION (Collection cuts Demand)
   Demand = sum of feeDemands.amount for active students
   Collection = sum of feePayments.amount for active students
   Due = Demand - Collection (plus adjustments)
===================================================== */

function calculateFees(demands, payments, activeStudents, adjustments) {
  const activeIds = new Set(activeStudents.map((s) => studentId(s)));
  const activeAdmissions = new Set(activeStudents.map((s) => studentAdmission(s).toLowerCase()).filter(Boolean));

  const validDemands = (demands || []).filter((d) => {
    const sid = String(d.studentId || "");
    const adm = String(getField(d, ["admissionNumber", "admissionNo", "admission"]) || "").toLowerCase();
    if (sid) return activeIds.has(sid);
    if (adm) return activeAdmissions.has(adm);
    return false;
  });

  const validPayments = (payments || []).filter((p) => {
    const sid = String(p.studentId || "");
    const adm = String(getField(p, ["admissionNumber", "admissionNo", "admission"]) || "").toLowerCase();
    if (sid) return activeIds.has(sid);
    if (adm) return activeAdmissions.has(adm);
    return false;
  });

  // DEMAND: sum of all valid feeDemands amounts
  let demand = 0;
  validDemands.forEach((d) => { demand += num(d.amount); });

  // Fallback if no demand docs
  if (validDemands.length === 0) {
    activeStudents.forEach((s) => {
      const total = num(s.totalFee) || (num(s.admissionFee) + num(s.annualFee) + num(s.tuitionFee) + num(s.transportFee));
      demand += total;
    });
  }

  // COLLECTION: sum of valid feePayments amounts
  let collection = 0;
  let today = 0;
  validPayments.forEach((p) => {
    const amount = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));
    collection += amount;
    const dateVal = getField(p, ["date", "paymentDate", "createdAt", "timestamp"]);
    if (isTodayValue(dateVal)) today += amount;
  });

  // Fallback if no payment docs
  if (validPayments.length === 0) {
    activeStudents.forEach((s) => { collection += num(s.paidFee); });
  }

  // ADJUSTMENT (decrease reduces due, increase adds due)
  let adjustmentDelta = 0;
  (adjustments || []).forEach((a) => {
    const sid = String(a.studentId || "");
    if (!sid || !activeIds.has(sid)) return;
    const amt = num(a.amount);
    if (String(a.direction || "").toLowerCase() === "decrease") adjustmentDelta -= amt;
    else adjustmentDelta += amt;
  });

  // DUE = Demand - Collection (+ adjustment delta if negative) OR sum of demand dues
  // We use sum of (amount - paid) across demands if available, else Demand - Collection
  let dueFromDemands = 0;
  if (validDemands.length > 0) {
    validDemands.forEach((d) => {
      dueFromDemands += Math.max(0, num(d.amount) - num(d.paid));
    });
  }

  let due = validDemands.length > 0
    ? dueFromDemands
    : Math.max(0, demand - collection);

  if (adjustmentDelta < 0) {
    due = Math.max(0, due + adjustmentDelta);
  }

  return { demand, collection, due, today };
}

/* =====================================================
   ATTENDANCE
===================================================== */

function calculateTodayAttendance(records) {
  let present = 0, absent = 0, leave = 0;
  const today = todayString();
  const normalize = (status) => {
    const v = String(status || "").toLowerCase().trim();
    if (v === "p" || v === "present" || v === "true" || v === "1") return "present";
    if (v === "a" || v === "absent" || v === "false" || v === "0") return "absent";
    if (v === "l" || v === "leave") return "leave";
    return "";
  };

  (records || []).forEach((record) => {
    const dKey = dateKey(getField(record, ["date", "attendanceDate"]));
    if (dKey !== today) return;
    if (Array.isArray(record.records) && record.records.length > 0) {
      record.records.forEach((r) => {
        const st = normalize(r.status);
        if (st === "present") present++;
        else if (st === "absent") absent++;
        else if (st === "leave") leave++;
      });
      return;
    }
    const st = normalize(getField(record, ["status", "attendance"]));
    if (st === "present") present++;
    else if (st === "absent") absent++;
    else if (st === "leave") leave++;
  });
  return { present, absent, leave };
}

/* =====================================================
   RENDERING
===================================================== */

function setText(id, value) { const el = document.getElementById(id); if (el) el.textContent = value; }

function renderFeeChart(feeData) {
  const el = document.getElementById("feeChart"); if (!el) return;
  const items = [
    { label: "Demand", value: feeData.demand, color: "#2563eb" },
    { label: "Collection", value: feeData.collection, color: "#16a34a" },
    { label: "Due", value: feeData.due, color: "#dc2626" },
    { label: "Today", value: feeData.today, color: "#f59e0b" }
  ];
  const max = Math.max(1, ...items.map((i) => Number(i.value) || 0));
  el.innerHTML = items.map((item) => {
    const height = Math.max(4, Math.round(((Number(item.value) || 0) / max) * 150));
    return `<div class="chart-col" title="${escapeHtml(item.label)}: ${money(item.value)}">
      <div class="chart-value">${escapeHtml(shortMoney(item.value))}</div>
      <div class="chart-track"><div class="chart-bar" style="height:${height}px;background:${item.color};"></div></div>
      <div class="chart-label">${escapeHtml(item.label)}</div>
    </div>`;
  }).join("");
}

function renderSessionChart(feeData) {
  const el = document.getElementById("sessionChart"); if (!el) return;
  const max = Math.max(1, feeData.demand, feeData.collection, feeData.due);
  const bars = [
    { value: feeData.demand, color: "#2563eb", title: "Demand" },
    { value: feeData.collection, color: "#16a34a", title: "Collection" },
    { value: feeData.due, color: "#dc2626", title: "Due" }
  ].map((bar) => {
    const height = Math.max(3, Math.round(((Number(bar.value) || 0) / max) * 130));
    return `<div class="chart-bar" title="${bar.title}: ${money(bar.value)}" style="height:${height}px;background:${bar.color};"></div>`;
  }).join("");

  el.innerHTML = `<div class="chart-group">
    <div class="chart-group-bars">${bars}</div>
    <div class="chart-group-label">2026-27</div>
    <div class="chart-group-sub">Due: ${escapeHtml(shortMoney(feeData.due))}</div>
  </div>`;
}

function renderStudents(activeStudents) {
  const tbody = document.getElementById("recentStudents"); if (!tbody) return;
  if (!activeStudents.length) { tbody.innerHTML = `<tr><td colspan="3" class="empty">Abhi koi student record nahi hai.</td></tr>`; return; }
  tbody.innerHTML = activeStudents.slice(-5).reverse().map((student) => `<tr>
    <td><span class="student-name">${escapeHtml(studentName(student))}</span></td>
    <td>${escapeHtml(studentClass(student))}</td>
    <td>${escapeHtml(studentRoll(student))}</td>
  </tr>`).join("");
}

function renderPayments(validPayments) {
  const tbody = document.getElementById("recentPayments"); if (!tbody) return;
  if (!validPayments.length) { tbody.innerHTML = `<tr><td colspan="3" class="empty">Abhi koi fee payment record nahi hai.</td></tr>`; return; }
  tbody.innerHTML = validPayments.slice(-5).reverse().map((payment) => {
    const student = getField(payment, ["studentName", "name", "student"]) || "Student";
    const mode = getField(payment, ["mode", "paymentMode", "method"]) || "-";
    const amount = num(getField(payment, ["amount", "paidAmount", "paymentAmount", "total"]));
    return `<tr>
      <td><span class="student-name">${escapeHtml(student)}</span></td>
      <td><span class="badge badge-green">${escapeHtml(mode)}</span></td>
      <td><strong>${money(amount)}</strong></td>
    </tr>`;
  }).join("");
}

/* =====================================================
   LOAD DASHBOARD
===================================================== */

async function loadDashboard() {
  const [students, admissions, attendance, payments, demands, adjustments, teachers] = await Promise.all([
    getCollection("students"), getCollection("admissions"), getCollection("attendance"),
    getCollection("feePayments"), getCollection("feeDemands"), getCollection("feeAdjustments"),
    getCollection("teachers")
  ]);

  const activeStudents = students.filter(isActiveStudent);

  // Fee calculation (only active students)
  const feeData = calculateFees(demands, payments, activeStudents, adjustments);

  // Counts
  setText("totalStudents", number(activeStudents.length));
  setText("totalTeachers", number(teachers.length));

  let admissionCount = admissions.length;
  if (admissionCount === 0 && activeStudents.length > 0) {
    admissionCount = activeStudents.filter((s) =>
      isTodayValue(getField(s, ["admissionDate", "date", "createdDate", "createdAt"]))
    ).length;
  }
  setText("newAdmissions", number(admissionCount));

  // Attendance
  const att = calculateTodayAttendance(attendance);
  setText("presentToday", number(att.present));
  setText("absentToday", number(att.absent));
  setText("attPresent", number(att.present));
  setText("attAbsent", number(att.absent));
  setText("attLeave", number(att.leave));
  const rate = calculatePercentage(att.present, att.present + att.absent + att.leave);
  setText("attendancePercent", rate + "%");
  setText("attendanceRateText", rate + "%");
  const progress = document.getElementById("attendanceProgress"); if (progress) progress.style.width = rate + "%";

  // Fees
  setText("feeDemand", money(feeData.demand));
  setText("feeCollection", money(feeData.collection));
  setText("feeDue", money(feeData.due));
  setText("todayCollection", money(feeData.today));
  setText("totalDue", money(feeData.due));
  setText("totalCollection", money(feeData.collection));

  // Charts
  renderFeeChart(feeData);
  renderSessionChart(feeData);

  // Tables
  renderStudents(activeStudents);

  const activeIds = new Set(activeStudents.map((s) => studentId(s)));
  const activeAdmissions = new Set(activeStudents.map((s) => studentAdmission(s).toLowerCase()).filter(Boolean));
  const validPayments = payments.filter((p) => {
    const sid = String(p.studentId || "");
    const adm = String(getField(p, ["admissionNumber", "admissionNo", "admission"]) || "").toLowerCase();
    if (sid) return activeIds.has(sid);
    if (adm) return activeAdmissions.has(adm);
    return false;
  });
  renderPayments(validPayments);

  const todayText = document.getElementById("todayText");
  if (todayText) {
    todayText.textContent = new Date().toLocaleDateString("en-IN", {
      weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
  }
}

/* =====================================================
   AUTH & INIT
===================================================== */

onAuthStateChanged(auth, async (user) => {
  if (!user) { window.location.replace("./login.html"); return; }
  try {
    await loadDashboard();
    if (loading) loading.style.display = "none";
    if (dashboard) dashboard.style.display = "block";
  } catch (error) {
    console.error("Dashboard error:", error);
    if (loading) {
      loading.innerHTML = `<div style="background:#fff;padding:25px;border-radius:15px;text-align:center;max-width:420px;margin:auto;">
        <strong>Dashboard data load nahi ho saka.</strong>
        <div style="color:#dc2626;font-size:12px;margin-top:8px;">${escapeHtml(error.message)}</div>
      </div>`;
    }
  }
});

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    try { await signOut(auth); sessionStorage.clear(); window.location.replace("./login.html"); }
    catch (error) { alert("Logout failed: " + error.message); }
  });
}

if (menuButton && sidebar) {
  menuButton.addEventListener("click", () => sidebar.classList.toggle("open"));
}

document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => { if (sidebar) sidebar.classList.remove("open"); });
});

window.refreshDashboard = async function () { await loadDashboard(); };