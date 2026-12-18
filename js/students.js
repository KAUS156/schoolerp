import { auth, db, authPersistence } from "../firebase.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
    collection,
    getDocs
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


let students = [];


/* ================================
   ELEMENTS
================================ */

const table = document.getElementById("studentsTable");
const classFilter = document.getElementById("classFilter");
const admissionSearch = document.getElementById("admissionSearch");
const nameSearch = document.getElementById("nameSearch");
const refreshBtn = document.getElementById("refreshBtn");

const profile = document.getElementById("profile");
const closeProfile = document.getElementById("closeProfile");


/* ================================
   AUTH
================================ */

await authPersistence;

onAuthStateChanged(auth, async user => {

    if (!user) {

        window.location.replace("./login.html");

        return;
    }

    console.log("Students page user:", user.email);

    await loadStudents();

});


/* ================================
   LOAD STUDENTS
================================ */

async function loadStudents(){

    table.innerHTML = `
        <tr>
            <td colspan="8" class="loading">
                🔄 Firebase से students load हो रहे हैं...
            </td>
        </tr>
    `;

    try{

        const snapshot =
            await getDocs(
                collection(db,"students")
            );

        students = snapshot.docs.map(doc => ({
            id:doc.id,
            ...doc.data()
        }));

        console.log(
            "Students loaded:",
            students.length
        );

        populateClasses();

        renderStudents();

        updateStats();

    }catch(error){

        console.error(
            "Students loading error:",
            error
        );

        table.innerHTML = `
            <tr>
                <td colspan="8" class="empty">

                    ⚠️ Students load नहीं हो सके।

                    <br><br>

                    ${escapeHtml(error.message)}

                </td>
            </tr>
        `;

    }

}


/* ================================
   CLASS DROPDOWN
================================ */

function populateClasses(){

    const classes = [
        ...new Set(
            students
                .map(s =>
                    getField(
                        s,
                        [
                            "className",
                            "class",
                            "standard"
                        ]
                    )
                )
                .filter(Boolean)
        )
    ];

    classes.sort(
        compareClasses
    );

    classFilter.innerHTML = `
        <option value="">
            All Classes
        </option>
    `;

    classes.forEach(className => {

        const option =
            document.createElement("option");

        option.value = className;

        option.textContent =
            "Class " + className;

        classFilter.appendChild(option);

    });

}


/* ================================
   RENDER STUDENTS
================================ */

function renderStudents(){

    const selectedClass =
        classFilter.value
            .toLowerCase()
            .trim();

    const admission =
        admissionSearch.value
            .toLowerCase()
            .trim();

    const name =
        nameSearch.value
            .toLowerCase()
            .trim();


    let filtered =
        students.filter(student => {

            const studentClass =
                String(
                    getField(
                        student,
                        [
                            "className",
                            "class",
                            "standard"
                        ]
                    )
                )
                .toLowerCase()
                .trim();

            const admissionNo =
                String(
                    getField(
                        student,
                        [
                            "admissionNo",
                            "admissionNumber",
                            "admission"
                        ]
                    )
                )
                .toLowerCase()
                .trim();

            const studentName =
                String(
                    getField(
                        student,
                        [
                            "studentName",
                            "name",
                            "fullName"
                        ]
                    )
                )
                .toLowerCase()
                .trim();


            const classMatch =
                !selectedClass ||
                studentClass === selectedClass;

            const admissionMatch =
                !admission ||
                admissionNo.includes(admission);

            const nameMatch =
                !name ||
                studentName.includes(name);


            return (
                classMatch &&
                admissionMatch &&
                nameMatch
            );

        });


    filtered.sort((a,b) => {

        const classA =
            String(
                getField(
                    a,
                    [
                        "className",
                        "class",
                        "standard"
                    ]
                )
            );

        const classB =
            String(
                getField(
                    b,
                    [
                        "className",
                        "class",
                        "standard"
                    ]
                )
            );

        return compareClasses(
            classA,
            classB
        );

    });


    document.getElementById(
        "resultCount"
    ).textContent =
        ` (${filtered.length} students)`;


    if(!filtered.length){

        table.innerHTML = `
            <tr>
                <td colspan="8" class="empty">

                    🎓 No student found.

                </td>
            </tr>
        `;

        return;

    }


    table.innerHTML =
        filtered.map(student => {

            const admissionNo =
                getField(
                    student,
                    [
                        "admissionNo",
                        "admissionNumber",
                        "admission"
                    ]
                ) || "-";


            const studentName =
                getField(
                    student,
                    [
                        "studentName",
                        "name",
                        "fullName"
                    ]
                ) || "-";


            const father =
                getField(
                    student,
                    [
                        "fatherName",
                        "father"
                    ]
                ) || "-";


            const className =
                getField(
                    student,
                    [
                        "className",
                        "class",
                        "standard"
                    ]
                ) || "-";


            const session =
                getField(
                    student,
                    [
                        "session",
                        "academicSession"
                    ]
                ) || "-";


            const mobile =
                getField(
                    student,
                    [
                        "mobile",
                        "phone",
                        "contact"
                    ]
                ) || "-";


            const due =
                getDue(student);


            return `

                <tr>

                    <td>
                        <span class="admission">
                            ${escapeHtml(admissionNo)}
                        </span>
                    </td>

                    <td>
                        <span class="student-name">
                            ${escapeHtml(studentName)}
                        </span>
                    </td>

                    <td>
                        ${escapeHtml(father)}
                    </td>

                    <td>
                        Class ${escapeHtml(className)}
                    </td>

                    <td>
                        ${escapeHtml(session)}
                    </td>

                    <td>
                        ${escapeHtml(mobile)}
                    </td>

                    <td>
                        <strong>
                            ${money(due)}
                        </strong>
                    </td>

                    <td>

                        <button
                            class="view-btn"
                            data-id="${student.id}"
                        >
                            👤 View Profile
                        </button>

                    </td>

                </tr>

            `;

        }).join("");


    document
        .querySelectorAll(".view-btn")
        .forEach(button => {

            button.addEventListener(
                "click",
                () => {

                    const student =
                        students.find(
                            s =>
                                s.id ===
                                button.dataset.id
                        );

                    if(student){

                        showProfile(student);

                    }

                }
            );

        });

}


/* ================================
   SHOW PROFILE
================================ */

function showProfile(student){

    profile.style.display = "block";

    document.getElementById(
        "profileName"
    ).textContent =
        getField(
            student,
            [
                "studentName",
                "name",
                "fullName"
            ]
        ) || "Student";


    document.getElementById(
        "profileAdmission"
    ).textContent =
        "Admission No: " +
        (
            getField(
                student,
                [
                    "admissionNo",
                    "admissionNumber",
                    "admission"
                ]
            ) || "-"
        );


    document.getElementById(
        "pFather"
    ).textContent =
        getField(
            student,
            [
                "fatherName",
                "father"
            ]
        ) || "-";


    document.getElementById(
        "pMother"
    ).textContent =
        getField(
            student,
            [
                "motherName",
                "mother"
            ]
        ) || "-";


    document.getElementById(
        "pDob"
    ).textContent =
        formatDate(
            getField(
                student,
                [
                    "dob",
                    "dateOfBirth"
                ]
            )
        );


    document.getElementById(
        "pGender"
    ).textContent =
        getField(
            student,
            [
                "gender",
                "sex"
            ]
        ) || "-";


    document.getElementById(
        "pClass"
    ).textContent =
        getField(
            student,
            [
                "className",
                "class",
                "standard"
            ]
        ) || "-";


    document.getElementById(
        "pSession"
    ).textContent =
        getField(
            student,
            [
                "session",
                "academicSession"
            ]
        ) || "-";


    document.getElementById(
        "pMobile"
    ).textContent =
        getField(
            student,
            [
                "mobile",
                "phone",
                "contact"
            ]
        ) || "-";


    document.getElementById(
        "pEmail"
    ).textContent =
        getField(
            student,
            [
                "email"
            ]
        ) || "-";


    document.getElementById(
        "pCategory"
    ).textContent =
        getField(
            student,
            [
                "category",
                "casteCategory"
            ]
        ) || "-";


    document.getElementById(
        "pAdmissionDate"
    ).textContent =
        formatDate(
            getField(
                student,
                [
                    "admissionDate",
                    "dateOfAdmission"
                ]
            )
        );


    const total =
        getTotalFee(student);

    const paid =
        Number(
            student.paidFee || 0
        );

    const due =
        Math.max(
            0,
            Number(
                student.dueFee !== undefined
                    ? student.dueFee
                    : total - paid
            ) || 0
        );


    document.getElementById(
        "pTotalFee"
    ).textContent =
        money(total);


    document.getElementById(
        "pPaidFee"
    ).textContent =
        money(paid);


    document.getElementById(
        "pDueFee"
    ).textContent =
        money(due);


    document.getElementById(
        "pPaymentMode"
    ).textContent =
        getField(
            student,
            [
                "paymentMode",
                "mode"
            ]
        ) || "-";


    document.getElementById(
        "pAddress"
    ).textContent =
        getField(
            student,
            [
                "address",
                "fullAddress"
            ]
        ) || "-";


    const photo =
        getField(
            student,
            [
                "photoURL",
                "photoUrl",
                "photo",
                "image"
            ]
        );


    document.getElementById(
        "profilePhoto"
    ).src =
        photo ||
        "data:image/svg+xml;charset=UTF-8," +
        encodeURIComponent(`
            <svg xmlns="http://www.w3.org/2000/svg"
                 width="90"
                 height="90">
                <rect width="100%"
                      height="100%"
                      fill="#e2e8f0"/>
                <text x="50%"
                      y="50%"
                      dominant-baseline="middle"
                      text-anchor="middle"
                      font-size="35">
                    👤
                </text>
            </svg>
        `);


    profile.scrollIntoView({
        behavior:"smooth",
        block:"start"
    });

}


/* ================================
   STATS
================================ */

function updateStats(){

    document.getElementById(
        "totalStudents"
    ).textContent =
        students.length;


    const active =
        students.filter(
            student =>
                String(
                    student.status || ""
                ).toLowerCase() !== "inactive"
        ).length;


    document.getElementById(
        "activeStudents"
    ).textContent =
        active;


    let due = 0;

    students.forEach(student => {

        due += getDue(student);

    });


    document.getElementById(
        "totalDue"
    ).textContent =
        money(due);


    document.getElementById(
        "selectedClass"
    ).textContent =
        classFilter.value
            ? "Class " + classFilter.value
            : "All";

}


/* ================================
   FEE
================================ */

function getTotalFee(student){

    if(
        student.totalFee !== undefined &&
        student.totalFee !== null &&
        student.totalFee !== ""
    ){

        return Number(
            student.totalFee
        ) || 0;

    }


    return (

        Number(
            student.admissionFee || 0
        ) +

        Number(
            student.annualFee || 0
        ) +

        Number(
            student.tuitionFee || 0
        ) +

        Number(
            student.transportFee || 0
        ) +

        Number(
            student.otherFee || 0
        )

    );

}


function getDue(student){

    if(
        student.dueFee !== undefined &&
        student.dueFee !== null &&
        student.dueFee !== ""
    ){

        return Math.max(
            0,
            Number(
                student.dueFee
            ) || 0
        );

    }


    const total =
        getTotalFee(student);

    const paid =
        Number(
            student.paidFee || 0
        );


    return Math.max(
        0,
        total - paid
    );

}


/* ================================
   HELPERS
================================ */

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


function money(value){

    return "₹" +
        Number(
            value || 0
        ).toLocaleString(
            "en-IN"
        );

}


function formatDate(value){

    if(!value) return "-";

    try{

        if(
            typeof value === "object" &&
            value.toDate
        ){

            return value
                .toDate()
                .toLocaleDateString(
                    "en-IN"
                );

        }

        const d =
            new Date(value);

        if(
            isNaN(
                d.getTime()
            )
        ){

            return String(value);

        }

        return d.toLocaleDateString(
            "en-IN"
        );

    }catch{

        return String(value);

    }

}


function compareClasses(a,b){

    const numA =
        parseInt(
            String(a)
                .replace(/\D/g,"")
        );

    const numB =
        parseInt(
            String(b)
                .replace(/\D/g,"")
        );


    if(
        !isNaN(numA) &&
        !isNaN(numB)
    ){

        return numA - numB;

    }

    return String(a)
        .localeCompare(
            String(b),
            undefined,
            {
                numeric:true
            }
        );

}


function escapeHtml(value){

    return String(value)
        .replaceAll("&","&amp;")
        .replaceAll("<","&lt;")
        .replaceAll(">","&gt;")
        .replaceAll('"',"&quot;")
        .replaceAll("'","&#039;");

}


/* ================================
   EVENTS
================================ */

classFilter.addEventListener(
    "change",
    () => {

        renderStudents();

        updateStats();

    }
);


admissionSearch.addEventListener(
    "input",
    renderStudents
);


nameSearch.addEventListener(
    "input",
    renderStudents
);


refreshBtn.addEventListener(
    "click",
    loadStudents
);


closeProfile.addEventListener(
    "click",
    () => {

        profile.style.display =
            "none";

    }
);