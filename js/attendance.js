/*
==========================================================
HIMALAYAN PUBLIC SCHOOL - ATTENDANCE ADMIN
Teachers Attendance + Class-wise Student Attendance Update
No emoji - Null-safe
==========================================================
*/

import { db, auth } from "../firebase.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const SESSION = "2026-27";

// =====================================================
// STATE
// =====================================================

let teachers = [];
let students = [];
let teacherAttendance = [];
let studentAttendance = [];

let classStudents = [];
let studentAttMap = new Map();
let existingDoc = null;

// =====================================================
// SAFE HELPERS
// =====================================================

function $(id) {
  return document.getElementById(id);
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function escapeHTML(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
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

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function todayString() {
  const d = new Date();
  return (
    d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

function formatDate(value) {
  if (!value) return "-";
  try {
    if (typeof value === "object" && typeof value.toDate === "function") {
      return value.toDate().toLocaleDateString("en-IN");
    }
    if (value instanceof Date) {
      return value.toLocaleDateString("en-IN");
    }
    const s = String(value);
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const [y, m, d] = s.slice(0, 10).split("-");
      return `${d}/${m}/${y}`;
    }
    const d = new Date(s);
    if (!isNaN(d.getTime())) return d.toLocaleDateString("en-IN");
    return s;
  } catch {
    return String(value);
  }
}

function normalizeStatus(status) {
  const v = String(status || "").toLowerCase().trim();
  if (v === "p" || v === "present" || v === "true" || v === "1") return "present";
  if (v === "a" || v === "absent" || v === "false" || v === "0") return "absent";
  if (v === "l" || v === "leave") return "leave";
  return "present";
}

function compareClasses(a, b) {
  const A = String(a || "");
  const B = String(b || "");
  const nA = parseInt(A.replace(/\D/g, ""));
  const nB = parseInt(B.replace(/\D/g, ""));
  if (!isNaN(nA) && !isNaN(nB) && nA !== nB) return nA - nB;
  return A.localeCompare(B, undefined, { numeric: true });
}

function compareStudents(a, b) {
  const nA = getField(a, ["rollNo", "roll", "rollNumber"]);
  const nB = getField(b, ["rollNo", "roll", "rollNumber"]);
  if (nA !== "" && nB !== "") {
    const r = String(nA).localeCompare(String(nB), undefined, { numeric: true });
    if (r !== 0) return r;
  }
  return (
    getField(a, ["studentName", "name", "fullName"]) || ""
  ).localeCompare(
    getField(b, ["studentName", "name", "fullName"]) || "",
    undefined,
    { numeric: true }
  );
}

function showToast(message, type = "info") {
  console.log(type.toUpperCase() + ":", message);
  alert(message);
}

// =====================================================
// INIT TABS
// =====================================================

function initTabs() {
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));

      btn.classList.add("active");
      const panelId = btn.dataset.tab;
      const panel = $(panelId);
      if (panel) panel.classList.add("active");
    });
  });
}

// =====================================================
// LOAD ALL DATA
// =====================================================

async function loadAllData() {
  try {
    const [teachersSnap, studentsSnap, teacherAttSnap, studentAttSnap] = await Promise.all([
      getDocs(collection(db, "teachers")),
      getDocs(collection(db, "students")),
      getDocs(collection(db, "teacher_attendance")),
      getDocs(collection(db, "attendance"))
    ]);

    teachers = teachersSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    students = studentsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((s) => s.active !== false && s.deleted !== true && String(s.status || "").toLowerCase() !== "deleted");

    teacherAttendance = teacherAttSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    studentAttendance = studentAttSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    populateTeacherFilter();
    populateClasses();

    updateTeacherStats();
    renderTeacherAttendance();

  } catch (err) {
    console.error("Load error:", err);
    showToast("Data load error: " + err.message, "error");
  }
}

// =====================================================
// TEACHER ATTENDANCE
// =====================================================

function populateTeacherFilter() {
  const select = $("teacherFilter");
  if (!select) return;

  const previous = select.value;
  select.innerHTML = `<option value="">All Teachers</option>`;

  const list = [...teachers].sort((a, b) =>
    String(getField(a, ["teacherName", "name", "fullName"])).localeCompare(
      String(getField(b, ["teacherName", "name", "fullName"]))
    )
  );

  list.forEach((t) => {
    const id = String(getField(t, ["teacherId", "loginId", "email", "id"]) || t.id);
    const name = getField(t, ["teacherName", "name", "fullName"]) || t.id;
    const opt = document.createElement("option");
    opt.value = id;
    opt.textContent = name + " (" + id + ")";
    select.appendChild(opt);
  });

  if (previous && [...select.options].some((o) => o.value === previous)) {
    select.value = previous;
  }
}

function updateTeacherStats() {
  const today = todayString();

  const todayRecords = teacherAttendance.filter((r) => {
    const d = String(getField(r, ["date"]) || "").slice(0, 10);
    return d === today;
  });

  const presentToday = todayRecords.filter(
    (r) => normalizeStatus(getField(r, ["status"]) || "present") === "present"
  ).length;

  setText("tTotalTeachers", teachers.length);
  setText("tPresentToday", presentToday);
  setText("tAbsentToday", Math.max(0, teachers.length - presentToday));
  setText("tTotalRecords", teacherAttendance.length);
}

function renderTeacherAttendance() {
  const tbody = $("teacherAttTable");
  if (!tbody) return;

  const dateFilter = $("teacherAttDate")?.value || "";
  const teacherFilter = $("teacherFilter")?.value || "";

  let list = [...teacherAttendance];

  if (dateFilter) {
    list = list.filter(
      (r) => String(getField(r, ["date"]) || "").slice(0, 10) === dateFilter
    );
  }

  if (teacherFilter) {
    list = list.filter(
      (r) => String(getField(r, ["teacherId"]) || "") === teacherFilter
    );
  }

  list.sort((a, b) => {
    const da = String(getField(a, ["date"]) || "");
    const db = String(getField(b, ["date"]) || "");
    if (da !== db) return db.localeCompare(da);
    return String(getField(b, ["time"]) || "").localeCompare(
      String(getField(a, ["time"]) || "")
    );
  });

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">No teacher attendance records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((r) => {
      const date = formatDate(getField(r, ["date"]));
      const teacherId = getField(r, ["teacherId"]) || "-";
      const teacherName =
        getField(r, ["teacherName"]) ||
        findTeacherName(teacherId) ||
        "-";
      const time = getField(r, ["time"]) || "-";
      const status = normalizeStatus(getField(r, ["status"]) || "present");
      const gpsVerified = r.gpsVerified === true ? "Verified" : "No";
      const distance = r.distanceMeters !== undefined && r.distanceMeters !== null
        ? Math.round(num(r.distanceMeters)) + " m"
        : "-";
      const photo = getField(r, ["cameraPhoto"]) || "";

      const photoHtml = photo
        ? `<img src="${photo}" class="teacher-photo" onclick="openPhotoModal('${escapeHTML(r.id)}')" alt="Photo">`
        : "-";

      return `
<tr>
  <td>${escapeHTML(date)}</td>
  <td>${escapeHTML(teacherId)}</td>
  <td>${escapeHTML(teacherName)}</td>
  <td>${escapeHTML(time)}</td>
  <td><span class="badge ${status === "present" ? "present" : status === "absent" ? "absent" : "leave"}">${escapeHTML(status.toUpperCase())}</span></td>
  <td>${escapeHTML(gpsVerified)}</td>
  <td>${escapeHTML(distance)}</td>
  <td>${photoHtml}</td>
</tr>`;
    })
    .join("");
}

function findTeacherName(teacherId) {
  const t = teachers.find((x) => {
    const ids = [
      x.id,
      getField(x, ["teacherId"]),
      getField(x, ["loginId"]),
      getField(x, ["email"])
    ].map(String);
    return ids.includes(String(teacherId));
  });
  return t ? getField(t, ["teacherName", "name", "fullName"]) : "";
}

window.loadTeacherAttendance = function () {
  const date = $("teacherAttDate")?.value || "";
  if (!date) {
    alert("Date select karein.");
    return;
  }
  renderTeacherAttendance();
};

window.loadAllTeacherAttendance = function () {
  const dateEl = $("teacherAttDate");
  if (dateEl) dateEl.value = "";
  const teacherEl = $("teacherFilter");
  if (teacherEl) teacherEl.value = "";
  renderTeacherAttendance();
};

window.openPhotoModal = function (recordId) {
  const record = teacherAttendance.find((r) => String(r.id) === String(recordId));
  if (!record) return;

  const photo = getField(record, ["cameraPhoto"]) || "";
  if (!photo) return;

  const img = $("modalPhotoImg");
  if (img) img.src = photo;

  const modal = $("photoModal");
  if (modal) modal.classList.add("show");
};

window.closePhotoModal = function () {
  const modal = $("photoModal");
  if (modal) modal.classList.remove("show");
};

// =====================================================
// STUDENT ATTENDANCE (CLASS-WISE)
// =====================================================

function populateClasses() {
  const select = $("studentClass");
  if (!select) return;

  const previous = select.value;
  const classes = [
    ...new Set(
      students
        .map((s) => getField(s, ["className", "class", "standard"]))
        .filter(Boolean)
    )
  ].sort(compareClasses);

  select.innerHTML = `<option value="">Select Class</option>`;
  classes.forEach((cls) => {
    const opt = document.createElement("option");
    opt.value = cls;
    opt.textContent = cls;
    select.appendChild(opt);
  });

  if (previous && [...select.options].some((o) => o.value === previous)) {
    select.value = previous;
  }
}

window.loadClassAttendance = async function () {
  const date = $("studentAttDate")?.value || "";
  const cls = $("studentClass")?.value || "";
  const section = $("studentSection")?.value || "";

  if (!date) {
    alert("Date select karein.");
    return;
  }
  if (!cls) {
    alert("Class select karein.");
    return;
  }

  classStudents = students
    .filter((s) => {
      const sc = String(getField(s, ["className", "class", "standard"]) || "").trim();
      const sec = String(getField(s, ["section", "sectionName"]) || "").trim();

      if (sc !== cls) return false;
      if (section) {
        if (sec && sec !== section) return false;
        if (!sec) return false;
      }
      return true;
    })
    .sort(compareStudents);

  if (!classStudents.length) {
    alert("Is class/section me koi student nahi mila.");
    const card = $("studentAttCard");
    if (card) card.style.display = "none";
    return;
  }

  studentAttMap = new Map();
  classStudents.forEach((s) => studentAttMap.set(s.id, "present"));

  // Find existing attendance for this class/date/section
  existingDoc = null;

  const candidates = studentAttendance.filter((att) => {
    const attClass = String(getField(att, ["className", "class", "standard"]) || "");
    const attDate = String(getField(att, ["date", "attendanceDate"]) || "").slice(0, 10);
    const attSection = String(getField(att, ["section"]) || "").trim();
    const attSession = String(getField(att, ["session"]) || "");

    if (attClass !== cls) return false;
    if (attDate !== date) return false;
    if (attSession && attSession !== SESSION) return false;
    if (section && attSection && attSection !== section) return false;

    return true;
  });

  if (candidates.length) {
    existingDoc = candidates[0];

    if (Array.isArray(existingDoc.records)) {
      existingDoc.records.forEach((r) => {
        if (r.studentId && studentAttMap.has(r.studentId)) {
          studentAttMap.set(r.studentId, normalizeStatus(r.status));
        }
      });
    }
  }

  const card = $("studentAttCard");
  if (card) card.style.display = "block";

  setText(
    "studentAttTitle",
    `Class ${cls}${section ? " - Section " + section : ""} (${date})`
  );

  setText(
    "studentAttInfo",
    existingDoc
      ? "Existing attendance loaded - can update"
      : "New attendance - not saved yet"
  );

  renderStudentAttTable();
};

function renderStudentAttTable() {
  const tbody = $("studentAttBody");
  if (!tbody) return;

  if (!classStudents.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty">No students.</td></tr>`;
    return;
  }

  tbody.innerHTML = classStudents
    .map((s, idx) => {
      const status = studentAttMap.get(s.id) || "present";
      const name = getField(s, ["studentName", "name", "fullName"]) || "-";
      const admission = getField(s, ["admissionNo", "admissionNumber", "admission"]) || "-";
      const cls = getField(s, ["className", "class", "standard"]) || "-";

      return `
<tr>
  <td>${idx + 1}</td>
  <td><strong>${escapeHTML(name)}</strong></td>
  <td>${escapeHTML(admission)}</td>
  <td>${escapeHTML(cls)}</td>
  <td>
    <div class="status-buttons">
      <button type="button" class="status-btn ${status === "present" ? "active-present" : ""}" data-sid="${escapeHTML(s.id)}" data-status="present">Present</button>
      <button type="button" class="status-btn ${status === "absent" ? "active-absent" : ""}" data-sid="${escapeHTML(s.id)}" data-status="absent">Absent</button>
      <button type="button" class="status-btn ${status === "leave" ? "active-leave" : ""}" data-sid="${escapeHTML(s.id)}" data-status="leave">Leave</button>
    </div>
  </td>
  <td>
    <span class="badge ${status === "present" ? "present" : status === "absent" ? "absent" : "leave"}">
      ${escapeHTML(status.toUpperCase())}
    </span>
  </td>
</tr>`;
    })
    .join("");

  tbody.querySelectorAll(".status-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sid = btn.dataset.sid;
      const status = btn.dataset.status;
      if (studentAttMap.has(sid)) {
        studentAttMap.set(sid, status);
        renderStudentAttTable();
      }
    });
  });
}

window.markAllStudents = function (status) {
  if (!classStudents.length) return;
  classStudents.forEach((s) => studentAttMap.set(s.id, status));
  renderStudentAttTable();
};

window.saveStudentAttendance = async function () {
  if (!classStudents.length) {
    alert("Pehle class load karein.");
    return;
  }

  const date = $("studentAttDate")?.value || "";
  const cls = $("studentClass")?.value || "";
  const section = $("studentSection")?.value || "";

  const btn = $("saveStudentAttBtn");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Saving...";
  }

  try {
    const records = classStudents.map((s) => ({
      studentId: s.id,
      studentName: getField(s, ["studentName", "name", "fullName"]) || "-",
      admissionNo: getField(s, ["admissionNo", "admissionNumber", "admission"]) || "-",
      className: getField(s, ["className", "class", "standard"]) || cls,
      section: getField(s, ["section", "sectionName"]) || section || "",
      status: studentAttMap.get(s.id) || "present"
    }));

    const present = records.filter((r) => r.status === "present").length;
    const absent = records.filter((r) => r.status === "absent").length;
    const leave = records.filter((r) => r.status === "leave").length;

    const safeClass = String(cls).replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeSection = section
      ? String(section).replace(/[^a-zA-Z0-9_-]/g, "_")
      : "ALL";

    const docId = `${SESSION}_${safeClass}_${safeSection}_${date}`;

    const payload = {
      className: cls,
      section: section || "",
      date,
      session: SESSION,
      records,
      totalStudents: records.length,
      present,
      absent,
      leave,
      attendancePercent: records.length
        ? Math.round((present / records.length) * 100)
        : 0,
      source: "admin",
      updatedAt: serverTimestamp()
    };

    if (!existingDoc) {
      payload.createdAt = serverTimestamp();
    }

    await setDoc(doc(db, "attendance", docId), payload, { merge: true });

    // Update local cache
    const foundIdx = studentAttendance.findIndex((a) => String(a.id) === String(docId));
    if (foundIdx >= 0) {
      studentAttendance[foundIdx] = { id: docId, ...payload };
    } else {
      studentAttendance.push({ id: docId, ...payload });
    }
    existingDoc = { id: docId, ...payload };

    setText("studentAttInfo", "Saved just now");

    alert(`Attendance saved. Present: ${present}, Absent: ${absent}, Leave: ${leave}`);
  } catch (err) {
    console.error("Save error:", err);
    alert("Save error: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Update / Save Attendance";
    }
  }
};

// =====================================================
// INIT
// =====================================================

document.addEventListener("DOMContentLoaded", () => {
  initTabs();

  const today = todayString();
  const teacherDateEl = $("teacherAttDate");
  if (teacherDateEl) teacherDateEl.value = today;

  const studentDateEl = $("studentAttDate");
  if (studentDateEl) studentDateEl.value = today;

  // Teacher tab buttons
  const tBtn = document.querySelector('[data-tab="teacherTab"]');
  const sBtn = document.querySelector('[data-tab="studentTab"]');

  if (tBtn) tBtn.addEventListener("click", () => loadAllData());
  if (sBtn) sBtn.addEventListener("click", () => loadAllData());
});

// Auth check
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    // Uncomment below if you want login redirect
    // window.location.replace("./login.html");
    // return;
  }
  await loadAllData();
});