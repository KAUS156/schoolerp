// js/admin.js

import {
    auth,
    db
} from "../firebase.js";

import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
    collection,
    getDocs
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


/* =====================================================
   ELEMENTS
===================================================== */

const loading = document.getElementById("loading");
const dashboard = document.getElementById("dashboard");
const logoutButton = document.getElementById("logoutButton");
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");


/* =====================================================
   HELPERS
===================================================== */

function money(value) {

    const amount = Number(value || 0);

    return "₹" + amount.toLocaleString("en-IN");
}


function number(value) {

    return Number(value || 0)
        .toLocaleString("en-IN");
}


function todayString() {

    const date = new Date();

    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


function formatDate(value) {

    if (!value) {
        return "-";
    }

    try {

        if (
            typeof value === "object" &&
            value.toDate
        ) {

            return value
                .toDate()
                .toLocaleDateString("en-IN");
        }

        const date = new Date(value);

        if (isNaN(date.getTime())) {
            return String(value);
        }

        return date.toLocaleDateString("en-IN");

    } catch {

        return String(value);
    }
}


function getField(data, fields) {

    for (const field of fields) {

        if (
            data[field] !== undefined &&
            data[field] !== null &&
            data[field] !== ""
        ) {

            return data[field];
        }
    }

    return "";
}


/* =====================================================
   SAFE FIRESTORE GET
===================================================== */

async function getCollection(name) {

    try {

        const snapshot = await getDocs(
            collection(db, name)
        );

        return snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

    } catch (error) {

        console.error(
            `Collection ${name} error:`,
            error
        );

        // Do not silently treat a Firestore permission/network error
        // as an empty collection; surface it so the dashboard cannot
        // display misleading zero/student/fee totals.
        throw error;
    }
}


/* =====================================================
   AUTHENTICATION
===================================================== */

onAuthStateChanged(
    auth,
    async (user) => {

        if (!user) {

            window.location.replace(
                "./login.html"
            );

            return;
        }


        console.log(
            "Admin authenticated:",
            user.email
        );


        /* User email */

        const userEmail =
            document.getElementById(
                "userEmail"
            );

        if (userEmail) {

            userEmail.textContent =
                user.email || "";
        }


        /* Avatar */

        const avatar =
            document.querySelector(
                ".avatar"
            );

        if (
            avatar &&
            user.email
        ) {

            avatar.textContent =
                user.email
                    .charAt(0)
                    .toUpperCase();
        }


        try {

            await loadDashboard();

            /*
               IMPORTANT:
               Safe check prevents:
               Cannot read properties of null
               (reading 'style')
            */

            if (loading) {

                loading.style.display =
                    "none";
            }


            if (dashboard) {

                dashboard.style.display =
                    "block";
            }

        } catch (error) {

            console.error(
                "Dashboard loading error:",
                error
            );


            if (loading) {

                loading.innerHTML = `
                    <div style="
                        background:#fff;
                        padding:25px;
                        border-radius:15px;
                        text-align:center;
                        max-width:420px;
                        margin:auto;
                        box-shadow:0 10px 30px rgba(0,0,0,.1);
                    ">

                        <div style="
                            font-size:40px;
                            margin-bottom:10px;
                        ">
                            ⚠️
                        </div>

                        <strong>
                            Dashboard data load नहीं हो सका।
                        </strong>

                        <div style="
                            color:#dc2626;
                            font-size:12px;
                            margin-top:8px;
                        ">
                            ${error.message || ""}
                        </div>

                    </div>
                `;

                loading.style.display =
                    "flex";
            }
        }

    }
);


/* =====================================================
   LOAD DASHBOARD
===================================================== */

async function loadDashboard() {

    /*
       Firebase collections
    */

    const students =
        await getCollection(
            "students"
        );


    const admissions =
        await getCollection(
            "admissions"
        );


    const attendance =
        await getCollection(
            "attendance"
        );


    const payments =
        await getCollection(
            "feePayments"
        );


    const demands =
        await getCollection(
            "feeDemands"
        );


    const teachers =
        await getCollection(
            "teachers"
        );


    console.log(
        "Students:",
        students.length
    );

    console.log(
        "Admissions:",
        admissions.length
    );

    console.log(
        "Attendance:",
        attendance.length
    );

    console.log(
        "Fee Payments:",
        payments.length
    );

    console.log(
        "Fee Demands:",
        demands.length
    );

    console.log(
        "Teachers:",
        teachers.length
    );


    /* =================================================
       TOTAL STUDENTS
    ================================================= */

    setText(
        "totalStudents",
        number(
            students.length
        )
    );


    /* =================================================
       TOTAL TEACHERS
    ================================================= */

    setText(
        "totalTeachers",
        number(
            teachers.length
        )
    );


    /* =================================================
       ADMISSIONS
    ================================================= */

    /*
       If admissions collection exists,
       show its count.

       Otherwise today's student admissions.
    */

    let admissionCount =
        admissions.length;


    if (
        admissionCount === 0 &&
        students.length > 0
    ) {

        admissionCount =
            students.filter(
                student => {

                    const date =
                        getField(
                            student,
                            [
                                "admissionDate",
                                "date",
                                "createdDate"
                            ]
                        );

                    return isTodayValue(
                        date
                    );
                }
            ).length;
    }


    setText(
        "newAdmissions",
        number(
            admissionCount
        )
    );


    /* =================================================
       ATTENDANCE
    ================================================= */

    const att =
        calculateTodayAttendance(
            attendance
        );


    setText(
        "presentToday",
        number(
            att.present
        )
    );


    setText(
        "absentToday",
        number(
            att.absent
        )
    );


    setText(
        "attPresent",
        number(
            att.present
        )
    );


    setText(
        "attAbsent",
        number(
            att.absent
        )
    );


    setText(
        "attLeave",
        number(
            att.leave
        )
    );


    const attendanceRate =
        calculatePercentage(
            att.present,
            att.present +
            att.absent +
            att.leave
        );


    setText(
        "attendancePercent",
        attendanceRate + "%"
    );


    setText(
        "attendanceRateText",
        attendanceRate + "%"
    );


    /*
       Attendance progress bar
    */

    const progress =
        document.getElementById(
            "attendanceProgress"
        );


    if (progress) {

        progress.style.width =
            attendanceRate + "%";
    }


    /* =================================================
       FEES
    ================================================= */

    const feeData =
        calculateFees(
            demands,
            payments,
            students
        );


    /*
       Fee Demand
    */

    setText(
        "feeDemand",
        money(
            feeData.demand
        )
    );


    /*
       Fee Collection
    */

    setText(
        "feeCollection",
        money(
            feeData.collection
        )
    );


    /*
       Fee Due
    */

    setText(
        "feeDue",
        money(
            feeData.due
        )
    );


    /*
       Today's Collection
    */

    setText(
        "todayCollection",
        money(
            feeData.today
        )
    );


    /*
       Top card - Due
    */

    setText(
        "totalDue",
        money(
            feeData.due
        )
    );


    /*
       Top card - Collection
    */

    setText(
        "totalCollection",
        money(
            feeData.collection
        )
    );


    /* =================================================
       RECENT STUDENTS
    ================================================= */

    renderStudents(
        students
    );


    /* =================================================
       RECENT PAYMENTS
    ================================================= */

    renderPayments(
        payments
    );


    /* =================================================
       DATE
    ================================================= */

    const todayText =
        document.getElementById(
            "todayText"
        );


    if (todayText) {

        todayText.textContent =
            new Date()
                .toLocaleDateString(
                    "en-IN",
                    {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric"
                    }
                );
    }

}


/* =====================================================
   SET TEXT
===================================================== */

function setText(
    id,
    value
) {

    const element =
        document.getElementById(id);


    if (element) {

        element.textContent =
            value;
    }

}


/* =====================================================
   ATTENDANCE CALCULATION
===================================================== */

function calculateTodayAttendance(
    records
) {

    const today =
        todayString();

    let present = 0;
    let absent = 0;
    let leave = 0;


    records.forEach(
        record => {

            const date =
                getField(
                    record,
                    [
                        "date",
                        "attendanceDate",
                        "day"
                    ]
                );


            /*
               Check date
            */

            let isToday = false;


            if (
                date &&
                typeof date === "object" &&
                date.toDate
            ) {

                try {

                    isToday =
                        date
                            .toDate()
                            .toISOString()
                            .slice(0, 10) ===
                        today;

                } catch {
                    isToday = false;
                }

            } else {

                isToday =
                    String(date)
                        .slice(0, 10) ===
                    today;
            }


            if (!isToday) {

                return;
            }


            /*
               Case 1:
               One attendance document = one student
            */

            const status =
                String(
                    getField(
                        record,
                        [
                            "status",
                            "attendance",
                            "present"
                        ]
                    )
                ).toLowerCase();


            if (
                status === "present" ||
                status === "p" ||
                status === "true"
            ) {

                present++;

            }

            else if (
                status === "absent" ||
                status === "a" ||
                status === "false"
            ) {

                absent++;

            }

            else if (
                status === "leave" ||
                status === "l"
            ) {

                leave++;

            }


            /*
               Case 2:
               Attendance document contains students[]
            */

            if (
                Array.isArray(
                    record.students
                )
            ) {

                record.students.forEach(
                    student => {

                        const studentStatus =
                            String(
                                getField(
                                    student,
                                    [
                                        "status",
                                        "attendance",
                                        "present"
                                    ]
                                )
                            ).toLowerCase();


                        if (
                            studentStatus === "present" ||
                            studentStatus === "p" ||
                            studentStatus === "true"
                        ) {

                            present++;

                        }

                        else if (
                            studentStatus === "absent" ||
                            studentStatus === "a" ||
                            studentStatus === "false"
                        ) {

                            absent++;

                        }

                        else if (
                            studentStatus === "leave" ||
                            studentStatus === "l"
                        ) {

                            leave++;

                        }

                    }
                );
            }

        }
    );


    return {
        present,
        absent,
        leave
    };

}


/* =====================================================
   STUDENT FEE TOTAL
===================================================== */

function getStudentFeeTotal(
    student
) {

    if (!student) {
        return 0;
    }


    /*
       First preference:
       totalFee
    */

    if (
        student.totalFee !== undefined &&
        student.totalFee !== null &&
        student.totalFee !== ""
    ) {

        return Number(
            student.totalFee
        ) || 0;
    }


    /*
       Otherwise add individual fees
    */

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


/* =====================================================
   FEE CALCULATION
===================================================== */

function calculateFees(
    demands,
    payments,
    students = []
) {

    // No student records means there can be no current student fee dues.
    // Ignore orphaned/stale feeDemands and feePayments in this case.
    if (!Array.isArray(students) || students.length === 0) {
        return {
            demand: 0,
            collection: 0,
            due: 0,
            today: 0
        };
    }

    let demand = 0;

    let collection = 0;

    let today = 0;


    /* =================================================
       DEMAND FROM feeDemands
    ================================================= */

    demands.forEach(
        item => {

            demand += Number(
                getField(
                    item,
                    [
                        "amount",
                        "demandAmount",
                        "total",
                        "totalAmount",
                        "netAmount"
                    ]
                ) || 0
            );

        }
    );


    /*
       If feeDemands empty,
       calculate demand from students.
    */

    if (
        demand === 0 &&
        students.length > 0
    ) {

        students.forEach(
            student => {

                demand +=
                    getStudentFeeTotal(
                        student
                    );

            }
        );
    }


    /* =================================================
       COLLECTION FROM feePayments
    ================================================= */

    payments.forEach(
        item => {

            const amount =
                Number(
                    getField(
                        item,
                        [
                            "amount",
                            "paidAmount",
                            "paymentAmount",
                            "total"
                        ]
                    ) || 0
                );


            collection += amount;


            const date =
                getField(
                    item,
                    [
                        "date",
                        "paymentDate",
                        "createdAt"
                    ]
                );


            if (
                isTodayValue(
                    date
                )
            ) {

                today += amount;
            }

        }
    );


    /*
       If feePayments empty,
       use students.paidFee
    */

    if (
        collection === 0 &&
        students.length > 0
    ) {

        students.forEach(
            student => {

                collection +=
                    Number(
                        student.paidFee || 0
                    );

            }
        );
    }


    /* =================================================
       TOTAL DUE
    ================================================= */

    let studentDue = 0;


    if (students.length > 0) {

        students.forEach(
            student => {

                /*
                   If dueFee already exists,
                   use it.
                */

                if (
                    student.dueFee !== undefined &&
                    student.dueFee !== null &&
                    student.dueFee !== ""
                ) {

                    studentDue +=
                        Math.max(
                            0,
                            Number(
                                student.dueFee
                            ) || 0
                        );

                }

                else {

                    /*
                       Otherwise:
                       totalFee - paidFee
                    */

                    const totalFee =
                        getStudentFeeTotal(
                            student
                        );

                    const paidFee =
                        Number(
                            student.paidFee || 0
                        );


                    studentDue +=
                        Math.max(
                            0,
                            totalFee -
                            paidFee
                        );
                }

            }
        );

    }

    else {

        /*
           Fallback:
           Demand - Collection
        */

        studentDue =
            Math.max(
                0,
                demand -
                collection
            );
    }


    return {

        demand,

        collection,

        due: studentDue,

        today

    };

}


/* =====================================================
   DATE CHECK
===================================================== */

function isTodayValue(
    value
) {

    if (!value) {
        return false;
    }


    const today =
        todayString();


    try {

        if (
            typeof value === "object" &&
            value.toDate
        ) {

            const d =
                value.toDate();


            const year =
                d.getFullYear();


            const month =
                String(
                    d.getMonth() + 1
                ).padStart(2, "0");


            const day =
                String(
                    d.getDate()
                ).padStart(2, "0");


            return (
                `${year}-${month}-${day}` ===
                today
            );
        }


        return String(value)
            .slice(0, 10) ===
            today;

    } catch {

        return false;
    }

}


/* =====================================================
   PERCENTAGE
===================================================== */

function calculatePercentage(
    numerator,
    denominator
) {

    if (!denominator) {
        return 0;
    }


    return Math.round(
        (
            numerator /
            denominator
        ) * 100
    );

}


/* =====================================================
   STUDENT TABLE
===================================================== */

function renderStudents(
    students
) {

    const tbody =
        document.getElementById(
            "recentStudents"
        );


    if (!tbody) {
        return;
    }


    if (!students.length) {

        tbody.innerHTML = `
            <tr>
                <td
                    colspan="3"
                    class="empty"
                >
                    अभी कोई student record नहीं है।
                </td>
            </tr>
        `;

        return;
    }


    /*
       Latest 5 records
    */

    const list =
        students
            .slice(-5)
            .reverse();


    tbody.innerHTML =
        list.map(
            student => {

                const name =
                    getField(
                        student,
                        [
                            "name",
                            "studentName",
                            "fullName"
                        ]
                    ) ||
                    "Unnamed Student";


                const className =
                    getField(
                        student,
                        [
                            "class",
                            "className",
                            "standard"
                        ]
                    ) ||
                    "-";


                const roll =
                    getField(
                        student,
                        [
                            "rollNo",
                            "roll",
                            "rollNumber"
                        ]
                    ) ||
                    "-";


                return `
                    <tr>

                        <td>
                            <span class="student-name">
                                ${escapeHtml(name)}
                            </span>
                        </td>

                        <td>
                            ${escapeHtml(className)}
                        </td>

                        <td>
                            ${escapeHtml(roll)}
                        </td>

                    </tr>
                `;

            }
        )
        .join("");

}


/* =====================================================
   PAYMENT TABLE
===================================================== */

function renderPayments(
    payments
) {

    const tbody =
        document.getElementById(
            "recentPayments"
        );


    if (!tbody) {
        return;
    }


    if (!payments.length) {

        tbody.innerHTML = `
            <tr>
                <td
                    colspan="3"
                    class="empty"
                >
                    अभी कोई fee payment record नहीं है।
                </td>
            </tr>
        `;

        return;
    }


    /*
       Latest 5 payments
    */

    const list =
        payments
            .slice(-5)
            .reverse();


    tbody.innerHTML =
        list.map(
            payment => {

                const student =
                    getField(
                        payment,
                        [
                            "studentName",
                            "name",
                            "student"
                        ]
                    ) ||
                    "Student";


                const mode =
                    getField(
                        payment,
                        [
                            "mode",
                            "paymentMode",
                            "method"
                        ]
                    ) ||
                    "-";


                const amount =
                    Number(
                        getField(
                            payment,
                            [
                                "amount",
                                "paidAmount",
                                "paymentAmount",
                                "total"
                            ]
                        ) || 0
                    );


                return `
                    <tr>

                        <td>
                            <span class="student-name">
                                ${escapeHtml(student)}
                            </span>
                        </td>

                        <td>
                            <span class="badge badge-green">
                                ${escapeHtml(mode)}
                            </span>
                        </td>

                        <td>
                            <strong>
                                ${money(amount)}
                            </strong>
                        </td>

                    </tr>
                `;

            }
        )
        .join("");

}


/* =====================================================
   ESCAPE HTML
===================================================== */

function escapeHtml(
    value
) {

    return String(value)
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


/* =====================================================
   LOGOUT
===================================================== */

if (logoutButton) {

    logoutButton.addEventListener(
        "click",
        async () => {

            try {

                await signOut(
                    auth
                );


                window.location.replace(
                    "./login.html"
                );

            } catch (error) {

                console.error(
                    "Logout error:",
                    error
                );


                alert(
                    "Logout failed: " +
                    error.message
                );
            }

        }
    );

}


/* =====================================================
   MOBILE MENU
===================================================== */

if (
    menuButton &&
    sidebar
) {

    menuButton.addEventListener(
        "click",
        () => {

            sidebar.classList.toggle(
                "open"
            );

        }
    );

}


/* =====================================================
   CLOSE MOBILE SIDEBAR
===================================================== */

document
    .querySelectorAll(
        ".nav-link"
    )
    .forEach(
        link => {

            link.addEventListener(
                "click",
                () => {

                    if (sidebar) {

                        sidebar.classList.remove(
                            "open"
                        );
                    }

                }
            );

        }
    );


/* =====================================================
   REFRESH DASHBOARD
===================================================== */

window.refreshDashboard =
    async function () {

        await loadDashboard();

    };