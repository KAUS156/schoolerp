import * as fb from "../firebase.js";

import {
    collection,
    getDocs
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


const db = fb.db;
const auth = fb.auth;
const authPersistence = fb.authPersistence;


/* =====================================================
   GLOBAL DATA
===================================================== */

let students = [];
let admissions = [];
let demands = [];
let payments = [];
let adjustments = [];
let attendance = [];
let marks = [];
let staff = [];
let teachers = [];

let chart = null;
let dataLoaded = false;


/* =====================================================
   HELPERS
===================================================== */

const $ = id => document.getElementById(id);

function money(value) {
    return "₹" + Number(value || 0).toLocaleString("en-IN");
}

function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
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

function studentClass(s) {
    return String(getField(s, ["className", "class", "standard"]) || "").trim();
}

function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function showStatus(message, type = "success") {
    const el = $("status");
    if (!el) return;
    el.textContent = message;
    el.className = "status show " + type;
    clearTimeout(el.__timer);
    el.__timer = setTimeout(() => {
        el.className = "status";
    }, 4000);
}


/* =====================================================
   LOAD COLLECTION
===================================================== */

async function getCollection(name) {
    try {
        const snap = await getDocs(collection(db, name));
        return snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (error) {
        console.warn("Collection error:", name, error);
        return [];
    }
}


/* =====================================================
   LOAD ALL DATA
===================================================== */

async function loadAllData() {
    try {
        if (!auth.currentUser) {
            showStatus("Please login first.", "error");
            return;
        }

        showStatus("Loading data...", "info");

        const result = await Promise.all([
            getCollection("students"),
            getCollection("admissions"),
            getCollection("feeDemands"),
            getCollection("feePayments"),
            getCollection("feeAdjustments"),
            getCollection("attendance"),
            getCollection("examination_marks"),
            getCollection("staff"),
            getCollection("teachers")
        ]);

        students = result[0];
        admissions = result[1];
        demands = result[2];
        payments = result[3];
        adjustments = result[4];
        attendance = result[5];
        marks = result[6];
        staff = result[7];
        teachers = result[8];

        dataLoaded = true;

        console.log("Data loaded:", {
            students: students.length,
            admissions: admissions.length,
            demands: demands.length,
            payments: payments.length,
            attendance: attendance.length,
            marks: marks.length,
            staff: staff.length,
            teachers: teachers.length
        });

        updateStats();
        renderGraph();

        showStatus("Data loaded successfully.", "success");

    } catch (error) {
        console.error(error);
        showStatus("Reports loading error: " + error.message, "error");
    }
}


/* =====================================================
   STATS
===================================================== */

function updateStats() {

    $("totalStudents").textContent = students.length;

    /*
        Admissions:
        Use admissions collection count.
        If empty, count students with an admissionDate.
    */

    let admissionCount = admissions.length;

    if (admissionCount === 0 && students.length > 0) {
        admissionCount = students.filter(s =>
            getField(s, ["admissionDate", "dateOfAdmission", "createdDate"])
        ).length;
    }

    $("totalAdmissions").textContent = admissionCount;

    /*
        Fee totals — only when students exist (ignore orphaned records).
    */

    const hasStudents = students.length > 0;

    const demand = hasStudents
        ? demands.reduce((sum, x) =>
            sum + num(x.amount ?? x.demandAmount ?? x.totalAmount ?? x.netAmount), 0)
        : 0;

    const collection = hasStudents
        ? payments.reduce((sum, x) =>
            sum + num(x.amount ?? x.paidAmount ?? x.paymentAmount ?? x.total), 0)
        : 0;

    const adjustment = hasStudents
        ? adjustments.reduce((sum, x) =>
            sum + num(x.amount ?? x.adjustmentAmount), 0)
        : 0;

    /*
        Due = per-student total − paid (more accurate than demand − collection).
    */

    let due = 0;

    if (hasStudents) {
        const paymentMap = new Map();
        payments.forEach(p => {
            const sid = getField(p, ["studentId", "student_id", "studentDocId"]);
            const amt = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));
            if (sid) paymentMap.set(sid, (paymentMap.get(sid) || 0) + amt);
        });

        students.forEach(s => {
            const total = computeTotalFee(s);
            const paidField = num(s.paidFee);
            const paidPayments = paymentMap.get(s.id) || 0;
            const paid = Math.max(paidField, paidPayments);
            due += Math.max(0, total - paid);
        });
    }

    $("totalDemand").textContent = money(demand);
    $("totalCollection").textContent = money(collection);
    $("totalDue").textContent = money(due);
    $("totalTeachers").textContent = teachers.length || staff.length;
}


function computeTotalFee(s) {
    if (!s) return 0;

    if (s.totalFee !== undefined && s.totalFee !== null && s.totalFee !== "") {
        const t = Number(s.totalFee) || 0;
        if (t > 0) return t;
    }

    return (
        num(s.admissionFee) +
        num(s.annualFee) +
        num(s.tuitionFee) +
        num(s.transportFee) +
        num(s.otherFee)
    );
}


/* =====================================================
   CLASS LIST
===================================================== */

const CLASSES = [
    "Nursery", "LKG", "UKG",
    "Class 1", "Class 2", "Class 3", "Class 4", "Class 5",
    "Class 6", "Class 7", "Class 8", "Class 9", "Class 10",
    "Class 11", "Class 12"
];


function compareClasses(a, b) {
    const A = String(a || "");
    const B = String(b || "");
    const nA = parseInt(A.replace(/\D/g, ""));
    const nB = parseInt(B.replace(/\D/g, ""));
    if (!isNaN(nA) && !isNaN(nB) && nA !== nB) return nA - nB;
    return A.localeCompare(B, undefined, { numeric: true });
}


/* =====================================================
   STUDENTS CLASS WISE
===================================================== */

function studentsClassData() {
    if (!students.length) return [];

    const map = new Map();

    students.forEach(s => {
        const cls = studentClass(s) || "Unknown";
        map.set(cls, (map.get(cls) || 0) + 1);
    });

    return [...map.entries()]
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => compareClasses(a.label, b.label));
}


/* =====================================================
   ADMISSIONS SESSION WISE
===================================================== */

function admissionSessionData() {
    const sessions = {};

    /*
        Prefer admissions collection.
        Fallback to students.
    */

    const source = admissions.length ? admissions : students;

    source.forEach(item => {
        const session = getField(item, [
            "session", "academicSession", "sessionYear", "academicYear"
        ]) || "Unknown";

        sessions[session] = (sessions[session] || 0) + 1;
    });

    return Object.entries(sessions)
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => a.label.localeCompare(b.label));
}


/* =====================================================
   FEE SUMMARY
===================================================== */

function feeSummaryData() {
    if (!students.length) return [];

    const demand = demands.reduce((s, x) =>
        s + num(x.amount ?? x.demandAmount ?? x.totalAmount ?? x.netAmount), 0);

    const collection = payments.reduce((s, x) =>
        s + num(x.amount ?? x.paidAmount ?? x.paymentAmount ?? x.total), 0);

    /*
        Due = per-student sum (more accurate than demand − collection)
    */

    const paymentMap = new Map();
    payments.forEach(p => {
        const sid = getField(p, ["studentId", "student_id", "studentDocId"]);
        const amt = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));
        if (sid) paymentMap.set(sid, (paymentMap.get(sid) || 0) + amt);
    });

    let due = 0;
    students.forEach(s => {
        const total = computeTotalFee(s);
        const paid = Math.max(num(s.paidFee), paymentMap.get(s.id) || 0);
        due += Math.max(0, total - paid);
    });

    return [
        { label: "Demand", value: demand },
        { label: "Collection", value: collection },
        { label: "Due", value: due }
    ];
}


/* =====================================================
   MONTHLY COLLECTION
===================================================== */

function monthlyCollectionData() {
    if (!students.length) return [];

    const MONTHS = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];

    const months = {};
    MONTHS.forEach(m => months[m] = 0);

    payments.forEach(p => {
        let date = p.paymentDate || p.date || p.createdAt;

        if (!date) return;

        let d;

        if (typeof date === "object" && typeof date.toDate === "function") {
            d = date.toDate();
        } else if (date instanceof Date) {
            d = date;
        } else {
            d = new Date(date);
        }

        if (isNaN(d.getTime())) return;

        const month = d.toLocaleString("en-IN", { month: "short" });
        const amt = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));

        if (months[month] !== undefined) {
            months[month] += amt;
        }
    });

    return MONTHS.map(m => ({ label: m, value: months[m] }));
}


/* =====================================================
   PAYMENT MODE
===================================================== */

function paymentModeData() {
    if (!students.length) return [];

    const modes = {};

    payments.forEach(p => {
        const mode = p.paymentMode || p.mode || p.method || "Unknown";
        const amt = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));
        modes[mode] = (modes[mode] || 0) + amt;
    });

    return Object.entries(modes)
        .map(([label, value]) => ({ label, value }))
        .filter(x => x.value > 0)
        .sort((a, b) => b.value - a.value);
}


/* =====================================================
   CLASS WISE DUE
===================================================== */

function classDueData() {
    if (!students.length) return [];

    /* Per-student due aggregated by class */

    const paymentMap = new Map();
    payments.forEach(p => {
        const sid = getField(p, ["studentId", "student_id", "studentDocId"]);
        const amt = num(getField(p, ["amount", "paidAmount", "paymentAmount", "total"]));
        if (sid) paymentMap.set(sid, (paymentMap.get(sid) || 0) + amt);
    });

    const data = {};

    students.forEach(s => {
        const cls = studentClass(s) || "Unknown";
        const total = computeTotalFee(s);
        const paid = Math.max(num(s.paidFee), paymentMap.get(s.id) || 0);
        const due = Math.max(0, total - paid);
        data[cls] = (data[cls] || 0) + due;
    });

    return Object.entries(data)
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => compareClasses(a.label, b.label));
}


/* =====================================================
   ATTENDANCE
===================================================== */

function attendanceData() {
    if (!attendance.length) return [];

    let present = 0;
    let absent = 0;
    let leave = 0;

    const countStatus = (s) => {
        const raw = getField(s, ["status", "attendance", "present"]);

        if (raw === true) { present++; return; }
        if (raw === false) { absent++; return; }

        const v = String(raw || "").toLowerCase().trim();

        if (!v) return;

        if (v === "present" || v === "p" || v === "true" || v === "1" || v === "yes") {
            present++;
        } else if (v === "absent" || v === "a" || v === "false" || v === "0" || v === "no") {
            absent++;
        } else if (v === "leave" || v === "l" || v === "on leave") {
            leave++;
        }
    };

    attendance.forEach(doc => {
        /*
            Case 1: doc has records[] array (our new format)
        */
        if (Array.isArray(doc.records) && doc.records.length > 0) {
            doc.records.forEach(countStatus);
        } else {
            /*
                Case 2: legacy one-student-per-doc
            */
            countStatus(doc);
        }
    });

    return [
        { label: "Present", value: present },
        { label: "Absent", value: absent },
        { label: "Leave", value: leave }
    ].filter(x => x.value > 0);
}


/* =====================================================
   EXAM MARKS
===================================================== */

function examMarksData() {
    if (!marks.length) return [];

    const classData = {};

    marks.forEach(m => {
        const cls = String(getField(m, ["className", "class", "standard"]) || "Unknown");

        const mark = num(
            getField(m, ["obtainedMarks", "marks", "obtained", "score"])
        );

        if (!classData[cls]) {
            classData[cls] = { total: 0, count: 0 };
        }

        classData[cls].total += mark;
        classData[cls].count++;
    });

    return Object.entries(classData)
        .map(([label, x]) => ({
            label,
            value: x.count ? Number((x.total / x.count).toFixed(2)) : 0
        }))
        .sort((a, b) => compareClasses(a.label, b.label));
}


/* =====================================================
   STAFF / TEACHERS
===================================================== */

function staffData() {
    const teacherCount = teachers.length;

    const otherStaff = staff.filter(s => {
        const role = String(s.role || s.designation || "").toLowerCase();
        return !role.includes("teacher") && !role.includes("faculty");
    }).length;

    const result = [];

    if (teacherCount > 0) {
        result.push({ label: "Teachers", value: teacherCount });
    }

    if (otherStaff > 0) {
        result.push({ label: "Other Staff", value: otherStaff });
    }

    if (result.length === 0 && staff.length > 0) {
        result.push({ label: "Staff", value: staff.length });
    }

    return result;
}


/* =====================================================
   GET GRAPH DATA
===================================================== */

function getGraphData(type) {
    switch (type) {
        case "studentsClass": return studentsClassData();
        case "admissionSession": return admissionSessionData();
        case "feeSummary": return feeSummaryData();
        case "monthlyCollection": return monthlyCollectionData();
        case "paymentMode": return paymentModeData();
        case "classDue": return classDueData();
        case "attendance": return attendanceData();
        case "examMarks": return examMarksData();
        case "staff": return staffData();
        default: return [];
    }
}


/* =====================================================
   MONEY REPORT TYPES
===================================================== */

const MONEY_TYPES = new Set([
    "feeSummary",
    "monthlyCollection",
    "paymentMode",
    "classDue"
]);


/* =====================================================
   RENDER TABLE
===================================================== */

function renderTable(data, title, isMoney) {
    $("tableTitle").textContent = "📋 " + title;

    $("reportHead").innerHTML = `
        <tr>
            <th>Category</th>
            <th style="text-align:right;">Value</th>
        </tr>
    `;

    if (!data.length) {
        $("reportBody").innerHTML = `
            <tr>
                <td colspan="2" class="empty-row">
                    No data available
                </td>
            </tr>
        `;
        return;
    }

    $("reportBody").innerHTML = data.map(x => {
        const value = isMoney
            ? money(x.value)
            : (typeof x.value === "number"
                ? x.value.toLocaleString("en-IN")
                : escapeHTML(x.value));

        return `
            <tr>
                <td>${escapeHTML(x.label)}</td>
                <td>${value}</td>
            </tr>
        `;
    }).join("");
}


/* =====================================================
   CHART COLORS
===================================================== */

const CHART_COLORS = [
    "#2563eb", "#16a34a", "#f59e0b", "#dc2626",
    "#7c3aed", "#0ea5e9", "#ec4899", "#14b8a6",
    "#f97316", "#84cc16", "#8b5cf6", "#06b6d4"
];

function chartBackground(type) {
    if (type === "pie" || type === "doughnut") {
        return CHART_COLORS;
    }
    return "rgba(37, 99, 235, 0.75)";
}

function chartBorder(type) {
    if (type === "pie" || type === "doughnut") {
        return "#ffffff";
    }
    return "#2563eb";
}


/* =====================================================
   RENDER GRAPH
===================================================== */

function renderGraph() {
    const type = $("graphType").value;
    const chartType = $("chartStyle").value;

    const data = getGraphData(type);
    const isMoney = MONEY_TYPES.has(type);

    const titles = {
        studentsClass: "Students — Class Wise",
        admissionSession: "Admissions — Session Wise",
        feeSummary: "Fee — Demand / Collection / Due",
        monthlyCollection: "Monthly Fee Collection",
        paymentMode: "Payment Mode Wise Collection",
        classDue: "Class Wise Fee Due",
        attendance: "Attendance — Present / Absent / Leave",
        examMarks: "Class Wise Examination Average Marks",
        staff: "Teachers / Staff"
    };

    const title = titles[type] || "School Report";

    if (chart) {
        chart.destroy();
        chart = null;
    }

    if (!data.length) {
        renderTable([], title, isMoney);
        showStatus("No data available for this report.", "info");
        return;
    }

    const ctx = $("mainChart").getContext("2d");

    const labels = data.map(x => x.label);
    const values = data.map(x => x.value);

    chart = new Chart(ctx, {
        type: chartType,
        data: {
            labels: labels,
            datasets: [{
                label: title,
                data: values,
                backgroundColor: chartBackground(chartType),
                borderColor: chartBorder(chartType),
                borderWidth: 2,
                tension: 0.35,
                fill: false
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: "bottom",
                    labels: {
                        padding: 15,
                        font: { size: 12 }
                    }
                },
                title: {
                    display: true,
                    text: title,
                    font: { size: 18, weight: "bold" },
                    padding: { top: 10, bottom: 20 }
                },
                tooltip: {
                    callbacks: {
                        label: function (ctx) {
                            let label = ctx.label || "";
                            let value = ctx.parsed.y ?? ctx.parsed;

                            if (isMoney) {
                                value = money(value);
                            } else {
                                value = Number(value || 0).toLocaleString("en-IN");
                            }

                            return label + ": " + value;
                        }
                    }
                }
            },
            scales: (chartType === "pie" || chartType === "doughnut")
                ? undefined
                : {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function (value) {
                                if (isMoney) {
                                    if (value >= 10000000) return "₹" + (value / 10000000) + "Cr";
                                    if (value >= 100000) return "₹" + (value / 100000) + "L";
                                    if (value >= 1000) return "₹" + (value / 1000) + "K";
                                    return "₹" + value;
                                }
                                return value;
                            }
                        }
                    },
                    x: {
                        ticks: {
                            maxRotation: 45,
                            minRotation: 0
                        }
                    }
                }
        }
    });

    renderTable(data, title, isMoney);
}


/* =====================================================
   PRINT
===================================================== */

function printReport() {
    window.print();
}


/* =====================================================
   EVENTS
===================================================== */

$("graphType").addEventListener("change", renderGraph);
$("chartStyle").addEventListener("change", renderGraph);
$("refreshBtn").addEventListener("click", loadAllData);
$("printBtn").addEventListener("click", printReport);


/* =====================================================
   AUTH INIT
===================================================== */

(async function init() {

    try {
        if (authPersistence && typeof authPersistence.then === "function") {
            await authPersistence;
        }
    } catch (e) {
        console.warn("authPersistence:", e);
    }

    if (auth.currentUser) {
        await loadAllData();
        return;
    }

    /*
        Wait for auth state
    */

    const unsub = auth.onAuthStateChanged(async user => {
        unsub();

        if (user) {
            await loadAllData();
        } else {
            showStatus("Please login to view reports.", "error");
        }
    });

})();