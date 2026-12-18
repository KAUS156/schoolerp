// =====================================================
// HPS FEES MANAGEMENT ERP
// COMPLETE FULL JS (Transport always included)
// Session: 2026-27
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
    showMessage("Admin login नहीं है। पहले login करें।", "error");
    setTimeout(() => {
      window.location.href = "login.html";
    }, 1500);
    return;
  }

  try {
    await loadAllData();
  } catch (error) {
    console.error("Fees loading error:", error);
    showMessage("Fees data load नहीं हो पाया: " + error.message, "error");
  }
});

// =====================================================
// LOAD ALL DATA + AUTO DEMAND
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

  // Automatic demand creation
  await autoGenerateAllDemands();

  updateDashboard();
  renderStructures();
  renderDemandTable();
  renderPayments();
  renderAdjustments();
  renderRefunds();
  renderReceipts();
}

// =====================================================
// LOAD FUNCTIONS
// =====================================================

async function loadStudents() {
  const snap = await getDocs(collection(db, "students"));
  students = [];

  snap.forEach((d) => {
    const data = d.data();
    const active =
      data.active !== false &&
      data.deleted !== true &&
      data.status !== "Deleted";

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
  return "₹" + num(value).toLocaleString("en-IN");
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
      ""
  ).trim();
}

function studentName(student) {
  return student?.studentName || student?.name || student?.fullName || "";
}

function admissionNumber(student) {
  return (
    student?.admissionNumber ||
    student?.admissionNo ||
    student?.admission ||
    ""
  );
}

function studentSection(student) {
  return String(student?.section || "").trim();
}

function findStudent(admissionNo) {
  const value = String(admissionNo || "").trim().toLowerCase();
  return students.find(
    (s) => String(admissionNumber(s)).trim().toLowerCase() === value
  );
}

function isActiveStudentId(studentId) {
  return students.some((s) => String(s.id) === String(studentId));
}

function getStructure(className, session = SESSION) {
  const target = String(className || "").trim().toLowerCase();
  return structures.find((s) => {
    const sClass = String(s.className || s.class || "").trim().toLowerCase();
    const sSession = String(s.session || "").trim();
    return sClass === target && sSession === String(session).trim();
  });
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

// =====================================================
// AUTOMATIC DEMAND (Admission + Annual + Current Month)
// Transport ALWAYS included
// =====================================================

async function autoGenerateAllDemands() {
  const currentMonth = new Date().toISOString().slice(0, 7);
  let created = 0;

  for (const student of students) {
    const cls = studentClass(student);
    const structure = getStructure(cls, SESSION);

    if (!structure) {
      console.warn("No fee structure for class:", cls);
      continue;
    }

    const common = {
      studentId: student.id,
      studentName: studentName(student),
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

    // 2. Annual Fee (one time)
    const annual = num(structure.annualFee);
    if (annual > 0 && !demandExists(student.id, "Annual", SESSION, SESSION)) {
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

    // 4. Current Month Transport (ALWAYS - no hasTransport check)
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
    console.log("Auto-created demands:", created);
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
// SAVE FEE STRUCTURE
// =====================================================

window.saveFeeStructure = async function () {
  try {
    const session =
      document.getElementById("structureSession")?.value.trim() || SESSION;
    const className = document.getElementById("structureClass")?.value || "";

    if (!session || !className) {
      alert("Session और Class select करें।");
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
        String(s.className || "").trim().toLowerCase() ===
          className.trim().toLowerCase() &&
        String(s.session || "").trim() === session
    );

    if (existing) {
      await updateDoc(doc(db, "feeStructures", existing.id), data);
      showMessage("Fee Structure updated successfully.", "success");
    } else {
      data.createdAt = serverTimestamp();
      await addDoc(collection(db, "feeStructures"), data);
      showMessage("Fee Structure saved successfully.", "success");
    }

    await loadStructures();
    renderStructures();

    // Structure save होने के बाद auto demand दोबारा चला दें
    await autoGenerateAllDemands();
    updateDashboard();
    renderDemandTable();
  } catch (error) {
    console.error(error);
    showMessage(error.message, "error");
  }
};

// =====================================================
// RENDER / DELETE STRUCTURE
// =====================================================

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
  if (!confirm("Fee structure delete करें?")) return;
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
// MANUAL GENERATE MONTHLY (Transport always)
// =====================================================

window.generateMonthlyDemand = async function () {
  const session =
    document.getElementById("demandSession")?.value || SESSION;
  const classFilter = document.getElementById("demandClass")?.value || "";
  const sectionFilter = document.getElementById("demandSection")?.value || "";
  const month = document.getElementById("demandMonth")?.value || "";

  if (!month) {
    alert("Month select करें।");
    return;
  }

  const filtered = students.filter((student) => {
    const cls = studentClass(student);
    const section = studentSection(student);
    return (
      (!classFilter || cls.toLowerCase() === classFilter.toLowerCase()) &&
      (!sectionFilter || section === sectionFilter)
    );
  });

  if (!filtered.length) {
    alert("इस selection में कोई active student नहीं मिला।");
    return;
  }

  let created = 0;

  for (const student of filtered) {
    const structure = getStructure(studentClass(student), session);
    if (!structure) continue;

    const common = {
      studentId: student.id,
      studentName: studentName(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      section: studentSection(student),
      session,
      createdAt: serverTimestamp()
    };

    // Tuition
    const tuition = num(structure.tuitionFee);
    if (
      tuition > 0 &&
      !demandExists(student.id, "Tuition", month, session)
    ) {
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

    // Transport (ALWAYS)
    const transport = num(structure.transportFee);
    if (
      transport > 0 &&
      !demandExists(student.id, "Transport", month, session)
    ) {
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
  renderDemandTable();
  updateDashboard();
  showMessage(`${created} monthly demand records created.`, "success");
};

// =====================================================
// MANUAL GENERATE ANNUAL
// =====================================================

window.generateAnnualDemand = async function () {
  const session =
    document.getElementById("demandSession")?.value || SESSION;
  const classFilter = document.getElementById("demandClass")?.value || "";
  const sectionFilter = document.getElementById("demandSection")?.value || "";

  const filtered = students.filter((student) => {
    const cls = studentClass(student);
    const section = studentSection(student);
    return (
      (!classFilter || cls.toLowerCase() === classFilter.toLowerCase()) &&
      (!sectionFilter || section === sectionFilter)
    );
  });

  if (!filtered.length) {
    alert("इस selection में कोई active student नहीं मिला।");
    return;
  }

  let created = 0;

  for (const student of filtered) {
    const structure = getStructure(studentClass(student), session);
    if (!structure) continue;

    const annual = num(structure.annualFee);
    if (annual <= 0) continue;

    if (demandExists(student.id, "Annual", session, session)) continue;

    await addDoc(collection(db, "feeDemands"), {
      studentId: student.id,
      studentName: studentName(student),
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
  renderDemandTable();
  updateDashboard();
  showMessage(`${created} annual demand records created.`, "success");
};

// =====================================================
// APPLY PAYMENT / ADJUSTMENT TO DEMANDS (FIFO)
// =====================================================

async function applyToDemands(studentId, amount) {
  let remaining = num(amount);

  const studentDemands = getValidDemands()
    .filter((d) => String(d.studentId) === String(studentId))
    .sort((a, b) => {
      const aAnnual = a.head === "Annual" || a.head === "Admission" ? 1 : 0;
      const bAnnual = b.head === "Annual" || b.head === "Admission" ? 1 : 0;
      if (aAnnual !== bAnnual) return aAnnual - bAnnual;
      return String(a.period || "").localeCompare(String(b.period || ""));
    });

  for (const demand of studentDemands) {
    if (remaining <= 0) break;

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

    remaining -= allocate;
  }

  return remaining;
}

// =====================================================
// RENDER DEMAND TABLE
// =====================================================

function renderDemandTable() {
  const tbody = document.getElementById("demandTable");
  if (!tbody) return;

  const valid = getValidDemands();

  if (!valid.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty">No demand records found.</td></tr>`;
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

      return `
<tr>
  <td>${escapeHTML(d.studentName)}</td>
  <td>${escapeHTML(d.admissionNumber)}</td>
  <td>${escapeHTML(d.className)}</td>
  <td>${escapeHTML(d.head)}</td>
  <td>${escapeHTML(d.period)}</td>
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
// GET STUDENT DUE
// =====================================================

function getStudentDue(studentId) {
  return getValidDemands()
    .filter((d) => String(d.studentId) === String(studentId))
    .reduce(
      (sum, d) => sum + Math.max(0, num(d.amount) - num(d.paid)),
      0
    );
}

// =====================================================
// LOAD DUES
// =====================================================

window.loadDues = function () {
  const classFilter = document.getElementById("duesClass")?.value || "";
  const sectionFilter = document.getElementById("duesSection")?.value || "";
  const search =
    document.getElementById("duesSearch")?.value?.trim().toLowerCase() || "";

  const map = {};

  getValidDemands().forEach((d) => {
    const cls = d.className || "";
    const section = d.section || "";

    if (classFilter && cls.toLowerCase() !== classFilter.toLowerCase()) return;
    if (sectionFilter && section !== sectionFilter) return;

    const key = d.studentId || d.admissionNumber;
    if (!map[key]) {
      map[key] = {
        studentId: d.studentId,
        studentName: d.studentName,
        admissionNumber: d.admissionNumber,
        className: cls,
        section,
        annual: 0,
        monthly: 0,
        other: 0
      };
    }

    const due = Math.max(0, num(d.amount) - num(d.paid));

    if (d.head === "Annual" || d.head === "Admission") {
      map[key].annual += due;
    } else if (d.head === "Tuition" || d.head === "Transport") {
      map[key].monthly += due;
    } else {
      map[key].other += due;
    }
  });

  let list = Object.values(map).filter(
    (x) => x.annual + x.monthly + x.other > 0
  );

  if (search) {
    list = list.filter(
      (x) =>
        String(x.studentName).toLowerCase().includes(search) ||
        String(x.admissionNumber).toLowerCase().includes(search)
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
      const total = x.annual + x.monthly + x.other;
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
  <td><strong>${money(total)}</strong></td>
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
// PAYMENT MODAL
// =====================================================

window.openPaymentForStudent = function (admissionNo) {
  const student = findStudent(admissionNo);
  if (!student) {
    alert("Student नहीं मिला।");
    return;
  }

  currentStudentForPayment = student;

  const info = document.getElementById("modalStudentInfo");
  if (info) {
    info.innerHTML = `
<div class="student-summary">
  <div class="summary-box"><span>Student</span><strong>${escapeHTML(
    studentName(student)
  )}</strong></div>
  <div class="summary-box"><span>Admission</span><strong>${escapeHTML(
    admissionNumber(student)
  )}</strong></div>
  <div class="summary-box"><span>Class</span><strong>${escapeHTML(
    studentClass(student)
  )}</strong></div>
  <div class="summary-box"><span>Total Due</span><strong>${money(
    getStudentDue(student.id)
  )}</strong></div>
</div>`;
  }

  const amountEl = document.getElementById("modalAmount");
  if (amountEl) amountEl.value = "";

  const receiptEl = document.getElementById("modalReceipt");
  if (receiptEl) receiptEl.value = generateReceiptNumber();

  document.getElementById("paymentModal")?.classList.add("show");
};

window.closeModal = function (id) {
  document.getElementById(id)?.classList.remove("show");
};

function generateReceiptNumber() {
  return "HPS-" + Date.now();
}

window.saveModalPayment = async function () {
  if (!currentStudentForPayment) {
    alert("Student select करें।");
    return;
  }

  const amount = num(document.getElementById("modalAmount")?.value);
  if (amount <= 0) {
    alert("Valid amount डालें।");
    return;
  }

  const mode = document.getElementById("modalMode")?.value || "Cash";
  const receipt =
    document.getElementById("modalReceipt")?.value || generateReceiptNumber();
  const month = document.getElementById("modalMonth")?.value || "";

  try {
    await addDoc(collection(db, "feePayments"), {
      studentId: currentStudentForPayment.id,
      studentName: studentName(currentStudentForPayment),
      admissionNumber: admissionNumber(currentStudentForPayment),
      className: studentClass(currentStudentForPayment),
      section: studentSection(currentStudentForPayment),
      session: SESSION,
      amount,
      mode,
      receiptNo: receipt,
      month,
      createdAt: serverTimestamp()
    });

    await loadDemands();
    const remaining = await applyToDemands(
      currentStudentForPayment.id,
      amount
    );

    await loadPayments();
    await loadDemands();

    renderDemandTable();
    renderPayments();
    renderReceipts();
    loadDues();
    updateDashboard();

    closeModal("paymentModal");

    if (remaining > 0) {
      showMessage(
        `Payment ${money(amount)} collected. Extra ${money(
          remaining
        )} left unallocated.`,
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
};

// =====================================================
// DIRECT COLLECTION
// =====================================================

window.collectPayment = async function () {
  const admission =
    document.getElementById("paymentAdmission")?.value.trim() || "";
  const amount = num(document.getElementById("paymentAmount")?.value);

  if (!admission || amount <= 0) {
    alert("Admission number और amount डालें।");
    return;
  }

  const student = findStudent(admission);
  if (!student) {
    alert("Student नहीं मिला।");
    return;
  }

  currentStudentForPayment = student;

  try {
    await addDoc(collection(db, "feePayments"), {
      studentId: student.id,
      studentName: studentName(student),
      admissionNumber: admissionNumber(student),
      className: studentClass(student),
      section: studentSection(student),
      session: SESSION,
      amount,
      mode: document.getElementById("paymentMode")?.value || "Cash",
      receiptNo:
        document.getElementById("receiptNo")?.value || generateReceiptNumber(),
      month: document.getElementById("paymentMonth")?.value || "",
      remarks: document.getElementById("paymentRemarks")?.value || "",
      createdAt: serverTimestamp()
    });

    await loadDemands();
    await applyToDemands(student.id, amount);

    await loadPayments();
    await loadDemands();

    renderPayments();
    renderReceipts();
    renderDemandTable();
    loadDues();
    updateDashboard();

    showMessage("Payment successfully collected.", "success");

    ["paymentAdmission", "paymentAmount", "receiptNo", "paymentRemarks"].forEach(
      (id) => {
        const el = document.getElementById(id);
        if (el) el.value = "";
      }
    );
  } catch (error) {
    console.error(error);
    showMessage(error.message, "error");
  }
};

// =====================================================
// RENDER PAYMENTS & RECEIPTS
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
    <button class="success small" onclick="printReceipt('${p.id}')">🖨️ Print</button>
  </td>
</tr>`;
    })
    .join("");
}

// =====================================================
// PRINT RECEIPT
// =====================================================

window.printReceipt = function (paymentId) {
  const payment = payments.find((p) => p.id === paymentId);
  if (!payment) {
    alert("Receipt नहीं मिली।");
    return;
  }

  const html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Fee Receipt</title>
<style>
body{font-family:Arial,sans-serif;padding:20px;}
.receipt{width:700px;max-width:100%;margin:auto;border:2px solid #111;padding:25px;}
.header{text-align:center;border-bottom:1px solid #333;padding-bottom:15px;}
.header h1{margin:0;}
.info{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:20px 0;}
.box{border:1px solid #aaa;padding:9px;}
table{width:100%;border-collapse:collapse;}
th,td{border:1px solid #777;padding:10px;}
.amount{font-size:22px;font-weight:bold;}
.sign{display:flex;justify-content:space-between;margin-top:60px;}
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
    <div class="box"><strong>Admission No.</strong><br>${escapeHTML(payment.admissionNumber)}</div>
    <div class="box"><strong>Class</strong><br>${escapeHTML(payment.className)}</div>
    <div class="box"><strong>Session</strong><br>${escapeHTML(payment.session || SESSION)}</div>
    <div class="box"><strong>Receipt No.</strong><br>${escapeHTML(payment.receiptNo)}</div>
    <div class="box"><strong>Payment Mode</strong><br>${escapeHTML(payment.mode)}</div>
  </div>
  <table>
    <tr><th>Payment Period</th><td>${escapeHTML(payment.month || "")}</td></tr>
    <tr><th>Amount Paid</th><td class="amount">${money(payment.amount)}</td></tr>
  </table>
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
// STUDENT LEDGER
// =====================================================

window.searchStudent = function () {
  const admission =
    document.getElementById("studentSearch")?.value.trim() || "";
  const student = findStudent(admission);
  const result = document.getElementById("studentResult");
  if (!result) return;

  if (!student) {
    result.innerHTML = `<div class="empty">Student नहीं मिला।</div>`;
    return;
  }

  const studentDemands = getValidDemands().filter(
    (d) => String(d.studentId) === String(student.id)
  );

  const totalDemand = studentDemands.reduce((s, d) => s + num(d.amount), 0);
  const totalPaid = studentDemands.reduce((s, d) => s + num(d.paid), 0);
  const totalDue = Math.max(0, totalDemand - totalPaid);

  result.innerHTML = `
<div class="student-summary">
  <div class="summary-box"><span>Student</span><strong>${escapeHTML(
    studentName(student)
  )}</strong></div>
  <div class="summary-box"><span>Admission No.</span><strong>${escapeHTML(
    admissionNumber(student)
  )}</strong></div>
  <div class="summary-box"><span>Total Demand</span><strong>${money(
    totalDemand
  )}</strong></div>
  <div class="summary-box"><span>Total Paid</span><strong>${money(
    totalPaid
  )}</strong></div>
  <div class="summary-box"><span>Total Due</span><strong>${money(
    totalDue
  )}</strong></div>
</div>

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
  <td>${escapeHTML(d.period)}</td>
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
    alert("Student और valid amount डालें।");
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
        admissionNumber: admissionNumber(student),
        className: studentClass(student),
        section: studentSection(student),
        session: SESSION,
        head: type,
        period: new Date().toISOString().slice(0, 7),
        amount,
        paid: 0,
        due: amount,
        status: "Due",
        createdAt: serverTimestamp()
      });
    }

    await loadAdjustments();
    await loadDemands();
    renderAdjustments();
    renderDemandTable();
    loadDues();
    updateDashboard();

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
    alert("Student और valid amount डालें।");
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
// DASHBOARD
// =====================================================

function updateDashboard() {
  const validDemands = getValidDemands();

  const totalDemand = validDemands.reduce((s, d) => s + num(d.amount), 0);
  const totalPaid = payments
    .filter((p) => isActiveStudentId(p.studentId))
    .reduce((s, p) => s + num(p.amount), 0);

  const totalAdjustment = adjustments
    .filter((a) => isActiveStudentId(a.studentId))
    .reduce((s, a) => {
      return a.direction === "decrease" ? s - num(a.amount) : s + num(a.amount);
    }, 0);

  const totalDue = validDemands.reduce(
    (s, d) => s + Math.max(0, num(d.amount) - num(d.paid)),
    0
  );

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
    const cls = studentClass(student);
    if (!cls) return;
    if (!map[cls]) {
      map[cls] = { students: 0, demand: 0, paid: 0, adjustment: 0, due: 0 };
    }
    map[cls].students++;
  });

  getValidDemands().forEach((d) => {
    const student = students.find((s) => String(s.id) === String(d.studentId));
    const actualClass = student ? studentClass(student) : d.className || "";
    if (!actualClass) return;

    if (!map[actualClass]) {
      map[actualClass] = { students: 0, demand: 0, paid: 0, adjustment: 0, due: 0 };
    }

    const amount = num(d.amount);
    const paid = num(d.paid);
    map[actualClass].demand += amount;
    map[actualClass].paid += paid;
    map[actualClass].due += Math.max(0, amount - paid);
  });

  adjustments
    .filter((a) => isActiveStudentId(a.studentId))
    .forEach((a) => {
      const student = students.find((s) => String(s.id) === String(a.studentId));
      if (!student) return;
      const cls = studentClass(student);
      if (!cls || !map[cls]) return;

      if (a.direction === "decrease") map[cls].adjustment -= num(a.amount);
      else map[cls].adjustment += num(a.amount);
    });

  const entries = Object.entries(map)
    .filter(([cls, x]) => x.students > 0)
    .sort(([a], [b]) =>
      String(a).localeCompare(String(b), undefined, { numeric: true })
    );

  if (!entries.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty">No active student data found.</td></tr>`;
    return;
  }

  tbody.innerHTML = entries
    .map(([cls, x]) => {
      const due = Math.max(0, x.demand - x.paid);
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
  const validDemands = getValidDemands();

  const demand = validDemands.reduce((s, d) => s + num(d.amount), 0);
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
  const due = validDemands.reduce(
    (s, d) => s + Math.max(0, num(d.amount) - num(d.paid)),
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
    alert("Popup blocked है। Browser में popup allow करें।");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

window.printDues = function () {
  loadDues();
  alert("Class-wise Dues table ready. Use browser Print (Ctrl+P).");
};

window.printDemandBill = function () {
  alert("Demand records ready. Use browser Print.");
};

window.printCollection = function () {
  const activePayments = payments.filter((p) => isActiveStudentId(p.studentId));
  if (!activePayments.length) {
    alert("कोई payment record नहीं है।");
    return;
  }
  console.log("Collection print ready");
};

window.exportPaymentsCSV = function () {
  const activePayments = payments.filter((p) => isActiveStudentId(p.studentId));
  if (!activePayments.length) {
    alert("कोई payment record नहीं है।");
    return;
  }

  let csv = "Date,Student,Admission,Class,Amount,Mode,Receipt\n";
  activePayments.forEach((p) => {
    const date = p.createdAt?.toDate
      ? p.createdAt.toDate().toLocaleDateString("en-IN")
      : "";
    csv += [
      `"${date}"`,
      `"${(p.studentName || "").replace(/"/g, '""')}"`,
      `"${p.admissionNumber || ""}"`,
      `"${p.className || ""}"`,
      num(p.amount),
      `"${p.mode || ""}"`,
      `"${p.receiptNo || ""}"`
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