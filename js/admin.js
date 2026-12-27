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


function shortMoney(value) {

    const n = Number(value || 0);

    const abs = Math.abs(n);

    if (abs >= 10000000) {

        return "₹" +
            (n / 10000000)
                .toFixed(2)
                .replace(/\.00$/, "") +
            "Cr";
    }

    if (abs >= 100000) {

        return "₹" +
            (n / 100000)
                .toFixed(2)
                .replace(/\.00$/, "") +
            "L";
    }

    if (abs >= 1000) {

        return "₹" +
            (n / 1000)
                .toFixed(1)
                .replace(/\.0$/, "") +
            "K";
    }

    return money(n);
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


function getField(data, fields) {

    if (!data) {
        return "";
    }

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


function escapeHtml(value) {

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function isTodayValue(value) {

    if (!value) {
        return false;
    }

    const today = todayString();

    try {

        /* Firestore Timestamp */

        if (
            typeof value === "object" &&
            typeof value.toDate === "function"
        ) {

            const d = value.toDate();

            const year = d.getFullYear();

            const month = String(
                d.getMonth() + 1
            ).padStart(2, "0");

            const day = String(
                d.getDate()
            ).padStart(2, "0");

            return (
                `${year}-${month}-${day}` === today
            );
        }

        /* JS Date */

        if (value instanceof Date) {

            const d = value;

            const year = d.getFullYear();

            const month = String(
                d.getMonth() + 1
            ).padStart(2, "0");

            const day = String(
                d.getDate()
            ).padStart(2, "0");

            return (
                `${year}-${month}-${day}` === today
            );
        }

        /* ISO string / yyyy-mm-dd */

        return (
            String(value).slice(0, 10) === today
        );

    } catch {

        return false;
    }
}


function calculatePercentage(numerator, denominator) {

    if (!denominator) {
        return 0;
    }

    return Math.round(
        (numerator / denominator) * 100
    );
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

        // Surface permission/network errors instead of
        // showing misleading zero totals.
        throw error;
    }
}


/* =====================================================
   FEE HELPERS
===================================================== */

function getStudentFeeTotal(student) {

    if (!student) {
        return 0;
    }

    if (
        student.totalFee !== undefined &&
        student.totalFee !== null &&
        student.totalFee !== ""
    ) {

        return Number(student.totalFee) || 0;
    }

    return (
        Number(student.admissionFee || 0) +
        Number(student.annualFee || 0) +
        Number(student.tuitionFee || 0) +
        Number(student.transportFee || 0) +
        Number(student.otherFee || 0)
    );
}


function paymentAmount(item) {

    return Number(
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
}


function demandAmount(item) {

    return Number(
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


/*
    Builds a payment lookup keyed by student id
    (fallback: student name), so a payment entry
    immediately reduces that student's due.
*/
function buildPaymentLookup(payments) {

    const map = new Map();

    (payments || []).forEach(payment => {

        const amount = paymentAmount(payment);

        const id = getField(
            payment,
            [
                "studentId",
                "student_id",
                "studentDocId",
                "studentID"
            ]
        );

        const name = String(
            getField(
                payment,
                [
                    "studentName",
                    "name",
                    "student"
                ]
            ) || ""
        ).trim().toLowerCase();

        const key =
            id !== ""
                ? "id:" + String(id)
                : (name ? "name:" + name : "");

        if (!key) {
            return;
        }

        map.set(
            key,
            (map.get(key) || 0) + amount
        );
    });

    return function paidFor(student) {

        if (!student) {
            return 0;
        }

        const id = String(student.id || "");

        const name = String(
            getField(
                student,
                [
                    "name",
                    "studentName",
                    "fullName"
                ]
            ) || ""
        ).trim().toLowerCase();

        let total = 0;

        if (id) {
            total += map.get("id:" + id) || 0;
        }

        if (name) {
            total += map.get("name:" + name) || 0;
        }

        return total;
    };
}


/*
    Per-student outstanding due.

    KEY FIX:
    If a payment was recorded in feePayments but the
    student document's paidFee/dueFee was not updated,
    the old code kept showing the old due.
    Here we always subtract actual payments first.
*/
function computeStudentDue(student, paidFor) {

    if (!student) {
        return 0;
    }

    const totalFee = getStudentFeeTotal(student);

    const hasPaidField =
        student.paidFee !== undefined &&
        student.paidFee !== null &&
        student.paidFee !== "";

    const hasDueField =
        student.dueFee !== undefined &&
        student.dueFee !== null &&
        student.dueFee !== "";

    const paidField = Number(student.paidFee || 0);

    const paidPayments = paidFor(student);

    /* Case 1: totalFee is known — always recalculate */

    if (totalFee > 0) {

        const paid = Math.max(
            paidField,
            paidPayments
        );

        return Math.max(0, totalFee - paid);
    }

    /* Case 2: only dueFee is known */

    if (hasDueField) {

        const dueFee = Number(student.dueFee || 0);

        /*
            If paidFee is missing/zero but payments exist,
            paidFee was probably not synced, so reduce due
            by the actual payments.
        */

        const subtract =
            (!hasPaidField || paidField === 0)
                ? paidPayments
                : 0;

        return Math.max(0, dueFee - subtract);
    }

    return 0;
}


/* =====================================================
   FEE CALCULATION
===================================================== */

function calculateFees(
    demands,
    payments,
    students = []
) {

    // No students => ignore orphaned demand/payment docs.
    if (!Array.isArray(students) || students.length === 0) {

        return {
            demand: 0,
            collection: 0,
            due: 0,
            today: 0
        };
    }

    const paidFor = buildPaymentLookup(payments);

    /* ---------- DEMAND ---------- */

    let demandFromDemands = 0;

    (demands || []).forEach(item => {

        demandFromDemands += demandAmount(item);
    });

    let studentTotalSum = 0;

    students.forEach(student => {

        studentTotalSum += getStudentFeeTotal(student);
    });

    const demand =
        demandFromDemands > 0
            ? demandFromDemands
            : studentTotalSum;

    /* ---------- COLLECTION ---------- */

    let collectionFromPayments = 0;

    let today = 0;

    (payments || []).forEach(item => {

        const amount = paymentAmount(item);

        collectionFromPayments += amount;

        const date = getField(
            item,
            [
                "date",
                "paymentDate",
                "createdAt",
                "timestamp"
            ]
        );

        if (isTodayValue(date)) {
            today += amount;
        }
    });

    let studentPaidSum = 0;

    students.forEach(student => {

        studentPaidSum += Number(student.paidFee || 0);
    });

    const collection =
        collectionFromPayments > 0
            ? collectionFromPayments
            : studentPaidSum;

    /* ---------- DUE ---------- */

    let due = 0;

    let hasFeeInfo = false;

    students.forEach(student => {

        const total =
            getStudentFeeTotal(student);

        const hasDueField =
            student.dueFee !== undefined &&
            student.dueFee !== null &&
            student.dueFee !== "";

        const hasPaidField =
            student.paidFee !== undefined &&
            student.paidFee !== null &&
            student.paidFee !== "";

        if (total > 0 || hasDueField || hasPaidField) {
            hasFeeInfo = true;
        }

        due += computeStudentDue(
            student,
            paidFor
        );
    });

    /*
        If students carry no fee fields at all,
        fall back to Demand − Collection.
    */

    if (!hasFeeInfo && demand > 0) {

        due = Math.max(0, demand - collection);
    }

    return {
        demand,
        collection,
        due,
        today
    };
}


/* =====================================================
   ATTENDANCE CALCULATION
===================================================== */

function calculateTodayAttendance(records) {

    let present = 0;
    let absent = 0;
    let leave = 0;

    const countStatus = (obj) => {

        const raw = getField(
            obj,
            [
                "status",
                "attendance",
                "present"
            ]
        );

        if (raw === true) {
            present++;
            return;
        }

        if (raw === false) {
            absent++;
            return;
        }

        const status = String(raw)
            .toLowerCase()
            .trim();

        if (!status) {
            return;
        }

        if (
            status === "present" ||
            status === "p" ||
            status === "true" ||
            status === "1" ||
            status === "yes"
        ) {

            present++;

        } else if (
            status === "absent" ||
            status === "a" ||
            status === "false" ||
            status === "0" ||
            status === "no"
        ) {

            absent++;

        } else if (
            status === "leave" ||
            status === "l" ||
            status === "on leave"
        ) {

            leave++;
        }
    };

    (records || []).forEach(record => {

        const date = getField(
            record,
            [
                "date",
                "attendanceDate",
                "day"
            ]
        );

        if (!isTodayValue(date)) {
            return;
        }

        /*
            Case 2: document contains students[]
            (avoid double counting with top-level status)
        */

        if (
            Array.isArray(record.students) &&
            record.students.length > 0
        ) {

            record.students.forEach(countStatus);

        } else {

            /* Case 1: one document = one student */

            countStatus(record);
        }
    });

    return {
        present,
        absent,
        leave
    };
}


/* =====================================================
   CHARTS
===================================================== */

function defaultSession() {

    const el = document.querySelector(
        ".session-badge strong"
    );

    return (
        (el && el.textContent.trim()) ||
        "2026-27"
    );
}


function itemSession(item, fallback) {

    const s = getField(
        item,
        [
            "session",
            "academicSession",
            "sessionYear",
            "academicYear",
            "year",
            "sessionName"
        ]
    );

    return s !== ""
        ? String(s).trim()
        : fallback;
}


/*
    Overall fee chart:
    Demand / Collection / Due / Today
*/
function renderFeeChart(feeData) {

    const el = document.getElementById("feeChart");

    if (!el) {
        return;
    }

    const items = [
        {
            label: "Demand",
            value: feeData.demand,
            color: "#2563eb"
        },
        {
            label: "Collection",
            value: feeData.collection,
            color: "#16a34a"
        },
        {
            label: "Due",
            value: feeData.due,
            color: "#dc2626"
        },
        {
            label: "Today",
            value: feeData.today,
            color: "#f59e0b"
        }
    ];

    const max = Math.max(
        1,
        ...items.map(item => Number(item.value) || 0)
    );

    const MAX_BAR = 150;

    el.innerHTML = items.map(item => {

        const height = Math.max(
            4,
            Math.round(
                ((Number(item.value) || 0) / max) *
                MAX_BAR
            )
        );

        return `
            <div
                class="chart-col"
                title="${escapeHtml(item.label)}: ${money(item.value)}"
            >
                <div class="chart-value">
                    ${escapeHtml(shortMoney(item.value))}
                </div>

                <div class="chart-track">
                    <div
                        class="chart-bar"
                        style="
                            height:${height}px;
                            background:${item.color};
                        "
                    ></div>
                </div>

                <div class="chart-label">
                    ${escapeHtml(item.label)}
                </div>
            </div>
        `;
    }).join("");
}


/*
    Session-wise fee data.
    Groups demands / payments / students by session.
*/
function buildSessions(
    demands,
    payments,
    students,
    feeData
) {

    const fallback = defaultSession();

    const map = new Map();

    const ensure = (session) => {

        if (!map.has(session)) {

            map.set(session, {
                session,
                demand: 0,
                collection: 0,
                due: 0
            });
        }

        return map.get(session);
    };

    /* No students => single fallback group */

    if (!Array.isArray(students) || students.length === 0) {

        const g = ensure(fallback);

        g.demand = feeData.demand;
        g.collection = feeData.collection;
        g.due = feeData.due;

        return Array.from(map.values());
    }

    const paidFor = buildPaymentLookup(payments);

    let demandFromDemands = 0;

    (demands || []).forEach(item => {

        demandFromDemands += demandAmount(item);
    });

    const useStudentTotals =
        demandFromDemands === 0;

    /* Demands */

    (demands || []).forEach(item => {

        const g = ensure(
            itemSession(item, fallback)
        );

        g.demand += demandAmount(item);
    });

    /* Payments */

    (payments || []).forEach(item => {

        const g = ensure(
            itemSession(item, fallback)
        );

        g.collection += paymentAmount(item);
    });

    /* If no feeDemands, derive from students */

    if (useStudentTotals) {

        students.forEach(student => {

            const g = ensure(
                itemSession(student, fallback)
            );

            const total =
                getStudentFeeTotal(student);

            const paid = Math.max(
                Number(student.paidFee || 0),
                paidFor(student)
            );

            g.demand += total;

            g.collection += paid;

            g.due += computeStudentDue(
                student,
                paidFor
            );
        });

    } else {

        map.forEach(g => {

            g.due = Math.max(
                0,
                g.demand - g.collection
            );
        });
    }

    if (map.size === 0) {

        const g = ensure(fallback);

        g.demand = feeData.demand;
        g.collection = feeData.collection;
        g.due = feeData.due;
    }

    return Array.from(map.values())
        .sort((a, b) =>
            String(a.session)
                .localeCompare(String(b.session))
        );
}


function renderSessionChart(sessions) {

    const el = document.getElementById(
        "sessionChart"
    );

    if (!el) {
        return;
    }

    if (!sessions || sessions.length === 0) {

        el.innerHTML = `
            <div
                class="empty"
                style="width:100%"
            >
                कोई session data नहीं मिला।
            </div>
        `;

        return;
    }

    const max = Math.max(
        1,
        ...sessions.flatMap(s => [
            Number(s.demand) || 0,
            Number(s.collection) || 0,
            Number(s.due) || 0
        ])
    );

    const MAX_BAR = 130;

    el.innerHTML = sessions.map(s => {

        const bars = [
            {
                value: s.demand,
                color: "#2563eb",
                title: "Demand"
            },
            {
                value: s.collection,
                color: "#16a34a",
                title: "Collection"
            },
            {
                value: s.due,
                color: "#dc2626",
                title: "Due"
            }
        ].map(bar => {

            const height = Math.max(
                3,
                Math.round(
                    ((Number(bar.value) || 0) / max) *
                    MAX_BAR
                )
            );

            return `
                <div
                    class="chart-bar"
                    title="${bar.title}: ${money(bar.value)}"
                    style="
                        height:${height}px;
                        background:${bar.color};
                    "
                ></div>
            `;
        }).join("");

        return `
            <div class="chart-group">

                <div class="chart-group-bars">
                    ${bars}
                </div>

                <div class="chart-group-label">
                    ${escapeHtml(s.session)}
                </div>

                <div class="chart-group-sub">
                    Due: ${escapeHtml(shortMoney(s.due))}
                </div>

            </div>
        `;
    }).join("");
}


/* =====================================================
   SET TEXT
===================================================== */

function setText(id, value) {

    const element =
        document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


/* =====================================================
   STUDENT TABLE
===================================================== */

function renderStudents(students) {

    const tbody = document.getElementById(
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

    const list = students
        .slice(-5)
        .reverse();

    tbody.innerHTML = list.map(student => {

        const name =
            getField(
                student,
                [
                    "name",
                    "studentName",
                    "fullName"
                ]
            ) || "Unnamed Student";

        const className =
            getField(
                student,
                [
                    "class",
                    "className",
                    "standard"
                ]
            ) || "-";

        const roll =
            getField(
                student,
                [
                    "rollNo",
                    "roll",
                    "rollNumber"
                ]
            ) || "-";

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
    }).join("");
}


/* =====================================================
   PAYMENT TABLE
===================================================== */

function renderPayments(payments) {

    const tbody = document.getElementById(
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

    const list = payments
        .slice(-5)
        .reverse();

    tbody.innerHTML = list.map(payment => {

        const student =
            getField(
                payment,
                [
                    "studentName",
                    "name",
                    "student"
                ]
            ) || "Student";

        const mode =
            getField(
                payment,
                [
                    "mode",
                    "paymentMode",
                    "method"
                ]
            ) || "-";

        const amount = paymentAmount(payment);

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
    }).join("");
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
            document.getElementById("userEmail");

        if (userEmail) {
            userEmail.textContent =
                user.email || "";
        }

        /* Avatar */

        const avatar =
            document.querySelector(".avatar");

        if (avatar && user.email) {

            avatar.textContent =
                user.email
                    .charAt(0)
                    .toUpperCase();
        }

        try {

            await loadDashboard();

            if (loading) {
                loading.style.display = "none";
            }

            if (dashboard) {
                dashboard.style.display = "block";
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
                            ${escapeHtml(error.message || "")}
                        </div>

                    </div>
                `;

                loading.style.display = "flex";
            }
        }
    }
);


/* =====================================================
   LOAD DASHBOARD
===================================================== */

async function loadDashboard() {

    const [
        students,
        admissions,
        attendance,
        payments,
        demands,
        teachers
    ] = await Promise.all([
        getCollection("students"),
        getCollection("admissions"),
        getCollection("attendance"),
        getCollection("feePayments"),
        getCollection("feeDemands"),
        getCollection("teachers")
    ]);

    console.log("Students:", students.length);
    console.log("Admissions:", admissions.length);
    console.log("Attendance:", attendance.length);
    console.log("Fee Payments:", payments.length);
    console.log("Fee Demands:", demands.length);
    console.log("Teachers:", teachers.length);


    /* ---------- TOTAL STUDENTS ---------- */

    setText(
        "totalStudents",
        number(students.length)
    );


    /* ---------- TOTAL TEACHERS ---------- */

    setText(
        "totalTeachers",
        number(teachers.length)
    );


    /* ---------- ADMISSIONS ---------- */

    let admissionCount = admissions.length;

    if (
        admissionCount === 0 &&
        students.length > 0
    ) {

        admissionCount = students.filter(
            student => {

                const date = getField(
                    student,
                    [
                        "admissionDate",
                        "date",
                        "createdDate"
                    ]
                );

                return isTodayValue(date);
            }
        ).length;
    }

    setText(
        "newAdmissions",
        number(admissionCount)
    );


    /* ---------- ATTENDANCE ---------- */

    const att = calculateTodayAttendance(
        attendance
    );

    setText("presentToday", number(att.present));
    setText("absentToday", number(att.absent));

    setText("attPresent", number(att.present));
    setText("attAbsent", number(att.absent));
    setText("attLeave", number(att.leave));

    const attendanceRate = calculatePercentage(
        att.present,
        att.present + att.absent + att.leave
    );

    setText(
        "attendancePercent",
        attendanceRate + "%"
    );

    setText(
        "attendanceRateText",
        attendanceRate + "%"
    );

    const progress = document.getElementById(
        "attendanceProgress"
    );

    if (progress) {
        progress.style.width =
            attendanceRate + "%";
    }


    /* ---------- FEES ---------- */

    const feeData = calculateFees(
        demands,
        payments,
        students
    );

    setText(
        "feeDemand",
        money(feeData.demand)
    );

    setText(
        "feeCollection",
        money(feeData.collection)
    );

    setText(
        "feeDue",
        money(feeData.due)
    );

    setText(
        "todayCollection",
        money(feeData.today)
    );

    setText(
        "totalDue",
        money(feeData.due)
    );

    setText(
        "totalCollection",
        money(feeData.collection)
    );


    /* ---------- CHARTS ---------- */

    renderFeeChart(feeData);

    renderSessionChart(
        buildSessions(
            demands,
            payments,
            students,
            feeData
        )
    );


    /* ---------- RECENT STUDENTS ---------- */

    renderStudents(students);


    /* ---------- RECENT PAYMENTS ---------- */

    renderPayments(payments);


    /* ---------- DATE ---------- */

    const todayText = document.getElementById(
        "todayText"
    );

    if (todayText) {

        todayText.textContent =
            new Date().toLocaleDateString(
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
   LOGOUT
===================================================== */

if (logoutButton) {

    logoutButton.addEventListener(
        "click",
        async () => {

            try {

                await signOut(auth);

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

if (menuButton && sidebar) {

    menuButton.addEventListener(
        "click",
        () => {

            sidebar.classList.toggle("open");
        }
    );
}


/* =====================================================
   CLOSE MOBILE SIDEBAR
===================================================== */

document
    .querySelectorAll(".nav-link")
    .forEach(link => {

        link.addEventListener(
            "click",
            () => {

                if (sidebar) {
                    sidebar.classList.remove("open");
                }
            }
        );
    });


/* =====================================================
   REFRESH DASHBOARD
===================================================== */

window.refreshDashboard = async function () {

    await loadDashboard();
};