/*
==========================================================
PRIYAM SCHOOL 369 - REPORTS & ANALYTICS
- Only ACTIVE students count
- Deleted / Inactive students & orphan records ignored
- Due = Demand - Collection (plus adjustments)
- No emoji
==========================================================
*/

import * as fb from "../firebase.js";

import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const db = fb.db;
const auth = fb.auth;
const authPersistence = fb.authPersistence;

/* =====================================================
   GLOBAL DATA
===================================================== */

let allStudentsRaw = [];
let students = [];          // ONLY ACTIVE
let admissions = [];
let demands = [];
let payments = [];
let adjustments = [];
let attendance = [];
let marks = [];
let staff = [];
let teachers = [];

let chart = null;
let dataLoaded = false;

/* =====================================================
   HELPERS
===================================================== */

const $ = (id) => document.getElementById(id);

function money(value) {
  return "Rs " + Number(value || 0).toLocaleString("en-IN");
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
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

function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function showStatus(message, type = "success") {
  const el = $("status");
  if (!el) return;
  el.textContent = message;
  el.className = "status show " + type;
  clearTimeout(el.__timer);
  el.__timer = setTimeout(() => {
    el.className = "status";
  }, 4000);
}

/* =====================================================
   ACTIVE STUDENT HELPERS
===================================================== */

function isActiveStudent(s) {
  if (!s) return false;
  return (
    s.active !== false &&
    s.deleted !== true &&
    String(s.status || "").toLowerCase() !== "deleted"
  );
}

function studentId(s) {
  return String(s?.id || "");
}

function studentClass(s) {
  return String(
    getField(s, ["className", "class", "standard", "admissionClass"]) || ""
  ).trim();
}

function studentAdmission(s) {
  return String(
    getField(s, ["admissionNumber", "admissionNo", "admission", "admission_no"]) || ""
  ).trim();
}

function compareClasses(a, b) {
  const A = String(a || "");
  const B = String(b || "");
  const nA = parseInt(A.replace(/\D/g, ""));
  const nB = parseInt(B.replace(/\D/g, ""));
  if (!isNaN(nA) && !isNaN(nB) && nA !== nB) return nA - nB;
  return A.localeCompare(B, undefined, { numeric: true });
}

/* =====================================================
   LOAD COLLECTION
===================================================== */

async function getCollection(name) {
  try {
    const snap = await getDocs(collection(db, name));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    console.warn("Collection error:", name, error);
    return [];
  }
}

/* =====================================================
   LOAD ALL DATA (with strict active filter)
===================================================== */

async function loadAllData() {
  try {
    if (!auth.currentUser) {
      showStatus("Please login first.", "error");
      return;
    }

    showStatus("Loading data...", "info");

    const result = await Promise.all([
      getCollection("students"),
      getCollection("admissions"),
      getCollection("feeDemands"),
      getCollection("feePayments"),
      getCollection("feeAdjustments"),
      getCollection("attendance"),
      getCollection("examination_marks"),
      getCollection("staff"),
      getCollection("teachers")
    ]);

    allStudentsRaw = result[0] || [];
    students = allStudentsRaw.filter(isActiveStudent);

    admissions = result[1] || [];
    demands = result[2] || [];
    payments = result[3] || [];
    adjustments = result[4] || [];
    attendance = result[5] || [];
    marks = result[6] || [];
    staff = result[7] || [];
    teachers = result[8] || [];

    // Filter admissions — only for active students
    const activeIds = new Set(students.map((s) => studentId(s)));
    const activeAdm = new Set(students.map((s) => studentAdmission(s).toLowerCase()).filter(Boolean));

    admissions = admissions.filter((a) => {
      const sid = String(a.studentId || "");
      const adm = String(getField(a, ["admissionNumber", "admissionNo"]) || "").toLowerCase();
      if (sid) return activeIds.has(sid);
      if (adm) return activeAdm.has(adm);
      // If admission doc has no student link, count it only if it's an independent admission
      return true;
    });

    // Filter demands/payments/adjustments strictly to active students
    demands = demands.filter((d) => {
      const sid = String(d.studentId || "");
      const adm = String(getField(d, ["admissionNumber", "admissionNo"]) || "").toLowerCase();
      if (sid) return activeIds.has(sid);
      if (adm) return activeAdm.has(adm);
      return false;
    });

    payments = payments.filter((p) => {
      const sid = String(p.studentId || "");
      const adm = String(getField(p, ["admissionNumber", "admissionNo"]) || "").toLowerCase();
      if (sid) return activeIds.has(sid);
      if (adm) return activeAdm.has(adm);
      return false;
    });

    adjustments = adjustments.filter((a) => {
      const sid = String(a.studentId || "");
      const adm = String(getField(a, ["admissionNumber", "admissionNo"]) || "").toLowerCase();
      if (sid) return activeIds.has(sid);
      if (adm) return activeAdm.has(adm);
      return false;
    });

    dataLoaded = true;

    console.log("Filtered data:", {
      activeStudents: students.length,
      demands: demands.length,
      payments: payments.length,
      adjustments: adjustments.length,
      attendance: attendance.length,
      marks: marks.length
    });

    updateStats();
    renderGraph();
    showStatus("Data loaded successfully.", "success");
  } catch (error) {
    console.error(error);
    showStatus("Reports loading error: " + error.message, "error");
  }
}

/* =====================================================
   FEE CALCULATION
   Demand = sum(amount) of active students' feeDemands
   Collection = sum(amount) of active students' feePayments
   Due = Demand - Collection (+ adjustment delta)
===================================================== */

function calculateTotals() {
  let demand = 0;
  let collection = 0;
  let due = 0;

  // Demand
  demands.forEach((d) => {
    demand += num(d.amount);
  });

  // Collection
  payments.forEach((p) => {
    collection += num(
      getField(p, ["amount", "paidAmount", "paymentAmount", "total"])
    );
  });

  // Due from demand paid field
  demands.forEach((d) => {
    const amt = num(d.amount);
    const paid = num(d.paid);
    due += Math.max(0, amt - paid);
  });

  // Fallback if no demand records
  if (demands.length === 0 && students.length > 0) {
    students.forEach((s) => {
      const total = computeTotalFee(s);
      const paid = num(s.paidFee);
      demand += total;
      due += Math.max(0, total - paid);
    });
  }

  if (payments.length === 0 && students.length > 0) {
    students.forEach((s) => {
      collection += num(s.paidFee);
    });
  }

  // Adjustments delta
  let adjDelta = 0;
  adjustments.forEach((a) => {
    const amt = num(a.amount);
    if (String(a.direction || "").toLowerCase() === "decrease") adjDelta -= amt;
    else adjDelta += amt;
  });

  if (adjDelta < 0) due = Math.max(0, due + adjDelta);

  return { demand, collection, due };
}

function computeTotalFee(s) {
  if (!s) return 0;
  if (s.totalFee !== undefined && s.totalFee !== null && s.totalFee !== "") {
    const t = Number(s.totalFee) || 0;
    if (t > 0) return t;
  }
  return (
    num(s.admissionFee) +
    num(s.annualFee) +
    num(s.tuitionFee) +
    num(s.transportFee) +
    num(s.otherFee)
  );
}

/* =====================================================
   STATS
===================================================== */

function updateStats() {
  $("totalStudents").textContent = students.length;

  const admissionCount = admissions.length || students.filter((s) =>
    getField(s, ["admissionDate", "dateOfAdmission", "createdDate"])
  ).length;

  $("totalAdmissions").textContent = admissionCount;

  const totals = calculateTotals();
  $("totalDemand").textContent = money(totals.demand);
  $("totalCollection").textContent = money(totals.collection);
  $("totalDue").textContent = money(totals.due);
}

/* =====================================================
   REPORT DATA BUILDERS
===================================================== */

function studentsClassData() {
  if (!students.length) return [];
  const map = new Map();
  students.forEach((s) => {
    const cls = studentClass(s) || "Unknown";
    map.set(cls, (map.get(cls) || 0) + 1);
  });
  return [...map.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => compareClasses(a.label, b.label));
}

function admissionSessionData() {
  const sessions = {};
  const source = admissions.length ? admissions : students;
  source.forEach((item) => {
    const session =
      getField(item, ["session", "academicSession", "sessionYear", "academicYear"]) ||
      "Unknown";
    sessions[session] = (sessions[session] || 0) + 1;
  });
  return Object.entries(sessions)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function feeSummaryData() {
  if (!students.length) return [];
  const totals = calculateTotals();
  return [
    { label: "Demand", value: totals.demand },
    { label: "Collection", value: totals.collection },
    { label: "Due", value: totals.due }
  ];
}

function monthlyCollectionData() {
  if (!students.length) return [];
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const months = {};
  MONTHS.forEach((m) => (months[m] = 0));

  payments.forEach((p) => {
    const date = p.paymentDate || p.date || p.createdAt;
    if (!date) return;
    let d;
    if (typeof date === "object" && typeof date.toDate === "function") d = date.toDate();
    else if (date instanceof Date) d = date;
    else d = new Date(date);
    if (isNaN(d.getTime())) return;
    const month = d.toLocaleString("en-IN", { month: "short" });
    const amt = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));
    if (months[month] !== undefined) months[month] += amt;
  });

  return MONTHS.map((m) => ({ label: m, value: months[m] }));
}

function paymentModeData() {
  if (!students.length) return [];
  const modes = {};
  payments.forEach((p) => {
    const mode = p.paymentMode || p.mode || p.method || "Unknown";
    const amt = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));
    modes[mode] = (modes[mode] || 0) + amt;
  });
  return Object.entries(modes)
    .map(([label, value]) => ({ label, value }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
}

function classDueData() {
  if (!students.length) return [];
  const data = {};
  students.forEach((s) => {
    const cls = studentClass(s) || "Unknown";
    const studentDemands = demands.filter((d) => String(d.studentId) === studentId(s));
    let due = 0;
    studentDemands.forEach((d) => {
      due += Math.max(0, num(d.amount) - num(d.paid));
    });
    if (studentDemands.length === 0) {
      const total = computeTotalFee(s);
      const paid = num(s.paidFee);
      due = Math.max(0, total - paid);
    }
    data[cls] = (data[cls] || 0) + due;
  });
  return Object.entries(data)
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => compareClasses(a.label, b.label));
}

function attendanceData() {
  if (!attendance.length) return [];
  let present = 0, absent = 0, leave = 0;
  const countStatus = (s) => {
    const raw = getField(s, ["status", "attendance", "present"]);
    if (raw === true) { present++; return; }
    if (raw === false) { absent++; return; }
    const v = String(raw || "").toLowerCase().trim();
    if (!v) return;
    if (v === "present" || v === "p" || v === "true" || v === "1" || v === "yes") present++;
    else if (v === "absent" || v === "a" || v === "false" || v === "0" || v === "no") absent++;
    else if (v === "leave" || v === "l" || v === "on leave") leave++;
  };
  attendance.forEach((doc) => {
    if (Array.isArray(doc.records) && doc.records.length > 0) {
      doc.records.forEach(countStatus);
    } else {
      countStatus(doc);
    }
  });
  return [
    { label: "Present", value: present },
    { label: "Absent", value: absent },
    { label: "Leave", value: leave }
  ].filter((x) => x.value > 0);
}

function examMarksData() {
  if (!marks.length) return [];
  const classData = {};
  marks.forEach((m) => {
    const cls = String(getField(m, ["className", "class", "standard"]) || "Unknown");
    const mark = num(getField(m, ["obtainedMarks", "marks", "obtained", "score"]));
    if (!classData[cls]) classData[cls] = { total: 0, count: 0 };
    classData[cls].total += mark;
    classData[cls].count++;
  });
  return Object.entries(classData)
    .map(([label, x]) => ({
      label,
      value: x.count ? Number((x.total / x.count).toFixed(2)) : 0
    }))
    .sort((a, b) => compareClasses(a.label, b.label));
}

function staffData() {
  const teacherCount = teachers.length;
  const otherStaff = staff.filter((s) => {
    const role = String(s.role || s.designation || "").toLowerCase();
    return !role.includes("teacher") && !role.includes("faculty");
  }).length;
  const result = [];
  if (teacherCount > 0) result.push({ label: "Teachers", value: teacherCount });
  if (otherStaff > 0) result.push({ label: "Other Staff", value: otherStaff });
  if (result.length === 0 && staff.length > 0) result.push({ label: "Staff", value: staff.length });
  return result;
}

function getGraphData(type) {
  switch (type) {
    case "studentsClass": return studentsClassData();
    case "admissionSession": return admissionSessionData();
    case "feeSummary": return feeSummaryData();
    case "monthlyCollection": return monthlyCollectionData();
    case "paymentMode": return paymentModeData();
    case "classDue": return classDueData();
    case "attendance": return attendanceData();
    case "examMarks": return examMarksData();
    case "staff": return staffData();
    default: return [];
  }
}

const MONEY_TYPES = new Set(["feeSummary", "monthlyCollection", "paymentMode", "classDue"]);

/* =====================================================
   RENDER TABLE
===================================================== */

function renderTable(data, title, isMoney) {
  $("tableTitle").textContent = title + " - Data";
  $("reportHead").innerHTML = `<tr><th>Category</th><th style="text-align:right;">Value</th></tr>`;
  if (!data.length) {
    $("reportBody").innerHTML = `<tr><td colspan="2" class="empty-row">No data available</td></tr>`;
    return;
  }
  $("reportBody").innerHTML = data
    .map((x) => {
      const value = isMoney
        ? money(x.value)
        : typeof x.value === "number"
        ? x.value.toLocaleString("en-IN")
        : escapeHTML(x.value);
      return `<tr><td>${escapeHTML(x.label)}</td><td>${value}</td></tr>`;
    })
    .join("");
}

/* =====================================================
   CHART COLORS
===================================================== */

const CHART_COLORS = [
  "#1d4ed8", "#15803d", "#d97706", "#dc2626",
  "#7c3aed", "#0891b2", "#db2777", "#0d9488",
  "#ea580c", "#65a30d", "#9333ea", "#0284c7"
];

function chartBackground(type) {
  if (type === "pie" || type === "doughnut") return CHART_COLORS;
  return "rgba(29, 78, 216, 0.75)";
}
function chartBorder(type) {
  if (type === "pie" || type === "doughnut") return "#ffffff";
  return "#1d4ed8";
}

/* =====================================================
   RENDER GRAPH
===================================================== */

function renderGraph() {
  const type = $("graphType").value;
  const chartType = $("chartStyle").value;
  const data = getGraphData(type);
  const isMoney = MONEY_TYPES.has(type);

  const titles = {
    studentsClass: "Students - Class Wise",
    admissionSession: "Admissions - Session Wise",
    feeSummary: "Fee - Demand / Collection / Due",
    monthlyCollection: "Monthly Fee Collection",
    paymentMode: "Payment Mode Wise Collection",
    classDue: "Class Wise Fee Due",
    attendance: "Attendance - Present / Absent / Leave",
    examMarks: "Class Wise Examination Average Marks",
    staff: "Teachers / Staff"
  };

  const title = titles[type] || "School Report";
  $("chartTitle").textContent = title;

  if (chart) {
    chart.destroy();
    chart = null;
  }

  if (!data.length) {
    renderTable([], title, isMoney);
    showStatus("No data available for this report.", "info");
    return;
  }

  const ctx = $("mainChart").getContext("2d");
  chart = new Chart(ctx, {
    type: chartType,
    data: {
      labels: data.map((x) => x.label),
      datasets: [
        {
          label: title,
          data: data.map((x) => x.value),
          backgroundColor: chartBackground(chartType),
          borderColor: chartBorder(chartType),
          borderWidth: 2,
          tension: 0.35,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: true, position: "bottom" },
        title: { display: true, text: title, font: { size: 16, weight: "bold" } },
        tooltip: {
          callbacks: {
            label: function (ctx) {
              let label = ctx.label || "";
              let value = ctx.parsed.y ?? ctx.parsed;
              if (isMoney) value = money(value);
              else value = Number(value || 0).toLocaleString("en-IN");
              return label + ": " + value;
            }
          }
        }
      },
      scales:
        chartType === "pie" || chartType === "doughnut"
          ? undefined
          : {
              y: {
                beginAtZero: true,
                ticks: {
                  callback: function (value) {
                    if (isMoney) {
                      if (value >= 10000000) return "Rs " + (value / 10000000) + "Cr";
                      if (value >= 100000) return "Rs " + (value / 100000) + "L";
                      if (value >= 1000) return "Rs " + (value / 1000) + "K";
                      return "Rs " + value;
                    }
                    return value;
                  }
                }
              }
            }
    }
  });

  renderTable(data, title, isMoney);
}

/* =====================================================
   PRINT & EVENTS
===================================================== */

function printReport() {
  window.print();
}

$("graphType").addEventListener("change", renderGraph);
$("chartStyle").addEventListener("change", renderGraph);
$("refreshBtn").addEventListener("click", loadAllData);
$("printBtn").addEventListener("click", printReport);

/* =====================================================
   AUTH INIT
===================================================== */

(async function init() {
  try {
    if (authPersistence && typeof authPersistence.then === "function") {
      await authPersistence;
    }
  } catch (e) {
    console.warn("authPersistence:", e);
  }

  if (auth.currentUser) {
    await loadAllData();
    return;
  }

  const unsub = auth.onAuthStateChanged(async (user) => {
    unsub();
    if (user) await loadAllData();
    else showStatus("Please login to view reports.", "error");
  });
})();