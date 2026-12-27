/* =========================================================
   HPS COMPLETE EXAMINATION ERP - js/examination.js
   ========================================================= */

import * as fb from "../firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const auth = fb.auth;
const db = fb.db;
const authPersistence = fb.authPersistence;

/* =========================================================
   GLOBAL DATA
   ========================================================= */

let students = [];
let exams = [];
let schedules = [];
let rooms = [];
let marks = [];
let currentUser = null;

/* Bulk marks state */
let bulkStudents = [];
let bulkExistingMap = new Map();

/* =========================================================
   DOM HELPERS
   ========================================================= */

function $(id) {
  return document.getElementById(id);
}

function exists(id) {
  return !!document.getElementById(id);
}

function value(id, defaultValue = "") {
  const el = $(id);
  return el ? el.value : defaultValue;
}

function setValue(id, val) {
  const el = $(id);
  if (el) el.value = val;
}

function setText(id, text) {
  const el = $(id);
  if (el) el.textContent = text;
}

function setHTML(id, html) {
  const el = $(id);
  if (el) el.innerHTML = html;
}

/* =========================================================
   MESSAGE
   ========================================================= */

function showMessage(text, type = "success") {
  const box = $("message");

  if (!box) {
    console.log(type.toUpperCase() + ":", text);
    return;
  }

  box.textContent = text;
  box.className =
    "message show " +
    (type === "error" ? "error-message" : "success-message");

  setTimeout(() => {
    if (box) box.classList.remove("show");
  }, 5000);
}

/* =========================================================
   HTML ESCAPE
   ========================================================= */

function escapeHTML(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/* =========================================================
   FIELD HELPER
   ========================================================= */

function getField(data, fields) {
  if (!data) return "";
  for (const f of fields) {
    if (data[f] !== undefined && data[f] !== null && data[f] !== "") {
      return data[f];
    }
  }
  return "";
}

function studentName(s) {
  return getField(s, ["studentName", "name", "fullName"]) || "-";
}

function studentClass(s) {
  return getField(s, ["className", "class", "standard"]) || "";
}

function studentSection(s) {
  return getField(s, ["section", "sectionName"]) || "";
}

function studentAdmission(s) {
  return getField(s, ["admissionNo", "admissionNumber", "admission"]) || "-";
}

function studentRoll(s) {
  return getField(s, ["rollNo", "roll", "rollNumber"]) || "-";
}

function studentFather(s) {
  return getField(s, ["fatherName", "father"]) || "-";
}

function studentMother(s) {
  return getField(s, ["motherName", "mother"]) || "-";
}

function studentMobile(s) {
  return getField(s, ["mobile", "phone", "contact"]) || "-";
}

function studentStatus(s) {
  return getField(s, ["status"]) || "Active";
}

/* =========================================================
   TIME / DATE HELPERS
   ========================================================= */

function formatTime(time) {
  if (!time) return "-";
  const parts = String(time).split(":");
  let hour = Number(parts[0]);
  const minute = parts[1] || "00";
  const ampm = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${ampm}`;
}

function formatDate(val) {
  if (!val) return "-";
  try {
    if (typeof val === "object" && val.toDate) {
      return val.toDate().toLocaleDateString("en-IN");
    }
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString("en-IN");
  } catch {
    return String(val);
  }
}

function todayString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function compareClasses(a, b) {
  const A = String(a || "");
  const B = String(b || "");
  const nA = parseInt(A.replace(/\D/g, ""));
  const nB = parseInt(B.replace(/\D/g, ""));
  if (!isNaN(nA) && !isNaN(nB) && nA !== nB) return nA - nB;
  return A.localeCompare(B, undefined, { numeric: true });
}

/* =========================================================
   AUTHENTICATION
   ========================================================= */

async function checkAuthentication() {
  try {
    if (authPersistence && typeof authPersistence.then === "function") {
      await authPersistence;
    }
  } catch (e) {
    console.warn("authPersistence:", e);
  }

  return new Promise(resolve => {
    onAuthStateChanged(auth, user => {
      currentUser = user;
      if (!user) {
        console.error("No authenticated Firebase user.");
        showMessage("Firebase login nahi hai. Pehle Admin Login karein.", "error");
        resolve(false);
        return;
      }
      console.log("Examination user:", user.email);
      resolve(true);
    });
  });
}

/* =========================================================
   TAB SYSTEM
   ========================================================= */

function initializeTabs() {
  document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));

      button.classList.add("active");
      const panel = $(button.dataset.panel);
      if (panel) panel.classList.add("active");

      if (button.dataset.panel === "marksPanel") {
        fillBulkMarksDropdowns();
      }
    });
  });
}

/* =========================================================
   LOAD STUDENTS
   ========================================================= */

window.loadStudents = async function () {
  try {
    const snapshot = await getDocs(collection(db, "students"));
    students = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    setText("totalStudents", students.length);
    fillStudentDropdowns();
    fillStudentClassFilters();
    fillBulkMarksDropdowns();
    renderStudents();
    showMessage(`${students.length} students Firebase se load hue.`);
  } catch (error) {
    console.error("Students loading error:", error);
    showMessage("Students load failed: " + error.message, "error");
  }
};

/* =========================================================
   LOAD EXAMS
   ========================================================= */

window.loadExams = async function () {
  try {
    const snapshot = await getDocs(collection(db, "examination_exams"));
    exams = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    setText("totalExams", exams.length);
    renderExams();
    fillExamDropdowns();
  } catch (error) {
    console.error("Exams loading error:", error);
    showMessage("Exams load failed: " + error.message, "error");
  }
};

/* =========================================================
   LOAD SCHEDULES
   ========================================================= */

window.loadSchedules = async function () {
  try {
    const snapshot = await getDocs(collection(db, "examination_schedules"));
    schedules = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    setText("totalSchedules", schedules.length);
    const subjectCount = new Set(schedules.map(s => s.subject).filter(Boolean)).size;
    setText("totalSubjects", subjectCount);
    fillScheduleClassFilter();
    renderSchedules();
    renderOverviewSchedules();
  } catch (error) {
    console.error("Schedules loading error:", error);
    showMessage("Schedules load failed: " + error.message, "error");
  }
};

/* =========================================================
   LOAD ROOMS
   ========================================================= */

window.loadRooms = async function () {
  try {
    const snapshot = await getDocs(collection(db, "examination_rooms"));
    rooms = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    setText("totalRooms", rooms.length);
    renderRooms();
    fillPlanRoomDropdown();
  } catch (error) {
    console.error("Rooms loading error:", error);
    showMessage("Rooms load failed: " + error.message, "error");
  }
};

/* =========================================================
   LOAD MARKS
   ========================================================= */

window.loadMarks = async function () {
  try {
    const snapshot = await getDocs(collection(db, "examination_marks"));
    marks = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    setText("totalMarks", marks.length);
    renderMarks();
  } catch (error) {
    console.error("Marks loading error:", error);
    showMessage("Marks load failed: " + error.message, "error");
  }
};

/* =========================================================
   LOAD ALL
   ========================================================= */

window.loadAllData = async function () {
  if (!currentUser) {
    const ok = await checkAuthentication();
    if (!ok) return;
  }

  await Promise.all([
    loadStudents(),
    loadExams(),
    loadSchedules(),
    loadRooms(),
    loadMarks()
  ]);

  renderOverviewSchedules();
  fillPlanRoomDropdown();
  fillPlanClassDropdown();
  fillScheduleClassDropdown();
  fillBulkMarksDropdowns();
};

/* =========================================================
   STUDENT DROPDOWNS
   ========================================================= */

function fillStudentDropdowns() {
  ["admitStudent", "marksStudent", "resultStudent"].forEach(id => {
    const dd = $(id);
    if (!dd) return;
    dd.innerHTML = `<option value="">Select Student</option>`;
    students
      .slice()
      .sort((a, b) => studentName(a).localeCompare(studentName(b)))
      .forEach(s => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = `${studentName(s)} | ${studentAdmission(s)} | ${studentClass(s) || "-"}`;
        dd.appendChild(opt);
      });
  });
}

/* =========================================================
   CLASS FILTERS
   ========================================================= */

function fillStudentClassFilters() {
  const classes = [
    ...new Set(students.map(s => studentClass(s)).filter(Boolean))
  ].sort(compareClasses);

  ["studentClassFilter", "planClass", "bulkMarksClass"].forEach(id => {
    const dd = $(id);
    if (!dd) return;
    const prev = dd.value;
    dd.innerHTML = `<option value="">${id === "bulkMarksClass" ? "Select Class" : "All Classes"}</option>`;
    classes.forEach(cls => {
      const opt = document.createElement("option");
      opt.value = cls;
      opt.textContent = "Class " + cls;
      dd.appendChild(opt);
    });
    if (prev && [...dd.options].some(o => o.value === prev)) {
      dd.value = prev;
    }
  });
}

/* =========================================================
   STUDENT LIST RENDER
   ========================================================= */

window.renderStudents = function () {
  const body = $("studentTableBody");
  if (!body) return;

  const search = value("studentSearch").toLowerCase().trim();
  const classFilter = value("studentClassFilter");
  const sectionFilter = value("studentSectionFilter");

  const filtered = students.filter(s => {
    const text = [
      studentName(s),
      studentAdmission(s),
      studentRoll(s),
      studentFather(s)
    ].join(" ").toLowerCase();

    return (
      (!search || text.includes(search)) &&
      (!classFilter || studentClass(s) === classFilter) &&
      (!sectionFilter || studentSection(s) === sectionFilter)
    );
  });

  body.innerHTML = "";

  if (!filtered.length) {
    body.innerHTML = `<tr><td colspan="9" class="empty">No student data found.</td></tr>`;
    return;
  }

  filtered
    .sort((a, b) => {
      const c = compareClasses(studentClass(a), studentClass(b));
      if (c !== 0) return c;
      return studentName(a).localeCompare(studentName(b), undefined, { numeric: true });
    })
    .forEach((s, index) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${index + 1}</td>
        <td>${escapeHTML(studentAdmission(s))}</td>
        <td>${escapeHTML(studentRoll(s))}</td>
        <td><strong>${escapeHTML(studentName(s))}</strong></td>
        <td>${escapeHTML(studentClass(s) || "-")}</td>
        <td>${escapeHTML(studentSection(s) || "-")}</td>
        <td>${escapeHTML(studentFather(s))}</td>
        <td>${escapeHTML(studentMobile(s))}</td>
        <td>${escapeHTML(studentStatus(s))}</td>
      `;
      body.appendChild(row);
    });
};

/* =========================================================
   EXAM DROPDOWNS
   ========================================================= */

function fillExamDropdowns() {
  [
    "scheduleExam",
    "planExam",
    "admitExam",
    "marksExam",
    "resultExam",
    "bulkMarksExam"
  ].forEach(id => {
    const dd = $(id);
    if (!dd) return;
    const prev = dd.value;
    dd.innerHTML = `<option value="">Select Exam</option>`;
    exams.forEach(exam => {
      const opt = document.createElement("option");
      opt.value = exam.id;
      opt.textContent = `${exam.examName || "-"} - ${exam.session || "-"}`;
      dd.appendChild(opt);
    });
    if (prev && [...dd.options].some(o => o.value === prev)) {
      dd.value = prev;
    }
  });
}

/* =========================================================
   SAVE EXAM
   ========================================================= */

function initializeExamForm() {
  const form = $("examForm");
  if (!form) return;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const examName = value("examName").trim();
    const startDate = value("examStartDate");
    const endDate = value("examEndDate");

    if (!examName) {
      showMessage("Exam name bharein.", "error");
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showMessage("End date start date se pehle nahi ho sakti.", "error");
      return;
    }

    const exam = {
      examName,
      session: value("examSession"),
      startDate,
      endDate,
      maximumMarks: Number(value("examMaximumMarks")) || 100,
      passingMarks: Number(value("examPassingMarks")) || 33,
      instructions: value("examInstructions").trim(),
      createdBy: currentUser ? currentUser.uid : "",
      createdAt: serverTimestamp()
    };

    try {
      await addDoc(collection(db, "examination_exams"), exam);
      form.reset();
      showMessage("Exam successfully save ho gaya.");
      await loadExams();
    } catch (error) {
      console.error("Exam save error:", error);
      showMessage("Exam save failed: " + error.message, "error");
    }
  });
}

/* =========================================================
   RENDER EXAMS
   ========================================================= */

function renderExams() {
  const body = $("examTableBody");
  if (!body) return;

  body.innerHTML = "";

  if (!exams.length) {
    body.innerHTML = `<tr><td colspan="8" class="empty">No exams found.</td></tr>`;
    return;
  }

  exams.forEach((exam, index) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${escapeHTML(exam.examName || "-")}</td>
      <td>${escapeHTML(exam.session || "-")}</td>
      <td>${escapeHTML(exam.startDate || "-")}</td>
      <td>${escapeHTML(exam.endDate || "-")}</td>
      <td>${exam.maximumMarks || 0}</td>
      <td>${exam.passingMarks || 0}</td>
      <td>
        <button class="danger" onclick="deleteExam('${exam.id}')">Delete</button>
      </td>
    `;
    body.appendChild(row);
  });
}

window.deleteExam = async function (id) {
  if (!confirm("Delete this exam?")) return;
  try {
    await deleteDoc(doc(db, "examination_exams", id));
    showMessage("Exam deleted successfully.");
    await loadExams();
  } catch (error) {
    console.error(error);
    showMessage("Exam delete failed: " + error.message, "error");
  }
};

/* =========================================================
   SCHEDULE
   ========================================================= */

function fillScheduleClassDropdown() {
  const dd = $("scheduleClass");
  if (!dd) return;

  const prev = dd.value;
  const base = [
    "Nursery", "LKG", "UKG",
    "Class 1", "Class 2", "Class 3", "Class 4", "Class 5",
    "Class 6", "Class 7", "Class 8", "Class 9", "Class 10",
    "Class 11", "Class 12"
  ];
  const fromStudents = students.map(s => studentClass(s)).filter(Boolean);
  const all = [...new Set([...base, ...fromStudents])].sort(compareClasses);

  dd.innerHTML = `<option value="">Select Class</option>`;
  all.forEach(cls => {
    const opt = document.createElement("option");
    opt.value = cls;
    opt.textContent = cls;
    dd.appendChild(opt);
  });
  if (prev && [...dd.options].some(o => o.value === prev)) dd.value = prev;
}

function fillScheduleClassFilter() {
  const dd = $("scheduleClassFilter");
  if (!dd) return;
  const prev = dd.value;
  const classes = [...new Set(schedules.map(s => s.className).filter(Boolean))].sort(compareClasses);
  dd.innerHTML = `<option value="">All Classes</option>`;
  classes.forEach(cls => {
    const opt = document.createElement("option");
    opt.value = cls;
    opt.textContent = cls;
    dd.appendChild(opt);
  });
  if (prev && [...dd.options].some(o => o.value === prev)) dd.value = prev;
}

function initializeScheduleForm() {
  const form = $("scheduleForm");
  if (!form) return;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const examId = value("scheduleExam");
    const exam = exams.find(x => x.id === examId);
    if (!exam) {
      showMessage("Please select an exam.", "error");
      return;
    }

    const startTime = value("scheduleStartTime");
    const endTime = value("scheduleEndTime");
    if (startTime && endTime && startTime >= endTime) {
      showMessage("End time start time se baad ka hona chahiye.", "error");
      return;
    }

    const schedule = {
      examId,
      examName: exam.examName || "",
      session: exam.session || "",
      className: value("scheduleClass"),
      section: value("scheduleSection"),
      subject: value("scheduleSubject").trim() || "All Subjects",
      examDate: value("scheduleDate"),
      startTime,
      endTime,
      examType: value("scheduleType"),
      maximumMarks: Number(value("scheduleMaximumMarks")) || 100,
      roomNumber: value("scheduleRoom").trim(),
      invigilator: value("scheduleInvigilator").trim(),
      status: value("scheduleStatus") || "Upcoming",
      instructions: value("scheduleInstructions").trim(),
      createdBy: currentUser ? currentUser.uid : "",
      createdAt: serverTimestamp()
    };

    try {
      await addDoc(collection(db, "examination_schedules"), schedule);
      form.reset();
      showMessage("Subject-wise exam schedule save ho gaya.");
      await loadSchedules();
    } catch (error) {
      console.error("Schedule save error:", error);
      showMessage("Schedule save failed: " + error.message, "error");
    }
  });
}

window.renderSchedules = function () {
  const body = $("scheduleTableBody");
  if (!body) return;

  const search = value("scheduleSearch").toLowerCase().trim();
  const classFilter = value("scheduleClassFilter");
  const sessionFilter = value("scheduleSessionFilter");
  const statusFilter = value("scheduleStatusFilter");
  const dateFilter = value("scheduleDateFilter");

  const filtered = schedules.filter(item => {
    const text = [
      item.examName, item.subject, item.className,
      item.section, item.roomNumber, item.invigilator
    ].join(" ").toLowerCase();

    return (
      (!search || text.includes(search)) &&
      (!classFilter || item.className === classFilter) &&
      (!sessionFilter || item.session === sessionFilter) &&
      (!statusFilter || item.status === statusFilter) &&
      (!dateFilter || item.examDate === dateFilter)
    );
  });

  body.innerHTML = "";

  if (!filtered.length) {
    body.innerHTML = `<tr><td colspan="14" class="empty">No examination schedule found.</td></tr>`;
    return;
  }

  filtered.forEach((item, index) => {
    const row = document.createElement("tr");
    const statusClass =
      item.status === "Completed" ? "completed" :
      item.status === "Cancelled" ? "cancelled" : "upcoming";

    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${escapeHTML(item.examName || "-")}</td>
      <td>${escapeHTML(item.session || "-")}</td>
      <td>${escapeHTML(item.className || "-")}</td>
      <td>${escapeHTML(item.section || "-")}</td>
      <td><strong>${escapeHTML(item.subject || "All Subjects")}</strong></td>
      <td>${escapeHTML(item.examDate || "-")}</td>
      <td>${formatTime(item.startTime)} - ${formatTime(item.endTime)}</td>
      <td>${escapeHTML(item.examType || "-")}</td>
      <td>${item.maximumMarks || 0}</td>
      <td>${escapeHTML(item.roomNumber || "-")}</td>
      <td>${escapeHTML(item.invigilator || "-")}</td>
      <td><span class="badge ${statusClass}">${escapeHTML(item.status || "-")}</span></td>
      <td class="no-print">
        <button class="danger" onclick="deleteSchedule('${item.id}')">Delete</button>
      </td>
    `;
    body.appendChild(row);
  });
};

window.deleteSchedule = async function (id) {
  if (!confirm("Delete this schedule?")) return;
  try {
    await deleteDoc(doc(db, "examination_schedules", id));
    showMessage("Schedule deleted.");
    await loadSchedules();
  } catch (error) {
    console.error(error);
    showMessage("Schedule delete failed: " + error.message, "error");
  }
};

function renderOverviewSchedules() {
  const body = $("overviewScheduleBody");
  if (!body) return;

  const list = schedules
    .slice()
    .sort((a, b) => String(a.examDate || "").localeCompare(String(b.examDate || "")))
    .slice(0, 10);

  body.innerHTML = "";

  if (!list.length) {
    body.innerHTML = `<tr><td colspan="10" class="empty">No upcoming examination schedule.</td></tr>`;
    return;
  }

  list.forEach((item, index) => {
    const row = document.createElement("tr");
    const statusClass =
      item.status === "Completed" ? "completed" :
      item.status === "Cancelled" ? "cancelled" : "upcoming";

    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${escapeHTML(item.examName || "-")}</td>
      <td>${escapeHTML(item.className || "-")}</td>
      <td>${escapeHTML(item.section || "-")}</td>
      <td>${escapeHTML(item.subject || "-")}</td>
      <td>${escapeHTML(item.examDate || "-")}</td>
      <td>${formatTime(item.startTime)} - ${formatTime(item.endTime)}</td>
      <td>${escapeHTML(item.roomNumber || "-")}</td>
      <td>${escapeHTML(item.invigilator || "-")}</td>
      <td><span class="badge ${statusClass}">${escapeHTML(item.status || "-")}</span></td>
    `;
    body.appendChild(row);
  });
}

/* =========================================================
   ROOM MANAGEMENT
   ========================================================= */

function initializeRoomForm() {
  const form = $("roomForm");
  if (!form) return;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const roomNumber = value("roomNumber").trim();
    const capacity = Number(value("roomCapacity"));
    if (!roomNumber || capacity < 1) {
      showMessage("Room number aur capacity bharein.", "error");
      return;
    }

    const room = {
      roomNumber,
      roomName: value("roomName").trim(),
      capacity,
      building: value("roomBuilding").trim(),
      invigilator: value("roomInvigilator").trim(),
      createdBy: currentUser ? currentUser.uid : "",
      createdAt: serverTimestamp()
    };

    try {
      await addDoc(collection(db, "examination_rooms"), room);
      form.reset();
      showMessage("Room successfully save ho gaya.");
      await loadRooms();
    } catch (error) {
      console.error(error);
      showMessage("Room save failed: " + error.message, "error");
    }
  });
}

function renderRooms() {
  const body = $("roomTableBody");
  if (!body) return;
  body.innerHTML = "";

  if (!rooms.length) {
    body.innerHTML = `<tr><td colspan="7" class="empty">No rooms found.</td></tr>`;
    return;
  }

  rooms
    .slice()
    .sort((a, b) => String(a.roomNumber || "").localeCompare(String(b.roomNumber || ""), undefined, { numeric: true }))
    .forEach((room, index) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${index + 1}</td>
        <td><strong>${escapeHTML(room.roomNumber || "-")}</strong></td>
        <td>${escapeHTML(room.roomName || "-")}</td>
        <td>${room.capacity || 0}</td>
        <td>${escapeHTML(room.building || "-")}</td>
        <td>${escapeHTML(room.invigilator || "-")}</td>
        <td>
          <button class="danger" onclick="deleteRoom('${room.id}')">Delete</button>
        </td>
      `;
      body.appendChild(row);
    });
}

window.deleteRoom = async function (id) {
  if (!confirm("Delete this room?")) return;
  try {
    await deleteDoc(doc(db, "examination_rooms", id));
    showMessage("Room deleted.");
    await loadRooms();
  } catch (error) {
    console.error(error);
    showMessage("Room delete failed: " + error.message, "error");
  }
};

/* =========================================================
   ROOM PLAN (Mixed class seating)
   ========================================================= */

function fillPlanRoomDropdown() {
  const dd = $("planRoom");
  if (!dd) return;
  const prev = dd.value;
  dd.innerHTML = `<option value="">All Rooms (Auto-distribute)</option>`;
  rooms
    .slice()
    .sort((a, b) => String(a.roomNumber || "").localeCompare(String(b.roomNumber || ""), undefined, { numeric: true }))
    .forEach(room => {
      const opt = document.createElement("option");
      opt.value = room.id;
      opt.textContent = `${room.roomNumber || "-"} (capacity: ${room.capacity || 0})`;
      dd.appendChild(opt);
    });
  if (prev && [...dd.options].some(o => o.value === prev)) dd.value = prev;
}

function fillPlanClassDropdown() {
  fillStudentClassFilters();
}

window.generateRoomPlan = function () {
  const examId = value("planExam");
  const date = value("planDate");
  const selectedRoomId = value("planRoom");
  const classFilter = value("planClass");
  const sectionFilter = value("planSection");

  if (!examId) {
    showMessage("Exam select karein.", "error");
    return;
  }
  if (!date) {
    showMessage("Exam date select karein.", "error");
    return;
  }

  const allRooms = rooms
    .slice()
    .sort((a, b) => String(a.roomNumber || "").localeCompare(String(b.roomNumber || ""), undefined, { numeric: true }));

  if (!allRooms.length) {
    showMessage("Pehle Rooms tab se rooms add karein.", "error");
    return;
  }

  const eligible = students.filter(s => {
    if (classFilter && studentClass(s) !== classFilter) return false;
    if (sectionFilter && studentSection(s) !== sectionFilter) return false;
    return true;
  });

  if (!eligible.length) {
    showMessage("Is selection ke liye koi student nahi mila.", "error");
    return;
  }

  const mixed = interleaveByClass(eligible);

  const allocation = [];
  let cursor = 0;

  for (const room of allRooms) {
    const cap = Number(room.capacity) || 0;
    if (cap <= 0) continue;
    if (cursor >= mixed.length) break;
    const chunk = mixed.slice(cursor, cursor + cap);
    allocation.push({
      room,
      students: chunk,
      startPos: cursor,
      endPos: cursor + chunk.length - 1
    });
    cursor += chunk.length;
  }

  const totalCapacity = allRooms.reduce((sum, r) => sum + (Number(r.capacity) || 0), 0);
  const allocated = cursor;
  const unallocated = mixed.length - allocated;
  const roomsUsed = allocation.length;
  const classSet = new Set(mixed.map(s => studentClass(s)).filter(Boolean));

  let displayAllocation = allocation;
  let viewNote = "";

  if (selectedRoomId) {
    displayAllocation = allocation.filter(a => a.room.id === selectedRoomId);
    if (!displayAllocation.length) {
      setHTML("roomPlanSummary", "");
      setHTML("roomPlanBody", `<tr><td colspan="8" class="empty">Chune gaye room mein koi student allocate nahi hua.</td></tr>`);
      return;
    }
    const slice = displayAllocation[0];
    viewNote = `
      <div class="room-plan-note">
        Showing <b>Room ${escapeHTML(slice.room.roomNumber)}</b>
        (seats ${slice.startPos + 1}-${slice.endPos + 1} of ${mixed.length} total students)
      </div>
    `;
  }

  const mixedLabel = classSet.size > 1
    ? `Mixed (${classSet.size} classes)`
    : classSet.size === 1
      ? `Single class (${[...classSet][0]})`
      : "-";

  setHTML("roomPlanSummary", `
    ${viewNote}
    <div class="plan-summary">
      <div class="plan-summary-item"><small>Total Students</small><strong>${mixed.length}</strong></div>
      <div class="plan-summary-item"><small>Rooms Used</small><strong>${roomsUsed} / ${allRooms.length}</strong></div>
      <div class="plan-summary-item"><small>Total Seats</small><strong>${totalCapacity}</strong></div>
      <div class="plan-summary-item success"><small>Allocated</small><strong>${allocated}</strong></div>
      <div class="plan-summary-item ${unallocated > 0 ? "danger" : "success"}"><small>Unallocated</small><strong>${unallocated}</strong></div>
      <div class="plan-summary-item ${classSet.size > 1 ? "success" : "warning"}"><small>Seating</small><strong>${escapeHTML(mixedLabel)}</strong></div>
    </div>
    ${
      unallocated > 0
        ? `<div class="room-plan-note" style="background:#fee2e2;border-color:#fecaca;color:#991b1b;">
             ${unallocated} students still unallocated - add more rooms or increase capacity.
           </div>`
        : ""
    }
  `);

  const body = $("roomPlanBody");
  if (!displayAllocation.length) {
    body.innerHTML = `<tr><td colspan="8" class="empty">No students allocated.</td></tr>`;
    return;
  }

  let html = "";
  displayAllocation.forEach(slice => {
    slice.students.forEach((s, idx) => {
      const seatNo = idx + 1;
      html += `
        <tr>
          <td><strong>${seatNo}</strong></td>
          <td>${escapeHTML(slice.room.roomNumber || "-")}</td>
          <td>${escapeHTML(studentAdmission(s))}</td>
          <td>${escapeHTML(studentRoll(s))}</td>
          <td><strong>${escapeHTML(studentName(s))}</strong></td>
          <td>${escapeHTML(studentClass(s) || "-")}</td>
          <td>${escapeHTML(studentSection(s) || "-")}</td>
          <td>${escapeHTML(studentFather(s))}</td>
        </tr>
      `;
    });
  });

  body.innerHTML = html;
  showMessage(`Room plan taiyar - ${allocated} students, ${roomsUsed} rooms` + (unallocated > 0 ? `, ${unallocated} unallocated` : ""));
};

function interleaveByClass(list) {
  const byClass = new Map();
  list.forEach(s => {
    const cls = studentClass(s) || "Unknown";
    if (!byClass.has(cls)) byClass.set(cls, []);
    byClass.get(cls).push(s);
  });

  byClass.forEach(arr => {
    arr.sort((a, b) => {
      const ra = String(studentRoll(a));
      const rb = String(studentRoll(b));
      return ra.localeCompare(rb, undefined, { numeric: true });
    });
  });

  const classOrder = [...byClass.keys()].sort(compareClasses);
  const result = [];
  let remaining = true;
  while (remaining) {
    remaining = false;
    for (const cls of classOrder) {
      const arr = byClass.get(cls);
      if (arr.length > 0) {
        result.push(arr.shift());
        remaining = true;
      }
    }
  }
  return result;
}

window.clearRoomPlan = function () {
  setHTML("roomPlanSummary", "");
  setHTML("roomPlanBody", `<tr><td colspan="8" class="empty">Exam, date select karke Generate Room Plan dabayein.</td></tr>`);
};

/* =========================================================
   ADMIT CARD
   ========================================================= */

window.generateAdmitCard = function () {
  const examId = value("admitExam");
  const studentId = value("admitStudent");

  if (!examId) {
    showMessage("Exam select karein.", "error");
    return;
  }
  if (!studentId) {
    showMessage("Student select karein.", "error");
    return;
  }

  const exam = exams.find(e => e.id === examId);
  const student = students.find(s => s.id === studentId);

  if (!exam || !student) {
    showMessage("Exam ya Student nahi mila.", "error");
    return;
  }

  const cls = studentClass(student);
  const sec = studentSection(student);

  const studentSchedules = schedules
    .filter(s => {
      if (s.examId !== examId) return false;
      if (s.className !== cls) return false;
      if (sec && s.section && s.section !== sec) return false;
      return true;
    })
    .sort((a, b) => String(a.examDate || "").localeCompare(String(b.examDate || "")));

  const rows = studentSchedules.length
    ? studentSchedules.map((s, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${escapeHTML(s.examDate || "-")}</td>
          <td>${formatTime(s.startTime)} - ${formatTime(s.endTime)}</td>
          <td><strong>${escapeHTML(s.subject || "-")}</strong></td>
          <td>${escapeHTML(s.examType || "-")}</td>
          <td>${s.maximumMarks || 0}</td>
          <td>${escapeHTML(s.roomNumber || "-")}</td>
          <td>${escapeHTML(s.invigilator || "-")}</td>
        </tr>
      `).join("")
    : `<tr><td colspan="8" class="empty">Is exam ke liye class ${escapeHTML(cls)} ka koi schedule nahi mila.</td></tr>`;

  const html = `
    <div class="admit-card">
      <div class="ac-header">
        <h2>Himalayan Public School</h2>
        <p>Admit Card - ${escapeHTML(exam.examName || "-")} (${escapeHTML(exam.session || "-")})</p>
      </div>
      <div class="ac-info">
        <div><b>Student Name:</b> ${escapeHTML(studentName(student))}</div>
        <div><b>Admission No:</b> ${escapeHTML(studentAdmission(student))}</div>
        <div><b>Roll No:</b> ${escapeHTML(studentRoll(student))}</div>
        <div><b>Class:</b> ${escapeHTML(cls || "-")}${sec ? " - " + escapeHTML(sec) : ""}</div>
        <div><b>Father Name:</b> ${escapeHTML(studentFather(student))}</div>
        <div><b>Mobile:</b> ${escapeHTML(studentMobile(student))}</div>
        <div><b>Exam Start:</b> ${escapeHTML(exam.startDate || "-")}</div>
        <div><b>Exam End:</b> ${escapeHTML(exam.endDate || "-")}</div>
      </div>
      <div class="table-wrap">
        <table class="ac-table">
          <thead>
            <tr>
              <th>#</th><th>Date</th><th>Time</th><th>Subject</th>
              <th>Type</th><th>Max Marks</th><th>Room</th><th>Invigilator</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <div class="ac-footer">
        <p><b>Instructions:</b> ${escapeHTML(exam.instructions || "Please bring this admit card to the examination hall.")}</p>
        <br>
        <p>__________________________ &nbsp;&nbsp;&nbsp;&nbsp; __________________________</p>
        <p>Student Signature &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Principal Signature</p>
      </div>
    </div>
  `;
  setHTML("admitOutput", html);
};

/* =========================================================
   CLASS-WISE BULK MARKS ENTRY
   ========================================================= */

function fillBulkMarksDropdowns() {
  // Exam dropdown
  const examDd = $("bulkMarksExam");
  if (examDd) {
    const prev = examDd.value;
    examDd.innerHTML = `<option value="">Select Exam</option>`;
    exams.forEach(exam => {
      const opt = document.createElement("option");
      opt.value = exam.id;
      opt.textContent = `${exam.examName || "-"} - ${exam.session || "-"}`;
      examDd.appendChild(opt);
    });
    if (prev && [...examDd.options].some(o => o.value === prev)) examDd.value = prev;
  }

  // Class dropdown
  const classDd = $("bulkMarksClass");
  if (classDd) {
    const prev = classDd.value;
    const classes = [
      ...new Set(students.map(s => studentClass(s)).filter(Boolean))
    ].sort(compareClasses);

    classDd.innerHTML = `<option value="">Select Class</option>`;
    classes.forEach(cls => {
      const opt = document.createElement("option");
      opt.value = cls;
      opt.textContent = "Class " + cls;
      classDd.appendChild(opt);
    });
    if (prev && [...classDd.options].some(o => o.value === prev)) classDd.value = prev;
  }
}

window.loadBulkMarksStudents = function () {
  const examId = value("bulkMarksExam");
  const cls = value("bulkMarksClass");
  const section = value("bulkMarksSection");
  const subject = value("bulkMarksSubject").trim();
  const maxMarks = Number(value("bulkMarksMaximum")) || 100;

  if (!examId) {
    showMessage("Exam select karein.", "error");
    return;
  }
  if (!cls) {
    showMessage("Class select karein.", "error");
    return;
  }
  if (!subject) {
    showMessage("Subject bharein (jaise Hindi).", "error");
    return;
  }

  const exam = exams.find(e => e.id === examId);
  if (!exam) {
    showMessage("Exam nahi mila.", "error");
    return;
  }

  // Filter students by class + optional section
  bulkStudents = students
    .filter(s => {
      if (studentClass(s) !== cls) return false;
      if (section && studentSection(s) !== section) return false;
      return true;
    })
    .sort((a, b) => {
      const ra = String(studentRoll(a));
      const rb = String(studentRoll(b));
      const cmp = ra.localeCompare(rb, undefined, { numeric: true });
      if (cmp !== 0) return cmp;
      return studentName(a).localeCompare(studentName(b), undefined, { numeric: true });
    });

  if (!bulkStudents.length) {
    showMessage("Is class/section mein koi student nahi mila.", "error");
    setHTML("bulkMarksBody", `<tr><td colspan="9" class="empty">No students found.</td></tr>`);
    setText("bulkMarksInfo", "");
    const btn = $("bulkMarksSaveBtn");
    if (btn) btn.disabled = true;
    return;
  }

  // Find existing marks for this exam + subject + these students
  bulkExistingMap = new Map();
  const subjectNorm = subject.toLowerCase();

  marks.forEach(m => {
    if (
      m.examId === examId &&
      String(m.subject || "").toLowerCase() === subjectNorm
    ) {
      bulkExistingMap.set(m.studentId, m);
    }
  });

  setText(
    "bulkMarksInfo",
    `Class ${cls}${section ? " / " + section : ""} - ${bulkStudents.length} students - Exam: ${exam.examName || "-"} - Subject: ${subject} - Max: ${maxMarks}`
  );

  renderBulkMarksTable(subject, maxMarks);
  const btn = $("bulkMarksSaveBtn");
  if (btn) btn.disabled = false;
};

function renderBulkMarksTable(subject, maxMarks) {
  const body = $("bulkMarksBody");
  if (!body) return;

  body.innerHTML = bulkStudents
    .map((s, idx) => {
      const existing = bulkExistingMap.get(s.id);
      const obtained = existing ? Number(existing.obtainedMarks) || 0 : "";
      const remarks = existing ? (existing.remarks || "") : "";
      const statusHtml = existing
        ? `<span class="status-pill status-saved">Saved</span>`
        : `<span class="status-pill status-new">New</span>`;

      return `
<tr>
  <td>${idx + 1}</td>
  <td>${escapeHTML(studentAdmission(s))}</td>
  <td>${escapeHTML(studentRoll(s))}</td>
  <td><strong>${escapeHTML(studentName(s))}</strong></td>
  <td>${escapeHTML(studentClass(s) || "-")}</td>
  <td>${escapeHTML(studentSection(s) || "-")}</td>
  <td>
    <input
      type="number"
      class="marks-input bulk-marks-input"
      data-student-id="${escapeHTML(s.id)}"
      min="0"
      max="${maxMarks}"
      placeholder="0"
      value="${obtained === "" ? "" : escapeHTML(obtained)}"
    >
  </td>
  <td>
    <input
      type="text"
      class="marks-remarks bulk-marks-remarks"
      data-student-id="${escapeHTML(s.id)}"
      placeholder="Optional"
      value="${escapeHTML(remarks)}"
    >
  </td>
  <td>${statusHtml}</td>
</tr>`;
    })
    .join("");
}

window.clearBulkMarks = function () {
  bulkStudents = [];
  bulkExistingMap = new Map();
  setText("bulkMarksInfo", "");
  setHTML("bulkMarksBody", `<tr><td colspan="9" class="empty">Exam, Class aur Subject select karke Load Students dabayein.</td></tr>`);
  const btn = $("bulkMarksSaveBtn");
  if (btn) btn.disabled = true;
};

window.saveAllBulkMarks = async function () {
  const examId = value("bulkMarksExam");
  const cls = value("bulkMarksClass");
  const subject = value("bulkMarksSubject").trim();
  const maxMarks = Number(value("bulkMarksMaximum")) || 100;

  if (!examId || !cls || !subject) {
    showMessage("Exam, Class aur Subject zaroori hain.", "error");
    return;
  }

  if (!bulkStudents.length) {
    showMessage("Pehle students load karein.", "error");
    return;
  }

  const exam = exams.find(e => e.id === examId);
  if (!exam) {
    showMessage("Exam nahi mila.", "error");
    return;
  }

  const inputs = document.querySelectorAll(".bulk-marks-input");
  const remarksInputs = document.querySelectorAll(".bulk-marks-remarks");

  const remarksMap = new Map();
  remarksInputs.forEach(inp => {
    remarksMap.set(inp.dataset.studentId, inp.value.trim());
  });

  const toSave = [];
  let skipped = 0;

  inputs.forEach(inp => {
    const sid = inp.dataset.studentId;
    const raw = inp.value.trim();
    if (raw === "") {
      skipped++;
      return;
    }

    const obtained = Number(raw);
    if (isNaN(obtained) || obtained < 0) {
      skipped++;
      return;
    }
    if (obtained > maxMarks) {
      skipped++;
      return;
    }

    const student = bulkStudents.find(s => String(s.id) === String(sid));
    if (!student) return;

    toSave.push({
      student,
      obtained,
      remarks: remarksMap.get(sid) || ""
    });
  });

  if (!toSave.length) {
    showMessage("Koi valid marks nahi bhare gaye.", "error");
    return;
  }

  const btn = $("bulkMarksSaveBtn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Saving...";
  }

  try {
    let savedCount = 0;
    let updatedCount = 0;

    for (const item of toSave) {
      const { student, obtained, remarks } = item;

      const existing = bulkExistingMap.get(student.id);

      const payload = {
        examId,
        examName: exam.examName || "",
        session: exam.session || "",
        studentId: student.id,
        studentName: studentName(student),
        admissionNo: studentAdmission(student),
        className: studentClass(student),
        section: studentSection(student),
        subject,
        maximumMarks: maxMarks,
        obtainedMarks: obtained,
        percentage: maxMarks ? Math.round((obtained / maxMarks) * 100) : 0,
        remarks,
        updatedBy: currentUser ? currentUser.uid : "",
        updatedAt: serverTimestamp()
      };

      if (existing) {
        await updateDoc(doc(db, "examination_marks", existing.id), payload);
        updatedCount++;
      } else {
        payload.createdBy = currentUser ? currentUser.uid : "";
        payload.createdAt = serverTimestamp();
        const ref = await addDoc(collection(db, "examination_marks"), payload);
        bulkExistingMap.set(student.id, { id: ref.id, ...payload });
        savedCount++;
      }
    }

    showMessage(
      `Marks saved - New: ${savedCount}, Updated: ${updatedCount}` +
      (skipped > 0 ? `, Skipped (blank/invalid): ${skipped}` : "")
    );

    await loadMarks();
    // Refresh table to reflect saved status
    window.loadBulkMarksStudents();
  } catch (error) {
    console.error("Bulk marks save error:", error);
    showMessage("Bulk marks save failed: " + error.message, "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Save All Marks";
    }
  }
};

/* =========================================================
   SINGLE MARKS FORM (kept for compatibility)
   ========================================================= */

function initializeMarksForm() {
  const form = $("marksForm");
  if (!form) return;

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const examId = value("marksExam");
    const studentId = value("marksStudent");
    const subject = value("marksSubject").trim();
    const maximum = Number(value("marksMaximum")) || 100;
    const obtained = Number(value("marksObtained"));

    if (!examId || !studentId || !subject) {
      showMessage("Exam, Student aur Subject bharein.", "error");
      return;
    }
    if (isNaN(obtained) || obtained < 0) {
      showMessage("Valid obtained marks bharein.", "error");
      return;
    }
    if (obtained > maximum) {
      showMessage("Obtained marks maximum marks se zyada nahi ho sakte.", "error");
      return;
    }

    const exam = exams.find(x => x.id === examId);
    const student = students.find(s => s.id === studentId);
    if (!exam || !student) {
      showMessage("Exam ya Student nahi mila.", "error");
      return;
    }

    const existing = marks.find(m =>
      m.examId === examId &&
      m.studentId === studentId &&
      String(m.subject || "").toLowerCase() === subject.toLowerCase()
    );

    const payload = {
      examId,
      examName: exam.examName || "",
      session: exam.session || "",
      studentId,
      studentName: studentName(student),
      admissionNo: studentAdmission(student),
      className: studentClass(student),
      section: studentSection(student),
      subject,
      maximumMarks: maximum,
      obtainedMarks: obtained,
      percentage: Math.round((obtained / maximum) * 100),
      remarks: value("marksRemarks").trim(),
      updatedBy: currentUser ? currentUser.uid : "",
      updatedAt: serverTimestamp()
    };

    try {
      if (existing) {
        await updateDoc(doc(db, "examination_marks", existing.id), payload);
        showMessage(`Marks updated - ${studentName(student)} / ${subject}`);
      } else {
        payload.createdBy = currentUser ? currentUser.uid : "";
        payload.createdAt = serverTimestamp();
        await addDoc(collection(db, "examination_marks"), payload);
        showMessage(`Marks saved - ${studentName(student)} / ${subject}`);
      }
      form.reset();
      await loadMarks();
    } catch (error) {
      console.error("Marks save error:", error);
      showMessage("Marks save failed: " + error.message, "error");
    }
  });
}

/* =========================================================
   RENDER MARKS (All Records)
   ========================================================= */

function renderMarks() {
  const body = $("marksTableBody");
  if (!body) return;
  body.innerHTML = "";

  if (!marks.length) {
    body.innerHTML = `<tr><td colspan="10" class="empty">No marks records yet.</td></tr>`;
    return;
  }

  marks
    .slice()
    .sort((a, b) =>
      String(a.examName || "").localeCompare(String(b.examName || "")) ||
      String(a.studentName || "").localeCompare(String(b.studentName || "")) ||
      String(a.subject || "").localeCompare(String(b.subject || ""))
    )
    .forEach((m, index) => {
      const pct = Number(m.percentage) ||
        Math.round(((Number(m.obtainedMarks) || 0) / (Number(m.maximumMarks) || 100)) * 100);

      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${index + 1}</td>
        <td>${escapeHTML(m.examName || "-")}</td>
        <td><strong>${escapeHTML(m.studentName || "-")}</strong></td>
        <td>${escapeHTML(m.admissionNo || "-")}</td>
        <td>${escapeHTML(m.className || "-")}</td>
        <td>${escapeHTML(m.subject || "-")}</td>
        <td>${m.maximumMarks || 0}</td>
        <td>${m.obtainedMarks || 0}</td>
        <td>${pct}%</td>
        <td>
          <button class="danger" onclick="deleteMark('${m.id}')">Delete</button>
        </td>
      `;
      body.appendChild(row);
    });
}

window.deleteMark = async function (id) {
  if (!confirm("Delete this marks record?")) return;
  try {
    await deleteDoc(doc(db, "examination_marks", id));
    showMessage("Marks record deleted.");
    await loadMarks();
  } catch (error) {
    console.error(error);
    showMessage("Delete failed: " + error.message, "error");
  }
};

/* =========================================================
   RESULT
   ========================================================= */

window.generateResult = function () {
  const examId = value("resultExam");
  const studentId = value("resultStudent");

  if (!examId) {
    showMessage("Exam select karein.", "error");
    return;
  }
  if (!studentId) {
    showMessage("Student select karein.", "error");
    return;
  }

  const exam = exams.find(e => e.id === examId);
  const student = students.find(s => s.id === studentId);

  if (!exam || !student) {
    showMessage("Exam ya Student nahi mila.", "error");
    return;
  }

  const studentMarks = marks
    .filter(m => m.examId === examId && m.studentId === studentId)
    .sort((a, b) => String(a.subject || "").localeCompare(String(b.subject || "")));

  if (!studentMarks.length) {
    setHTML("resultOutput", `
      <div class="result-card">
        <div class="rc-header">
          <h2>Himalayan Public School</h2>
          <p>Result - ${escapeHTML(exam.examName || "-")} (${escapeHTML(exam.session || "-")})</p>
        </div>
        <div class="center" style="padding:40px;color:#64748b;">
          Is student ke liye koi marks record nahi mila.<br>
          Pehle Class-wise Marks Entry tab se marks bharein.
        </div>
      </div>
    `);
    return;
  }

  const passing = Number(exam.passingMarks) || 33;
  let totalMax = 0;
  let totalObt = 0;
  let anyFail = false;

  const rows = studentMarks.map((m, i) => {
    const mx = Number(m.maximumMarks) || 100;
    const ob = Number(m.obtainedMarks) || 0;
    const pct = Math.round((ob / mx) * 100);
    totalMax += mx;
    totalObt += ob;
    const failed = ob < passing;
    if (failed) anyFail = true;

    return `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHTML(m.subject || "-")}</strong></td>
        <td>${mx}</td>
        <td>${ob}</td>
        <td>${pct}%</td>
        <td><span class="badge ${failed ? "fail" : "pass"}">${failed ? "Fail" : "Pass"}</span></td>
      </tr>
    `;
  }).join("");

  const overallPct = totalMax ? Math.round((totalObt / totalMax) * 100) : 0;
  const passed = !anyFail;

  let grade = "F";
  if (overallPct >= 90) grade = "A+";
  else if (overallPct >= 80) grade = "A";
  else if (overallPct >= 70) grade = "B+";
  else if (overallPct >= 60) grade = "B";
  else if (overallPct >= 50) grade = "C";
  else if (overallPct >= 33) grade = "D";
  if (!passed) grade = "F";

  const html = `
    <div class="result-card">
      <div class="rc-header">
        <h2>Himalayan Public School</h2>
        <p>Result Sheet - ${escapeHTML(exam.examName || "-")} (${escapeHTML(exam.session || "-")})</p>
      </div>
      <div class="rc-info">
        <div><b>Student Name:</b> ${escapeHTML(studentName(student))}</div>
        <div><b>Admission No:</b> ${escapeHTML(studentAdmission(student))}</div>
        <div><b>Roll No:</b> ${escapeHTML(studentRoll(student))}</div>
        <div><b>Class:</b> ${escapeHTML(studentClass(student) || "-")}${studentSection(student) ? " - " + escapeHTML(studentSection(student)) : ""}</div>
        <div><b>Father Name:</b> ${escapeHTML(studentFather(student))}</div>
        <div><b>Mother Name:</b> ${escapeHTML(studentMother(student))}</div>
      </div>
      <div class="table-wrap">
        <table class="rc-table">
          <thead>
            <tr>
              <th>#</th><th>Subject</th><th>Max Marks</th>
              <th>Obtained</th><th>Percentage</th><th>Status</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
          <tfoot>
            <tr style="background:#f1f5f9;font-weight:bold;">
              <td colspan="2">Total</td>
              <td>${totalMax}</td>
              <td>${totalObt}</td>
              <td>${overallPct}%</td>
              <td><span class="badge ${passed ? "pass" : "fail"}">${passed ? "Pass" : "Fail"}</span></td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div class="center">
        <span class="result-badge ${passed ? "pass" : "fail"}">
          ${passed ? "PASSED" : "FAILED"} - Grade: ${grade}
        </span>
      </div>
      <div class="rc-footer">
        <p>Passing marks per subject: ${passing}</p>
        <br>
        <p>__________________________ &nbsp;&nbsp;&nbsp;&nbsp; __________________________</p>
        <p>Class Teacher Signature &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Principal Signature</p>
        <p style="margin-top:14px;">Date: ${todayString()}</p>
      </div>
    </div>
  `;
  setHTML("resultOutput", html);
};

/* =========================================================
   INIT
   ========================================================= */

async function init() {
  initializeTabs();
  initializeExamForm();
  initializeScheduleForm();
  initializeRoomForm();
  initializeMarksForm();

  if (exists("planDate") && !value("planDate")) {
    setValue("planDate", todayString());
  }

  const ok = await checkAuthentication();
  if (ok) {
    await loadAllData();
  }
}

init();