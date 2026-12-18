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
    addDoc,
    deleteDoc,
    doc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


let teachers = [];
let syllabusRecords = [];
let teacherRecords = [];
let roomRecords = [];
let periodRecords = [];

const SESSION = "2026-27";


/* =========================================
   WAIT FIREBASE AUTH
========================================= */

await authPersistence;


/* =========================================
   AUTH CHECK
========================================= */

onAuthStateChanged(auth, async user => {

    if (!user) {

        window.location.replace("./login.html");

        return;
    }

    console.log("Academics authenticated:", user.email);

    await loadData();

});


/* =========================================
   LOAD ALL DATA
========================================= */

async function loadData(){

    try{

        showLoading();

        const [
            teacherSnap,
            syllabusSnap,
            teacherAssignmentSnap,
            roomSnap,
            periodSnap
        ] = await Promise.all([

            /*
             * IMPORTANT
             * Teacher Panel data
             */
            getDocs(
                collection(db, "teachers")
            ),

            getDocs(
                collection(db, "syllabus")
            ),

            getDocs(
                collection(db, "classTeachers")
            ),

            getDocs(
                collection(db, "classRooms")
            ),

            getDocs(
                collection(db, "classPeriods")
            )

        ]);


        /* =========================
           TEACHERS
        ========================= */

        teachers = teacherSnap.docs.map(d => ({
            id:d.id,
            ...d.data()
        }));


        /* =========================
           SYLLABUS
        ========================= */

        syllabusRecords =
            syllabusSnap.docs.map(d => ({
                id:d.id,
                ...d.data()
            }));


        /* =========================
           CLASS TEACHERS
        ========================= */

        teacherRecords =
            teacherAssignmentSnap.docs.map(d => ({
                id:d.id,
                ...d.data()
            }));


        /* =========================
           ROOMS
        ========================= */

        roomRecords =
            roomSnap.docs.map(d => ({
                id:d.id,
                ...d.data()
            }));


        /* =========================
           PERIODS
        ========================= */

        periodRecords =
            periodSnap.docs.map(d => ({
                id:d.id,
                ...d.data()
            }));


        console.log(
            "Teacher Panel teachers:",
            teachers
        );


        populateClasses();

        populateTeachers();

        renderAll();

        updateStats();


        showMessage(
            "Academic data successfully loaded.",
            "success"
        );


    }catch(error){

        console.error(
            "Academic loading error:",
            error
        );

        showMessage(
            "Academic data load error: " +
            error.message,
            "error"
        );

        showErrorRows();

    }

}


/* =========================================
   TEACHER FIELD HELPER
========================================= */

function teacherName(teacher){

    return getField(
        teacher,
        [
            "teacherName",
            "name",
            "fullName",
            "displayName",
            "staffName"
        ]
    );

}


function teacherMobile(teacher){

    return getField(
        teacher,
        [
            "mobile",
            "phone",
            "phoneNumber",
            "mobileNumber",
            "contact"
        ]
    );

}


function teacherEmail(teacher){

    return getField(
        teacher,
        [
            "email",
            "emailAddress"
        ]
    );

}


function teacherSubject(teacher){

    return getField(
        teacher,
        [
            "subject",
            "subjects",
            "teachingSubject"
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


function teacherDesignation(teacher){

    return getField(
        teacher,
        [
            "designation",
            "post",
            "role",
            "position"
        ]
    );

}


function teacherStatus(teacher){

    const status = getField(
        teacher,
        [
            "status",
            "activeStatus"
        ]
    );

    if(
        status === true ||
        String(status).toLowerCase() === "active"
    ){

        return "Active";

    }

    if(
        status === false ||
        String(status).toLowerCase() === "inactive"
    ){

        return "Inactive";

    }

    return status || "Active";

}


/* =========================================
   GET CLASSES
========================================= */

function getClasses(){

    const set = new Set();


    /* Classes from teachers */

    teachers.forEach(teacher => {

        const c = teacherClass(teacher);

        if(c){

            set.add(
                String(c)
            );

        }

    });


    /* Classes from syllabus */

    syllabusRecords.forEach(item => {

        const c = getField(
            item,
            [
                "className",
                "class",
                "standard"
            ]
        );

        if(c){

            set.add(
                String(c)
            );

        }

    });


    /* Classes from assignments */

    teacherRecords.forEach(item => {

        const c = getField(
            item,
            [
                "className",
                "class",
                "standard"
            ]
        );

        if(c){

            set.add(
                String(c)
            );

        }

    });


    /* Classes from rooms */

    roomRecords.forEach(item => {

        const c = getField(
            item,
            [
                "className",
                "class",
                "standard"
            ]
        );

        if(c){

            set.add(
                String(c)
            );

        }

    });


    /* Classes from timetable */

    periodRecords.forEach(item => {

        const c = getField(
            item,
            [
                "className",
                "class",
                "standard"
            ]
        );

        if(c){

            set.add(
                String(c)
            );

        }

    });


    /* Fallback */

    if(set.size === 0){

        [
            "Nursery",
            "LKG",
            "UKG",
            "1",
            "2",
            "3",
            "4",
            "5",
            "6",
            "7",
            "8",
            "9",
            "10",
            "11",
            "12"
        ].forEach(c => set.add(c));

    }


    return [...set].sort(
        compareClasses
    );

}


/* =========================================
   POPULATE CLASSES
========================================= */

function populateClasses(){

    const selectors = [
        "syllabusClass",
        "teacherClass",
        "roomClass",
        "periodClass"
    ];


    const filters = [
        "syllabusFilter",
        "periodFilter"
    ];


    const classes = getClasses();


    selectors.forEach(id => {

        const select =
            document.getElementById(id);

        if(!select) return;


        select.innerHTML =
            `<option value="">Select Class</option>`;


        classes.forEach(className => {

            const option =
                document.createElement("option");

            option.value = className;

            option.textContent =
                "Class " + className;

            select.appendChild(option);

        });

    });


    filters.forEach(id => {

        const select =
            document.getElementById(id);

        if(!select) return;


        select.innerHTML =
            `<option value="">All Classes</option>`;


        classes.forEach(className => {

            const option =
                document.createElement("option");

            option.value = className;

            option.textContent =
                "Class " + className;

            select.appendChild(option);

        });

    });

}


/* =========================================
   POPULATE TEACHERS
========================================= */

function populateTeachers(){

    const selectors = [
        "teacherSelect",
        "periodTeacher"
    ];


    selectors.forEach(id => {

        const select =
            document.getElementById(id);

        if(!select) return;


        select.innerHTML =
            `<option value="">Select Teacher</option>`;


        teachers
            .slice()
            .sort((a,b) =>
                teacherName(a).localeCompare(
                    teacherName(b)
                )
            )
            .forEach(teacher => {

                const name =
                    teacherName(teacher) ||
                    "Unnamed Teacher";


                const option =
                    document.createElement("option");


                option.value =
                    teacher.id;


                option.textContent =
                    name +
                    (
                        teacherSubject(teacher)
                        ? " • " +
                          teacherSubject(teacher)
                        : ""
                    );


                select.appendChild(option);

            });

    });

}


/* =========================================
   TEACHER SELECT CHANGE
========================================= */

const teacherSelect =
    document.getElementById(
        "teacherSelect"
    );


if(teacherSelect){

    teacherSelect.addEventListener(
        "change",
        () => {

            const id =
                teacherSelect.value;


            const teacher =
                teachers.find(
                    t => t.id === id
                );


            const mobile =
                document.getElementById(
                    "assignedTeacherMobile"
                );


            if(mobile){

                mobile.value =
                    teacher
                    ? teacherMobile(teacher)
                    : "";

            }

        }
    );

}


/* =========================================
   SAVE SYLLABUS
========================================= */

document
.getElementById("saveSyllabus")
.addEventListener(
    "click",
    async () => {

        const className =
            document.getElementById(
                "syllabusClass"
            ).value;


        const subject =
            document.getElementById(
                "syllabusSubject"
            ).value.trim();


        const chapter =
            document.getElementById(
                "chapter"
            ).value.trim();


        const details =
            document.getElementById(
                "syllabusDetails"
            ).value.trim();


        if(
            !className ||
            !subject ||
            !details
        ){

            alert(
                "Class, Subject और Syllabus Details भरें."
            );

            return;

        }


        try{

            await addDoc(
                collection(
                    db,
                    "syllabus"
                ),
                {

                    className,
                    subject,
                    chapter,
                    details,

                    session:SESSION,

                    createdAt:
                        serverTimestamp(),

                    createdBy:
                        auth.currentUser?.uid ||
                        ""

                }
            );


            showMessage(
                "Syllabus successfully save हो गया.",
                "success"
            );


            clearSyllabus();

            await loadData();


        }catch(error){

            console.error(error);

            showMessage(
                error.message,
                "error"
            );

        }

    }
);


/* =========================================
   SAVE CLASS TEACHER
========================================= */

document
.getElementById("saveTeacher")
.addEventListener(
    "click",
    async () => {

        const className =
            document.getElementById(
                "teacherClass"
            ).value;


        const teacherId =
            document.getElementById(
                "teacherSelect"
            ).value;


        if(
            !className ||
            !teacherId
        ){

            alert(
                "Class और Teacher select करें."
            );

            return;

        }


        const teacher =
            teachers.find(
                t => t.id === teacherId
            );


        if(!teacher){

            alert(
                "Teacher record नहीं मिला."
            );

            return;

        }


        try{

            await addDoc(
                collection(
                    db,
                    "classTeachers"
                ),
                {

                    className,

                    teacherId,

                    teacherName:
                        teacherName(teacher),

                    mobile:
                        teacherMobile(teacher),

                    subject:
                        teacherSubject(teacher),

                    session:SESSION,

                    createdAt:
                        serverTimestamp(),

                    createdBy:
                        auth.currentUser?.uid ||
                        ""

                }
            );


            showMessage(
                "Class Teacher successfully assigned.",
                "success"
            );


            clearTeacher();

            await loadData();


        }catch(error){

            console.error(error);

            showMessage(
                error.message,
                "error"
            );

        }

    }
);


/* =========================================
   SAVE ROOM
========================================= */

document
.getElementById("saveRoom")
.addEventListener(
    "click",
    async () => {

        const className =
            document.getElementById(
                "roomClass"
            ).value;


        const roomNo =
            document.getElementById(
                "roomNo"
            ).value.trim();


        const roomName =
            document.getElementById(
                "roomName"
            ).value.trim();


        if(
            !className ||
            !roomNo
        ){

            alert(
                "Class और Room No. भरें."
            );

            return;

        }


        try{

            await addDoc(
                collection(
                    db,
                    "classRooms"
                ),
                {

                    className,
                    roomNo,
                    roomName,

                    session:SESSION,

                    createdAt:
                        serverTimestamp(),

                    createdBy:
                        auth.currentUser?.uid ||
                        ""

                }
            );


            showMessage(
                "Room successfully save हो गया.",
                "success"
            );


            clearRoom();

            await loadData();


        }catch(error){

            console.error(error);

            showMessage(
                error.message,
                "error"
            );

        }

    }
);


/* =========================================
   SAVE PERIOD
========================================= */

document
.getElementById("savePeriod")
.addEventListener(
    "click",
    async () => {

        const className =
            document.getElementById(
                "periodClass"
            ).value;


        const day =
            document.getElementById(
                "periodDay"
            ).value;


        const periodNo =
            document.getElementById(
                "periodNo"
            ).value;


        const startTime =
            document.getElementById(
                "startTime"
            ).value;


        const endTime =
            document.getElementById(
                "endTime"
            ).value;


        const subject =
            document.getElementById(
                "periodSubject"
            ).value.trim();


        const teacherId =
            document.getElementById(
                "periodTeacher"
            ).value;


        const room =
            document.getElementById(
                "periodRoom"
            ).value.trim();


        if(
            !className ||
            !day ||
            !periodNo ||
            !subject
        ){

            alert(
                "Class, Day, Period और Subject भरें."
            );

            return;

        }


        let selectedTeacher = null;


        if(teacherId){

            selectedTeacher =
                teachers.find(
                    t => t.id === teacherId
                );

        }


        try{

            await addDoc(
                collection(
                    db,
                    "classPeriods"
                ),
                {

                    className,

                    day,

                    periodNo:
                        Number(periodNo),

                    startTime,

                    endTime,

                    subject,

                    teacherId:
                        teacherId || "",

                    teacher:
                        selectedTeacher
                        ? teacherName(selectedTeacher)
                        : "",

                    room,

                    session:SESSION,

                    createdAt:
                        serverTimestamp(),

                    createdBy:
                        auth.currentUser?.uid ||
                        ""

                }
            );


            showMessage(
                "Period successfully save हो गया.",
                "success"
            );


            clearPeriod();

            await loadData();


        }catch(error){

            console.error(error);

            showMessage(
                error.message,
                "error"
            );

        }

    }
);


/* =========================================
   RENDER ALL
========================================= */

function renderAll(){

    renderTeachers();

    renderSyllabus();

    renderTeacherAssignments();

    renderRooms();

    renderPeriods();

}


/* =========================================
   RENDER TEACHERS
========================================= */

function renderTeachers(){

    const table =
        document.getElementById(
            "teachersTable"
        );


    if(!table) return;


    if(!teachers.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="7"
                    class="empty"
                >

                    👨‍🏫 अभी Teacher Panel में
                    कोई teacher record नहीं है।

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        teachers.map(teacher => {

            const name =
                teacherName(teacher) ||
                "Unnamed Teacher";


            const initial =
                name
                .charAt(0)
                .toUpperCase();


            const subject =
                teacherSubject(teacher) ||
                "-";


            const cls =
                teacherClass(teacher) ||
                "-";


            const mobile =
                teacherMobile(teacher) ||
                "-";


            const email =
                teacherEmail(teacher) ||
                "-";


            const designation =
                teacherDesignation(teacher) ||
                "-";


            const status =
                teacherStatus(teacher);


            return `

                <tr>

                    <td>

                        <div class="teacher-card">

                            <div class="teacher-avatar">

                                ${escapeHtml(initial)}

                            </div>

                            <div class="teacher-info">

                                <strong>
                                    ${escapeHtml(name)}
                                </strong>

                                <small>
                                    Teacher Panel
                                </small>

                            </div>

                        </div>

                    </td>

                    <td>
                        ${escapeHtml(subject)}
                    </td>

                    <td>
                        ${escapeHtml(cls)}
                    </td>

                    <td>
                        ${escapeHtml(mobile)}
                    </td>

                    <td>
                        ${escapeHtml(email)}
                    </td>

                    <td>
                        ${escapeHtml(designation)}
                    </td>

                    <td>

                        <span class="badge">

                            ${escapeHtml(status)}

                        </span>

                    </td>

                </tr>

            `;

        }).join("");

}


/* =========================================
   TEACHER SEARCH
========================================= */

const teacherSearch =
    document.getElementById(
        "teacherSearch"
    );


if(teacherSearch){

    teacherSearch.addEventListener(
        "input",
        () => {

            const search =
                teacherSearch.value
                .trim()
                .toLowerCase();


            const table =
                document.getElementById(
                    "teachersTable"
                );


            const filtered =
                teachers.filter(teacher => {

                    const text = [

                        teacherName(teacher),

                        teacherSubject(teacher),

                        teacherClass(teacher),

                        teacherMobile(teacher),

                        teacherEmail(teacher),

                        teacherDesignation(teacher)

                    ]
                    .join(" ")
                    .toLowerCase();


                    return text.includes(search);

                });


            renderTeacherSearchResults(
                filtered,
                table
            );

        }
    );

}


function renderTeacherSearchResults(
    records,
    table
){

    if(!records.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="7"
                    class="empty"
                >

                    🔍 Teacher नहीं मिला।

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        records.map(teacher => {

            const name =
                teacherName(teacher) ||
                "Unnamed Teacher";


            const initial =
                name
                .charAt(0)
                .toUpperCase();


            return `

                <tr>

                    <td>

                        <div class="teacher-card">

                            <div class="teacher-avatar">

                                ${escapeHtml(initial)}

                            </div>

                            <div class="teacher-info">

                                <strong>
                                    ${escapeHtml(name)}
                                </strong>

                                <small>
                                    Teacher Panel
                                </small>

                            </div>

                        </div>

                    </td>

                    <td>
                        ${escapeHtml(
                            teacherSubject(teacher) || "-"
                        )}
                    </td>

                    <td>
                        ${escapeHtml(
                            teacherClass(teacher) || "-"
                        )}
                    </td>

                    <td>
                        ${escapeHtml(
                            teacherMobile(teacher) || "-"
                        )}
                    </td>

                    <td>
                        ${escapeHtml(
                            teacherEmail(teacher) || "-"
                        )}
                    </td>

                    <td>
                        ${escapeHtml(
                            teacherDesignation(teacher) || "-"
                        )}
                    </td>

                    <td>

                        <span class="badge">

                            ${escapeHtml(
                                teacherStatus(teacher)
                            )}

                        </span>

                    </td>

                </tr>

            `;

        }).join("");

}


/* =========================================
   RENDER SYLLABUS
========================================= */

function renderSyllabus(){

    const filter =
        document.getElementById(
            "syllabusFilter"
        ).value;


    const records =
        syllabusRecords.filter(
            item =>
                !filter ||
                getField(
                    item,
                    [
                        "className",
                        "class",
                        "standard"
                    ]
                ) === filter
        );


    const table =
        document.getElementById(
            "syllabusTable"
        );


    if(!records.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="5"
                    class="empty"
                >

                    📚 No syllabus record.

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        records.map(item => {

            const className =
                getField(
                    item,
                    [
                        "className",
                        "class",
                        "standard"
                    ]
                );


            return `

                <tr>

                    <td>

                        <span class="badge">

                            Class
                            ${escapeHtml(className)}

                        </span>

                    </td>

                    <td>
                        ${escapeHtml(
                            item.subject || "-"
                        )}
                    </td>

                    <td>
                        ${escapeHtml(
                            item.chapter || "-"
                        )}
                    </td>

                    <td>
                        ${escapeHtml(
                            item.details || "-"
                        )}
                    </td>

                    <td>

                        <button
                            class="danger action-btn"
                            onclick="deleteSyllabus('${item.id}')"
                        >

                            Delete

                        </button>

                    </td>

                </tr>

            `;

        }).join("");

}


/* =========================================
   RENDER CLASS TEACHERS
========================================= */

function renderTeacherAssignments(){

    const table =
        document.getElementById(
            "teacherTable"
        );


    if(!teacherRecords.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="5"
                    class="empty"
                >

                    No class teacher records.

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        teacherRecords.map(item => {

            return `

                <tr>

                    <td>

                        <span class="badge">

                            Class
                            ${escapeHtml(
                                item.className || "-"
                            )}

                        </span>

                    </td>

                    <td>

                        <strong>

                            ${escapeHtml(
                                item.teacherName || "-"
                            )}

                        </strong>

                    </td>

                    <td>

                        ${escapeHtml(
                            item.mobile || "-"
                        )}

                    </td>

                    <td>

                        ${escapeHtml(
                            item.subject || "-"
                        )}

                    </td>

                    <td>

                        <button
                            class="danger action-btn"
                            onclick="deleteTeacher('${item.id}')"
                        >

                            Delete

                        </button>

                    </td>

                </tr>

            `;

        }).join("");

}


/* =========================================
   RENDER ROOMS
========================================= */

function renderRooms(){

    const table =
        document.getElementById(
            "roomTable"
        );


    if(!roomRecords.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="4"
                    class="empty"
                >

                    No room records.

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        roomRecords.map(item => {

            return `

                <tr>

                    <td>

                        <span class="badge">

                            Class
                            ${escapeHtml(
                                item.className || "-"
                            )}

                        </span>

                    </td>

                    <td>

                        <strong>

                            ${escapeHtml(
                                item.roomNo || "-"
                            )}

                        </strong>

                    </td>

                    <td>

                        ${escapeHtml(
                            item.roomName || "-"
                        )}

                    </td>

                    <td>

                        <button
                            class="danger action-btn"
                            onclick="deleteRoom('${item.id}')"
                        >

                            Delete

                        </button>

                    </td>

                </tr>

            `;

        }).join("");

}


/* =========================================
   RENDER PERIODS
========================================= */

function renderPeriods(){

    const filter =
        document.getElementById(
            "periodFilter"
        ).value;


    const records =
        periodRecords
        .filter(
            item =>
                !filter ||
                item.className === filter
        )
        .sort(
            (a,b) => {

                const classCompare =
                    compareClasses(
                        a.className,
                        b.className
                    );


                if(classCompare !== 0){

                    return classCompare;

                }


                const dayOrder = {

                    Monday:1,
                    Tuesday:2,
                    Wednesday:3,
                    Thursday:4,
                    Friday:5,
                    Saturday:6

                };


                const dayCompare =
                    (
                        dayOrder[a.day] || 99
                    ) -
                    (
                        dayOrder[b.day] || 99
                    );


                if(dayCompare !== 0){

                    return dayCompare;

                }


                return Number(
                    a.periodNo || 0
                ) -
                Number(
                    b.periodNo || 0
                );

            }
        );


    const table =
        document.getElementById(
            "periodTable"
        );


    if(!records.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="8"
                    class="empty"
                >

                    No timetable records.

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        records.map(item => {

            return `

                <tr>

                    <td>

                        <span class="badge">

                            Class
                            ${escapeHtml(
                                item.className || "-"
                            )}

                        </span>

                    </td>

                    <td>

                        ${escapeHtml(
                            item.day || "-"
                        )}

                    </td>

                    <td>

                        <strong>

                            Period
                            ${escapeHtml(
                                item.periodNo || "-"
                            )}

                        </strong>

                    </td>

                    <td>

                        ${escapeHtml(
                            item.startTime || "-"
                        )}

                        -

                        ${escapeHtml(
                            item.endTime || "-"
                        )}

                    </td>

                    <td>

                        ${escapeHtml(
                            item.subject || "-"
                        )}

                    </td>

                    <td>

                        ${escapeHtml(
                            item.teacher || "-"
                        )}

                    </td>

                    <td>

                        ${escapeHtml(
                            item.room || "-"
                        )}

                    </td>

                    <td>

                        <button
                            class="danger action-btn"
                            onclick="deletePeriod('${item.id}')"
                        >

                            Delete

                        </button>

                    </td>

                </tr>

            `;

        }).join("");

}


/* =========================================
   DELETE SYLLABUS
========================================= */

window.deleteSyllabus =
async function(id){

    if(
        !confirm(
            "Syllabus delete करना है?"
        )
    ) return;


    try{

        await deleteDoc(
            doc(
                db,
                "syllabus",
                id
            )
        );


        showMessage(
            "Syllabus deleted.",
            "success"
        );


        await loadData();


    }catch(error){

        showMessage(
            error.message,
            "error"
        );

    }

};


/* =========================================
   DELETE TEACHER ASSIGNMENT
========================================= */

window.deleteTeacher =
async function(id){

    if(
        !confirm(
            "Class teacher record delete करना है?"
        )
    ) return;


    try{

        await deleteDoc(
            doc(
                db,
                "classTeachers",
                id
            )
        );


        showMessage(
            "Class teacher assignment deleted.",
            "success"
        );


        await loadData();


    }catch(error){

        showMessage(
            error.message,
            "error"
        );

    }

};


/* =========================================
   DELETE ROOM
========================================= */

window.deleteRoom =
async function(id){

    if(
        !confirm(
            "Room record delete करना है?"
        )
    ) return;


    try{

        await deleteDoc(
            doc(
                db,
                "classRooms",
                id
            )
        );


        showMessage(
            "Room deleted.",
            "success"
        );


        await loadData();


    }catch(error){

        showMessage(
            error.message,
            "error"
        );

    }

};


/* =========================================
   DELETE PERIOD
========================================= */

window.deletePeriod =
async function(id){

    if(
        !confirm(
            "Period delete करना है?"
        )
    ) return;


    try{

        await deleteDoc(
            doc(
                db,
                "classPeriods",
                id
            )
        );


        showMessage(
            "Period deleted.",
            "success"
        );


        await loadData();


    }catch(error){

        showMessage(
            error.message,
            "error"
        );

    }

};


/* =========================================
   CLEAR FORMS
========================================= */

function clearSyllabus(){

    document.getElementById(
        "syllabusClass"
    ).value = "";


    document.getElementById(
        "syllabusSubject"
    ).value = "";


    document.getElementById(
        "chapter"
    ).value = "";


    document.getElementById(
        "syllabusDetails"
    ).value = "";

}


function clearTeacher(){

    document.getElementById(
        "teacherClass"
    ).value = "";


    document.getElementById(
        "teacherSelect"
    ).value = "";


    document.getElementById(
        "assignedTeacherMobile"
    ).value = "";

}


function clearRoom(){

    document.getElementById(
        "roomClass"
    ).value = "";


    document.getElementById(
        "roomNo"
    ).value = "";


    document.getElementById(
        "roomName"
    ).value = "";

}


function clearPeriod(){

    document.getElementById(
        "periodClass"
    ).value = "";


    document.getElementById(
        "periodDay"
    ).value = "";


    document.getElementById(
        "periodNo"
    ).value = "";


    document.getElementById(
        "startTime"
    ).value = "";


    document.getElementById(
        "endTime"
    ).value = "";


    document.getElementById(
        "periodSubject"
    ).value = "";


    document.getElementById(
        "periodTeacher"
    ).value = "";


    document.getElementById(
        "periodRoom"
    ).value = "";

}


/* =========================================
   STATS
========================================= */

function updateStats(){

    const totalTeachers =
        document.getElementById(
            "totalTeachers"
        );


    const totalClassTeachers =
        document.getElementById(
            "totalClassTeachers"
        );


    const totalPeriods =
        document.getElementById(
            "totalPeriods"
        );


    const totalSyllabus =
        document.getElementById(
            "totalSyllabus"
        );


    if(totalTeachers){

        totalTeachers.textContent =
            teachers.length;

    }


    if(totalClassTeachers){

        totalClassTeachers.textContent =
            teacherRecords.length;

    }


    if(totalPeriods){

        totalPeriods.textContent =
            periodRecords.length;

    }


    if(totalSyllabus){

        totalSyllabus.textContent =
            syllabusRecords.length;

    }

}


/* =========================================
   TABS
========================================= */

document
.querySelectorAll(".tab")
.forEach(button => {

    button.addEventListener(
        "click",
        () => {

            document
            .querySelectorAll(".tab")
            .forEach(
                b =>
                    b.classList.remove(
                        "active"
                    )
            );


            document
            .querySelectorAll(".section")
            .forEach(
                section =>
                    section.classList.remove(
                        "active"
                    )
            );


            button.classList.add(
                "active"
            );


            const section =
                document.getElementById(
                    button.dataset.tab
                );


            if(section){

                section.classList.add(
                    "active"
                );

            }

        }
    );

});


/* =========================================
   FILTER EVENTS
========================================= */

document
.getElementById("syllabusFilter")
.addEventListener(
    "change",
    renderSyllabus
);


document
.getElementById("periodFilter")
.addEventListener(
    "change",
    renderPeriods
);


/* =========================================
   CLEAR EVENTS
========================================= */

document
.getElementById("clearSyllabus")
.addEventListener(
    "click",
    clearSyllabus
);


document
.getElementById("clearTeacher")
.addEventListener(
    "click",
    clearTeacher
);


document
.getElementById("clearRoom")
.addEventListener(
    "click",
    clearRoom
);


document
.getElementById("clearPeriod")
.addEventListener(
    "click",
    clearPeriod
);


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
   BACK DASHBOARD
========================================= */

document
.getElementById("backBtn")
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


function compareClasses(a,b){

    const A =
        String(a || "");


    const B =
        String(b || "");


    const nA =
        parseInt(
            A.replace(/\D/g,"")
        );


    const nB =
        parseInt(
            B.replace(/\D/g,"")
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


function escapeHtml(value){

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


    if(!message) return;


    message.textContent =
        text;


    message.className =
        "message " +
        (
            type === "error"
            ? "error-message"
            : "success-message"
        );


    message.style.display =
        "block";


    setTimeout(
        () => {

            message.style.display =
                "none";

        },
        4000
    );

}


function showLoading(){

    const teachersTable =
        document.getElementById(
            "teachersTable"
        );


    if(teachersTable){

        teachersTable.innerHTML = `

            <tr>

                <td
                    colspan="7"
                    class="loading"
                >

                    ⏳ Teacher Panel से
                    teachers load हो रहे हैं...

                </td>

            </tr>

        `;

    }

}


function showErrorRows(){

    const teachersTable =
        document.getElementById(
            "teachersTable"
        );


    if(teachersTable){

        teachersTable.innerHTML = `

            <tr>

                <td
                    colspan="7"
                    class="empty"
                >

                    ⚠️ Teacher data load नहीं हो सका।
                    Browser Console check करें।

                </td>

            </tr>

        `;

    }

}