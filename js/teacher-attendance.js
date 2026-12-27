/*
==========================================================
HIMALAYAN PUBLIC SCHOOL — TEACHER PORTAL
==========================================================

Features:
- Teacher login (Firestore teachers OR fixed fallback)
- My Attendance (GPS + camera + Firestore)
- Student Attendance (class + section + save)
- Homework upload (with optional photo)
- Class Dues (computed from students + feePayments)
==========================================================
*/

import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js";

import {
    getAuth,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    query,
    where,
    getDocs,
    deleteDoc,
    doc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


/* ========================================================
   FIREBASE CONFIG
======================================================== */

const firebaseConfig = {
    apiKey: "AIzaSyDjpJ1OI7lm2xjKKDNJCGVXw20r1hRb-zM",
    authDomain: "queen-stale.firebaseapp.com",
    databaseURL: "https://queen-stale-default-rtdb.firebaseio.com",
    projectId: "queen-stale",
    storageBucket: "queen-stale.firebasestorage.app",
    messagingSenderId: "944912801136",
    appId: "1:944912801136:web:f762992516682b7a4583b5"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);


/* ========================================================
   CONFIG
======================================================== */

const SESSION = "2026-27";

const FIXED_TEACHER_ID = "teacher01";
const FIXED_TEACHER_PASSWORD = "Teacher@123";
const FIXED_TEACHER_NAME = "Teacher 01";

const SCHOOL_LATITUDE = 26.360138;
const SCHOOL_LONGITUDE = 85.028694;
const SCHOOL_RADIUS_METERS = 100;


/* ========================================================
   STATE
======================================================= */

let currentTeacher = null;

let currentLatitude = null;
let currentLongitude = null;
let currentDistance = null;
let gpsVerified = false;

let cameraStream = null;
let capturedPhoto = null;

let allStudents = [];
let classStudents = [];
let studentAttendanceMap = new Map();
let currentAttendanceDocId = null;
let existingAttendanceDoc = null;

let hwPhotoBase64 = "";

let allPayments = [];


/* ========================================================
   DOM READY
======================================================= */

document.addEventListener("DOMContentLoaded", async () => {

    initDateTime();
    initLoginForm();
    initTabs();
    initTabEvents();

    /*
       Check for existing session
    */
    if (sessionStorage.getItem("teacherLoggedIn") === "true") {

        const id = sessionStorage.getItem("teacherId");

        if (id) {

            currentTeacher = {
                id,
                teacherName: sessionStorage.getItem("teacherName") || "Teacher",
                loginId: sessionStorage.getItem("teacherLoginId") || id,
                className: sessionStorage.getItem("teacherClass") || "",
                section: sessionStorage.getItem("teacherSection") || "",
                email: sessionStorage.getItem("teacherEmail") || ""
            };

            showMainSection();

            await ensureFirebaseAuth();

            await loadStudentsOnce();

            await refreshMyTodayStatus();

            await loadMyAttendanceHistory();
        }
    }
});


/* ========================================================
   DATE / TIME
======================================================= */

function initDateTime() {

    updateDateTime();

    setInterval(updateDateTime, 1000);

}


function updateDateTime() {

    const now = new Date();

    const dateElement = document.getElementById("currentDate");
    const timeElement = document.getElementById("currentTime");

    if (dateElement) {
        dateElement.textContent = now.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
        });
    }

    if (timeElement) {
        timeElement.textContent = now.toLocaleTimeString("en-IN");
    }
}


function getTodayString() {

    const now = new Date();

    return (
        now.getFullYear() + "-" +
        String(now.getMonth() + 1).padStart(2, "0") + "-" +
        String(now.getDate()).padStart(2, "0")
    );
}


/* ========================================================
   FIREBASE AUTH (anonymous, for Firestore access)
======================================================= */

async function ensureFirebaseAuth() {

    if (auth.currentUser) {
        return auth.currentUser;
    }

    const result = await signInAnonymously(auth);
    return result.user;
}


/* ========================================================
   LOGIN
======================================================= */

function initLoginForm() {

    const form = document.getElementById("loginForm");

    if (!form) return;

    form.addEventListener("submit", async (e) => {

        e.preventDefault();

        const loginId = document.getElementById("loginId").value.trim();
        const password = document.getElementById("loginPassword").value;

        if (!loginId || !password) {
            showMessage("loginMessage", "Please enter ID and Password.", "error");
            return;
        }

        const btn = document.getElementById("loginBtn");
        btn.disabled = true;
        btn.textContent = "⏳ Logging in...";

        try {

            await ensureFirebaseAuth();

            const teacher = await attemptLogin(loginId, password);

            if (!teacher) {
                showMessage(
                    "loginMessage",
                    "Invalid Teacher ID or Password.",
                    "error"
                );
                btn.disabled = false;
                btn.textContent = "🔐 Login";
                return;
            }

            currentTeacher = teacher;

            sessionStorage.setItem("teacherLoggedIn", "true");
            sessionStorage.setItem("teacherId", teacher.id);
            sessionStorage.setItem("teacherName", teacher.teacherName || teacher.loginId);
            sessionStorage.setItem("teacherLoginId", teacher.loginId || loginId);
            sessionStorage.setItem("teacherClass", teacher.className || "");
            sessionStorage.setItem("teacherSection", teacher.section || "");
            sessionStorage.setItem("teacherEmail", teacher.email || "");

            showMainSection();

            await loadStudentsOnce();

            await refreshMyTodayStatus();

            showMessage("loginMessage", "✅ Login successful.", "success");

        } catch (error) {

            console.error("Login error:", error);
            showMessage(
                "loginMessage",
                "Login failed: " + error.message,
                "error"
            );

            btn.disabled = false;
            btn.textContent = "🔐 Login";
        }
    });
}


/*
   Login flow:
   1) Search Firestore teachers collection by loginId/username/email/teacherId
      AND match password field.
   2) Fallback: fixed teacher01 / Teacher@123
*/
async function attemptLogin(loginId, password) {

    const lowerId = loginId.toLowerCase();

    try {

        const snapshot = await getDocs(collection(db, "teachers"));

        for (const docSnap of snapshot.docs) {

            const t = docSnap.data();

            const candidates = [
                t.loginId,
                t.username,
                t.email,
                t.emailAddress,
                t.teacherId
            ]
                .filter(Boolean)
                .map(v => String(v).toLowerCase());

            if (!candidates.includes(lowerId)) continue;

            const storedPass = t.password || "";

            if (storedPass && storedPass === password) {

                return {
                    id: docSnap.id,
                    teacherName: t.teacherName || t.name || t.fullName || loginId,
                    loginId: loginId,
                    className: t.className || t.class || t.assignedClass || "",
                    section: t.section || "",
                    email: t.email || ""
                };
            }
        }

    } catch (error) {

        console.warn("Teacher lookup failed:", error);
    }


    /* Fallback fixed */

    if (
        lowerId === FIXED_TEACHER_ID.toLowerCase() &&
        password === FIXED_TEACHER_PASSWORD
    ) {

        return {
            id: FIXED_TEACHER_ID,
            teacherName: FIXED_TEACHER_NAME,
            loginId: FIXED_TEACHER_ID,
            className: "",
            section: "",
            email: ""
        };
    }

    return null;
}


function showMainSection() {

    document.getElementById("loginSection").style.display = "none";
    document.getElementById("mainSection").style.display = "block";

    const name = currentTeacher.teacherName || currentTeacher.loginId;

    document.getElementById("teacherDisplayName").textContent =
        "Welcome, " + name;

    const badge = document.getElementById("teacherClassBadge");

    if (currentTeacher.className) {

        badge.textContent =
            "Class " + currentTeacher.className +
            (currentTeacher.section ? " — " + currentTeacher.section : "");
        badge.style.display = "inline-block";

        /* Auto-select teacher's class in tabs */

        const classSelectors = [
            "studentAttClass",
            "hwClass",
            "duesClass"
        ];

        classSelectors.forEach(id => {

            const el = document.getElementById(id);

            if (el) {
                /* Set after dropdowns are populated */
                setTimeout(() => {
                    if (
                        [...el.options].some(
                            o => o.value === currentTeacher.className
                        )
                    ) {
                        el.value = currentTeacher.className;
                    }
                }, 400);
            }
        });

        const sectionSelectors = [
            "studentAttSection",
            "hwSection",
            "duesSection"
        ];

        if (currentTeacher.section) {

            sectionSelectors.forEach(id => {

                const el = document.getElementById(id);

                if (el && currentTeacher.section) {
                    el.value = currentTeacher.section;
                }
            });
        }
    }
}


/* ========================================================
   LOGOUT
======================================================= */

document.getElementById("logoutBtn").addEventListener("click", () => {

    stopCamera();

    sessionStorage.removeItem("teacherLoggedIn");
    sessionStorage.removeItem("teacherId");
    sessionStorage.removeItem("teacherName");
    sessionStorage.removeItem("teacherLoginId");
    sessionStorage.removeItem("teacherClass");
    sessionStorage.removeItem("teacherSection");
    sessionStorage.removeItem("teacherEmail");

    location.reload();
});


/* ========================================================
   TABS
======================================================= */

function initTabs() {

    document.querySelectorAll(".tab").forEach(btn => {

        btn.addEventListener("click", () => {

            document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
            document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));

            btn.classList.add("active");

            const panel = document.getElementById(btn.dataset.tab);

            if (panel) panel.classList.add("active");

            /* Lazy load */

            if (btn.dataset.tab === "homeworkTab") {
                loadHomeworkList();
            }
        });
    });
}


/* ========================================================
   TAB EVENTS
======================================================= */

function initTabEvents() {

    /* Student attendance date default = today */
    const dateEl = document.getElementById("studentAttDate");

    if (dateEl) {
        dateEl.value = getTodayString();
    }

    /* Student attendance */
    document.getElementById("studentAttLoadBtn").addEventListener("click", loadClassForAttendance);
    document.getElementById("studentAttSaveBtn").addEventListener("click", saveStudentAttendance);

    /* Homework */
    document.getElementById("hwPhoto").addEventListener("change", handleHomeworkPhoto);
    document.getElementById("hwSaveBtn").addEventListener("click", saveHomework);

    /* Dues */
    document.getElementById("duesLoadBtn").addEventListener("click", loadClassDues);
}


/* ========================================================
   SHARED: LOAD STUDENTS ONCE
======================================================= */

async function loadStudentsOnce() {

    try {

        await ensureFirebaseAuth();

        if (allStudents.length > 0) return;

        const snapshot = await getDocs(collection(db, "students"));

        allStudents = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

        populateClassDropdowns();
    } catch (error) {

        console.error("Students load error:", error);
        showMessage(
            "studentAttMessage",
            "Students load failed: " + error.message,
            "error"
        );
    }
}


function populateClassDropdowns() {

    const classes = [
        ...new Set(
            allStudents
                .map(s => getField(s, ["className", "class", "standard"]))
                .filter(Boolean)
        )
    ].sort(compareClasses);

    ["studentAttClass", "hwClass", "duesClass"].forEach(id => {

        const select = document.getElementById(id);
        if (!select) return;

        const previous = select.value;

        select.innerHTML = `<option value="">Select Class</option>`;

        classes.forEach(cls => {

            const opt = document.createElement("option");
            opt.value = cls;
            opt.textContent = cls;
            select.appendChild(opt);
        });

        if (previous && [...select.options].some(o => o.value === previous)) {
            select.value = previous;
        }
    });

    /* Auto-select teacher's class */
    if (currentTeacher && currentTeacher.className) {

        ["studentAttClass", "hwClass", "duesClass"].forEach(id => {

            const el = document.getElementById(id);

            if (el && [...el.options].some(o => o.value === currentTeacher.className)) {
                el.value = currentTeacher.className;
            }
        });
    }
}


/* ========================================================
   MY ATTENDANCE — GPS
======================================================= */

window.checkGPS = function () {

    const status = document.getElementById("gpsStatus");

    if (!navigator.geolocation) {
        status.textContent = "GPS not supported by this browser.";
        status.className = "gps-status status-bad";
        gpsVerified = false;
        return;
    }

    status.textContent = "Checking location...";
    status.className = "gps-status";

    navigator.geolocation.getCurrentPosition(
        position => {

            currentLatitude = position.coords.latitude;
            currentLongitude = position.coords.longitude;

            currentDistance = calculateDistance(
                currentLatitude,
                currentLongitude,
                SCHOOL_LATITUDE,
                SCHOOL_LONGITUDE
            );

            document.getElementById("userLatitude").textContent =
                currentLatitude.toFixed(6);

            document.getElementById("userLongitude").textContent =
                currentLongitude.toFixed(6);

            document.getElementById("distanceFromSchool").textContent =
                Math.round(currentDistance) + " meters";

            if (currentDistance <= SCHOOL_RADIUS_METERS) {
                gpsVerified = true;
                status.textContent = "✓ Location verified — inside school radius";
                status.className = "gps-status status-ok";
            } else {
                gpsVerified = false;
                status.textContent = "✗ Outside school radius";
                status.className = "gps-status status-bad";
            }
        },
        error => {

            gpsVerified = false;

            let text = "Unable to get location.";
            if (error.code === 1) text = "Location permission denied.";
            if (error.code === 2) text = "Location unavailable.";
            if (error.code === 3) text = "Location request timed out.";

            status.textContent = text;
            status.className = "gps-status status-bad";
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
};


function calculateDistance(lat1, lon1, lat2, lon2) {

    const R = 6371000;

    const toRad = v => (v * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}


/* ========================================================
   MY ATTENDANCE — CAMERA
======================================================= */

window.startCamera = async function () {

    const video = document.getElementById("camera");
    const status = document.getElementById("cameraStatus");

    try {

        if (cameraStream) stopCamera();

        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user",
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: false
        });

        video.srcObject = cameraStream;

        status.textContent = "Camera is active. Capture your photo.";
        status.style.color = "#15803d";

    } catch (error) {

        console.error("Camera error:", error);
        status.textContent = "Camera permission denied or camera unavailable.";
        status.style.color = "#dc2626";
    }
};


window.capturePhoto = function () {

    const video = document.getElementById("camera");
    const canvas = document.getElementById("photoCanvas");
    const image = document.getElementById("capturedImage");

    if (!cameraStream || !video.videoWidth) {
        alert("Please start the camera first.");
        return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    capturedPhoto = canvas.toDataURL("image/jpeg", 0.7);

    image.src = capturedPhoto;
    image.style.display = "block";

    const statusEl = document.getElementById("cameraStatus");
    statusEl.textContent = "✓ Photo captured successfully.";
    statusEl.style.color = "#15803d";
};


window.retakePhoto = function () {

    capturedPhoto = null;

    const image = document.getElementById("capturedImage");
    image.src = "";
    image.style.display = "none";

    startCamera();
};


function stopCamera() {

    if (cameraStream) {
        cameraStream.getTracks().forEach(t => t.stop());
        cameraStream = null;
    }
}


/* ========================================================
   MY ATTENDANCE — MARK
======================================================= */

window.markAttendance = async function () {

    const button = document.getElementById("markAttendanceBtn");

    if (!currentTeacher) {
        showMessage("attendanceMessage", "Please login first.", "error");
        return;
    }

    if (!gpsVerified) {
        showMessage(
            "attendanceMessage",
            "Please verify your GPS location first. You must be within the school radius.",
            "error"
        );
        return;
    }

    if (!capturedPhoto) {
        showMessage(
            "attendanceMessage",
            "Please capture your live photo first.",
            "error"
        );
        return;
    }

    const today = getTodayString();

    button.disabled = true;
    button.textContent = "⏳ Saving...";

    try {

        await ensureFirebaseAuth();

        const attendanceRef = collection(db, "teacher_attendance");

        /* Duplicate check */

        const existingQuery = query(
            attendanceRef,
            where("teacherId", "==", currentTeacher.id),
            where("date", "==", today)
        );

        const existingSnap = await getDocs(existingQuery);

        if (!existingSnap.empty) {

            showMessage(
                "attendanceMessage",
                "Today's attendance is already marked.",
                "error"
            );

            button.disabled = false;
            button.textContent = "✅ Mark My Attendance";

            await refreshMyTodayStatus();
            return;
        }

        const now = new Date();

        await addDoc(attendanceRef, {

            teacherId: currentTeacher.id,
            teacherName: currentTeacher.teacherName || currentTeacher.loginId,
            date: today,
            time: now.toLocaleTimeString("en-IN"),
            timestamp: serverTimestamp(),

            latitude: currentLatitude,
            longitude: currentLongitude,
            distanceMeters: Math.round(currentDistance),
            gpsVerified: true,
            cameraVerified: true,
            cameraPhoto: capturedPhoto,

            status: "Present",
            source: "Teacher Portal"
        });

        showMessage("attendanceMessage", "✅ Attendance marked successfully.", "success");

        const statusEl = document.getElementById("todayStatus");
        statusEl.textContent = "Present";
        statusEl.style.color = "#15803d";

        button.textContent = "✅ Attendance Marked";

        stopCamera();

    } catch (error) {

        console.error("Attendance save error:", error);

        showMessage(
            "attendanceMessage",
            "Attendance could not be saved: " + error.message,
            "error"
        );

        button.disabled = false;
        button.textContent = "✅ Mark My Attendance";
    }
};


async function refreshMyTodayStatus() {

    if (!currentTeacher) return;

    try {

        await ensureFirebaseAuth();

        const today = getTodayString();

        const q = query(
            collection(db, "teacher_attendance"),
            where("teacherId", "==", currentTeacher.id),
            where("date", "==", today)
        );

        const snapshot = await getDocs(q);

        const statusEl = document.getElementById("todayStatus");
        const button = document.getElementById("markAttendanceBtn");

        if (!snapshot.empty) {

            statusEl.textContent = "Present";
            statusEl.style.color = "#15803d";

            button.disabled = true;
            button.textContent = "✅ Already Marked Today";

        } else {

            statusEl.textContent = "Not Marked";
            statusEl.style.color = "#dc2626";

            button.disabled = false;
            button.textContent = "✅ Mark My Attendance";
        }

    } catch (error) {
        console.error("Today status error:", error);
    }
}


async function loadMyAttendanceHistory() {

    if (!currentTeacher) return;

    try {

        await ensureFirebaseAuth();

        /* History table not shown in this portal — just log */
        const q = query(
            collection(db, "teacher_attendance"),
            where("teacherId", "==", currentTeacher.id)
        );

        const snapshot = await getDocs(q);

        console.log("My attendance records:", snapshot.size);

    } catch (error) {
        console.error("History load error:", error);
    }
}


/* ========================================================
   STUDENT ATTENDANCE — LOAD
======================================================= */

async function loadClassForAttendance() {

    const date = document.getElementById("studentAttDate").value;
    const cls = document.getElementById("studentAttClass").value;
    const section = document.getElementById("studentAttSection").value;

    if (!date) {
        showMessage("studentAttMessage", "Date select करें।", "error");
        return;
    }

    if (!cls) {
        showMessage("studentAttMessage", "Class select करें।", "error");
        return;
    }

    await loadStudentsOnce();

    /* Filter */

    classStudents = allStudents
        .filter(s => {

            const sc = String(getField(s, ["className", "class", "standard"]) || "").trim();
            const sec = String(getField(s, ["section", "sectionName"]) || "").trim();

            if (sc !== cls) return false;

            /* If section filter set, match only (or include sectionless students) */

            if (section) {

                if (sec && sec !== section) return false;

                if (!sec) {
                    /* Students without section field — skip when section selected */
                    return false;
                }
            }

            return true;
        })
        .sort((a, b) => compareStudents(a, b));

    if (!classStudents.length) {
        showMessage(
            "studentAttMessage",
            "इस class/section में कोई student नहीं मिला।",
            "error"
        );
        document.getElementById("studentAttCard").style.display = "none";
        return;
    }

    /* Init attendance map (default present) */

    studentAttendanceMap = new Map();

    classStudents.forEach(s => studentAttendanceMap.set(s.id, "present"));

    /* Load existing attendance */

    await ensureFirebaseAuth();

    const safeClass = String(cls).replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeSection = section
        ? String(section).replace(/[^a-zA-Z0-9_-]/g, "_")
        : "ALL";

    const candidateIds = [
        `${SESSION}_${safeClass}_${safeSection}_${date}`,
        `${SESSION}_${safeClass}_${date}`
    ];

    existingAttendanceDoc = null;

    for (const docId of candidateIds) {

        try {

            const snap = await getDocs(
                query(
                    collection(db, "attendance"),
                    where("className", "==", cls),
                    where("date", "==", date)
                )
            );

            for (const docSnap of snap.docs) {

                const data = docSnap.data();

                const dataSection = String(data.section || "").trim();

                if (section && dataSection && dataSection !== section) continue;

                existingAttendanceDoc = { id: docSnap.id, ...data };

                if (Array.isArray(data.records)) {

                    data.records.forEach(r => {

                        if (r.studentId && studentAttendanceMap.has(r.studentId)) {
                            studentAttendanceMap.set(
                                r.studentId,
                                normalizeStatus(r.status)
                            );
                        }
                    });
                }

                break;
            }

            if (existingAttendanceDoc) break;

        } catch (err) {
            console.warn("Existing attendance lookup failed:", err);
        }
    }

    /* Show card */

    document.getElementById("studentAttCard").style.display = "block";

    document.getElementById("studentAttTitle").textContent =
        `Class ${cls}${section ? " — Section " + section : ""} • ${date}`;

    document.getElementById("studentAttSaved").textContent =
        existingAttendanceDoc
            ? "✅ Previously saved — will update"
            : "🆕 New attendance";

    renderStudentAttendanceTable();
    updateStudentAttendanceSummary();

    showMessage(
        "studentAttMessage",
        `Students loaded: ${classStudents.length}`,
        "success"
    );
}


/* ========================================================
   STUDENT ATTENDANCE — RENDER
======================================================= */

function renderStudentAttendanceTable() {

    const body = document.getElementById("studentAttBody");

    if (!classStudents.length) {
        body.innerHTML = `<tr><td colspan="6" class="empty">No students.</td></tr>`;
        return;
    }

    body.innerHTML = classStudents.map((s, idx) => {

        const status = studentAttendanceMap.get(s.id) || "present";

        const name = getField(s, ["studentName", "name", "fullName"]) || "-";
        const admission = getField(s, ["admissionNo", "admissionNumber", "admission"]) || "-";
        const roll = getField(s, ["rollNo", "roll", "rollNumber"]) || "-";
        const cls = getField(s, ["className", "class", "standard"]) || "-";

        return `
            <tr>
                <td>${idx + 1}</td>
                <td>
                    <div class="student-name">${escapeHTML(name)}</div>
                </td>
                <td>${escapeHTML(admission)}</td>
                <td>${escapeHTML(roll)}</td>
                <td>${escapeHTML(cls)}</td>
                <td>
                    <div class="status-buttons">
                        <button type="button"
                                class="status-btn ${status === "present" ? "active-present" : ""}"
                                data-student="${escapeHTML(s.id)}"
                                data-status="present">
                            ✅ Present
                        </button>
                        <button type="button"
                                class="status-btn ${status === "absent" ? "active-absent" : ""}"
                                data-student="${escapeHTML(s.id)}"
                                data-status="absent">
                            ❌ Absent
                        </button>
                        <button type="button"
                                class="status-btn ${status === "leave" ? "active-leave" : ""}"
                                data-student="${escapeHTML(s.id)}"
                                data-status="leave">
                            🟡 Leave
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");

    /* Event delegation */

    body.querySelectorAll(".status-btn").forEach(btn => {

        btn.addEventListener("click", () => {

            const sid = btn.dataset.student;
            const status = btn.dataset.status;

            if (studentAttendanceMap.has(sid)) {
                studentAttendanceMap.set(sid, status);
                renderStudentAttendanceTable();
                updateStudentAttendanceSummary();
            }
        });
    });
}


window.markAllStudents = function (status) {

    classStudents.forEach(s => studentAttendanceMap.set(s.id, status));

    renderStudentAttendanceTable();
    updateStudentAttendanceSummary();
};


function updateStudentAttendanceSummary() {

    let p = 0, a = 0, l = 0;

    classStudents.forEach(s => {

        const st = studentAttendanceMap.get(s.id) || "present";
        if (st === "present") p++;
        else if (st === "absent") a++;
        else if (st === "leave") l++;
    });

    document.getElementById("studentAttCount").textContent = classStudents.length;
    document.getElementById("studentAttPresent").textContent = p;
    document.getElementById("studentAttAbsent").textContent = a;
    document.getElementById("studentAttLeave").textContent = l;
}


/* ========================================================
   STUDENT ATTENDANCE — SAVE
======================================================= */

async function saveStudentAttendance() {

    if (!classStudents.length) {
        showMessage("studentAttMessage", "पहले class load करें।", "error");
        return;
    }

    if (!currentTeacher) {
        showMessage("studentAttMessage", "Please login first.", "error");
        return;
    }

    const date = document.getElementById("studentAttDate").value;
    const cls = document.getElementById("studentAttClass").value;
    const section = document.getElementById("studentAttSection").value;

    const btn = document.getElementById("studentAttSaveBtn");

    btn.disabled = true;
    btn.textContent = "⏳ Saving...";

    try {

        await ensureFirebaseAuth();

        const records = classStudents.map(s => ({
            studentId: s.id,
            studentName: getField(s, ["studentName", "name", "fullName"]) || "-",
            admissionNo: getField(s, ["admissionNo", "admissionNumber", "admission"]) || "-",
            rollNo: getField(s, ["rollNo", "roll", "rollNumber"]) || "-",
            className: getField(s, ["className", "class", "standard"]) || cls,
            section: getField(s, ["section", "sectionName"]) || section || "",
            status: studentAttendanceMap.get(s.id) || "present"
        }));

        const present = records.filter(r => r.status === "present").length;
        const absent = records.filter(r => r.status === "absent").length;
        const leave = records.filter(r => r.status === "leave").length;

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
            teacherId: currentTeacher.id,
            teacherName: currentTeacher.teacherName || currentTeacher.loginId,
            teacherEmail: currentTeacher.email || "",
            source: "teacher",
            updatedAt: serverTimestamp()
        };

        if (!existingAttendanceDoc) {
            payload.createdAt = serverTimestamp();
        }

        await setDoc(doc(db, "attendance", docId), payload, { merge: true });

        showMessage(
            "studentAttMessage",
            `✅ Attendance saved — Present: ${present}, Absent: ${absent}, Leave: ${leave}`,
            "success"
        );

        existingAttendanceDoc = { id: docId, ...payload };

        document.getElementById("studentAttSaved").textContent =
            "✅ Saved just now";

    } catch (error) {

        console.error("Save attendance error:", error);
        showMessage(
            "studentAttMessage",
            "Save failed: " + error.message,
            "error"
        );

    } finally {

        btn.disabled = false;
        btn.textContent = "💾 Save Attendance";
    }
}


/* ========================================================
   HOMEWORK — PHOTO
======================================================= */

async function handleHomeworkPhoto(event) {

    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
        showMessage("hwMessage", "Please select an image.", "error");
        event.target.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showMessage("hwMessage", "Image too large. Max 5MB.", "error");
        event.target.value = "";
        return;
    }

    try {

        hwPhotoBase64 = await compressImage(file, 500, 0.7);

        const preview = document.getElementById("hwPhotoPreview");

        preview.innerHTML = `
            <img src="${hwPhotoBase64}"
                 style="max-width:180px;border-radius:8px;border:1px solid #cbd5e1;"
                 alt="Homework photo">
        `;

    } catch (error) {
        console.error("Photo error:", error);
        showMessage("hwMessage", "Photo processing failed.", "error");
        event.target.value = "";
    }
}


/* ========================================================
   HOMEWORK — SAVE
======================================================= */

async function saveHomework() {

    if (!currentTeacher) {
        showMessage("hwMessage", "Please login first.", "error");
        return;
    }

    const cls = document.getElementById("hwClass").value;
    const section = document.getElementById("hwSection").value;
    const subject = document.getElementById("hwSubject").value.trim();
    const title = document.getElementById("hwTitle").value.trim();
    const description = document.getElementById("hwDescription").value.trim();

    if (!cls || !subject || !title) {
        showMessage("hwMessage", "Class, Subject और Title भरें।", "error");
        return;
    }

    const btn = document.getElementById("hwSaveBtn");

    btn.disabled = true;
    btn.textContent = "⏳ Saving...";

    try {

        await ensureFirebaseAuth();

        const payload = {
            className: cls,
            section: section || "",
            subject,
            title,
            description,
            photo: hwPhotoBase64 || "",
            teacherId: currentTeacher.id,
            teacherName: currentTeacher.teacherName || currentTeacher.loginId,
            teacherEmail: currentTeacher.email || "",
            session: SESSION,
            createdAt: serverTimestamp()
        };

        await addDoc(collection(db, "homework"), payload);

        showMessage("hwMessage", "✅ Homework saved successfully.", "success");

        /* Reset form */

        document.getElementById("hwSubject").value = "";
        document.getElementById("hwTitle").value = "";
        document.getElementById("hwDescription").value = "";
        document.getElementById("hwPhoto").value = "";
        hwPhotoBase64 = "";
        document.getElementById("hwPhotoPreview").textContent = "No photo";

        await loadHomeworkList();

    } catch (error) {

        console.error("Homework save error:", error);
        showMessage("hwMessage", "Save failed: " + error.message, "error");

    } finally {

        btn.disabled = false;
        btn.textContent = "💾 Save Homework";
    }
}


/* ========================================================
   HOMEWORK — LIST
======================================================= */

window.loadHomeworkList = async function () {

    const container = document.getElementById("hwList");

    if (!container) return;

    container.innerHTML = `<div class="empty">Loading homework...</div>`;

    try {

        await ensureFirebaseAuth();

        const snapshot = await getDocs(collection(db, "homework"));

        const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

        /* Only show teacher's own homework */

        const mine = list
            .filter(h => currentTeacher && h.teacherId === currentTeacher.id)
            .sort((a, b) => getRecordTime(b) - getRecordTime(a));

        if (!mine.length) {
            container.innerHTML = `<div class="empty">अभी कोई homework upload नहीं किया गया।</div>`;
            return;
        }

        container.innerHTML = mine.map(h => {

            const photoHtml = h.photo
                ? `<img src="${h.photo}" class="hw-photo" alt="Homework photo">`
                : "";

            return `
                <div class="hw-item">

                    <div class="hw-head">
                        <div>
                            <div class="hw-title">${escapeHTML(h.title || "-")}</div>
                            <div class="hw-meta">
                                Class ${escapeHTML(h.className || "-")}
                                ${h.section ? " — " + escapeHTML(h.section) : ""}
                                &nbsp;•&nbsp;
                                ${escapeHTML(h.subject || "-")}
                                &nbsp;•&nbsp;
                                ${formatDate(h.createdAt)}
                            </div>
                        </div>

                        <button type="button"
                                class="hw-delete"
                                onclick="deleteHomework('${escapeHTML(h.id)}')">
                            🗑️ Delete
                        </button>
                    </div>

                    ${h.description ? `<div class="hw-desc">${escapeHTML(h.description)}</div>` : ""}

                    ${photoHtml}

                </div>
            `;
        }).join("");

    } catch (error) {

        console.error("Homework list error:", error);
        container.innerHTML = `<div class="empty" style="color:#dc2626;">Homework load failed.</div>`;
    }
};


window.deleteHomework = async function (id) {

    if (!confirm("Delete this homework?")) return;

    try {

        await deleteDoc(doc(db, "homework", id));
        showMessage("hwMessage", "Homework deleted.", "success");
        await loadHomeworkList();

    } catch (error) {
        console.error("Delete error:", error);
        showMessage("hwMessage", "Delete failed: " + error.message, "error");
    }
};


/* ========================================================
   CLASS DUES
======================================================= */

async function loadClassDues() {

    const cls = document.getElementById("duesClass").value;
    const section = document.getElementById("duesSection").value;

    if (!cls) {
        showMessage("duesMessage", "Class select करें।", "error");
        return;
    }

    showMessage("duesMessage", "Loading dues...", "info");

    try {

        await ensureFirebaseAuth();

        await loadStudentsOnce();

        /* Load payments once */

        const paySnap = await getDocs(collection(db, "feePayments"));

        allPayments = paySnap.docs.map(d => ({ id: d.id, ...d.data() }));

        /* Filter students */

        const filtered = allStudents
            .filter(s => {

                const sc = String(getField(s, ["className", "class", "standard"]) || "").trim();
                if (sc !== cls) return false;

                if (section) {

                    const sec = String(getField(s, ["section", "sectionName"]) || "").trim();
                    if (sec && sec !== section) return false;
                    if (!sec) return false;
                }

                return true;
            })
            .sort((a, b) => compareStudents(a, b));

        if (!filtered.length) {
            showMessage("duesMessage", "इस class/section में कोई student नहीं मिला।", "error");
            document.getElementById("duesSummaryWrap").style.display = "none";
            return;
        }

        /* Build payment map */

        const paymentMap = new Map();

        allPayments.forEach(p => {

            const sid = getField(p, ["studentId", "student_id", "studentDocId"]);
            const amt = Number(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]) || 0);

            if (sid) {
                paymentMap.set(sid, (paymentMap.get(sid) || 0) + amt);
            }
        });

        /* Compute dues */

        let totalCollected = 0;
        let totalDue = 0;
        let studentsWithDue = 0;

        const rows = filtered.map((s, idx) => {

            const total = computeTotalFee(s);
            const paidField = Number(s.paidFee || 0);
            const paidPayments = paymentMap.get(s.id) || 0;
            const paid = Math.max(paidField, paidPayments);
            const due = Math.max(0, total - paid);

            totalCollected += paid;
            totalDue += due;
            if (due > 0) studentsWithDue++;

            const name = getField(s, ["studentName", "name", "fullName"]) || "-";
            const admission = getField(s, ["admissionNo", "admissionNumber", "admission"]) || "-";
            const sc = getField(s, ["className", "class", "standard"]) || "-";

            return `
                <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${escapeHTML(name)}</strong></td>
                    <td>${escapeHTML(admission)}</td>
                    <td>${escapeHTML(sc)}</td>
                    <td>₹${formatMoney(total)}</td>
                    <td class="paid-text">₹${formatMoney(paid)}</td>
                    <td class="due-text">₹${formatMoney(due)}</td>
                </tr>
            `;
        }).join("");

        document.getElementById("duesSummaryWrap").style.display = "block";
        document.getElementById("duesBody").innerHTML = rows;

        document.getElementById("duesTotalStudents").textContent = filtered.length;
        document.getElementById("duesTotalPaid").textContent = "₹" + formatMoney(totalCollected);
        document.getElementById("duesTotalDue").textContent = "₹" + formatMoney(totalDue);
        document.getElementById("duesStudentCount").textContent = studentsWithDue;

        showMessage("duesMessage", `Dues loaded: ${filtered.length} students`, "success");

    } catch (error) {

        console.error("Dues load error:", error);
        showMessage("duesMessage", "Dues load failed: " + error.message, "error");
    }
}


function computeTotalFee(student) {

    if (!student) return 0;

    if (student.totalFee !== undefined && student.totalFee !== null && student.totalFee !== "") {
        const t = Number(student.totalFee) || 0;
        if (t > 0) return t;
    }

    return (
        Number(student.admissionFee || 0) +
        Number(student.annualFee || 0) +
        Number(student.tuitionFee || 0) +
        Number(student.transportFee || 0) +
        Number(student.otherFee || 0)
    );
}


/* ========================================================
   HELPERS
======================================================= */

function getField(data, fields) {

    if (!data) return "";

    for (const f of fields) {
        if (data[f] !== undefined && data[f] !== null && data[f] !== "") {
            return data[f];
        }
    }

    return "";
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


function getRecordTime(record) {

    if (!record) return 0;

    const ts = record.createdAt || record.timestamp || record.date;

    if (!ts) return 0;

    if (typeof ts === "object" && ts.toDate) return ts.toDate().getTime();
    if (ts instanceof Date) return ts.getTime();

    const d = new Date(ts);
    return isNaN(d.getTime()) ? 0 : d.getTime();
}


function formatDate(value) {

    if (!value) return "-";

    try {

        if (typeof value === "object" && value.toDate) {
            return value.toDate().toLocaleDateString("en-IN");
        }

        if (value instanceof Date) {
            return value.toLocaleDateString("en-IN");
        }

        const d = new Date(value);
        if (isNaN(d.getTime())) return String(value);

        return d.toLocaleDateString("en-IN");

    } catch {
        return String(value);
    }
}


function formatMoney(v) {
    return Number(v || 0).toLocaleString("en-IN");
}


function escapeHTML(value) {

    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function compressImage(file, maxSize = 500, quality = 0.7) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = e => {

            const img = new Image();

            img.onload = () => {

                let w = img.width;
                let h = img.height;

                if (w > maxSize || h > maxSize) {

                    if (w > h) {
                        h = Math.round((h * maxSize) / w);
                        w = maxSize;
                    } else {
                        w = Math.round((w * maxSize) / h);
                        h = maxSize;
                    }
                }

                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;

                canvas.getContext("2d").drawImage(img, 0, 0, w, h);

                resolve(canvas.toDataURL("image/jpeg", quality));
            };

            img.onerror = () => reject(new Error("Image load failed"));
            img.src = e.target.result;
        };

        reader.onerror = () => reject(new Error("File read failed"));
        reader.readAsDataURL(file);
    });
}


function showMessage(id, text, type = "info") {

    const el = document.getElementById(id);

    if (!el) {
        console.log(type.toUpperCase() + ":", text);
        return;
    }

    el.textContent = text;
    el.className = "message show " + type;

    clearTimeout(el.__timer);

    el.__timer = setTimeout(() => {
        el.className = "message " + type;
    }, 5000);
}