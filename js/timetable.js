// ============================================================
// HPS TIMETABLE MANAGEMENT
// Location: HPS/js/timetable.js
// Firebase file: HPS/firebase.js
// ============================================================

import {
  auth,
  db,
  authPersistence
} from "../firebase.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


// ============================================================
// ELEMENTS
// ============================================================

const form = document.getElementById("timetableForm");

const sessionInput = document.getElementById("session");
const classInput = document.getElementById("className");
const sectionInput = document.getElementById("section");
const dayInput = document.getElementById("day");
const periodInput = document.getElementById("period");
const startTimeInput = document.getElementById("startTime");
const endTimeInput = document.getElementById("endTime");
const subjectInput = document.getElementById("subject");
const teacherInput = document.getElementById("teacher");
const roomInput = document.getElementById("room");
const typeInput = document.getElementById("type");

const saveBtn = document.getElementById("saveBtn");
const resetBtn = document.getElementById("resetBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

const message = document.getElementById("message");
const authStatus = document.getElementById("authStatus");

const timetableBody = document.getElementById("timetableBody");

const filterClass = document.getElementById("filterClass");
const filterDay = document.getElementById("filterDay");
const searchInput = document.getElementById("searchInput");

const totalEntries = document.getElementById("totalEntries");
const totalClasses = document.getElementById("totalClasses");
const totalTeachers = document.getElementById("totalTeachers");
const totalSubjects = document.getElementById("totalSubjects");

const backBtn = document.getElementById("backBtn");
const printBtn = document.getElementById("printBtn");


// ============================================================
// VARIABLES
// ============================================================

let currentUser = null;

let timetableRecords = [];

let teachers = [];

let editingId = null;


// ============================================================
// MESSAGE
// ============================================================

function showMessage(text, type = "success") {

  message.textContent = text;

  if (type === "success") {
    message.style.color = "#15803d";
  } else {
    message.style.color = "#dc2626";
  }
}


// ============================================================
// AUTHENTICATION
// ============================================================

onAuthStateChanged(auth, async (user) => {

  if (!user) {

    currentUser = null;

    authStatus.textContent =
      "Admin login required. Redirecting to login...";

    authStatus.style.background = "#fee2e2";
    authStatus.style.color = "#b91c1c";

    setTimeout(() => {
      window.location.replace("./login.html");
    }, 1000);

    return;
  }

  currentUser = user;

  console.log("Timetable User:", user.email);
  console.log("Timetable UID:", user.uid);

  authStatus.textContent =
    `Logged in: ${user.email}`;

  authStatus.style.background = "#dcfce7";
  authStatus.style.color = "#166534";

  try {

    await loadTeachers();

    await loadTimetable();

  } catch (error) {

    console.error("Timetable loading error:", error);

    showMessage(
      "Data load नहीं हो सका: " + error.message,
      "error"
    );
  }

});


// ============================================================
// LOAD TEACHERS
// ============================================================

async function loadTeachers() {

  teacherInput.innerHTML =
    `<option value="">Loading teachers...</option>`;

  try {

    const teachersRef = collection(db, "teachers");

    const snapshot = await getDocs(teachersRef);

    teachers = [];

    snapshot.forEach((docSnap) => {

      const data = docSnap.data();

      teachers.push({
        id: docSnap.id,
        ...data
      });

    });

    teachers.sort((a, b) => {

      const nameA =
        String(a.name || a.teacherName || "")
          .toLowerCase();

      const nameB =
        String(b.name || b.teacherName || "")
          .toLowerCase();

      return nameA.localeCompare(nameB);

    });

    renderTeacherOptions();

    console.log(
      "Teachers loaded:",
      teachers.length
    );

  } catch (error) {

    console.error(
      "Teacher loading error:",
      error
    );

    teacherInput.innerHTML = `
      <option value="">
        Unable to load teachers
      </option>
    `;

    /*
      अगर teachers collection अभी खाली है,
      तो manually teacher name type करने के लिए
      नीचे वाला option उपलब्ध रहेगा।
    */

    const option =
      document.createElement("option");

    option.value = "manual";
    option.textContent =
      "No teachers found - Add from Staff Panel";

    teacherInput.appendChild(option);
  }
}


// ============================================================
// RENDER TEACHERS
// ============================================================

function renderTeacherOptions(selectedValue = "") {

  teacherInput.innerHTML = `
    <option value="">Select Teacher</option>
  `;

  teachers.forEach((teacher) => {

    const name =
      teacher.name ||
      teacher.teacherName ||
      teacher.fullName ||
      teacher.displayName ||
      "Unnamed Teacher";

    const subject =
      teacher.subject ||
      teacher.department ||
      "";

    const option =
      document.createElement("option");

    option.value = name;

    option.textContent =
      subject
        ? `${name} — ${subject}`
        : name;

    if (name === selectedValue) {
      option.selected = true;
    }

    teacherInput.appendChild(option);

  });

  if (teachers.length === 0) {

    const option =
      document.createElement("option");

    option.value = "";

    option.textContent =
      "No teacher found - Staff Panel से teacher add करें";

    teacherInput.appendChild(option);
  }
}


// ============================================================
// LOAD TIMETABLE
// ============================================================

async function loadTimetable() {

  timetableBody.innerHTML = `
    <tr>
      <td colspan="10" class="empty">
        Loading timetable...
      </td>
    </tr>
  `;

  try {

    const timetableRef =
      collection(db, "timetable");

    const snapshot =
      await getDocs(timetableRef);

    timetableRecords = [];

    snapshot.forEach((docSnap) => {

      timetableRecords.push({
        id: docSnap.id,
        ...docSnap.data()
      });

    });

    console.log(
      "Timetable records:",
      timetableRecords.length
    );

    updateStats();

    renderTimetable();

  } catch (error) {

    console.error(
      "Load timetable error:",
      error
    );

    timetableBody.innerHTML = `
      <tr>
        <td colspan="10" class="empty">
          Timetable load error: ${escapeHtml(error.message)}
        </td>
      </tr>
    `;

    throw error;
  }
}


// ============================================================
// UPDATE STATS
// ============================================================

function updateStats() {

  totalEntries.textContent =
    timetableRecords.length;

  const classes =
    new Set(
      timetableRecords
        .map(item => item.className)
        .filter(Boolean)
    );

  const teacherSet =
    new Set(
      timetableRecords
        .map(item => item.teacher)
        .filter(Boolean)
    );

  const subjectSet =
    new Set(
      timetableRecords
        .map(item => item.subject)
        .filter(Boolean)
    );

  totalClasses.textContent =
    classes.size;

  totalTeachers.textContent =
    teacherSet.size;

  totalSubjects.textContent =
    subjectSet.size;
}


// ============================================================
// FILTER
// ============================================================

filterClass.addEventListener(
  "change",
  renderTimetable
);

filterDay.addEventListener(
  "change",
  renderTimetable
);

searchInput.addEventListener(
  "input",
  renderTimetable
);


// ============================================================
// RENDER TABLE
// ============================================================

function renderTimetable() {

  const selectedClass =
    filterClass.value;

  const selectedDay =
    filterDay.value;

  const search =
    searchInput.value
      .trim()
      .toLowerCase();


  let records =
    timetableRecords.filter((item) => {

      if (
        selectedClass &&
        item.className !== selectedClass
      ) {
        return false;
      }

      if (
        selectedDay &&
        item.day !== selectedDay
      ) {
        return false;
      }

      if (search) {

        const text = [

          item.className,
          item.section,
          item.day,
          item.period,
          item.subject,
          item.teacher,
          item.room,
          item.type

        ]
          .join(" ")
          .toLowerCase();

        if (!text.includes(search)) {
          return false;
        }
      }

      return true;
    });


  // Sort by class, day and period

  const dayOrder = {
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6
  };


  records.sort((a, b) => {

    const classCompare =
      String(a.className || "")
        .localeCompare(
          String(b.className || "")
        );

    if (classCompare !== 0) {
      return classCompare;
    }

    const dayCompare =
      (dayOrder[a.day] || 99) -
      (dayOrder[b.day] || 99);

    if (dayCompare !== 0) {
      return dayCompare;
    }

    return (
      Number(a.period || 0) -
      Number(b.period || 0)
    );

  });


  if (records.length === 0) {

    timetableBody.innerHTML = `
      <tr>
        <td colspan="10" class="empty">
          कोई timetable record नहीं मिला।
        </td>
      </tr>
    `;

    return;
  }


  timetableBody.innerHTML =
    records.map((item) => {

      const time =
        item.startTime || item.endTime
          ? `${item.startTime || "--"} - ${item.endTime || "--"}`
          : "--";

      return `
        <tr>

          <td>
            <strong>
              ${escapeHtml(item.className || "--")}
            </strong>
          </td>

          <td>
            ${escapeHtml(item.section || "--")}
          </td>

          <td>
            ${escapeHtml(item.day || "--")}
          </td>

          <td>
            <strong>
              ${escapeHtml(item.period || "--")}
            </strong>
          </td>

          <td>
            ${escapeHtml(time)}
          </td>

          <td>
            ${escapeHtml(item.subject || "--")}
          </td>

          <td>
            ${escapeHtml(item.teacher || "--")}
          </td>

          <td>
            ${escapeHtml(item.room || "--")}
          </td>

          <td>
            ${escapeHtml(item.type || "Regular")}
          </td>

          <td class="no-print">

            <button
              class="edit-btn"
              onclick="editTimetable('${item.id}')"
            >
              Edit
            </button>

            <button
              class="delete-btn"
              onclick="deleteTimetable('${item.id}')"
            >
              Delete
            </button>

          </td>

        </tr>
      `;

    }).join("");
}


// ============================================================
// SAVE / UPDATE
// ============================================================

form.addEventListener(
  "submit",
  async (event) => {

    event.preventDefault();

    if (!currentUser) {

      showMessage(
        "Admin login required.",
        "error"
      );

      return;
    }


    const className =
      classInput.value.trim();

    const subject =
      subjectInput.value.trim();

    const teacher =
      teacherInput.value.trim();


    if (!className) {

      showMessage(
        "Class select करें।",
        "error"
      );

      return;
    }


    if (!dayInput.value) {

      showMessage(
        "Day select करें।",
        "error"
      );

      return;
    }


    if (!periodInput.value) {

      showMessage(
        "Period select करें।",
        "error"
      );

      return;
    }


    if (!subject) {

      showMessage(
        "Subject enter करें।",
        "error"
      );

      return;
    }


    if (!teacher) {

      showMessage(
        "Teacher select करें।",
        "error"
      );

      return;
    }


    const data = {

      session:
        sessionInput.value,

      className:
        className,

      section:
        sectionInput.value,

      day:
        dayInput.value,

      period:
        periodInput.value,

      startTime:
        startTimeInput.value,

      endTime:
        endTimeInput.value,

      subject:
        subject,

      teacher:
        teacher,

      room:
        roomInput.value.trim(),

      type:
        typeInput.value,

      updatedBy:
        currentUser.email || "",

      updatedAt:
        serverTimestamp()
    };


    try {

      saveBtn.disabled = true;

      saveBtn.textContent =
        editingId
          ? "Updating..."
          : "Saving...";


      if (editingId) {

        const recordRef =
          doc(
            db,
            "timetable",
            editingId
          );

        await updateDoc(
          recordRef,
          data
        );

        showMessage(
          "Timetable successfully updated."
        );

      } else {

        data.createdBy =
          currentUser.email || "";

        data.createdAt =
          serverTimestamp();

        await addDoc(
          collection(db, "timetable"),
          data
        );

        showMessage(
          "Timetable successfully saved."
        );
      }


      resetForm();

      await loadTimetable();

    } catch (error) {

      console.error(
        "Save timetable error:",
        error
      );

      showMessage(
        "Save failed: " +
        error.message,
        "error"
      );

    } finally {

      saveBtn.disabled = false;

      saveBtn.textContent =
        editingId
          ? "Update Timetable"
          : "Save Timetable";
    }

  }
);


// ============================================================
// EDIT
// ============================================================

window.editTimetable =
  function(id) {

    const item =
      timetableRecords.find(
        record => record.id === id
      );

    if (!item) {

      showMessage(
        "Timetable record नहीं मिला।",
        "error"
      );

      return;
    }


    editingId = id;


    sessionInput.value =
      item.session || "2026-27";

    classInput.value =
      item.className || "";

    sectionInput.value =
      item.section || "";

    dayInput.value =
      item.day || "";

    periodInput.value =
      item.period || "";

    startTimeInput.value =
      item.startTime || "";

    endTimeInput.value =
      item.endTime || "";

    subjectInput.value =
      item.subject || "";

    roomInput.value =
      item.room || "";

    typeInput.value =
      item.type || "Regular";


    renderTeacherOptions(
      item.teacher || ""
    );


    saveBtn.textContent =
      "Update Timetable";

    cancelEditBtn.style.display =
      "inline-block";


    document.getElementById("formTitle")
      .textContent =
      "Edit Timetable Entry";


    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });


    showMessage(
      "Edit mode active है। Changes करके Update Timetable दबाएँ।"
    );

  };


// ============================================================
// DELETE
// ============================================================

window.deleteTimetable =
  async function(id) {

    const item =
      timetableRecords.find(
        record => record.id === id
      );

    if (!item) {
      return;
    }


    const confirmed =
      confirm(
        `क्या आप ${item.className || ""} - ${item.subject || ""} का timetable delete करना चाहते हैं?`
      );


    if (!confirmed) {
      return;
    }


    try {

      await deleteDoc(
        doc(
          db,
          "timetable",
          id
        )
      );


      showMessage(
        "Timetable deleted successfully."
      );


      await loadTimetable();


    } catch (error) {

      console.error(
        "Delete timetable error:",
        error
      );

      showMessage(
        "Delete failed: " +
        error.message,
        "error"
      );

    }

  };


// ============================================================
// RESET
// ============================================================

function resetForm() {

  editingId = null;

  form.reset();

  sessionInput.value =
    "2026-27";

  typeInput.value =
    "Regular";


  renderTeacherOptions();


  saveBtn.textContent =
    "Save Timetable";

  cancelEditBtn.style.display =
    "none";


  document.getElementById("formTitle")
    .textContent =
    "Create Timetable Entry";

}


// ============================================================
// RESET BUTTON
// ============================================================

resetBtn.addEventListener(
  "click",
  () => {

    resetForm();

    message.textContent = "";

  }
);


// ============================================================
// CANCEL EDIT
// ============================================================

cancelEditBtn.addEventListener(
  "click",
  () => {

    resetForm();

    message.textContent = "";

  }
);


// ============================================================
// BACK TO ADMIN
// ============================================================

backBtn.addEventListener(
  "click",
  () => {

    window.location.href =
      "./admin.html";

  }
);


// ============================================================
// PRINT
// ============================================================

printBtn.addEventListener(
  "click",
  () => {

    window.print();

  }
);


// ============================================================
// HTML ESCAPE
// ============================================================

function escapeHtml(value) {

  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


// ============================================================
// INITIAL PERSISTENCE CHECK
// ============================================================

try {

  await authPersistence;

} catch (error) {

  console.error(
    "Auth persistence error:",
    error
  );
}