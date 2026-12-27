// =====================================================
// HPS FEES MANAGEMENT ERP
// FULL WORKING CODE - Session: 2026-27
// =====================================================

import { db, auth } from "../firebase.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

// =====================================================
// GLOBAL DATA
// =====================================================

let students = [];
let structures = [];
let demands = [];
let payments = [];
let adjustments = [];
let refunds = [];

let currentStudentForPayment = null;

const SESSION = "2026-27";

// =====================================================
// AUTH
// =====================================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    showMessage("Admin login nahi hai. Pehle login karein.", "error");
    setTimeout(() => {
      window.location.href = "login.html";
    }, 1500);
    return;
  }

  try {
    await loadAllData();
  } catch (error) {
    console.error("Fees loading error:", error);
    showMessage("Fees data load nahi ho paya: " + error.message, "error");
  }
});

// =====================================================
// LOAD ALL DATA
// =====================================================

async function loadAllData() {
  await Promise.all([
    loadStudents(),
    loadStructures(),
    loadDemands(),
    loadPayments(),
    loadAdjustments(),
    loadRefunds()
  ]);

  // Purane/adhure demands ko reconcile karo
  await syncAutoDemands();

  refreshAllUI();
}

function refreshAllUI() {
  updateDashboard();
  renderStructures();
  renderDemandTable();
  renderPayments();
  renderAdjustments();
  renderRefunds();
  renderReceipts();
  loadDues();
}

// =====================================================
// LOAD FUNCTIONS (Flexible field names)
// =====================================================

async function loadStudents() {
  const snap = await getDocs(collection(db, "students"));
  students = [];

  snap.forEach((d) => {
    const data = d.data();
    const active =
      data.active !== false &&
      data.deleted !== true &&
      String(data.status || "").toLowerCase() !== "deleted";

    if (active) {
      students.push({ id: d.id, ...data });
    }
  });

  setText("statStudents", students.length);
}

async function loadStructures() {
  const snap = await getDocs(collection(db, "feeStructures"));
  structures = [];
  snap.forEach((d) => {
    structures.push({ id: d.id, ...d.data() });
  });
}

async function loadDemands() {
  const snap = await getDocs(collection(db, "feeDemands"));
  demands = [];
  snap.forEach((d) => {
    demands.push({ id: d.id, ...d.data() });
  });
}

async function loadPayments() {
  const snap = await getDocs(collection(db, "feePayments"));
  payments = [];
  snap.forEach((d) => {
    payments.push({ id: d.id, ...d.data() });
  });
}

async function loadAdjustments() {
  const snap = await getDocs(collection(db, "feeAdjustments"));
  adjustments = [];
  snap.forEach((d) => {
    adjustments.push({ id: d.id, ...d.data() });
  });
}

async function loadRefunds() {
  const snap = await getDocs(collection(db, "feeRefunds"));
  refunds = [];
  snap.forEach((d) => {
    refunds.push({ id: d.id, ...d.data() });
  });
}

// =====================================================
// HELPERS
// =====================================================

function showMessage(message, type = "info") {
  const el = document.getElementById("message");
  if (!el) return;
  el.textContent = message;
  el.className = "message show " + type;
  setTimeout(() => {
    el.className = "message";
  }, 5000);
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function money(value) {
  return "Rs " + num(value).toLocaleString("en-IN");
}

function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function studentClass(student) {
  return String(
    student?.className ||
      student?.class ||
      student?.admissionClass ||
      student?.class_name ||
      ""
  ).trim();
}

function studentName(student) {
  return (
    student?.studentName ||
    student?.name ||
    student?.fullName ||
    student?.student_name ||
    ""
  );
}

function studentFather(student) {
  return (
    student?.fatherName ||
    student?.father ||
    student?.fathersName ||
    student?.guardianName ||
    student?.guardian ||
    ""
  );
}

function admissionNumber(student) {
  return String(
    student?.admissionNumber ||
      student?.admissionNo ||
      student?.admission_no ||
      student?.admission ||
      ""
  ).trim();
}

function studentSection(student) {
  return String(student?.section || "").trim();
}

function norm(value) {
  return String(value || "").trim().toLowerCase();
}

function findStudent(admissionNo) {
  const value = norm(admissionNo);
  if (!value) return null;
  return students.find((s) => norm(admissionNumber(s)) === value) || null;
}

function searchStudents(query) {
  const q = norm(query);
  if (!q) return [];
  return students.filter((s) => {
    return (
      norm(admissionNumber(s)).includes(q) ||
      norm(studentName(s)).includes(q) ||
      norm(studentFather(s)).includes(q)
    );
  });
}

function isActiveStudentId(studentId) {
  return students.some((s) => String(s.id) === String(studentId));
}

function getStructure(className, session = SESSION) {
  const target = norm(className);
  return (
    structures.find((s) => {
      const sClass = norm(s.className || s.class || s.class_name);
      const sSession = String(s.session || "").trim();
      return sClass === target && sSession === String(session).trim();
    }) || null
  );
}

function isValidDemand(demand) {
  return isActiveStudentId(demand.studentId);
}

function getValidDemands() {
  return demands.filter(isValidDemand);
}

function demandExists(studentId, head, period, session) {
  return demands.some(
    (d) =>
      String(d.studentId) === String(studentId) &&
      String(d.head) === String(head) &&
      String(d.period) === String(period) &&
      String(d.session || SESSION) === String(session)
  );
}

function annualAlreadyExists(studentId, session) {
  return demands.some(
    (d) =>
      String(d.studentId) === String(studentId) &&
      String(d.head) === "Annual" &&
      String(d.session || SESSION) === String(session)
  );
}

function getMonthKey(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

function monthLabel(period) {
  const p = String(period || "");
  if (/^\d{4}-\d{2}$/.test(p)) {
    const [y, m] = p.split("-");
    const names = [
      "January","February","March","April","May","June",
      "July","August","September","October","November","December"
    ];
    return names[Number(m) - 1] + " " + y;
  }
  return p || "-";
}

// =====================================================
// AUTO DEMAND GENERATION
// =====================================================

async function syncAutoDemands() {
  const currentMonth = getMonthKey();
  let created = 0;

  for (const student of students) {
    const cls = studentClass(student);
    const structure = getStructure(cls, SESSION);

    // Agar structure nahi mila to bhi student ke liye skip
    if (!structure) continue;

    const common = {
      studentId: student.id,
      studentName: studentName(student),
      fatherName: studentFather(student),
      admissionNumber: admissionNumber(student),
      className: cls,
      section: studentSection(student),
      session: SESSION,
      createdAt: serverTimestamp()
    };

    // 1. Admission Fee (one time)
    const admissionFee = num(structure.admissionFee);
    if (
      admissionFee > 0 &&
      !demandExists(student.id, "Admission", SESSION, SESSION)
    ) {
      await addDoc(collection(db, "feeDemands"), {
        ...common,
        head: "Admission",
        period: SESSION,
        amount: admissionFee,
        paid: 0,
        due: admissionFee,
        status: "Due"
      });
      created++;
    }

    // 2. Annual Fee (only once)
    const annual = num(structure.annualFee);
    if (annual > 0 && !annualAlreadyExists(student.id, SESSION)) {
      await addDoc(collection(db, "feeDemands"), {
        ...common,
        head: "Annual",
        period: SESSION,
        amount: annual,
        paid: 0,
        due: annual,
        status: "Due"
      });
      created++;
    }

    // 3. Current Month Tuition
    const tuition = num(structure.tuitionFee);
    if (
      tuition > 0 &&
      !demandExists(student.id, "Tuition", currentMonth, SESSION)
    ) {
      await addDoc(collection(db, "feeDemands"), {
        ...common,
        head: "Tuition",
        period: currentMonth,
        amount: tuition,
        paid: 0,
        due: tuition,
        status: "Due"
      });
      created++;
    }

    // 4. Current Month Transport (ALWAYS)
    const transport = num(structure.transportFee);
    if (
      transport > 0 &&
      !demandExists(student.id, "Transport", currentMonth, SESSION)
    ) {
      await addDoc(collection(db, "feeDemands"), {
        ...common,
        head: "Transport",
        period: currentMonth,
        amount: transport,
        paid: 0,
        due: transport,
        status: "Due"
      });
      created++;
    }
  }

  if (created > 0) {
    await loadDemands();
  }
}

// =====================================================
// TABS
// =====================================================

window.showTab = function (tabId, button) {
  document.querySelectorAll(".section").forEach((s) => s.classList.remove("active"));
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.remove("active"));

  const section = document.getElementById(tabId);
  if (section) section.classList.add("active");
  if (button) button.classList.add("active");

  if (tabId === "dues") loadDues();
  if (tabId === "reports") updateReports();
};

// =====================================================
// FEE STRUCTURE
// =====================================================

window.saveFeeStructure = async function () {
  try {
    const session =
      document.getElementById("structureSession")?.value.trim() || SESSION;
    const className = document.getElementById("structureClass")?.value || "";

    if (!session || !className) {
      alert("Session aur Class select karein.");
      return;
    }

    const data = {
      session,
      className,
      installment:
        document.getElementById("structureInstallment")?.value || "Monthly",
      admissionFee: num(document.getElementById("admissionFee")?.value),
      tuitionFee: num(document.getElementById("tuitionFee")?.value),
      annualFee: num(document.getElementById("annualFee")?.value),
      examinationFee: num(document.getElementById("examinationFee")?.value),
      computerFee: num(document.getElementById("computerFee")?.value),
      activityFee: num(document.getElementById("activityFee")?.value),
      developmentFee: num(document.getElementById("developmentFee")?.value),
      transportFee: num(document.getElementById("transportFee")?.value),
      hostelFee: num(document.getElementById("hostelFee")?.value),
      otherFee: num(document.getElementById("otherFee")?.value),
      updatedAt: serverTimestamp()
    };

    const existing = structures.find(
      (s) =>
        norm(s.className || s.class) === norm(className) &&
        String(s.session || "").trim() === session
    );

    if (existing) {
      await updateDoc(doc(db, "feeStructures", existing.id), data);
      showMessage("Fee Structure updated.", "success");
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, "feeStructures"), data);
      showMessage("Fee Structure saved.", "success");
    }

    await loadStructures();
    renderStructures();
    await syncAutoDemands();

    refreshAllUI();
  } catch (error) {
    console.error(error);
    showMessage(error.message, "error");
  }
};

function renderStructures() {
  const tbody = document.getElementById("structureTable");
  if (!tbody) return;

  if (!structures.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">No fee structure found.</td></tr>`;
    return;
  }

  tbody.innerHTML = structures
    .map((s) => {
      const total =
        num(s.admissionFee) +
        num(s.tuitionFee) +
        num(s.annualFee) +
        num(s.examinationFee) +
        num(s.computerFee) +
        num(s.activityFee) +
        num(s.developmentFee) +
        num(s.transportFee) +
        num(s.hostelFee) +
        num(s.otherFee);

      return `
<tr>
  <td>${escapeHTML(s.session)}</td>
  <td>${escapeHTML(s.className)}</td>
  <td>${escapeHTML(s.installment)}</td>
  <td>${money(s.tuitionFee)}</td>
  <td>${money(s.annualFee)}</td>
  <td>${money(s.transportFee)}</td>
  <td>${money(total)}</td>
  <td>
    <button class="danger small" onclick="deleteStructure('${s.id}')">Delete</button>
  </td>
</tr>`;
    })
    .join("");
}

window.deleteStructure = async function (id) {
  if (!confirm("Fee structure delete karein?")) return;
  try {
    await deleteDoc(doc(db, "feeStructures", id));
    await loadStructures();
    renderStructures();
    showMessage("Fee structure deleted.", "success");
  } catch (error) {
    showMessage(error.message, "error");
  }
};

// =====================================================
// MANUAL MONTHLY GENERATE
// =====================================================

window.generateMonthlyDemand = async function () {
  const session = document.getElementById("demandSession")?.value || SESSION;
  const classFilter = document.getElementById("demandClass")?.value || "";
  const sectionFilter = document.getElementById("demandSection")?.value || "";
  const month = document.getElementById("demandMonth")?.value || "";

  if (!month) {
    alert("Month select karein.");
    return;
  }

  const filtered = students.filter((student) => {
    const cls = studentClass(student);
    const section = studentSection(student);
    return (
      (!classFilter || norm(cls) === norm(classFilter)) &&
      (!sectionFilter || section === sectionFilter)
    );
  });

  if (!filtered.length) {
    alert("Is selection me koi active student nahi mila.");
    return;
  }

  let created = 0;

  for (const student of filtered) {
    const structure = getStructure(studentClass(student), session);
    if (!structure) continue;

    const common = {
      studentId: student.id,
      studentName: studentName(student),
      fatherName: studentFather(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      section: studentSection(student),
      session,
      createdAt: serverTimestamp()
    };

    const tuition = num(structure.tuitionFee);
    if (tuition > 0 && !demandExists(student.id, "Tuition", month, session)) {
      await addDoc(collection(db, "feeDemands"), {
        ...common,
        head: "Tuition",
        period: month,
        amount: tuition,
        paid: 0,
        due: tuition,
        status: "Due"
      });
      created++;
    }

    const transport = num(structure.transportFee);
    if (transport > 0 && !demandExists(student.id, "Transport", month, session)) {
      await addDoc(collection(db, "feeDemands"), {
        ...common,
        head: "Transport",
        period: month,
        amount: transport,
        paid: 0,
        due: transport,
        status: "Due"
      });
      created++;
    }
  }

  await loadDemands();
  refreshAllUI();
  showMessage(`${created} monthly demand records created.`, "success");
};

// =====================================================
// MANUAL ANNUAL GENERATE
// =====================================================

window.generateAnnualDemand = async function () {
  const session = document.getElementById("demandSession")?.value || SESSION;
  const classFilter = document.getElementById("demandClass")?.value || "";
  const sectionFilter = document.getElementById("demandSection")?.value || "";

  const filtered = students.filter((student) => {
    const cls = studentClass(student);
    const section = studentSection(student);
    return (
      (!classFilter || norm(cls) === norm(classFilter)) &&
      (!sectionFilter || section === sectionFilter)
    );
  });

  if (!filtered.length) {
    alert("Is selection me koi active student nahi mila.");
    return;
  }

  let created = 0;
  let skipped = 0;

  for (const student of filtered) {
    const structure = getStructure(studentClass(student), session);
    if (!structure) continue;

    const annual = num(structure.annualFee);
    if (annual <= 0) continue;

    if (annualAlreadyExists(student.id, session)) {
      skipped++;
      continue;
    }

    await addDoc(collection(db, "feeDemands"), {
      studentId: student.id,
      studentName: studentName(student),
      fatherName: studentFather(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      section: studentSection(student),
      session,
      head: "Annual",
      period: session,
      amount: annual,
      paid: 0,
      due: annual,
      status: "Due",
      createdAt: serverTimestamp()
    });
    created++;
  }

  await loadDemands();
  refreshAllUI();
  showMessage(
    `${created} annual demand created. ${skipped} already existed (skipped).`,
    "success"
  );
};

// =====================================================
// STUDENT SUMMARY / DUE CALCULATION (Reconciled)
// =====================================================

function getStudentDemandSummary(studentId) {
  const student = students.find((s) => String(s.id) === String(studentId));
  const list = getValidDemands().filter(
    (d) => String(d.studentId) === String(studentId)
  );

  let admissionDue = 0;
  let annualDue = 0;
  let tuitionDue = 0;
  let transportDue = 0;
  let otherDue = 0;
  let totalDue = 0;
  let totalDemand = 0;
  let totalPaid = 0;

  const monthMap = {};

  list.forEach((d) => {
    const amount = num(d.amount);
    const paid = num(d.paid);
    const due = Math.max(0, amount - paid);

    totalDemand += amount;
    totalPaid += paid;
    totalDue += due;

    if (d.head === "Admission") admissionDue += due;
    else if (d.head === "Annual") annualDue += due;
    else if (d.head === "Tuition") tuitionDue += due;
    else if (d.head === "Transport") transportDue += due;
    else otherDue += due;

    if (d.head === "Tuition" || d.head === "Transport") {
      const key = String(d.period || "");
      if (!monthMap[key]) {
        monthMap[key] = { period: key, tuition: 0, transport: 0, due: 0 };
      }
      if (d.head === "Tuition") monthMap[key].tuition += due;
      if (d.head === "Transport") monthMap[key].transport += due;
      monthMap[key].due += due;
    }
  });

  // Safety: Agar kisi student ke paas koi demand record hi nahi hai,
  // lekin structure hai, to due calculate karo (bina DB write kiye) - dashboard/dues me 0 na dikhe
  if (list.length === 0 && student) {
    const structure = getStructure(studentClass(student), SESSION);
    if (structure) {
      const currentMonth = getMonthKey();
      const a = num(structure.admissionFee);
      const an = num(structure.annualFee);
      const t = num(structure.tuitionFee);
      const tr = num(structure.transportFee);

      admissionDue = a;
      annualDue = an;
      tuitionDue = t;
      transportDue = tr;
      totalDemand = a + an + t + tr;
      totalDue = totalDemand;

      if (t > 0 || tr > 0) {
        monthMap[currentMonth] = {
          period: currentMonth,
          tuition: t,
          transport: tr,
          due: t + tr
        };
      }
    }
  }

  return {
    admissionDue,
    annualDue,
    tuitionDue,
    transportDue,
    otherDue,
    totalDue,
    totalDemand,
    totalPaid,
    months: Object.values(monthMap).sort((a, b) =>
      String(a.period).localeCompare(String(b.period))
    )
  };
}

function getStudentDue(studentId) {
  return getStudentDemandSummary(studentId).totalDue;
}

// =====================================================
// RENDER DEMAND TABLE
// =====================================================

function renderDemandTable() {
  const tbody = document.getElementById("demandTable");
  if (!tbody) return;

  const valid = getValidDemands();

  if (!valid.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty">No demand records found. Student add karke ya Fee Structure save karke auto generate karein.</td></tr>`;
    return;
  }

  const rows = [...valid].sort((a, b) =>
    String(a.studentName || "").localeCompare(String(b.studentName || ""))
  );

  tbody.innerHTML = rows
    .map((d) => {
      const amount = num(d.amount);
      const paid = num(d.paid);
      const due = Math.max(0, amount - paid);
      const status = due <= 0 ? "Paid" : paid > 0 ? "Partial" : "Due";
      const periodShow =
        d.head === "Tuition" || d.head === "Transport"
          ? monthLabel(d.period)
          : d.period;

      return `
<tr>
  <td>${escapeHTML(d.studentName)}</td>
  <td>${escapeHTML(d.admissionNumber)}</td>
  <td>${escapeHTML(d.className)}</td>
  <td>${escapeHTML(d.head)}</td>
  <td>${escapeHTML(periodShow)}</td>
  <td>${money(amount)}</td>
  <td>${money(paid)}</td>
  <td>${money(due)}</td>
  <td>
    <span class="badge ${
      status === "Paid" ? "green" : status === "Partial" ? "orange" : "red"
    }">${status}</span>
  </td>
</tr>`;
    })
    .join("");
}

// =====================================================
// CLASS-WISE DUES
// =====================================================

window.loadDues = function () {
  const classFilter = document.getElementById("duesClass")?.value || "";
  const sectionFilter = document.getElementById("duesSection")?.value || "";
  const search =
    document.getElementById("duesSearch")?.value?.trim().toLowerCase() || "";

  let list = students.map((student) => {
    const summary = getStudentDemandSummary(student.id);
    return {
      studentId: student.id,
      studentName: studentName(student),
      fatherName: studentFather(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      section: studentSection(student),
      annual: summary.annualDue + summary.admissionDue,
      monthly: summary.tuitionDue + summary.transportDue,
      other: summary.otherDue,
      total: summary.totalDue
    };
  });

  if (classFilter) {
    list = list.filter((x) => norm(x.className) === norm(classFilter));
  }
  if (sectionFilter) {
    list = list.filter((x) => x.section === sectionFilter);
  }
  list = list.filter((x) => x.total > 0);

  if (search) {
    list = list.filter(
      (x) =>
        String(x.studentName).toLowerCase().includes(search) ||
        String(x.admissionNumber).toLowerCase().includes(search) ||
        String(x.fatherName).toLowerCase().includes(search)
    );
  }

  const tbody = document.getElementById("duesTable");
  if (!tbody) return;

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">No dues found.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((x) => {
      return `
<tr>
  <td>${escapeHTML(x.studentName)}</td>
  <td>${escapeHTML(x.admissionNumber)}</td>
  <td>${escapeHTML(x.className)}${
        x.section ? " / " + escapeHTML(x.section) : ""
      }</td>
  <td>${money(x.annual)}</td>
  <td>${money(x.monthly)}</td>
  <td>${money(x.other)}</td>
  <td><strong>${money(x.total)}</strong></td>
  <td>
    <button class="success small" onclick="openPaymentForStudent('${escapeHTML(
      x.admissionNumber
    )}')">Collect</button>
  </td>
</tr>`;
    })
    .join("");
};

// =====================================================
// PAYMENT MODAL — with Month + Head options
// =====================================================

window.openPaymentForStudent = function (admissionNo) {
  const student = findStudent(admissionNo);
  if (!student) {
    alert("Student nahi mila.");
    return;
  }
  renderPaymentModal(student);
};

function renderPaymentModal(student) {
  currentStudentForPayment = student;
  const summary = getStudentDemandSummary(student.id);

  const monthRows = summary.months.length
    ? summary.months
        .map(
          (m) => `
<tr>
  <td>${escapeHTML(monthLabel(m.period))}</td>
  <td>${money(m.tuition)}</td>
  <td>${money(m.transport)}</td>
  <td><strong>${money(m.due)}</strong></td>
</tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="empty">Koi monthly due nahi.</td></tr>`;

  const info = document.getElementById("modalStudentInfo");
  if (info) {
    info.innerHTML = `
<div class="student-summary">
  <div class="summary-box"><span>Student</span><strong>${escapeHTML(
    studentName(student)
  )}</strong></div>
  <div class="summary-box"><span>Father Name</span><strong>${escapeHTML(
    studentFather(student)
  )}</strong></div>
  <div class="summary-box"><span>Admission</span><strong>${escapeHTML(
    admissionNumber(student)
  )}</strong></div>
  <div class="summary-box"><span>Class</span><strong>${escapeHTML(
    studentClass(student)
  )}</strong></div>
  <div class="summary-box"><span>Total Due</span><strong>${money(
    summary.totalDue
  )}</strong></div>
</div>

<div class="breakdown">
  <h3>Due Breakdown</h3>
  <div class="student-summary">
    <div class="summary-box"><span>Admission Due</span><strong>${money(
      summary.admissionDue
    )}</strong></div>
    <div class="summary-box"><span>Annual Due</span><strong>${money(
      summary.annualDue
    )}</strong></div>
    <div class="summary-box"><span>Tuition Due</span><strong>${money(
      summary.tuitionDue
    )}</strong></div>
    <div class="summary-box"><span>Transport Due</span><strong>${money(
      summary.transportDue
    )}</strong></div>
  </div>

  <h3>Month-wise Due</h3>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>Month</th><th>Tuition</th><th>Transport</th><th>Total Due</th></tr>
      </thead>
      <tbody>${monthRows}</tbody>
    </table>
  </div>
</div>`;
  }

  // Payment options (Head checkboxes)
  const opt = document.getElementById("modalHeadOptions");
  if (opt) {
    opt.innerHTML = `
<label class="check-row"><input type="checkbox" class="head-opt" value="Tuition" checked> Tuition Fee</label>
<label class="check-row"><input type="checkbox" class="head-opt" value="Transport" checked> Transport Fee</label>
<label class="check-row"><input type="checkbox" class="head-opt" value="Annual" checked> Annual Fee</label>
<label class="check-row"><input type="checkbox" class="head-opt" value="Admission" checked> Admission Fee</label>
`;
  }

  const amountEl = document.getElementById("modalAmount");
  if (amountEl) amountEl.value = "";

  const receiptEl = document.getElementById("modalReceipt");
  if (receiptEl) receiptEl.value = generateReceiptNumber();

  const monthEl = document.getElementById("modalMonth");
  if (monthEl) monthEl.value = getMonthKey();

  document.getElementById("paymentModal")?.classList.add("show");
}

window.closeModal = function (id) {
  document.getElementById(id)?.classList.remove("show");
};

function generateReceiptNumber() {
  return "HPS-" + Date.now();
}

// =====================================================
// COLLECTION TAB STUDENT SEARCH
// =====================================================

window.searchPaymentStudent = function () {
  const query = document.getElementById("paymentSearch")?.value || "";
  const results = searchStudents(query);
  const box = document.getElementById("paymentSearchResults");
  if (!box) return;

  if (!query.trim()) {
    box.innerHTML = "";
    return;
  }

  if (!results.length) {
    box.innerHTML = `<div class="empty">Koi student nahi mila.</div>`;
    return;
  }

  box.innerHTML = results
    .slice(0, 10)
    .map((s) => {
      const due = getStudentDue(s.id);
      return `
<div class="search-item" onclick="selectPaymentStudent('${escapeHTML(
        admissionNumber(s)
      )}')">
  <div>
    <strong>${escapeHTML(studentName(s))}</strong>
    <div class="muted">Admission: ${escapeHTML(
      admissionNumber(s)
    )} | Father: ${escapeHTML(studentFather(s))}</div>
    <div class="muted">Class: ${escapeHTML(studentClass(s))}</div>
  </div>
  <div>
    <strong>${money(due)}</strong>
    <div class="muted">Due</div>
  </div>
</div>`;
    })
    .join("");
};

window.selectPaymentStudent = function (admissionNo) {
  const student = findStudent(admissionNo);
  if (!student) return;

  currentStudentForPayment = student;

  const admEl = document.getElementById("paymentAdmission");
  if (admEl) admEl.value = admissionNumber(student);

  const box = document.getElementById("paymentSearchResults");
  if (box) box.innerHTML = "";

  const summary = getStudentDemandSummary(student.id);
  const info = document.getElementById("paymentStudentInfo");
  if (info) {
    info.innerHTML = `
<div class="student-summary">
  <div class="summary-box"><span>Student</span><strong>${escapeHTML(
    studentName(student)
  )}</strong></div>
  <div class="summary-box"><span>Father</span><strong>${escapeHTML(
    studentFather(student)
  )}</strong></div>
  <div class="summary-box"><span>Class</span><strong>${escapeHTML(
    studentClass(student)
  )}</strong></div>
  <div class="summary-box"><span>Total Due</span><strong>${money(
    summary.totalDue
  )}</strong></div>
</div>`;
  }
};

// =====================================================
// PAYMENT ALLOCATION (with head filter)
// =====================================================

async function applyToDemands(studentId, amount, allowedHeads = null) {
  let remaining = num(amount);
  const allocated = [];

  const studentDemands = getValidDemands()
    .filter((d) => String(d.studentId) === String(studentId))
    .sort((a, b) => {
      const aPriority = a.head === "Admission" || a.head === "Annual" ? 0 : 1;
      const bPriority = b.head === "Admission" || b.head === "Annual" ? 0 : 1;
      if (aPriority !== bPriority) return aPriority - bPriority;
      return String(a.period || "").localeCompare(String(b.period || ""));
    });

  for (const demand of studentDemands) {
    if (remaining <= 0) break;

    if (allowedHeads && allowedHeads.length && !allowedHeads.includes(demand.head)) {
      continue;
    }

    const currentPaid = num(demand.paid);
    const amountDue = Math.max(0, num(demand.amount) - currentPaid);
    if (amountDue <= 0) continue;

    const allocate = Math.min(remaining, amountDue);
    const newPaid = currentPaid + allocate;
    const newDue = Math.max(0, num(demand.amount) - newPaid);

    await updateDoc(doc(db, "feeDemands", demand.id), {
      paid: newPaid,
      due: newDue,
      status: newDue <= 0 ? "Paid" : "Partial"
    });

    allocated.push({
      head: demand.head,
      period: demand.period,
      amount: allocate
    });

    remaining -= allocate;
  }

  return { remaining, allocated };
}

// =====================================================
// SAVE PAYMENT (Modal)
// =====================================================

window.saveModalPayment = async function () {
  if (!currentStudentForPayment) {
    alert("Student select karein.");
    return;
  }

  const amount = num(document.getElementById("modalAmount")?.value);
  if (amount <= 0) {
    alert("Valid amount daalein.");
    return;
  }

  const mode = document.getElementById("modalMode")?.value || "Cash";
  const receipt =
    document.getElementById("modalReceipt")?.value || generateReceiptNumber();
  const month = document.getElementById("modalMonth")?.value || getMonthKey();

  const checkedHeads = Array.from(
    document.querySelectorAll(".head-opt:checked")
  ).map((el) => el.value);

  await savePaymentInternal(
    currentStudentForPayment,
    amount,
    mode,
    receipt,
    month,
    "",
    checkedHeads
  );
  closeModal("paymentModal");
};

// =====================================================
// COLLECT PAYMENT (Collection tab)
// =====================================================

window.collectPayment = async function () {
  const admission =
    document.getElementById("paymentAdmission")?.value.trim() || "";
  const amount = num(document.getElementById("paymentAmount")?.value);

  if (!admission || amount <= 0) {
    alert("Admission number aur amount daalein.");
    return;
  }

  let student = findStudent(admission);
  if (!student) {
    const results = searchStudents(admission);
    if (results.length === 1) student = results[0];
  }
  if (!student) {
    alert("Student nahi mila.");
    return;
  }

  const mode = document.getElementById("paymentMode")?.value || "Cash";
  const receipt =
    document.getElementById("receiptNo")?.value || generateReceiptNumber();
  const month = document.getElementById("paymentMonth")?.value || getMonthKey();
  const remarks = document.getElementById("paymentRemarks")?.value || "";

  const checkedHeads = Array.from(
    document.querySelectorAll(".pay-head-opt:checked")
  ).map((el) => el.value);

  await savePaymentInternal(
    student,
    amount,
    mode,
    receipt,
    month,
    remarks,
    checkedHeads.length ? checkedHeads : null
  );

  ["paymentAdmission", "paymentAmount", "receiptNo", "paymentRemarks"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    }
  );
  const info = document.getElementById("paymentStudentInfo");
  if (info) info.innerHTML = "";
};

// =====================================================
// SAVE PAYMENT INTERNAL (Common)
// =====================================================

async function savePaymentInternal(
  student,
  amount,
  mode,
  receipt,
  month,
  remarks,
  allowedHeads = null
) {
  try {
    await loadDemands();

    // Agar student ke demands nahi hain (purana data), pehle generate karo
    const existing = getValidDemands().filter(
      (d) => String(d.studentId) === String(student.id)
    );
    if (!existing.length) {
      await createDemandsForStudent(student);
      await loadDemands();
    }

    const { remaining, allocated } = await applyToDemands(
      student.id,
      amount,
      allowedHeads
    );

    const breakdownStr = allocated
      .map(
        (a) =>
          `${a.head} (${a.head === "Tuition" || a.head === "Transport" ? monthLabel(a.period) : a.period}): ${money(a.amount)}`
      )
      .join(" | ");

    await addDoc(collection(db, "feePayments"), {
      studentId: student.id,
      studentName: studentName(student),
      fatherName: studentFather(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      section: studentSection(student),
      session: SESSION,
      amount,
      mode,
      receiptNo: receipt,
      month,
      remarks: remarks || "",
      breakdown: breakdownStr,
      allocations: allocated,
      unallocated: remaining,
      createdAt: serverTimestamp()
    });

    await loadDemands();
    await loadPayments();

    refreshAllUI();

    if (remaining > 0) {
      showMessage(
        `Payment ${money(amount)} collected. Extra ${money(remaining)} unallocated.`,
        "success"
      );
    } else {
      showMessage(
        `Payment ${money(amount)} collected. Receipt: ${receipt}`,
        "success"
      );
    }
  } catch (error) {
    console.error(error);
    showMessage(error.message, "error");
  }
}

// Helper: Kisi student ke liye demands banado (agar missing ho)
async function createDemandsForStudent(student) {
  const cls = studentClass(student);
  const structure = getStructure(cls, SESSION);
  if (!structure) return;

  const currentMonth = getMonthKey();
  const common = {
    studentId: student.id,
    studentName: studentName(student),
    fatherName: studentFather(student),
    admissionNumber: admissionNumber(student),
    className: cls,
    section: studentSection(student),
    session: SESSION,
    createdAt: serverTimestamp()
  };

  const addIfMissing = async (head, period, amount) => {
    if (amount <= 0) return;
    if (demandExists(student.id, head, period, SESSION)) return;
    await addDoc(collection(db, "feeDemands"), {
      ...common,
      head,
      period,
      amount,
      paid: 0,
      due: amount,
      status: "Due"
    });
  };

  await addIfMissing("Admission", SESSION, num(structure.admissionFee));
  if (!annualAlreadyExists(student.id, SESSION)) {
    await addIfMissing("Annual", SESSION, num(structure.annualFee));
  }
  await addIfMissing("Tuition", currentMonth, num(structure.tuitionFee));
  await addIfMissing("Transport", currentMonth, num(structure.transportFee));
}

// =====================================================
// RENDER PAYMENTS / RECEIPTS
// =====================================================

function renderPayments() {
  const tbody = document.getElementById("paymentTable");
  if (!tbody) return;

  if (!payments.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty">No payments found.</td></tr>`;
    return;
  }

  tbody.innerHTML = [...payments]
    .reverse()
    .map((p) => {
      const date = p.createdAt?.toDate
        ? p.createdAt.toDate().toLocaleDateString("en-IN")
        : new Date().toLocaleDateString("en-IN");

      return `
<tr>
  <td>${date}</td>
  <td>${escapeHTML(p.studentName)}</td>
  <td>${escapeHTML(p.admissionNumber)}</td>
  <td>${money(p.amount)}</td>
  <td>${escapeHTML(p.mode)}</td>
  <td>${escapeHTML(p.receiptNo)}</td>
  <td>
    <button class="primary small" onclick="printReceipt('${p.id}')">Print Receipt</button>
  </td>
</tr>`;
    })
    .join("");
}

function renderReceipts() {
  const tbody = document.getElementById("receiptTable");
  if (!tbody) return;

  if (!payments.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty">No receipts found.</td></tr>`;
    return;
  }

  tbody.innerHTML = [...payments]
    .reverse()
    .map((p) => {
      const date = p.createdAt?.toDate
        ? p.createdAt.toDate().toLocaleDateString("en-IN")
        : new Date().toLocaleDateString("en-IN");

      return `
<tr>
  <td>${escapeHTML(p.receiptNo)}</td>
  <td>${date}</td>
  <td>${escapeHTML(p.studentName)}</td>
  <td>${escapeHTML(p.admissionNumber)}</td>
  <td>${money(p.amount)}</td>
  <td>${escapeHTML(p.mode)}</td>
  <td>
    <button class="success small" onclick="printReceipt('${p.id}')">Print</button>
  </td>
</tr>`;
    })
    .join("");
}

// =====================================================
// PRINT RECEIPT (Full breakdown + remaining due + date)
// =====================================================

window.printReceipt = function (paymentId) {
  const payment = payments.find((p) => p.id === paymentId);
  if (!payment) {
    alert("Receipt nahi mili.");
    return;
  }

  const student = students.find(
    (s) => String(s.id) === String(payment.studentId)
  );

  const summary = student ? getStudentDemandSummary(student.id) : null;

  const dateStr = payment.createdAt?.toDate
    ? payment.createdAt.toDate().toLocaleDateString("en-IN")
    : new Date().toLocaleDateString("en-IN");

  let allocationRows = "";
  if (Array.isArray(payment.allocations) && payment.allocations.length) {
    allocationRows = payment.allocations
      .map(
        (a) => `
<tr>
  <td>${escapeHTML(a.head)}</td>
  <td>${escapeHTML(
    a.head === "Tuition" || a.head === "Transport"
      ? monthLabel(a.period)
      : a.period
  )}</td>
  <td>${money(a.amount)}</td>
</tr>`
      )
      .join("");
  } else if (payment.breakdown) {
    allocationRows = `<tr><td colspan="3">${escapeHTML(payment.breakdown)}</td></tr>`;
  } else {
    allocationRows = `<tr><td colspan="3">-</td></tr>`;
  }

  const dueAfter = summary ? summary.totalDue : 0;

  const html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Fee Receipt</title>
<style>
body{font-family:Arial,sans-serif;padding:20px;color:#111;}
.receipt{width:760px;max-width:100%;margin:auto;border:2px solid #111;padding:25px;}
.header{text-align:center;border-bottom:1px solid #333;padding-bottom:15px;}
.header h1{margin:0;}
.info{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:20px 0;}
.box{border:1px solid #aaa;padding:9px;font-size:14px;}
table{width:100%;border-collapse:collapse;margin-top:10px;}
th,td{border:1px solid #777;padding:9px;font-size:14px;text-align:left;}
th{background:#f2f2f2;}
.amount{font-size:22px;font-weight:bold;}
.sign{display:flex;justify-content:space-between;margin-top:60px;font-size:14px;}
</style>
</head>
<body>
<div class="receipt">
  <div class="header">
    <h1>HIMALAYAN PUBLIC SCHOOL</h1>
    <p>Chakia, East Champaran, Bihar</p>
    <h3>FEE PAYMENT RECEIPT</h3>
  </div>

  <div class="info">
    <div class="box"><strong>Student</strong><br>${escapeHTML(payment.studentName)}</div>
    <div class="box"><strong>Father Name</strong><br>${escapeHTML(
      payment.fatherName || (student ? studentFather(student) : "")
    )}</div>
    <div class="box"><strong>Admission No.</strong><br>${escapeHTML(payment.admissionNumber)}</div>
    <div class="box"><strong>Class</strong><br>${escapeHTML(payment.className)}</div>
    <div class="box"><strong>Session</strong><br>${escapeHTML(payment.session || SESSION)}</div>
    <div class="box"><strong>Receipt No.</strong><br>${escapeHTML(payment.receiptNo)}</div>
    <div class="box"><strong>Date</strong><br>${escapeHTML(dateStr)}</div>
    <div class="box"><strong>Payment Mode</strong><br>${escapeHTML(payment.mode)}</div>
  </div>

  <h3>Payment Details (Kis-kis cheez ka paisa)</h3>
  <table>
    <thead>
      <tr><th>Fee Head</th><th>Period / Month</th><th>Amount Paid</th></tr>
    </thead>
    <tbody>
      ${allocationRows}
      <tr>
        <th colspan="2">Total Received</th>
        <th class="amount">${money(payment.amount)}</th>
      </tr>
    </tbody>
  </table>

  ${
    summary
      ? `
  <h3 style="margin-top:20px;">Current Due Summary</h3>
  <table>
    <tr><th>Admission Due</th><td>${money(summary.admissionDue)}</td></tr>
    <tr><th>Annual Due</th><td>${money(summary.annualDue)}</td></tr>
    <tr><th>Tuition Due</th><td>${money(summary.tuitionDue)}</td></tr>
    <tr><th>Transport Due</th><td>${money(summary.transportDue)}</td></tr>
    <tr><th>Total Remaining Due</th><td><strong>${money(dueAfter)}</strong></td></tr>
  </table>`
      : ""
  }

  <p style="margin-top:20px;">Amount received successfully.</p>

  <div class="sign">
    <div>Parent Signature</div>
    <div>Accountant</div>
    <div>Principal</div>
  </div>
</div>
<script>window.onload=function(){window.print();};<\/script>
</body>
</html>`;

  openPrintWindow(html);
};

// =====================================================
// DEMAND BILL PRINT
// =====================================================

window.printDemandBill = function () {
  const session = document.getElementById("demandSession")?.value || SESSION;
  const classFilter = document.getElementById("demandClass")?.value || "";
  const sectionFilter = document.getElementById("demandSection")?.value || "";

  let list = students.filter((student) => {
    const cls = studentClass(student);
    const section = studentSection(student);
    return (
      (!classFilter || norm(cls) === norm(classFilter)) &&
      (!sectionFilter || section === sectionFilter)
    );
  });

  if (!list.length) {
    alert("Is selection me koi student nahi mila.");
    return;
  }

  const blocks = list
    .map((student) => {
      const summary = getStudentDemandSummary(student.id);
      const demandList = getValidDemands().filter(
        (d) => String(d.studentId) === String(student.id)
      );

      const rows = demandList.length
        ? demandList
            .map((d) => {
              const due = Math.max(0, num(d.amount) - num(d.paid));
              const periodShow =
                d.head === "Tuition" || d.head === "Transport"
                  ? monthLabel(d.period)
                  : d.period;
              return `
<tr>
  <td>${escapeHTML(d.head)}</td>
  <td>${escapeHTML(periodShow)}</td>
  <td>${money(d.amount)}</td>
  <td>${money(d.paid)}</td>
  <td>${money(due)}</td>
</tr>`;
            })
            .join("")
        : `<tr><td colspan="5">No demand records</td></tr>`;

      return `
<div class="bill">
  <div class="bill-head">
    <h2>HIMALAYAN PUBLIC SCHOOL</h2>
    <p>Chakia, East Champaran, Bihar | Session: ${escapeHTML(session)}</p>
    <h3>FEE DEMAND BILL</h3>
  </div>
  <div class="bill-info">
    <div><strong>Student:</strong> ${escapeHTML(studentName(student))}</div>
    <div><strong>Father:</strong> ${escapeHTML(studentFather(student))}</div>
    <div><strong>Admission:</strong> ${escapeHTML(admissionNumber(student))}</div>
    <div><strong>Class:</strong> ${escapeHTML(studentClass(student))}${
        studentSection(student) ? " / " + escapeHTML(studentSection(student)) : ""
      }</div>
  </div>
  <table>
    <thead>
      <tr><th>Head</th><th>Period</th><th>Amount</th><th>Paid</th><th>Due</th></tr>
    </thead>
    <tbody>${rows}</tbody>
    <tfoot>
      <tr><th colspan="4">Total Due</th><th>${money(summary.totalDue)}</th></tr>
    </tfoot>
  </table>
</div>`;
    })
    .join("");

  const html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Demand Bills</title>
<style>
body{font-family:Arial,sans-serif;padding:20px;color:#111;}
.bill{border:1px solid #333;padding:20px;margin-bottom:25px;page-break-inside:avoid;}
.bill-head{text-align:center;border-bottom:1px solid #333;padding-bottom:10px;margin-bottom:12px;}
.bill-head h2{margin:0;}
.bill-info{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:14px;margin-bottom:12px;}
table{width:100%;border-collapse:collapse;}
th,td{border:1px solid #777;padding:8px;font-size:13px;text-align:left;}
th{background:#f2f2f2;}
tfoot th{font-weight:bold;}
</style>
</head>
<body>
${blocks}
<script>window.onload=function(){window.print();};<\/script>
</body>
</html>`;

  openPrintWindow(html);
};

// =====================================================
// STUDENT LEDGER
// =====================================================

window.searchStudent = function () {
  const admission =
    document.getElementById("studentSearch")?.value.trim() || "";
  const student = findStudent(admission);
  const result = document.getElementById("studentResult");
  if (!result) return;

  if (!student) {
    result.innerHTML = `<div class="empty">Student nahi mila.</div>`;
    return;
  }

  const studentDemands = getValidDemands().filter(
    (d) => String(d.studentId) === String(student.id)
  );

  const summary = getStudentDemandSummary(student.id);

  const monthRows = summary.months.length
    ? summary.months
        .map(
          (m) => `
<tr>
  <td>${escapeHTML(monthLabel(m.period))}</td>
  <td>${money(m.tuition)}</td>
  <td>${money(m.transport)}</td>
  <td><strong>${money(m.due)}</strong></td>
</tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="empty">Koi monthly due nahi.</td></tr>`;

  result.innerHTML = `
<div class="student-summary">
  <div class="summary-box"><span>Student</span><strong>${escapeHTML(
    studentName(student)
  )}</strong></div>
  <div class="summary-box"><span>Father Name</span><strong>${escapeHTML(
    studentFather(student)
  )}</strong></div>
  <div class="summary-box"><span>Admission No.</span><strong>${escapeHTML(
    admissionNumber(student)
  )}</strong></div>
  <div class="summary-box"><span>Total Demand</span><strong>${money(
    summary.totalDemand
  )}</strong></div>
  <div class="summary-box"><span>Total Paid</span><strong>${money(
    summary.totalPaid
  )}</strong></div>
  <div class="summary-box"><span>Total Due</span><strong>${money(
    summary.totalDue
  )}</strong></div>
</div>

<div class="student-summary">
  <div class="summary-box"><span>Admission Due</span><strong>${money(
    summary.admissionDue
  )}</strong></div>
  <div class="summary-box"><span>Annual Due</span><strong>${money(
    summary.annualDue
  )}</strong></div>
  <div class="summary-box"><span>Tuition Due</span><strong>${money(
    summary.tuitionDue
  )}</strong></div>
  <div class="summary-box"><span>Transport Due</span><strong>${money(
    summary.transportDue
  )}</strong></div>
</div>

<h3 style="margin-top:15px;">Month-wise Due</h3>
<div class="table-wrap">
<table>
  <thead>
    <tr><th>Month</th><th>Tuition</th><th>Transport</th><th>Total Due</th></tr>
  </thead>
  <tbody>${monthRows}</tbody>
</table>
</div>

<h3 style="margin-top:15px;">All Demand Records</h3>
<div class="table-wrap">
<table>
  <thead>
    <tr><th>Head</th><th>Period</th><th>Demand</th><th>Paid</th><th>Due</th><th>Status</th></tr>
  </thead>
  <tbody>
    ${studentDemands
      .map((d) => {
        const due = Math.max(0, num(d.amount) - num(d.paid));
        return `
<tr>
  <td>${escapeHTML(d.head)}</td>
  <td>${escapeHTML(
    d.head === "Tuition" || d.head === "Transport"
      ? monthLabel(d.period)
      : d.period
  )}</td>
  <td>${money(d.amount)}</td>
  <td>${money(d.paid)}</td>
  <td>${money(due)}</td>
  <td>${due <= 0 ? "Paid" : num(d.paid) > 0 ? "Partial" : "Due"}</td>
</tr>`;
      })
      .join("")}
  </tbody>
</table>
</div>
<br>
<button class="success" onclick="openPaymentForStudent('${escapeHTML(
    admissionNumber(student)
  )}')">Collect Fee</button>`;
};

// =====================================================
// ADJUSTMENT
// =====================================================

window.saveAdjustment = async function () {
  const admission =
    document.getElementById("adjustmentAdmission")?.value.trim() || "";
  const amount = num(document.getElementById("adjustmentAmount")?.value);
  const direction =
    document.getElementById("adjustmentDirection")?.value || "decrease";
  const type = document.getElementById("adjustmentType")?.value || "Discount";
  const reason = document.getElementById("adjustmentReason")?.value || "";

  const student = findStudent(admission);
  if (!student || amount <= 0) {
    alert("Student aur valid amount daalein.");
    return;
  }

  try {
    await addDoc(collection(db, "feeAdjustments"), {
      studentId: student.id,
      studentName: studentName(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      type,
      direction,
      amount,
      reason,
      session: SESSION,
      createdAt: serverTimestamp()
    });

    if (direction === "decrease") {
      await loadDemands();
      await applyToDemands(student.id, amount);
    } else {
      await addDoc(collection(db, "feeDemands"), {
        studentId: student.id,
        studentName: studentName(student),
        fatherName: studentFather(student),
        admissionNumber: admissionNumber(student),
        className: studentClass(student),
        section: studentSection(student),
        session: SESSION,
        head: type,
        period: getMonthKey(),
        amount,
        paid: 0,
        due: amount,
        status: "Due",
        createdAt: serverTimestamp()
      });
    }

    await loadAdjustments();
    await loadDemands();
    refreshAllUI();
    showMessage("Adjustment saved and applied to dues.", "success");
  } catch (error) {
    showMessage(error.message, "error");
  }
};

function renderAdjustments() {
  const tbody = document.getElementById("adjustmentTable");
  if (!tbody) return;

  tbody.innerHTML = [...adjustments]
    .reverse()
    .map((a) => {
      const date = a.createdAt?.toDate
        ? a.createdAt.toDate().toLocaleDateString("en-IN")
        : "";
      return `
<tr>
  <td>${date}</td>
  <td>${escapeHTML(a.studentName)}</td>
  <td>${escapeHTML(a.admissionNumber)}</td>
  <td>${escapeHTML(a.type)}</td>
  <td>${escapeHTML(a.direction)}</td>
  <td>${money(a.amount)}</td>
  <td>${escapeHTML(a.reason)}</td>
</tr>`;
    })
    .join("");
}

// =====================================================
// REFUND
// =====================================================

window.saveRefund = async function () {
  const admission =
    document.getElementById("refundAdmission")?.value.trim() || "";
  const amount = num(document.getElementById("refundAmount")?.value);
  const reason = document.getElementById("refundReason")?.value.trim() || "";

  const student = findStudent(admission);
  if (!student || amount <= 0) {
    alert("Student aur valid amount daalein.");
    return;
  }

  try {
    await addDoc(collection(db, "feeRefunds"), {
      studentId: student.id,
      studentName: studentName(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      amount,
      reason,
      status: "Created",
      session: SESSION,
      createdAt: serverTimestamp()
    });

    await loadRefunds();
    renderRefunds();
    showMessage("Refund created.", "success");
  } catch (error) {
    showMessage(error.message, "error");
  }
};

function renderRefunds() {
  const tbody = document.getElementById("refundTable");
  if (!tbody) return;

  tbody.innerHTML = [...refunds]
    .reverse()
    .map((r) => {
      const date = r.createdAt?.toDate
        ? r.createdAt.toDate().toLocaleDateString("en-IN")
        : "";
      return `
<tr>
  <td>${date}</td>
  <td>${escapeHTML(r.studentName)}</td>
  <td>${escapeHTML(r.admissionNumber)}</td>
  <td>${money(r.amount)}</td>
  <td>${escapeHTML(r.reason)}</td>
  <td><span class="badge orange">${escapeHTML(r.status)}</span></td>
</tr>`;
    })
    .join("");
}

// =====================================================
// DASHBOARD (fixed: demand/due direct from summary)
// =====================================================

function updateDashboard() {
  const validDemands = getValidDemands();

  // Agar demand records kam hain to summary-based totals use karo
  let totalDemand = 0;
  let totalDue = 0;

  students.forEach((student) => {
    const summary = getStudentDemandSummary(student.id);
    totalDemand += summary.totalDemand;
    totalDue += summary.totalDue;
  });

  const totalPaid = payments
    .filter((p) => isActiveStudentId(p.studentId))
    .reduce((s, p) => s + num(p.amount), 0);

  const totalAdjustment = adjustments
    .filter((a) => isActiveStudentId(a.studentId))
    .reduce((s, a) => {
      return a.direction === "decrease" ? s - num(a.amount) : s + num(a.amount);
    }, 0);

  setText("statStudents", students.length);
  setText("statDemand", money(totalDemand));
  setText("statCollection", money(totalPaid));
  setText("statAdjustment", money(Math.abs(totalAdjustment)));
  setText("statDue", money(totalDue));

  const dueStudents = students.filter((s) => getStudentDue(s.id) > 0).length;
  setText("statDefaulters", dueStudents);

  updateDashboardTable();
  updateReports();
}

function updateDashboardTable() {
  const tbody = document.getElementById("dashboardTable");
  if (!tbody) return;

  const map = {};

  students.forEach((student) => {
    const cls = studentClass(student) || "Unknown";
    if (!map[cls]) {
      map[cls] = { students: 0, demand: 0, paid: 0, adjustment: 0, due: 0 };
    }
    map[cls].students++;

    const summary = getStudentDemandSummary(student.id);
    map[cls].demand += summary.totalDemand;
    map[cls].due += summary.totalDue;
    map[cls].paid += summary.totalPaid;
  });

  adjustments
    .filter((a) => isActiveStudentId(a.studentId))
    .forEach((a) => {
      const student = students.find((s) => String(s.id) === String(a.studentId));
      if (!student) return;
      const cls = studentClass(student) || "Unknown";
      if (!map[cls]) return;

      if (a.direction === "decrease") map[cls].adjustment -= num(a.amount);
      else map[cls].adjustment += num(a.amount);
    });

  const entries = Object.entries(map).sort(([a], [b]) =>
    String(a).localeCompare(String(b), undefined, { numeric: true })
  );

  if (!entries.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty">No active student data found.</td></tr>`;
    return;
  }

  tbody.innerHTML = entries
    .map(([cls, x]) => {
      const due = Math.max(0, x.due);
      return `
<tr>
  <td>${escapeHTML(cls)}</td>
  <td>${x.students}</td>
  <td>${money(x.demand)}</td>
  <td>${money(x.paid)}</td>
  <td>${money(Math.abs(x.adjustment))}</td>
  <td><strong>${money(due)}</strong></td>
</tr>`;
    })
    .join("");
}

// =====================================================
// REPORTS
// =====================================================

function updateReports() {
  let demand = 0;
  let due = 0;
  students.forEach((student) => {
    const s = getStudentDemandSummary(student.id);
    demand += s.totalDemand;
    due += s.totalDue;
  });

  const collection = payments
    .filter((p) => isActiveStudentId(p.studentId))
    .reduce((s, p) => s + num(p.amount), 0);

  const adjustment = adjustments
    .filter((a) => isActiveStudentId(a.studentId))
    .reduce(
      (s, a) =>
        s + (a.direction === "decrease" ? -num(a.amount) : num(a.amount)),
      0
    );

  setText("reportDemand", money(demand));
  setText("reportCollection", money(collection));
  setText("reportAdjustment", money(Math.abs(adjustment)));
  setText("reportDue", money(due));
}

// =====================================================
// PRINT HELPERS
// =====================================================

function openPrintWindow(html) {
  const win = window.open("", "_blank", "width=1200,height=800");
  if (!win) {
    alert("Popup blocked hai. Browser me popup allow karein.");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

window.printDues = function () {
  loadDues();
  alert("Class-wise Dues table ready. Browser Print (Ctrl+P) use karein.");
};

window.printCollection = function () {
  const activePayments = payments.filter((p) => isActiveStudentId(p.studentId));
  if (!activePayments.length) {
    alert("Koi payment record nahi hai.");
    return;
  }
  console.log("Collection print ready");
};

window.exportPaymentsCSV = function () {
  const activePayments = payments.filter((p) => isActiveStudentId(p.studentId));
  if (!activePayments.length) {
    alert("Koi payment record nahi hai.");
    return;
  }

  let csv = "Date,Student,Father,Admission,Class,Amount,Mode,Receipt,Breakdown\n";
  activePayments.forEach((p) => {
    const date = p.createdAt?.toDate
      ? p.createdAt.toDate().toLocaleDateString("en-IN")
      : "";
    csv += [
      `"${date}"`,
      `"${(p.studentName || "").replace(/"/g, '""')}"`,
      `"${(p.fatherName || "").replace(/"/g, '""')}"`,
      `"${p.admissionNumber || ""}"`,
      `"${p.className || ""}"`,
      num(p.amount),
      `"${p.mode || ""}"`,
      `"${p.receiptNo || ""}"`,
      `"${(p.breakdown || "").replace(/"/g, '""')}"`
    ].join(",") + "\n";
  });

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "HPS-Fee-Payments.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

// =====================================================
// INIT
// =====================================================

document.addEventListener("DOMContentLoaded", () => {
  ["structureSession", "demandSession"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = SESSION;
  });

  const header = document.getElementById("headerSession");
  if (header) header.textContent = SESSION;

  const currentMonth = getMonthKey();
  ["demandMonth", "paymentMonth", "modalMonth"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = currentMonth;
  });
});

// =====================================================
// DEBUG / REFRESH
// =====================================================

window.refreshFeesData = async function () {
  try {
    await loadAllData();
    showMessage("Fees data refreshed.", "success");
  } catch (error) {
    showMessage(error.message, "error");
  }
};

window.debugFeesData = function () {
  console.log("ACTIVE STUDENTS:", students);
  console.log("VALID DEMANDS:", getValidDemands());
  console.log("STRUCTURES:", structures);
  console.log("PAYMENTS:", payments);
};