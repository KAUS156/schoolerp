/*
==========================================================
HIMALAYAN PUBLIC SCHOOL
TEACHER ATTENDANCE
==========================================================

Features:
- Fixed Teacher ID / Password
- GPS verification
- School radius check
- Live camera
- Camera capture
- Firebase Firestore
- One attendance per teacher per day
- Attendance history
==========================================================
*/


/* ========================================================
FIREBASE IMPORT
======================================================== */

import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";

import {
    getAuth,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    query,
    where,
    getDocs,
    orderBy,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";


/* ========================================================
FIREBASE CONFIG
========================================================

IMPORTANT:
नीचे वही Firebase config रखें जो आपके HPS project में
firebase.js में already इस्तेमाल हो रहा है.
*/

const firebaseConfig = {
  apiKey: "AIzaSyDjpJ1OI7lm2xjKKDNJCGVXw20r1hRb-zM",
  authDomain: "queen-stale.firebaseapp.com",
  databaseURL: "https://queen-stale-default-rtdb.firebaseio.com",
  projectId: "queen-stale",
  storageBucket: "queen-stale.firebasestorage.app",
  messagingSenderId: "944912801136",
  appId: "1:944912801136:web:f762992516682b7a4583b5"
};

/* ========================================================
FIREBASE INITIALIZE
======================================================== */

const app = initializeApp(firebaseConfig);

const auth = getAuth(app);

const db = getFirestore(app);


/* ========================================================
FIXED TEACHER LOGIN
======================================================== */

const TEACHER_ID = "teacher01";

const TEACHER_PASSWORD = "Teacher@123";


/* ========================================================
SCHOOL GPS SETTINGS
========================================================

यहाँ अपने school की exact latitude/longitude डालें.

Example:
Patna / Chakia आदि location के अनुसार बदलें.
*/

const SCHOOL_LATITUDE = 26.360138;

const SCHOOL_LONGITUDE = 85.028694;


/*
Allowed radius in meters
*/

const SCHOOL_RADIUS_METERS = 100;


/* ========================================================
GLOBAL VARIABLES
======================================================== */

let currentTeacherId = null;

let currentLatitude = null;

let currentLongitude = null;

let currentDistance = null;

let gpsVerified = false;

let cameraStream = null;

let capturedPhoto = null;


/* ========================================================
DOM READY
======================================================== */

document.addEventListener("DOMContentLoaded", async () => {

    updateDateTime();

    setInterval(updateDateTime, 1000);

    const loggedIn =
        sessionStorage.getItem("teacherLoggedIn");

    if (loggedIn === "true") {

        currentTeacherId =
            sessionStorage.getItem("teacherId");

        showAttendancePanel();

        await initializeFirebaseAuth();

        await refreshTodayStatus();

        await loadAttendanceHistory();

    }

});


/* ========================================================
DATE TIME
======================================================== */

function updateDateTime() {

    const now = new Date();

    const dateElement =
        document.getElementById("currentDate");

    const timeElement =
        document.getElementById("currentTime");

    if (dateElement) {

        dateElement.textContent =
            now.toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric"
            });

    }

    if (timeElement) {

        timeElement.textContent =
            now.toLocaleTimeString("en-IN");

    }

}


/* ========================================================
LOGIN
======================================================== */

window.teacherLogin = async function () {

    const id =
        document.getElementById("teacherId")
            .value
            .trim();

    const password =
        document.getElementById("teacherPassword")
            .value;

    const message =
        document.getElementById("loginMessage");


    if (!id || !password) {

        showMessage(
            message,
            "Please enter Teacher ID and Password.",
            "error"
        );

        return;
    }


    if (
        id !== TEACHER_ID ||
        password !== TEACHER_PASSWORD
    ) {

        showMessage(
            message,
            "Invalid Teacher ID or Password.",
            "error"
        );

        return;
    }


    /*
    Save local session
    */

    sessionStorage.setItem(
        "teacherLoggedIn",
        "true"
    );

    sessionStorage.setItem(
        "teacherId",
        id
    );


    currentTeacherId = id;


    showAttendancePanel();


    try {

        await initializeFirebaseAuth();

        await refreshTodayStatus();

        await loadAttendanceHistory();

    } catch (error) {

        console.error(
            "Firebase initialization error:",
            error
        );

        showAttendanceMessage(
            "Login successful, but Firebase connection failed. Check Firebase configuration.",
            "error"
        );

    }

};


/* ========================================================
SHOW ATTENDANCE PANEL
======================================================== */

function showAttendancePanel() {

    document
        .getElementById("loginSection")
        .classList
        .add("hidden");

    document
        .getElementById("attendanceSection")
        .classList
        .remove("hidden");

    document
        .getElementById("logoutBtn")
        .classList
        .remove("hidden");

    document
        .getElementById("showTeacherId")
        .textContent =
        currentTeacherId || TEACHER_ID;

}


/* ========================================================
LOGOUT
======================================================== */

window.teacherLogout = function () {

    stopCamera();

    sessionStorage.removeItem(
        "teacherLoggedIn"
    );

    sessionStorage.removeItem(
        "teacherId"
    );

    location.reload();

};


/* ========================================================
FIREBASE AUTH
======================================================== */

async function initializeFirebaseAuth() {

    if (auth.currentUser) {

        return auth.currentUser;

    }


    /*
    Anonymous Firebase authentication is used only
    for Firestore access.

    The teacher login itself is the fixed application login.
    */

    const result =
        await signInAnonymously(auth);

    return result.user;

}


/* ========================================================
GPS CHECK
======================================================== */

window.checkGPS = function () {

    const status =
        document.getElementById("gpsStatus");

    if (!navigator.geolocation) {

        status.textContent =
            "GPS not supported by this browser.";

        status.className =
            "status-bad";

        gpsVerified = false;

        return;
    }


    status.textContent =
        "Checking location...";

    status.className = "";


    navigator.geolocation.getCurrentPosition(

        position => {

            currentLatitude =
                position.coords.latitude;

            currentLongitude =
                position.coords.longitude;


            currentDistance =
                calculateDistance(

                    currentLatitude,

                    currentLongitude,

                    SCHOOL_LATITUDE,

                    SCHOOL_LONGITUDE

                );


            document
                .getElementById("userLatitude")
                .textContent =
                currentLatitude.toFixed(6);


            document
                .getElementById("userLongitude")
                .textContent =
                currentLongitude.toFixed(6);


            document
                .getElementById("distanceFromSchool")
                .textContent =
                Math.round(currentDistance) +
                " meters";


            if (
                currentDistance <=
                SCHOOL_RADIUS_METERS
            ) {

                gpsVerified = true;

                status.textContent =
                    "✓ Location verified — inside school radius";

                status.className =
                    "status-ok";

            } else {

                gpsVerified = false;

                status.textContent =
                    "✗ Outside school radius";

                status.className =
                    "status-bad";

            }

        },

        error => {

            gpsVerified = false;

            let text =
                "Unable to get location.";

            if (error.code === 1) {

                text =
                    "Location permission denied.";

            }

            if (error.code === 2) {

                text =
                    "Location unavailable.";

            }

            if (error.code === 3) {

                text =
                    "Location request timed out.";

            }


            status.textContent = text;

            status.className =
                "status-bad";

        },

        {
            enableHighAccuracy: true,

            timeout: 15000,

            maximumAge: 0
        }

    );

};


/* ========================================================
DISTANCE CALCULATION
======================================================== */

function calculateDistance(
    lat1,
    lon1,
    lat2,
    lon2
) {

    const R = 6371000;

    const toRad =
        value =>
        value * Math.PI / 180;


    const dLat =
        toRad(lat2 - lat1);

    const dLon =
        toRad(lon2 - lon1);


    const a =
        Math.sin(dLat / 2) *
        Math.sin(dLat / 2) +

        Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *

        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);


    const c =
        2 *
        Math.atan2(
            Math.sqrt(a),
            Math.sqrt(1 - a)
        );


    return R * c;

}


/* ========================================================
START CAMERA
======================================================== */

window.startCamera = async function () {

    const video =
        document.getElementById("camera");

    const status =
        document.getElementById("cameraStatus");


    try {

        if (cameraStream) {

            stopCamera();

        }


        cameraStream =
            await navigator.mediaDevices.getUserMedia({

                video: {
                    facingMode: "user",
                    width: {
                        ideal: 1280
                    },
                    height: {
                        ideal: 720
                    }
                },

                audio: false

            });


        video.srcObject =
            cameraStream;


        status.textContent =
            "Camera is active. Capture your photo.";

        status.style.color =
            "#15803d";

    } catch (error) {

        console.error(
            "Camera error:",
            error
        );

        status.textContent =
            "Camera permission denied or camera unavailable.";

        status.style.color =
            "#dc2626";

    }

};


/* ========================================================
CAPTURE PHOTO
======================================================== */

window.capturePhoto = function () {

    const video =
        document.getElementById("camera");

    const canvas =
        document.getElementById("photoCanvas");

    const image =
        document.getElementById("capturedImage");


    if (
        !cameraStream ||
        !video.videoWidth
    ) {

        alert(
            "Please start the camera first."
        );

        return;

    }


    canvas.width =
        video.videoWidth;

    canvas.height =
        video.videoHeight;


    const context =
        canvas.getContext("2d");


    context.drawImage(
        video,
        0,
        0,
        canvas.width,
        canvas.height
    );


    capturedPhoto =
        canvas.toDataURL(
            "image/jpeg",
            0.75
        );


    image.src =
        capturedPhoto;

    image.style.display =
        "block";


    document
        .getElementById("cameraStatus")
        .textContent =
        "✓ Photo captured successfully.";


    document
        .getElementById("cameraStatus")
        .style.color =
        "#15803d";

};


/* ========================================================
RETAKE
======================================================== */

window.retakePhoto = function () {

    capturedPhoto = null;

    const image =
        document.getElementById("capturedImage");

    image.src = "";

    image.style.display =
        "none";


    startCamera();

};


/* ========================================================
STOP CAMERA
======================================================== */

function stopCamera() {

    if (cameraStream) {

        cameraStream
            .getTracks()
            .forEach(track => {
                track.stop();
            });

        cameraStream = null;

    }

}


/* ========================================================
TODAY KEY
======================================================== */

function getTodayString() {

    const now = new Date();

    const year =
        now.getFullYear();

    const month =
        String(
            now.getMonth() + 1
        ).padStart(2, "0");

    const day =
        String(
            now.getDate()
        ).padStart(2, "0");


    return `${year}-${month}-${day}`;

}


/* ========================================================
MARK ATTENDANCE
======================================================== */

window.markAttendance = async function () {

    const button =
        document.getElementById(
            "markAttendanceBtn"
        );


    if (!currentTeacherId) {

        showAttendanceMessage(
            "Please login first.",
            "error"
        );

        return;

    }


    /*
    GPS compulsory
    */

    if (!gpsVerified) {

        showAttendanceMessage(
            "Please verify your GPS location first. You must be within the school radius.",
            "error"
        );

        return;

    }


    /*
    Camera compulsory
    */

    if (!capturedPhoto) {

        showAttendanceMessage(
            "Please capture your live photo first.",
            "error"
        );

        return;

    }


    /*
    Check duplicate
    */

    const today =
        getTodayString();


    button.disabled = true;

    button.textContent =
        "Saving...";


    try {

        await initializeFirebaseAuth();


        const attendanceRef =
            collection(
                db,
                "teacher_attendance"
            );


        const existingQuery =
            query(

                attendanceRef,

                where(
                    "teacherId",
                    "==",
                    currentTeacherId
                ),

                where(
                    "date",
                    "==",
                    today
                )

            );


        const existingSnapshot =
            await getDocs(
                existingQuery
            );


        if (!existingSnapshot.empty) {

            showAttendanceMessage(
                "Today's attendance is already marked.",
                "error"
            );

            button.disabled = false;

            button.textContent =
                "Mark Present";

            await refreshTodayStatus();

            return;

        }


        const now =
            new Date();


        /*
        Camera image is saved as Base64.
        For a production system, Firebase Storage
        should be used instead.
        */

        await addDoc(
            attendanceRef,
            {

                teacherId:
                    currentTeacherId,

                date:
                    today,

                time:
                    now.toLocaleTimeString(
                        "en-IN"
                    ),

                timestamp:
                    serverTimestamp(),

                latitude:
                    currentLatitude,

                longitude:
                    currentLongitude,

                distanceMeters:
                    Math.round(
                        currentDistance
                    ),

                gpsVerified:
                    true,

                cameraVerified:
                    true,

                cameraPhoto:
                    capturedPhoto,

                status:
                    "Present",

                source:
                    "Teacher Attendance Panel"

            }
        );


        showAttendanceMessage(
            "✓ Attendance marked successfully.",
            "success"
        );


        document
            .getElementById("todayStatus")
            .textContent =
            "Present";


        document
            .getElementById("todayStatus")
            .style.color =
            "#15803d";


        button.textContent =
            "Attendance Marked";


        await loadAttendanceHistory();


        stopCamera();


    } catch (error) {

        console.error(
            "Attendance save error:",
            error
        );


        showAttendanceMessage(
            "Attendance could not be saved: " +
            error.message,
            "error"
        );


        button.disabled = false;

        button.textContent =
            "Mark Present";

    }

};


/* ========================================================
CHECK TODAY STATUS
======================================================== */

window.refreshTodayStatus =
async function () {

    if (!currentTeacherId) {

        return;

    }


    try {

        await initializeFirebaseAuth();


        const today =
            getTodayString();


        const attendanceRef =
            collection(
                db,
                "teacher_attendance"
            );


        const q =
            query(

                attendanceRef,

                where(
                    "teacherId",
                    "==",
                    currentTeacherId
                ),

                where(
                    "date",
                    "==",
                    today
                )

            );


        const snapshot =
            await getDocs(q);


        const statusElement =
            document.getElementById(
                "todayStatus"
            );


        const button =
            document.getElementById(
                "markAttendanceBtn"
            );


        if (!snapshot.empty) {

            statusElement.textContent =
                "Present";

            statusElement.style.color =
                "#15803d";


            button.disabled = true;

            button.textContent =
                "Attendance Already Marked";

        } else {

            statusElement.textContent =
                "Not Marked";

            statusElement.style.color =
                "#dc2626";


            button.disabled = false;

            button.textContent =
                "Mark Present";

        }

    } catch (error) {

        console.error(
            "Today status error:",
            error
        );

    }

};


/* ========================================================
LOAD HISTORY
======================================================== */

window.loadAttendanceHistory =
async function () {

    const table =
        document.getElementById(
            "attendanceTable"
        );


    if (!currentTeacherId) {

        table.innerHTML =
            `<tr>
                <td colspan="8">
                    Please login.
                </td>
             </tr>`;

        return;

    }


    try {

        await initializeFirebaseAuth();


        const attendanceRef =
            collection(
                db,
                "teacher_attendance"
            );


        /*
        No orderBy here so Firestore composite
        index requirement is avoided.
        */

        const q =
            query(

                attendanceRef,

                where(
                    "teacherId",
                    "==",
                    currentTeacherId
                )

            );


        const snapshot =
            await getDocs(q);


        const records = [];


        snapshot.forEach(doc => {

            records.push({

                id: doc.id,

                ...doc.data()

            });

        });


        records.sort(
            (a, b) =>
                String(
                    b.date || ""
                ).localeCompare(
                    String(
                        a.date || ""
                    )
                )
        );


        if (!records.length) {

            table.innerHTML =
                `<tr>
                    <td
                        colspan="8"
                        style="text-align:center;padding:30px">
                        No attendance records found.
                    </td>
                 </tr>`;

            return;

        }


        table.innerHTML =
            records.map(record => {

                return `

<tr>

<td>
${escapeHTML(record.date || "-")}
</td>

<td>
${escapeHTML(record.time || "-")}
</td>

<td>
${escapeHTML(record.teacherId || "-")}
</td>

<td>
${record.latitude
    ? Number(record.latitude).toFixed(5)
    : "-"}
</td>

<td>
${record.longitude
    ? Number(record.longitude).toFixed(5)
    : "-"}
</td>

<td>
${record.distanceMeters != null
    ? record.distanceMeters + " m"
    : "-"}
</td>

<td>

<span class="badge present">
${record.cameraVerified
    ? "Verified"
    : "No"}

</span>

</td>

<td>

<span class="badge present">
${escapeHTML(record.status || "Present")}
</span>

</td>

</tr>

`;

            }).join("");


    } catch (error) {

        console.error(
            "History loading error:",
            error
        );


        table.innerHTML =
            `<tr>
                <td colspan="8"
                    style="color:#dc2626;text-align:center">
                    Error loading attendance.
                </td>
             </tr>`;

    }

};


/* ========================================================
MESSAGES
======================================================== */

function showMessage(
    element,
    text,
    type
) {

    if (!element) {

        return;

    }


    element.textContent =
        text;

    element.className =
        "message show " + type;

}


/* ========================================================
ATTENDANCE MESSAGE
======================================================== */

function showAttendanceMessage(
    text,
    type
) {

    const element =
        document.getElementById(
            "attendanceMessage"
        );


    showMessage(
        element,
        text,
        type
    );

}


/* ========================================================
ESCAPE HTML
======================================================== */

function escapeHTML(value) {

    return String(value)

        .replaceAll("&", "&amp;")

        .replaceAll("<", "&lt;")

        .replaceAll(">", "&gt;")

        .replaceAll('"', "&quot;")

        .replaceAll("'", "&#039;");

}