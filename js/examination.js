/* =========================================================
   HPS COMPLETE EXAMINATION ERP
   File: js/examination.js
   Firebase: queen-stale
   ========================================================= */

import {
  auth,
  db,
  authPersistence
} from "../firebase.js";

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


/* =========================================================
   GLOBAL DATA
   ========================================================= */

let students = [];
let exams = [];
let schedules = [];
let rooms = [];
let marks = [];

let currentUser = null;


/* =========================================================
   DOM HELPER
   IMPORTANT:
   This prevents null.value / null.textContent errors.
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

function setText(id, text) {
  const el = $(id);

  if (el) {
    el.textContent = text;
  }
}

function setHTML(id, html) {
  const el = $(id);

  if (el) {
    el.innerHTML = html;
  }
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
    (type === "error"
      ? "error-message"
      : "success-message");

  setTimeout(() => {

    if (box) {
      box.classList.remove("show");
    }

  }, 5000);
}


/* =========================================================
   HTML ESCAPE
   ========================================================= */

function escapeHTML(value) {

  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


/* =========================================================
   TIME FORMAT
   ========================================================= */

function formatTime(time) {

  if (!time) {
    return "-";
  }

  const parts = String(time).split(":");

  let hour = Number(parts[0]);
  const minute = parts[1] || "00";

  const ampm = hour >= 12 ? "PM" : "AM";

  hour = hour % 12 || 12;

  return `${hour}:${minute} ${ampm}`;
}


/* =========================================================
   AUTHENTICATION
   ========================================================= */

async function checkAuthentication() {

  await authPersistence;

  return new Promise((resolve) => {

    onAuthStateChanged(auth, (user) => {

      currentUser = user;

      if (!user) {

        console.error(
          "No authenticated Firebase user."
        );

        showMessage(
          "Firebase login नहीं है। पहले Admin Login करें।",
          "error"
        );

        resolve(false);
        return;
      }

      console.log(
        "Examination Firebase user:",
        user.email
      );

      resolve(true);

    });

  });
}


/* =========================================================
   TAB SYSTEM
   ========================================================= */

function initializeTabs() {

  document
    .querySelectorAll(".tab")
    .forEach(button => {

      button.addEventListener("click", () => {

        document
          .querySelectorAll(".tab")
          .forEach(item => {
            item.classList.remove("active");
          });

        document
          .querySelectorAll(".panel")
          .forEach(panel => {
            panel.classList.remove("active");
          });

        button.classList.add("active");

        const panelId =
          button.dataset.panel;

        const panel =
          $(panelId);

        if (panel) {
          panel.classList.add("active");
        }

      });

    });

}


/* =========================================================
   LOAD STUDENTS
   ========================================================= */

window.loadStudents = async function () {

  try {

    const snapshot =
      await getDocs(
        collection(db, "students")
      );

    students = [];

    snapshot.forEach(item => {

      students.push({
        id: item.id,
        ...item.data()
      });

    });

    setText(
      "totalStudents",
      students.length
    );

    fillStudentDropdowns();

    fillStudentClassFilters();

    renderStudents();

    showMessage(
      `${students.length} students Firebase से load हुए।`
    );

  } catch (error) {

    console.error(
      "Students loading error:",
      error
    );

    showMessage(
      "Students load failed: " +
      error.message,
      "error"
    );

  }

};


/* =========================================================
   LOAD EXAMS
   ========================================================= */

window.loadExams = async function () {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "examination_exams"
        )
      );

    exams = [];

    snapshot.forEach(item => {

      exams.push({
        id: item.id,
        ...item.data()
      });

    });

    setText(
      "totalExams",
      exams.length
    );

    renderExams();

    fillExamDropdowns();

  } catch (error) {

    console.error(
      "Exams loading error:",
      error
    );

    showMessage(
      "Exams load failed: " +
      error.message,
      "error"
    );

  }

};


/* =========================================================
   LOAD SCHEDULES
   ========================================================= */

window.loadSchedules = async function () {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "examination_schedules"
        )
      );

    schedules = [];

    snapshot.forEach(item => {

      schedules.push({
        id: item.id,
        ...item.data()
      });

    });

    setText(
      "totalSchedules",
      schedules.length
    );

    const subjectCount =
      new Set(
        schedules
          .map(item => item.subject)
          .filter(Boolean)
      ).size;

    setText(
      "totalSubjects",
      subjectCount
    );

    fillScheduleClassFilter();

    renderSchedules();

    renderOverviewSchedules();

  } catch (error) {

    console.error(
      "Schedules loading error:",
      error
    );

    showMessage(
      "Schedules load failed: " +
      error.message,
      "error"
    );

  }

};


/* =========================================================
   LOAD ROOMS
   ========================================================= */

window.loadRooms = async function () {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "examination_rooms"
        )
      );

    rooms = [];

    snapshot.forEach(item => {

      rooms.push({
        id: item.id,
        ...item.data()
      });

    });

    setText(
      "totalRooms",
      rooms.length
    );

    renderRooms();

    fillRoomDropdown();

  } catch (error) {

    console.error(
      "Rooms loading error:",
      error
    );

    showMessage(
      "Rooms load failed: " +
      error.message,
      "error"
    );

  }

};


/* =========================================================
   LOAD MARKS
   ========================================================= */

window.loadMarks = async function () {

  try {

    const snapshot =
      await getDocs(
        collection(
          db,
          "examination_marks"
        )
      );

    marks = [];

    snapshot.forEach(item => {

      marks.push({
        id: item.id,
        ...item.data()
      });

    });

    setText(
      "totalMarks",
      marks.length
    );

    renderMarks();

  } catch (error) {

    console.error(
      "Marks loading error:",
      error
    );

    showMessage(
      "Marks load failed: " +
      error.message,
      "error"
    );

  }

};


/* =========================================================
   LOAD ALL
   ========================================================= */

window.loadAllData = async function () {

  if (!currentUser) {

    const authenticated =
      await checkAuthentication();

    if (!authenticated) {
      return;
    }

  }

  await Promise.all([
    loadStudents(),
    loadExams(),
    loadSchedules(),
    loadRooms(),
    loadMarks()
  ]);

  renderOverviewSchedules();

};


/* =========================================================
   STUDENT DROPDOWNS
   ========================================================= */

function fillStudentDropdowns() {

  const ids = [
    "admitStudent",
    "marksStudent",
    "resultStudent"
  ];

  ids.forEach(id => {

    const dropdown = $(id);

    if (!dropdown) {
      return;
    }

    dropdown.innerHTML =
      `<option value="">Select Student</option>`;

    students
      .slice()
      .sort((a, b) =>
        String(a.name || "")
          .localeCompare(
            String(b.name || "")
          )
      )
      .forEach(student => {

        const option =
          document.createElement("option");

        option.value =
          student.id;

        option.textContent =
          `${student.name || "-"} | ` +
          `${student.admissionNo || "-"} | ` +
          `${student.className || "-"}`;

        dropdown.appendChild(option);

      });

  });

}


/* =========================================================
   CLASS FILTERS
   ========================================================= */

function fillStudentClassFilters() {

  const classes = [
    ...new Set(
      students
        .map(student => student.className)
        .filter(Boolean)
    )
  ].sort();

  [
    "studentClassFilter",
    "planClass"
  ].forEach(id => {

    const dropdown = $(id);

    if (!dropdown) {
      return;
    }

    dropdown.innerHTML =
      `<option value="">All Classes</option>`;

    classes.forEach(className => {

      const option =
        document.createElement("option");

      option.value = className;

      option.textContent = className;

      dropdown.appendChild(option);

    });

  });

}


/* =========================================================
   STUDENT LIST
   ========================================================= */

window.renderStudents = function () {

  const body =
    $("studentTableBody");

  if (!body) {
    return;
  }

  const search =
    value("studentSearch")
      .toLowerCase()
      .trim();

  const classFilter =
    value("studentClassFilter");

  const sectionFilter =
    value("studentSectionFilter");

  const filtered =
    students.filter(student => {

      const text =
        `${student.name || ""} ` +
        `${student.admissionNo || ""} ` +
        `${student.rollNo || ""}`
          .toLowerCase();

      return (
        (!search ||
          text.includes(search)) &&

        (!classFilter ||
          student.className === classFilter) &&

        (!sectionFilter ||
          student.section === sectionFilter)
      );

    });

  body.innerHTML = "";

  if (!filtered.length) {

    body.innerHTML = `
      <tr>
        <td colspan="9" class="empty">
          No student data found.
        </td>
      </tr>
    `;

    return;
  }

  filtered.forEach((student, index) => {

    const row =
      document.createElement("tr");

    row.innerHTML = `
      <td>${index + 1}</td>

      <td>
        ${escapeHTML(
          student.admissionNo || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          student.rollNo || "-"
        )}
      </td>

      <td>
        <strong>
          ${escapeHTML(
            student.name || "-"
          )}
        </strong>
      </td>

      <td>
        ${escapeHTML(
          student.className || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          student.section || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          student.fatherName || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          student.mobile || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          student.status || "Active"
        )}
      </td>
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
    "resultExam"
  ].forEach(id => {

    const dropdown = $(id);

    if (!dropdown) {
      return;
    }

    dropdown.innerHTML =
      `<option value="">Select Exam</option>`;

    exams.forEach(exam => {

      const option =
        document.createElement("option");

      option.value =
        exam.id;

      option.textContent =
        `${exam.examName || "-"} - ` +
        `${exam.session || "-"}`;

      dropdown.appendChild(option);

    });

  });

}


/* =========================================================
   SAVE EXAM
   ========================================================= */

function initializeExamForm() {

  const form =
    $("examForm");

  if (!form) {
    return;
  }

  form.addEventListener(
    "submit",
    async event => {

      event.preventDefault();

      const examName =
        value("examName").trim();

      const session =
        value("examSession");

      const startDate =
        value("examStartDate");

      const endDate =
        value("examEndDate");

      if (!examName) {

        showMessage(
          "Exam name भरें।",
          "error"
        );

        return;
      }

      if (
        startDate &&
        endDate &&
        endDate < startDate
      ) {

        showMessage(
          "End date start date से पहले नहीं हो सकती।",
          "error"
        );

        return;
      }

      const exam = {

        examName,

        session,

        startDate,

        endDate,

        maximumMarks:
          Number(
            value("examMaximumMarks")
          ) || 100,

        passingMarks:
          Number(
            value("examPassingMarks")
          ) || 33,

        instructions:
          value("examInstructions")
            .trim(),

        createdBy:
          currentUser
            ? currentUser.uid
            : "",

        createdAt:
          serverTimestamp()

      };

      try {

        await addDoc(
          collection(
            db,
            "examination_exams"
          ),
          exam
        );

        form.reset();

        showMessage(
          "Exam successfully save हो गया।"
        );

        await loadExams();

      } catch (error) {

        console.error(
          "Exam save error:",
          error
        );

        showMessage(
          "Exam save failed: " +
          error.message,
          "error"
        );

      }

    }
  );

}


/* =========================================================
   RENDER EXAMS
   ========================================================= */

function renderExams() {

  const body =
    $("examTableBody");

  if (!body) {
    return;
  }

  body.innerHTML = "";

  if (!exams.length) {

    body.innerHTML = `
      <tr>
        <td colspan="8" class="empty">
          No exams found.
        </td>
      </tr>
    `;

    return;
  }

  exams.forEach((exam, index) => {

    const row =
      document.createElement("tr");

    row.innerHTML = `

      <td>${index + 1}</td>

      <td>
        ${escapeHTML(
          exam.examName || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          exam.session || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          exam.startDate || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          exam.endDate || "-"
        )}
      </td>

      <td>
        ${exam.maximumMarks || 0}
      </td>

      <td>
        ${exam.passingMarks || 0}
      </td>

      <td>

        <button
          class="danger"
          onclick="deleteExam('${exam.id}')"
        >
          Delete
        </button>

      </td>

    `;

    body.appendChild(row);

  });

}


/* =========================================================
   DELETE EXAM
   ========================================================= */

window.deleteExam = async function (id) {

  if (!confirm("Delete this exam?")) {
    return;
  }

  try {

    await deleteDoc(
      doc(
        db,
        "examination_exams",
        id
      )
    );

    showMessage(
      "Exam deleted successfully."
    );

    await loadExams();

  } catch (error) {

    console.error(error);

    showMessage(
      "Exam delete failed: " +
      error.message,
      "error"
    );

  }

};


/* =========================================================
   SCHEDULE CLASS FILTER
   ========================================================= */

function fillScheduleClassFilter() {

  const dropdown =
    $("scheduleClassFilter");

  if (!dropdown) {
    return;
  }

  const classes = [
    ...new Set(
      schedules
        .map(item => item.className)
        .filter(Boolean)
    )
  ].sort();

  const old =
    dropdown.value;

  dropdown.innerHTML =
    `<option value="">All Classes</option>`;

  classes.forEach(className => {

    const option =
      document.createElement("option");

    option.value =
      className;

    option.textContent =
      className;

    dropdown.appendChild(option);

  });

  dropdown.value = old;

}


/* =========================================================
   SAVE SCHEDULE
   ========================================================= */

function initializeScheduleForm() {

  const form =
    $("scheduleForm");

  if (!form) {
    return;
  }

  form.addEventListener(
    "submit",
    async event => {

      event.preventDefault();

      const examId =
        value("scheduleExam");

      const exam =
        exams.find(
          item => item.id === examId
        );

      if (!exam) {

        showMessage(
          "Please select an exam.",
          "error"
        );

        return;
      }

      const startTime =
        value("scheduleStartTime");

      const endTime =
        value("scheduleEndTime");

      if (
        startTime &&
        endTime &&
        startTime >= endTime
      ) {

        showMessage(
          "End time start time से बाद का होना चाहिए।",
          "error"
        );

        return;
      }

      const subject =
        value("scheduleSubject")
          .trim();

      const schedule = {

        examId,

        examName:
          exam.examName || "",

        session:
          exam.session || "",

        className:
          value("scheduleClass"),

        section:
          value("scheduleSection"),

        subject:
          subject || "All Subjects",

        examDate:
          value("scheduleDate"),

        startTime,

        endTime,

        examType:
          value("scheduleType"),

        maximumMarks:
          Number(
            value("scheduleMaximumMarks")
          ) || 100,

        roomNumber:
          value("scheduleRoom")
            .trim(),

        invigilator:
          value("scheduleInvigilator")
            .trim(),

        status:
          value("scheduleStatus") ||
          "Upcoming",

        instructions:
          value("scheduleInstructions")
            .trim(),

        createdBy:
          currentUser
            ? currentUser.uid
            : "",

        createdAt:
          serverTimestamp()

      };

      try {

        await addDoc(
          collection(
            db,
            "examination_schedules"
          ),
          schedule
        );

        form.reset();

        showMessage(
          "Subject-wise exam schedule save हो गया।"
        );

        await loadSchedules();

      } catch (error) {

        console.error(
          "Schedule save error:",
          error
        );

        showMessage(
          "Schedule save failed: " +
          error.message,
          "error"
        );

      }

    }
  );

}


/* =========================================================
   RENDER SCHEDULES
   ========================================================= */

window.renderSchedules = function () {

  const body =
    $("scheduleTableBody");

  if (!body) {
    return;
  }

  const search =
    value("scheduleSearch")
      .toLowerCase()
      .trim();

  const classFilter =
    value("scheduleClassFilter");

  const sessionFilter =
    value("scheduleSessionFilter");

  const statusFilter =
    value("scheduleStatusFilter");

  const dateFilter =
    value("scheduleDateFilter");

  const filtered =
    schedules.filter(item => {

      const text =
        `${item.examName || ""} ` +
        `${item.subject || ""} ` +
        `${item.className || ""} ` +
        `${item.section || ""}`
          .toLowerCase();

      return (

        (!search ||
          text.includes(search)) &&

        (!classFilter ||
          item.className === classFilter) &&

        (!sessionFilter ||
          item.session === sessionFilter) &&

        (!statusFilter ||
          item.status === statusFilter) &&

        (!dateFilter ||
          item.examDate === dateFilter)

      );

    });

  body.innerHTML = "";

  if (!filtered.length) {

    body.innerHTML = `
      <tr>
        <td colspan="14" class="empty">
          No examination schedule found.
        </td>
      </tr>
    `;

    return;
  }

  filtered.forEach((item, index) => {

    const row =
      document.createElement("tr");

    row.innerHTML = `

      <td>${index + 1}</td>

      <td>
        ${escapeHTML(
          item.examName || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.session || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.className || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.section || "-"
        )}
      </td>

      <td>
        <strong>
          ${escapeHTML(
            item.subject || "All Subjects"
          )}
        </strong>
      </td>

      <td>
        ${escapeHTML(
          item.examDate || "-"
        )}
      </td>

      <td>
        ${formatTime(
          item.startTime
        )}
        -
        ${formatTime(
          item.endTime
        )}
      </td>

      <td>
        ${escapeHTML(
          item.examType || "-"
        )}
      </td>

      <td>
        ${item.maximumMarks || 0}
      </td>

      <td>
        ${escapeHTML(
          item.roomNumber || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.invigilator || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.status || "-"
        )}
      </td>

      <td class="no-print">

        <button
          class="danger"
          onclick="deleteSchedule('${item.id}')"
        >
          Delete
        </button>

      </td>

    `;

    body.appendChild(row);

  });

};


/* =========================================================
   DELETE SCHEDULE
   ========================================================= */

window.deleteSchedule =
  async function (id) {

    if (!confirm(
      "Delete this schedule?"
    )) {
      return;
    }

    try {

      await deleteDoc(
        doc(
          db,
          "examination_schedules",
          id
        )
      );

      showMessage(
        "Schedule deleted."
      );

      await loadSchedules();

    } catch (error) {

      console.error(error);

      showMessage(
        "Schedule delete failed: " +
        error.message,
        "error"
      );

    }

  };


/* =========================================================
   OVERVIEW SCHEDULE
   ========================================================= */

function renderOverviewSchedules() {

  const body =
    $("overviewScheduleBody");

  if (!body) {
    return;
  }

  const list =
    schedules
      .slice()
      .sort((a, b) =>
        String(a.examDate || "")
          .localeCompare(
            String(b.examDate || "")
          )
      )
      .slice(0, 10);

  body.innerHTML = "";

  if (!list.length) {

    body.innerHTML = `
      <tr>
        <td colspan="6">
          No upcoming examination schedule.
        </td>
      </tr>
    `;

    return;
  }

  list.forEach((item, index) => {

    const row =
      document.createElement("tr");

    row.innerHTML = `

      <td>${index + 1}</td>

      <td>
        ${escapeHTML(
          item.examName || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.subject || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.className || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.examDate || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          item.roomNumber || "-"
        )}
      </td>

    `;

    body.appendChild(row);

  });

}


/* =========================================================
   ROOMS
   ========================================================= */

function initializeRoomForm() {

  const form =
    $("roomForm");

  if (!form) {
    return;
  }

  form.addEventListener(
    "submit",
    async event => {

      event.preventDefault();

      const roomNumber =
        value("roomNumber")
          .trim();

      const capacity =
        Number(
          value("roomCapacity")
        );

      if (!roomNumber || capacity < 1) {

        showMessage(
          "Room number और capacity भरें।",
          "error"
        );

        return;
      }

      const room = {

        roomNumber,

        roomName:
          value("roomName")
            .trim(),

        capacity,

        building:
          value("roomBuilding")
            .trim(),

        invigilator:
          value("roomInvigilator")
            .trim(),

        createdBy:
          currentUser
            ? currentUser.uid
            : "",

        createdAt:
          serverTimestamp()

      };

      try {

        await addDoc(
          collection(
            db,
            "examination_rooms"
          ),
          room
        );

        form.reset();

        showMessage(
          "Room successfully save हो गया।"
        );

        await loadRooms();

      } catch (error) {

        console.error(error);

        showMessage(
          "Room save failed: " +
          error.message,
          "error"
        );

      }

    }
  );

}


/* =========================================================
   ROOM RENDER
   ========================================================= */

function renderRooms() {

  const body =
    $("roomTableBody");

  if (!body) {
    return;
  }

  body.innerHTML = "";

  if (!rooms.length) {

    body.innerHTML = `
      <tr>
        <td colspan="7">
          No rooms found.
        </td>
      </tr>
    `;

    return;
  }

  rooms.forEach((room, index) => {

    const row =
      document.createElement("tr");

    row.innerHTML = `

      <td>${index + 1}</td>

      <td>
        ${escapeHTML(
          room.roomNumber || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          room.roomName || "-"
        )}
      </td>

      <td>
        ${room.capacity || 0}
      </td>

      <td>
        ${escapeHTML(
          room.building || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          room.invigilator || "-"
        )}
      </td>

      <td>

        <button
          class="danger"
          onclick="deleteRoom('${room.id}')"
        >
          Delete
        </button>

      </td>

    `;

    body.appendChild(row);

  });

}


/* =========================================================
   DELETE ROOM
   ========================================================= */

window.deleteRoom =
  async function (id) {

    if (!confirm(
      "Delete this room?"
    )) {
      return;
    }

    try {

      await deleteDoc(
        doc(
          db,
          "examination_rooms",
          id
        )
      );

      showMessage(
        "Room deleted."
      );

      await loadRooms();

    } catch (error) {

      console.error(error);

      showMessage(
        "Room delete failed: " +
        error.message,
        "error"
      );

    }

  };


/* =========================================================
   ROOM DROPDOWN
   ========================================================= */

function fillRoomDropdown() {

  const dropdown =
    $("planRoom");

  if (!dropdown) {
    return;
  }

  dropdown.innerHTML =
    `<option value="">Select Room</option>`;

  rooms.forEach(room => {

    const option =
      document.createElement("option");

    option.value =
      room.id;

    option.textContent =
      `${room.roomNumber || "-"} ` +
      `(${room.capacity || 0} seats)`;

    dropdown.appendChild(option);

  });

}


/* =========================================================
   ROOM PLAN
   ========================================================= */

window.generateRoomPlan =
  function () {

    const body =
      $("roomPlanBody");

    if (!body) {
      return;
    }

    const roomId =
      value("planRoom");

    const className =
      value("planClass");

    const section =
      value("planSection");

    if (!roomId) {

      showMessage(
        "Please select room.",
        "error"
      );

      return;
    }

    const room =
      rooms.find(
        item => item.id === roomId
      );

    if (!room) {

      showMessage(
        "Room not found.",
        "error"
      );

      return;
    }

    let selectedStudents =
      students.filter(student => {

        return (

          (!className ||
            student.className === className) &&

          (!section ||
            student.section === section) &&

          String(
            student.status || "Active"
          ).toLowerCase() ===
          "active"

        );

      });

    selectedStudents =
      selectedStudents.slice(
        0,
        Number(room.capacity) || 100
      );

    body.innerHTML = "";

    if (!selectedStudents.length) {

      body.innerHTML = `
        <tr>
          <td colspan="8">
            No students found for this room plan.
          </td>
        </tr>
      `;

      return;
    }

    selectedStudents.forEach(
      (student, index) => {

        const row =
          document.createElement("tr");

        row.innerHTML = `

          <td>
            ${index + 1}
          </td>

          <td>
            ${escapeHTML(
              room.roomNumber || "-"
            )}
          </td>

          <td>
            ${escapeHTML(
              student.admissionNo || "-"
            )}
          </td>

          <td>
            ${escapeHTML(
              student.rollNo || "-"
            )}
          </td>

          <td>
            ${escapeHTML(
              student.name || "-"
            )}
          </td>

          <td>
            ${escapeHTML(
              student.className || "-"
            )}
          </td>

          <td>
            ${escapeHTML(
              student.section || "-"
            )}
          </td>

          <td>
            ${escapeHTML(
              student.fatherName || "-"
            )}
          </td>

        `;

        body.appendChild(row);

      }
    );

    showMessage(
      `${selectedStudents.length} students का room plan बनाया गया।`
    );

  };


/* =========================================================
   ADMIT CARD
   ========================================================= */

window.generateAdmitCard =
  function () {

    const output =
      $("admitOutput");

    if (!output) {
      return;
    }

    const examId =
      value("admitExam");

    const studentId =
      value("admitStudent");

    const exam =
      exams.find(
        item => item.id === examId
      );

    const student =
      students.find(
        item => item.id === studentId
      );

    if (!exam || !student) {

      alert(
        "Please select exam and student."
      );

      return;
    }

    const studentSchedules =
      schedules
        .filter(item =>

          item.examId === examId &&

          (
            item.className ===
              student.className ||

            item.className ===
              "All Classes" ||

            !item.className
          ) &&

          (
            item.section ===
              student.section ||

            item.section ===
              "All Sections" ||

            !item.section
          )

        )
        .sort((a, b) =>
          String(a.examDate || "")
            .localeCompare(
              String(b.examDate || "")
            )
        );

    let rows = "";

    studentSchedules.forEach(
      (item, index) => {

        rows += `

          <tr>

            <td>
              ${index + 1}
            </td>

            <td>
              ${escapeHTML(
                item.subject ||
                "All Subjects"
              )}
            </td>

            <td>
              ${escapeHTML(
                item.examDate || "-"
              )}
            </td>

            <td>
              ${formatTime(
                item.startTime
              )}
              -
              ${formatTime(
                item.endTime
              )}
            </td>

            <td>
              ${escapeHTML(
                item.roomNumber || "-"
              )}
            </td>

          </tr>

        `;

      }
    );

    output.innerHTML = `

      <div class="card">

        <div class="result-header">

          <h2>
            HIMALAYAN PUBLIC SCHOOL
          </h2>

          <p>
            EXAMINATION ADMIT CARD
          </p>

          <p>
            ${escapeHTML(
              exam.examName || "-"
            )}
            -
            ${escapeHTML(
              exam.session || "-"
            )}
          </p>

        </div>

        <div class="form-grid">

          <div>
            <strong>Student Name</strong>
            <p>
              ${escapeHTML(
                student.name || "-"
              )}
            </p>
          </div>

          <div>
            <strong>Admission Number</strong>
            <p>
              ${escapeHTML(
                student.admissionNo || "-"
              )}
            </p>
          </div>

          <div>
            <strong>Roll Number</strong>
            <p>
              ${escapeHTML(
                student.rollNo || "-"
              )}
            </p>
          </div>

          <div>
            <strong>Class / Section</strong>
            <p>
              ${escapeHTML(
                student.className || "-"
              )}
              -
              ${escapeHTML(
                student.section || "-"
              )}
            </p>
          </div>

          <div>
            <strong>Father Name</strong>
            <p>
              ${escapeHTML(
                student.fatherName || "-"
              )}
            </p>
          </div>

        </div>

        <br>

        <h3>
          Examination Schedule
        </h3>

        <div class="table-wrap">

          <table>

            <thead>

              <tr>

                <th>#</th>
                <th>Subject</th>
                <th>Date</th>
                <th>Time</th>
                <th>Room</th>

              </tr>

            </thead>

            <tbody>

              ${
                rows ||
                `
                <tr>
                  <td colspan="5">
                    No schedule found.
                  </td>
                </tr>
                `
              }

            </tbody>

          </table>

        </div>

        <br>

        <p>

          <strong>
            Instructions:
          </strong>

          ${escapeHTML(
            exam.instructions ||
            "Follow all school examination rules."
          )}

        </p>

        <div class="buttons no-print">

          <button
            class="success"
            onclick="window.print()"
          >
            🖨️ Print Admit Card
          </button>

        </div>

      </div>

    `;

  };


/* =========================================================
   MARKS SUBJECT UI
   ========================================================= */

function createMarksSubjectOptions() {

  const subjectInput =
    $("marksSubject");

  if (!subjectInput) {
    return;
  }

  /*
   * Existing HTML uses an input.
   * We keep it compatible and create a datalist.
   */

  let datalist =
    $("marksSubjectList");

  if (!datalist) {

    datalist =
      document.createElement("datalist");

    datalist.id =
      "marksSubjectList";

    document.body.appendChild(
      datalist
    );

    subjectInput.setAttribute(
      "list",
      "marksSubjectList"
    );

  }

  const subjects = [
    "All Subjects",
    ...new Set(
      schedules
        .map(item => item.subject)
        .filter(Boolean)
        .filter(
          subject =>
            subject !== "All Subjects"
        )
    ),
    "English",
    "Hindi",
    "Mathematics",
    "Science",
    "Social Science",
    "Computer",
    "General Knowledge",
    "Physics",
    "Chemistry",
    "Biology"
  ];

  datalist.innerHTML = "";

  [...new Set(subjects)]
    .forEach(subject => {

      const option =
        document.createElement("option");

      option.value =
        subject;

      datalist.appendChild(
        option
      );

    });

}


/* =========================================================
   MARKS FORM
   ========================================================= */

function initializeMarksForm() {

  const form =
    $("marksForm");

  if (!form) {
    return;
  }

  createMarksSubjectOptions();

  const examSelect =
    $("marksExam");

  const studentSelect =
    $("marksStudent");

  if (examSelect) {

    examSelect.addEventListener(
      "change",
      createMarksSubjectOptions
    );

  }

  if (studentSelect) {

    studentSelect.addEventListener(
      "change",
      createMarksSubjectOptions
    );

  }

  form.addEventListener(
    "submit",
    async event => {

      event.preventDefault();

      const examId =
        value("marksExam");

      const studentId =
        value("marksStudent");

      const exam =
        exams.find(
          item => item.id === examId
        );

      const student =
        students.find(
          item => item.id === studentId
        );

      if (!exam || !student) {

        showMessage(
          "Please select exam and student.",
          "error"
        );

        return;
      }

      const subject =
        value("marksSubject")
          .trim() ||
        "All Subjects";

      const maximum =
        Number(
          value("marksMaximum")
        ) || 100;

      const obtained =
        Number(
          value("marksObtained")
        ) || 0;

      if (obtained < 0) {

        showMessage(
          "Obtained marks negative नहीं हो सकते।",
          "error"
        );

        return;
      }

      if (obtained > maximum) {

        showMessage(
          "Obtained marks maximum marks से अधिक नहीं हो सकते।",
          "error"
        );

        return;
      }

      const percentage =
        maximum > 0
          ? (obtained / maximum) * 100
          : 0;

      const record = {

        examId,

        examName:
          exam.examName || "",

        session:
          exam.session || "",

        studentId,

        studentName:
          student.name || "",

        admissionNo:
          student.admissionNo || "",

        rollNo:
          student.rollNo || "",

        className:
          student.className || "",

        section:
          student.section || "",

        subject,

        maximumMarks:
          maximum,

        obtainedMarks:
          obtained,

        percentage:
          Number(
            percentage.toFixed(2)
          ),

        remarks:
          value("marksRemarks")
            .trim(),

        createdBy:
          currentUser
            ? currentUser.uid
            : "",

        createdAt:
          serverTimestamp()

      };

      try {

        await addDoc(
          collection(
            db,
            "examination_marks"
          ),
          record
        );

        form.reset();

        if ($("marksMaximum")) {
          $("marksMaximum").value =
            "100";
        }

        showMessage(
          `${subject} के marks successfully save हो गए।`
        );

        await loadMarks();

      } catch (error) {

        console.error(
          "Marks save error:",
          error
        );

        showMessage(
          "Marks save failed: " +
          error.message,
          "error"
        );

      }

    }
  );

}


/* =========================================================
   RENDER MARKS
   ========================================================= */

function renderMarks() {

  const body =
    $("marksTableBody");

  if (!body) {
    return;
  }

  body.innerHTML = "";

  if (!marks.length) {

    body.innerHTML = `
      <tr>
        <td colspan="10">
          No marks records found.
        </td>
      </tr>
    `;

    return;
  }

  marks.forEach((mark, index) => {

    const row =
      document.createElement("tr");

    row.innerHTML = `

      <td>${index + 1}</td>

      <td>
        ${escapeHTML(
          mark.examName || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          mark.studentName || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          mark.admissionNo || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          mark.className || "-"
        )}
      </td>

      <td>
        ${escapeHTML(
          mark.subject || "-"
        )}
      </td>

      <td>
        ${mark.maximumMarks || 0}
      </td>

      <td>
        ${mark.obtainedMarks || 0}
      </td>

      <td>
        ${mark.percentage || 0}%
      </td>

      <td>

        <button
          class="danger"
          onclick="deleteMarks('${mark.id}')"
        >
          Delete
        </button>

      </td>

    `;

    body.appendChild(row);

  });

}


/* =========================================================
   DELETE MARKS
   ========================================================= */

window.deleteMarks =
  async function (id) {

    if (!confirm(
      "Delete this marks record?"
    )) {
      return;
    }

    try {

      await deleteDoc(
        doc(
          db,
          "examination_marks",
          id
        )
      );

      showMessage(
        "Marks record deleted."
      );

      await loadMarks();

    } catch (error) {

      console.error(error);

      showMessage(
        "Marks delete failed: " +
        error.message,
        "error"
      );

    }

  };


/* =========================================================
   RESULT
   ========================================================= */

window.generateResult =
  function () {

    const output =
      $("resultOutput");

    if (!output) {
      return;
    }

    const examId =
      value("resultExam");

    const studentId =
      value("resultStudent");

    const exam =
      exams.find(
        item => item.id === examId
      );

    const student =
      students.find(
        item => item.id === studentId
      );

    if (!exam || !student) {

      alert(
        "Please select exam and student."
      );

      return;
    }

    const studentMarks =
      marks.filter(mark =>

        mark.examId === examId &&
        mark.studentId === studentId

      );

    if (!studentMarks.length) {

      output.innerHTML = `

        <div class="card">

          <div class="empty">

            इस student के लिए
            marks record उपलब्ध नहीं है।

          </div>

        </div>

      `;

      return;
    }

    let totalMaximum = 0;

    let totalObtained = 0;

    studentMarks.forEach(mark => {

      totalMaximum +=
        Number(
          mark.maximumMarks || 0
        );

      totalObtained +=
        Number(
          mark.obtainedMarks || 0
        );

    });

    const percentage =
      totalMaximum > 0
        ? (
            totalObtained /
            totalMaximum
          ) * 100
        : 0;

    const passingMarks =
      Number(
        exam.passingMarks || 33
      );

    const passed =
      studentMarks.every(mark =>
        Number(
          mark.obtainedMarks || 0
        ) >= passingMarks
      );

    let grade;

    if (percentage >= 90) {
      grade = "A+";
    } else if (percentage >= 80) {
      grade = "A";
    } else if (percentage >= 70) {
      grade = "B+";
    } else if (percentage >= 60) {
      grade = "B";
    } else if (percentage >= 50) {
      grade = "C";
    } else if (percentage >= 33) {
      grade = "D";
    } else {
      grade = "F";
    }

    let rows = "";

    studentMarks.forEach(
      (mark, index) => {

        rows += `

          <tr>

            <td>
              ${index + 1}
            </td>

            <td>
              ${escapeHTML(
                mark.subject || "-"
              )}
            </td>

            <td>
              ${mark.maximumMarks || 0}
            </td>

            <td>
              ${mark.obtainedMarks || 0}
            </td>

            <td>
              ${mark.percentage || 0}%
            </td>

            <td>
              ${escapeHTML(
                mark.remarks || "-"
              )}
            </td>

          </tr>

        `;

      }
    );

    output.innerHTML = `

      <div class="card">

        <div class="result-header">

          <h2>
            HIMALAYAN PUBLIC SCHOOL
          </h2>

          <p>
            STUDENT RESULT SHEET
          </p>

          <p>
            ${escapeHTML(
              exam.examName || "-"
            )}
            -
            ${escapeHTML(
              exam.session || "-"
            )}
          </p>

        </div>

        <div class="form-grid">

          <div>
            <strong>
              Student Name
            </strong>

            <p>
              ${escapeHTML(
                student.name || "-"
              )}
            </p>
          </div>

          <div>
            <strong>
              Admission Number
            </strong>

            <p>
              ${escapeHTML(
                student.admissionNo || "-"
              )}
            </p>
          </div>

          <div>
            <strong>
              Roll Number
            </strong>

            <p>
              ${escapeHTML(
                student.rollNo || "-"
              )}
            </p>
          </div>

          <div>
            <strong>
              Class / Section
            </strong>

            <p>
              ${escapeHTML(
                student.className || "-"
              )}
              -
              ${escapeHTML(
                student.section || "-"
              )}
            </p>
          </div>

        </div>

        <br>

        <div class="table-wrap">

          <table>

            <thead>

              <tr>

                <th>#</th>
                <th>Subject</th>
                <th>Maximum</th>
                <th>Obtained</th>
                <th>Percentage</th>
                <th>Remarks</th>

              </tr>

            </thead>

            <tbody>
              ${rows}
            </tbody>

          </table>

        </div>

        <div class="result-summary">

          <div class="summary-box">

            <small>
              Total Maximum
            </small>

            <strong>
              ${totalMaximum}
            </strong>

          </div>

          <div class="summary-box">

            <small>
              Total Obtained
            </small>

            <strong>
              ${totalObtained}
            </strong>

          </div>

          <div class="summary-box">

            <small>
              Percentage
            </small>

            <strong>
              ${percentage.toFixed(2)}%
            </strong>

          </div>

          <div class="summary-box">

            <small>
              Grade
            </small>

            <strong>
              ${grade}
            </strong>

          </div>

          <div class="summary-box">

            <small>
              Status
            </small>

            <strong>

              <span
                class="badge ${
                  passed
                    ? "pass"
                    : "fail"
                }"
              >

                ${
                  passed
                    ? "PASS"
                    : "FAIL"
                }

              </span>

            </strong>

          </div>

        </div>

        <div class="buttons no-print">

          <button
            class="success"
            onclick="window.print()"
          >
            🖨️ Print Result
          </button>

        </div>

      </div>

    `;

  };


/* =========================================================
   RESULT DROPDOWN FILTER
   ========================================================= */

function initializeResultFilters() {

  const exam =
    $("resultExam");

  const student =
    $("resultStudent");

  if (!exam || !student) {
    return;
  }

  exam.addEventListener(
    "change",
    () => {

      const examId =
        exam.value;

      const relevantStudents =
        marks
          .filter(
            mark =>
              mark.examId === examId
          )
          .map(
            mark =>
              mark.studentId
          );

      const uniqueIds =
        [...new Set(
          relevantStudents
        )];

      student.innerHTML =
        `<option value="">
          Select Student
        </option>`;

      if (!examId) {

        students.forEach(
          item => addStudentOption(
            student,
            item
          )
        );

        return;
      }

      students
        .filter(
          item =>
            uniqueIds.includes(
              item.id
            )
        )
        .forEach(
          item =>
            addStudentOption(
              student,
              item
            )
        );

    }
  );

}


/* =========================================================
   STUDENT OPTION HELPER
   ========================================================= */

function addStudentOption(
  dropdown,
  student
) {

  if (!dropdown || !student) {
    return;
  }

  const option =
    document.createElement("option");

  option.value =
    student.id;

  option.textContent =
    `${student.name || "-"} | ` +
    `${student.admissionNo || "-"} | ` +
    `${student.className || "-"}`;

  dropdown.appendChild(
    option
  );

}


/* =========================================================
   GLOBAL REFRESH
   ========================================================= */

window.refreshExamination =
  async function () {

    await loadAllData();

    createMarksSubjectOptions();

    showMessage(
      "All examination data refreshed."
    );

  };


/* =========================================================
   INITIALIZE
   ========================================================= */

async function initializeExamination() {

  try {

    console.log(
      "HPS Examination ERP starting..."
    );

    initializeTabs();

    initializeExamForm();

    initializeScheduleForm();

    initializeRoomForm();

    initializeMarksForm();

    initializeResultFilters();

    const authenticated =
      await checkAuthentication();

    if (!authenticated) {
      return;
    }

    await loadAllData();

    createMarksSubjectOptions();

    console.log(
      "HPS Examination ERP ready."
    );

  } catch (error) {

    console.error(
      "Examination initialization error:",
      error
    );

    showMessage(
      "Examination system error: " +
      error.message,
      "error"
    );

  }

}


/* =========================================================
   START
   ========================================================= */

if (
  document.readyState ===
  "loading"
) {

  document.addEventListener(
    "DOMContentLoaded",
    initializeExamination
  );

} else {

  initializeExamination();

}