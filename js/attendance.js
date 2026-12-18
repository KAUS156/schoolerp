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
    getDocs,
    doc,
    setDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


/* =========================================
   VARIABLES
========================================= */

let students = [];

let teachers = [];

let attendanceRecords = [];

let classStudents = [];

let attendanceMap = new Map();

const SESSION = "2026-27";

const ATTENDANCE_COLLECTION = "attendance";


/* =========================================
   AUTH
========================================= */

await authPersistence;


onAuthStateChanged(
    auth,
    async user => {

        if(!user){

            window.location.replace(
                "./login.html"
            );

            return;

        }


        document.getElementById(
            "loggedTeacher"
        ).textContent =
            user.email || "Teacher";


        await loadData();

    }
);


/* =========================================
   LOAD DATA
========================================= */

async function loadData(){

    try{

        const [
            studentsSnap,
            teachersSnap,
            attendanceSnap
        ] = await Promise.all([

            getDocs(
                collection(
                    db,
                    "students"
                )
            ),

            getDocs(
                collection(
                    db,
                    "teachers"
                )
            ),

            getDocs(
                collection(
                    db,
                    ATTENDANCE_COLLECTION
                )
            )

        ]);


        students =
            studentsSnap.docs.map(
                d => ({
                    id:d.id,
                    ...d.data()
                })
            );


        teachers =
            teachersSnap.docs.map(
                d => ({
                    id:d.id,
                    ...d.data()
                })
            );


        attendanceRecords =
            attendanceSnap.docs.map(
                d => ({
                    id:d.id,
                    ...d.data()
                })
            );


        console.log(
            "Students:",
            students
        );


        console.log(
            "Teachers:",
            teachers
        );


        console.log(
            "Attendance:",
            attendanceRecords
        );


        populateClasses();

        updateTeacherInfo();

        updateStats();

        showMessage(
            "Attendance data loaded.",
            "success"
        );


    }catch(error){

        console.error(
            "Attendance loading error:",
            error
        );


        showMessage(
            "Attendance loading error: " +
            error.message,
            "error"
        );

    }

}


/* =========================================
   GET STUDENT FIELD
========================================= */

function studentName(student){

    return getField(
        student,
        [
            "studentName",
            "name",
            "fullName"
        ]
    ) || "Unnamed Student";

}


function studentClass(student){

    return getField(
        student,
        [
            "className",
            "class",
            "standard"
        ]
    );

}


function admissionNo(student){

    return getField(
        student,
        [
            "admissionNo",
            "admissionNumber",
            "admission"
        ]
    ) || "-";

}


/* =========================================
   GET TEACHER FIELD
========================================= */

function teacherName(teacher){

    return getField(
        teacher,
        [
            "teacherName",
            "name",
            "fullName"
        ]
    );

}


function teacherClass(teacher){

    return getField(
        teacher,
        [
            "className",
            "class",
            "standard",
            "assignedClass"
        ]
    );

}


/* =========================================
   POPULATE CLASSES
========================================= */

function populateClasses(){

    const set =
        new Set();


    /* Student classes */

    students.forEach(
        student => {

            const cls =
                studentClass(student);


            if(cls){

                set.add(
                    String(cls)
                );

            }

        }
    );


    /* Teacher assigned classes */

    teachers.forEach(
        teacher => {

            const cls =
                teacherClass(teacher);


            if(cls){

                set.add(
                    String(cls)
                );

            }

        }
    );


    const classes =
        [...set].sort(
            compareClasses
        );


    const selectors = [

        "classSelect",
        "reportClass"

    ];


    selectors.forEach(
        id => {

            const select =
                document.getElementById(
                    id
                );


            if(!select) return;


            select.innerHTML =
                `<option value="">Select Class</option>`;


            classes.forEach(
                cls => {

                    const option =
                        document.createElement(
                            "option"
                        );


                    option.value =
                        cls;


                    option.textContent =
                        "Class " + cls;


                    select.appendChild(
                        option
                    );

                }
            );

        }
    );

}


/* =========================================
   TEACHER INFO
========================================= */

function updateTeacherInfo(){

    const user =
        auth.currentUser;


    if(!user){

        return;

    }


    const teacher =
        teachers.find(
            t =>
                String(
                    getField(
                        t,
                        [
                            "email",
                            "emailAddress"
                        ]
                    )
                )
                .toLowerCase()
                ===
                String(
                    user.email || ""
                )
                .toLowerCase()
        );


    const display =
        document.getElementById(
            "loggedTeacher"
        );


    if(teacher){

        const name =
            teacherName(teacher);


        const cls =
            teacherClass(teacher);


        display.textContent =
            name +
            (
                cls
                ? " • Class " + cls
                : ""
            );

    }else{

        display.textContent =
            user.email || "Teacher";

    }

}


/* =========================================
   LOAD CLASS
========================================= */

document
.getElementById("loadClassBtn")
.addEventListener(
    "click",
    loadClass
);


async function loadClass(){

    const cls =
        document.getElementById(
            "classSelect"
        ).value;


    const date =
        document.getElementById(
            "attendanceDate"
        ).value;


    if(!cls){

        alert(
            "Class select करें."
        );

        return;

    }


    if(!date){

        alert(
            "Attendance date select करें."
        );

        return;

    }


    classStudents =
        students
        .filter(
            student =>
                String(
                    studentClass(student)
                ) ===
                String(cls)
        )
        .sort(
            compareStudents
        );


    if(!classStudents.length){

        document.getElementById(
            "attendanceTable"
        ).innerHTML = `

            <tr>

                <td
                    colspan="6"
                    class="empty"
                >

                    इस class में कोई student नहीं मिला।

                </td>

            </tr>

        `;


        updateCurrentSummary();

        return;

    }


    attendanceMap =
        new Map();


    /* Default Present */

    classStudents.forEach(
        student => {

            attendanceMap.set(
                student.id,
                "present"
            );

        }
    );


    /* Load saved attendance */

    const saved =
        findAttendanceRecord(
            cls,
            date
        );


    if(saved){

        if(
            Array.isArray(
                saved.records
            )
        ){

            saved.records.forEach(
                record => {

                    if(record.studentId){

                        attendanceMap.set(
                            record.studentId,
                            normalizeStatus(
                                record.status
                            )
                        );

                    }

                }
            );

        }

    }


    renderAttendanceTable();

    updateCurrentSummary();


    if(saved){

        showMessage(
            "इस date की saved attendance load हो गई.",
            "info"
        );

    }else{

        showMessage(
            "Class attendance तैयार है.",
            "success"
        );

    }

}


/* =========================================
   FIND ATTENDANCE
========================================= */

function findAttendanceRecord(
    cls,
    date
){

    return attendanceRecords.find(
        record => {

            const recordClass =
                getField(
                    record,
                    [
                        "className",
                        "class",
                        "standard"
                    ]
                );


            const recordDate =
                getField(
                    record,
                    [
                        "date",
                        "attendanceDate"
                    ]
                );


            return (
                String(recordClass) ===
                String(cls)
                &&
                String(recordDate).slice(0,10) ===
                String(date).slice(0,10)
            );

        }
    );

}


/* =========================================
   RENDER ATTENDANCE TABLE
========================================= */

function renderAttendanceTable(){

    const table =
        document.getElementById(
            "attendanceTable"
        );


    const search =
        document.getElementById(
            "studentSearch"
        ).value
        .trim()
        .toLowerCase();


    const filter =
        document.getElementById(
            "attendanceFilter"
        ).value;


    let records =
        classStudents.filter(
            student => {

                const name =
                    studentName(student)
                    .toLowerCase();


                const admission =
                    admissionNo(student)
                    .toLowerCase();


                const status =
                    attendanceMap.get(
                        student.id
                    ) || "present";


                const matchesSearch =
                    !search ||
                    name.includes(search) ||
                    admission.includes(search);


                const matchesFilter =
                    !filter ||
                    status === filter;


                return (
                    matchesSearch &&
                    matchesFilter
                );

            }
        );


    if(!records.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="6"
                    class="empty"
                >

                    कोई student नहीं मिला।

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        records.map(
            (student,index) => {

                const name =
                    studentName(
                        student
                    );


                const admission =
                    admissionNo(
                        student
                    );


                const cls =
                    studentClass(
                        student
                    );


                const status =
                    attendanceMap.get(
                        student.id
                    ) || "present";


                const initial =
                    name
                    .charAt(0)
                    .toUpperCase();


                return `

                    <tr>

                        <td>
                            ${index + 1}
                        </td>


                        <td>

                            <div class="student">

                                <div class="student-avatar">

                                    ${escapeHtml(
                                        initial
                                    )}

                                </div>

                                <strong>

                                    ${escapeHtml(
                                        name
                                    )}

                                </strong>

                            </div>

                        </td>


                        <td class="roll">

                            ${escapeHtml(
                                admission
                            )}

                        </td>


                        <td>

                            <span class="badge present-badge">

                                Class
                                ${escapeHtml(
                                    cls
                                )}

                            </span>

                        </td>


                        <td>

                            <div class="status-buttons">


                                <button
                                    class="status-btn ${status === "present" ? "active-present" : ""}"
                                    onclick="setAttendance('${student.id}','present')"
                                >
                                    ✅ Present
                                </button>


                                <button
                                    class="status-btn ${status === "absent" ? "active-absent" : ""}"
                                    onclick="setAttendance('${student.id}','absent')"
                                >
                                    ❌ Absent
                                </button>


                                <button
                                    class="status-btn ${status === "leave" ? "active-leave" : ""}"
                                    onclick="setAttendance('${student.id}','leave')"
                                >
                                    🟡 Leave
                                </button>


                            </div>

                        </td>


                        <td>

                            ${statusBadge(
                                status
                            )}

                        </td>

                    </tr>

                `;

            }
        ).join("");

}


/* =========================================
   SET ATTENDANCE
========================================= */

window.setAttendance =
function(
    studentId,
    status
){

    attendanceMap.set(
        studentId,
        status
    );


    renderAttendanceTable();

    updateCurrentSummary();

};


/* =========================================
   MARK ALL
========================================= */

document
.getElementById("markAllPresentBtn")
.addEventListener(
    "click",
    () => {

        classStudents.forEach(
            student => {

                attendanceMap.set(
                    student.id,
                    "present"
                );

            }
        );


        renderAttendanceTable();

        updateCurrentSummary();

    }
);


document
.getElementById("markAllAbsentBtn")
.addEventListener(
    "click",
    () => {

        classStudents.forEach(
            student => {

                attendanceMap.set(
                    student.id,
                    "absent"
                );

            }
        );


        renderAttendanceTable();

        updateCurrentSummary();

    }
);


document
.getElementById("markAllLeaveBtn")
.addEventListener(
    "click",
    () => {

        classStudents.forEach(
            student => {

                attendanceMap.set(
                    student.id,
                    "leave"
                );

            }
        );


        renderAttendanceTable();

        updateCurrentSummary();

    }
);


/* =========================================
   CURRENT SUMMARY
========================================= */

function updateCurrentSummary(){

    let present = 0;

    let absent = 0;

    let leave = 0;


    classStudents.forEach(
        student => {

            const status =
                attendanceMap.get(
                    student.id
                ) || "present";


            if(status === "present"){

                present++;

            }else if(status === "absent"){

                absent++;

            }else if(status === "leave"){

                leave++;

            }

        }
    );


    document.getElementById(
        "classStudentCount"
    ).textContent =
        classStudents.length;


    document.getElementById(
        "currentPresent"
    ).textContent =
        present;


    document.getElementById(
        "currentAbsent"
    ).textContent =
        absent;


    document.getElementById(
        "currentLeave"
    ).textContent =
        leave;

}


/* =========================================
   SAVE ATTENDANCE
========================================= */

document
.getElementById("saveAttendanceBtn")
.addEventListener(
    "click",
    saveAttendance
);


async function saveAttendance(){

    const cls =
        document.getElementById(
            "classSelect"
        ).value;


    const date =
        document.getElementById(
            "attendanceDate"
        ).value;


    if(!cls){

        alert(
            "Class select करें."
        );

        return;

    }


    if(!date){

        alert(
            "Date select करें."
        );

        return;

    }


    if(!classStudents.length){

        alert(
            "पहले class load करें."
        );

        return;

    }


    try{

        const records =
            classStudents.map(
                student => ({

                    studentId:
                        student.id,

                    studentName:
                        studentName(student),

                    admissionNo:
                        admissionNo(student),

                    className:
                        studentClass(student),

                    status:
                        attendanceMap.get(
                            student.id
                        ) || "present"

                })
            );


        const present =
            records.filter(
                r => r.status === "present"
            ).length;


        const absent =
            records.filter(
                r => r.status === "absent"
            ).length;


        const leave =
            records.filter(
                r => r.status === "leave"
            ).length;


        /*
         * One document per class + date.
         *
         * Example:
         * attendance_Class10_2026-09-17
         */

        const safeClass =
            String(cls)
            .replace(
                /[^a-zA-Z0-9_-]/g,
                "_"
            );


        const documentId =
            `${SESSION}_${safeClass}_${date}`;


        await setDoc(
            doc(
                db,
                ATTENDANCE_COLLECTION,
                documentId
            ),
            {

                className:
                    cls,

                date:

                    date,

                session:
                    SESSION,

                teacherId:
                    auth.currentUser?.uid ||
                    "",

                teacherEmail:
                    auth.currentUser?.email ||
                    "",

                records,

                totalStudents:
                    records.length,

                present,

                absent,

                leave,

                attendancePercent:
                    percentage(
                        present,
                        records.length
                    ),

                updatedAt:
                    serverTimestamp(),

                updatedBy:
                    auth.currentUser?.uid ||
                    ""

            },
            {
                merge:true
            }
        );


        showMessage(
            `✅ Class ${cls} की attendance save हो गई. Present: ${present}, Absent: ${absent}, Leave: ${leave}`,
            "success"
        );


        await reloadAttendanceRecords();

        updateStats();


    }catch(error){

        console.error(
            "Save attendance error:",
            error
        );


        showMessage(
            "Attendance save error: " +
            error.message,
            "error"
        );

    }

}


/* =========================================
   RELOAD ATTENDANCE
========================================= */

async function reloadAttendanceRecords(){

    const snapshot =
        await getDocs(
            collection(
                db,
                ATTENDANCE_COLLECTION
            )
        );


    attendanceRecords =
        snapshot.docs.map(
            d => ({
                id:d.id,
                ...d.data()
            })
        );

}


/* =========================================
   ATTENDANCE REPORT
========================================= */

document
.getElementById("loadReportBtn")
.addEventListener(
    "click",
    loadReport
);


async function loadReport(){

    const cls =
        document.getElementById(
            "reportClass"
        ).value;


    const fromDate =
        document.getElementById(
            "fromDate"
        ).value;


    const toDate =
        document.getElementById(
            "toDate"
        ).value;


    const search =
        document.getElementById(
            "reportSearch"
        ).value
        .trim()
        .toLowerCase();


    if(!cls){

        alert(
            "Report के लिए Class select करें."
        );

        return;

    }


    const records =
        new Map();


    const relevantAttendance =
        attendanceRecords.filter(
            attendance => {

                const attendanceClass =
                    getField(
                        attendance,
                        [
                            "className",
                            "class",
                            "standard"
                        ]
                    );


                const date =
                    String(
                        getField(
                            attendance,
                            [
                                "date",
                                "attendanceDate"
                            ]
                        ) || ""
                    ).slice(0,10);


                if(
                    String(attendanceClass) !==
                    String(cls)
                ){

                    return false;

                }


                if(
                    fromDate &&
                    date < fromDate
                ){

                    return false;

                }


                if(
                    toDate &&
                    date > toDate
                ){

                    return false;

                }


                return true;

            }
        );


    relevantAttendance.forEach(
        attendance => {

            if(
                !Array.isArray(
                    attendance.records
                )
            ){

                return;

            }


            attendance.records.forEach(
                student => {

                    if(
                        !student.studentId
                    ){

                        return;

                    }


                    const existing =
                        records.get(
                            student.studentId
                        ) || {

                            studentId:
                                student.studentId,

                            studentName:
                                student.studentName ||
                                "Student",

                            admissionNo:
                                student.admissionNo ||
                                "-",

                            className:
                                student.className ||
                                cls,

                            present:0,

                            absent:0,

                            leave:0,

                            total:0

                        };


                    const status =
                        normalizeStatus(
                            student.status
                        );


                    if(
                        status === "present"
                    ){

                        existing.present++;

                    }else if(
                        status === "absent"
                    ){

                        existing.absent++;

                    }else if(
                        status === "leave"
                    ){

                        existing.leave++;

                    }


                    existing.total++;


                    records.set(
                        student.studentId,
                        existing
                    );

                }
            );

        }
    );


    let result =
        [...records.values()];


    if(search){

        result =
            result.filter(
                student => {

                    const text = [

                        student.studentName,

                        student.admissionNo

                    ]
                    .join(" ")
                    .toLowerCase();


                    return text.includes(
                        search
                    );

                }
            );

    }


    renderReport(
        result
    );

}


/* =========================================
   RENDER REPORT
========================================= */

function renderReport(records){

    const table =
        document.getElementById(
            "reportTable"
        );


    if(!records.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="8"
                    class="empty"
                >

                    📊 इस selection के लिए
                    attendance record नहीं मिला।

                </td>

            </tr>

        `;

        return;

    }


    records.sort(
        (a,b) =>
            a.studentName.localeCompare(
                b.studentName
            )
    );


    table.innerHTML =
        records.map(
            student => {

                const percent =
                    percentage(
                        student.present,
                        student.total
                    );


                return `

                    <tr>

                        <td>

                            <strong>

                                ${escapeHtml(
                                    student.studentName
                                )}

                            </strong>

                        </td>


                        <td>

                            ${escapeHtml(
                                student.admissionNo
                            )}

                        </td>


                        <td>

                            Class
                            ${escapeHtml(
                                student.className
                            )}

                        </td>


                        <td>

                            <span class="badge present-badge">

                                ${student.present}

                            </span>

                        </td>


                        <td>

                            <span class="badge absent-badge">

                                ${student.absent}

                            </span>

                        </td>


                        <td>

                            <span class="badge leave-badge">

                                ${student.leave}

                            </span>

                        </td>


                        <td>

                            ${student.total}

                        </td>


                        <td>

                            <strong>

                                ${percent}%

                            </strong>


                            <div class="progress">

                                <div
                                    class="progress-bar"
                                    style="width:${percent}%"
                                ></div>

                            </div>

                        </td>

                    </tr>

                `;

            }
        ).join("");

}


/* =========================================
   GLOBAL SEARCH / FILTER
========================================= */

document
.getElementById("studentSearch")
.addEventListener(
    "input",
    () => {

        if(classStudents.length){

            renderAttendanceTable();

        }

    }
);


document
.getElementById("attendanceFilter")
.addEventListener(
    "change",
    () => {

        if(classStudents.length){

            renderAttendanceTable();

        }

    }
);


/* =========================================
   STATS
========================================= */

function updateStats(){

    let present = 0;

    let absent = 0;

    let leave = 0;


    attendanceRecords.forEach(
        record => {

            /*
             * Stats from all saved
             * attendance records.
             */

            present +=
                Number(
                    record.present || 0
                );


            absent +=
                Number(
                    record.absent || 0
                );


            leave +=
                Number(
                    record.leave || 0
                );

        }
    );


    const total =
        present +
        absent +
        leave;


    document.getElementById(
        "totalStudents"
    ).textContent =
        students.length;


    document.getElementById(
        "totalPresent"
    ).textContent =
        present;


    document.getElementById(
        "totalAbsent"
    ).textContent =
        absent;


    document.getElementById(
        "totalLeave"
    ).textContent =
        leave;


    document.getElementById(
        "attendancePercent"
    ).textContent =
        percentage(
            present,
            total
        ) + "%";

}


/* =========================================
   REFRESH
========================================= */

document
.getElementById("refreshBtn")
.addEventListener(
    "click",
    async () => {

        await loadData();

    }
);


/* =========================================
   DASHBOARD
========================================= */

document
.getElementById("dashboardBtn")
.addEventListener(
    "click",
    () => {

        window.location.href =
            "./admin.html";

    }
);


/* =========================================
   HELPERS
========================================= */

function getField(
    data,
    fields
){

    if(!data){

        return "";

    }


    for(
        const field of fields
    ){

        if(
            data[field] !== undefined &&
            data[field] !== null &&
            data[field] !== ""
        ){

            return data[field];

        }

    }


    return "";

}


function normalizeStatus(
    status
){

    const value =
        String(
            status || ""
        )
        .toLowerCase()
        .trim();


    if(
        value === "p" ||
        value === "present" ||
        value === "true"
    ){

        return "present";

    }


    if(
        value === "a" ||
        value === "absent" ||
        value === "false"
    ){

        return "absent";

    }


    if(
        value === "l" ||
        value === "leave"
    ){

        return "leave";

    }


    return "present";

}


function percentage(
    value,
    total
){

    if(!total){

        return 0;

    }


    return Math.round(
        (
            Number(value || 0) /
            Number(total || 1)
        ) * 100
    );

}


function compareClasses(
    a,
    b
){

    const A =
        String(a || "");


    const B =
        String(b || "");


    const nA =
        parseInt(
            A.replace(
                /\D/g,
                ""
            )
        );


    const nB =
        parseInt(
            B.replace(
                /\D/g,
                ""
            )
        );


    if(
        !isNaN(nA) &&
        !isNaN(nB)
    ){

        return nA - nB;

    }


    return A.localeCompare(
        B,
        undefined,
        {
            numeric:true
        }
    );

}


function compareStudents(
    a,
    b
){

    return studentName(a)
        .localeCompare(
            studentName(b),
            undefined,
            {
                numeric:true
            }
        );

}


function statusBadge(
    status
){

    if(status === "absent"){

        return `
            <span class="badge absent-badge">
                ❌ Absent
            </span>
        `;

    }


    if(status === "leave"){

        return `
            <span class="badge leave-badge">
                🟡 Leave
            </span>
        `;

    }


    return `
        <span class="badge present-badge">
            ✅ Present
        </span>
    `;

}


function escapeHtml(
    value
){

    return String(
        value ?? ""
    )
    .replaceAll(
        "&",
        "&amp;"
    )
    .replaceAll(
        "<",
        "&lt;"
    )
    .replaceAll(
        ">",
        "&gt;"
    )
    .replaceAll(
        '"',
        "&quot;"
    )
    .replaceAll(
        "'",
        "&#039;"
    );

}


function showMessage(
    text,
    type
){

    const message =
        document.getElementById(
            "message"
        );


    if(!message){

        return;

    }


    let className =
        "info-message";


    if(type === "success"){

        className =
            "success-message";

    }


    if(type === "error"){

        className =
            "error-message";

    }


    message.textContent =
        text;


    message.className =
        "message " +
        className;


    message.style.display =
        "block";


    setTimeout(
        () => {

            message.style.display =
                "none";

        },
        4500
    );

}