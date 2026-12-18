import {
    db,
    auth
} from "../firebase.js";

import {
    collection,
    getDocs,
    query,
    where
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


// =====================================================
// GLOBAL DATA
// =====================================================

let students = [];
let admissions = [];
let demands = [];
let payments = [];
let adjustments = [];
let attendance = [];
let marks = [];
let staff = [];

let chart = null;


// =====================================================
// HELPERS
// =====================================================

const $ = id => document.getElementById(id);

function money(value){

    return "₹" + Number(value || 0).toLocaleString("en-IN");

}


function num(value){

    const n = Number(value);

    return Number.isFinite(n) ? n : 0;

}


function showStatus(message,type="success"){

    const el = $("status");

    if(!el) return;

    el.textContent = message;

    el.className = "status show " + type;

    setTimeout(() => {

        el.className = "status";

    },4000);

}


// =====================================================
// LOAD COLLECTION
// =====================================================

async function getCollection(name){

    try{

        const snap = await getDocs(
            collection(db,name)
        );

        return snap.docs.map(doc => ({
            id:doc.id,
            ...doc.data()
        }));

    }catch(error){

        console.error(
            "Collection error:",
            name,
            error
        );

        return [];

    }

}


// =====================================================
// LOAD ALL DATA
// =====================================================

async function loadAllData(){

    try{

        if(!auth.currentUser){

            showStatus(
                "Please login first.",
                "error"
            );

            return;

        }


        const result = await Promise.all([

            getCollection("students"),

            getCollection("admissions"),

            getCollection("feeDemands"),

            getCollection("feePayments"),

            getCollection("feeAdjustments"),

            getCollection("attendance"),

            getCollection("examination_marks"),

            getCollection("staff")

        ]);


        students = result[0];

        admissions = result[1];

        demands = result[2];

        payments = result[3];

        adjustments = result[4];

        attendance = result[5];

        marks = result[6];

        staff = result[7];


        updateStats();

        renderGraph();

    }catch(error){

        console.error(error);

        showStatus(
            "Reports loading error: " + error.message,
            "error"
        );

    }

}


// =====================================================
// STATS
// =====================================================

function updateStats(){

    $("totalStudents").textContent =
        students.length;


    $("totalAdmissions").textContent =
        admissions.length;


    // Do not show orphaned/old fee records when there are no students.
    const demand = students.length
        ? demands.reduce(
            (sum,x) =>
                sum + num(
                    x.amount ??
                    x.demandAmount ??
                    x.totalAmount
                ),
            0
        )
        : 0;


    const collection = students.length
        ? payments.reduce(
            (sum,x) =>
                sum + num(
                    x.amount ??
                    x.paidAmount ??
                    x.paymentAmount
                ),
            0
        )
        : 0;


    const adjustment = students.length
        ? adjustments.reduce(
            (sum,x) =>
                sum + num(
                    x.amount ??
                    x.adjustmentAmount
                ),
            0
        )
        : 0;


    const due =
        Math.max(
            0,
            demand - collection - adjustment
        );


    $("totalDemand").textContent =
        money(demand);


    $("totalCollection").textContent =
        money(collection);


    $("totalDue").textContent =
        money(due);


    $("totalTeachers").textContent =
        staff.length;

}


// =====================================================
// CLASS LIST
// =====================================================

const classes = [

    "Nursery",
    "LKG",
    "UKG",

    "Class 1",
    "Class 2",
    "Class 3",
    "Class 4",
    "Class 5",
    "Class 6",
    "Class 7",
    "Class 8",
    "Class 9",
    "Class 10",
    "Class 11",
    "Class 12"

];


// =====================================================
// STUDENTS CLASS WISE
// =====================================================

function studentsClassData(){

    return classes.map(className => {

        const list = students.filter(s => {

            return (
                s.className === className ||
                s.class === className
            );

        });

        return {

            label:className,
            value:list.length

        };

    });

}


// =====================================================
// ADMISSIONS SESSION WISE
// =====================================================

function admissionSessionData(){

    const sessions = {};

    admissions.forEach(a => {

        const session =
            a.session ||
            a.academicSession ||
            "Unknown";

        sessions[session] =
            (sessions[session] || 0) + 1;

    });


    return Object.entries(sessions)
        .map(([label,value]) => ({
            label,
            value
        }));

}


// =====================================================
// FEE SUMMARY
// =====================================================

function feeSummaryData(){

    const demand =
        demands.reduce(
            (s,x) =>
                s + num(
                    x.amount ??
                    x.demandAmount ??
                    x.totalAmount
                ),
            0
        );


    const collection =
        payments.reduce(
            (s,x) =>
                s + num(
                    x.amount ??
                    x.paidAmount ??
                    x.paymentAmount
                ),
            0
        );


    const adjustment =
        adjustments.reduce(
            (s,x) =>
                s + num(
                    x.amount ??
                    x.adjustmentAmount
                ),
            0
        );


    const due =
        Math.max(
            0,
            demand - collection - adjustment
        );


    return [

        {
            label:"Demand",
            value:demand
        },

        {
            label:"Collection",
            value:collection
        },

        {
            label:"Due",
            value:due
        }

    ];

}


// =====================================================
// MONTHLY COLLECTION
// =====================================================

function monthlyCollectionData(){

    const months = {

        "Jan":0,
        "Feb":0,
        "Mar":0,
        "Apr":0,
        "May":0,
        "Jun":0,
        "Jul":0,
        "Aug":0,
        "Sep":0,
        "Oct":0,
        "Nov":0,
        "Dec":0

    };


    if(!students.length){
        return Object.entries(months).map(([label,value]) => ({ label, value }));
    }

    payments.forEach(p => {

        let date =
            p.paymentDate ||
            p.date ||
            p.createdAt;


        if(date && typeof date === "object"){

            date =
                date.toDate
                    ? date.toDate()
                    : new Date();

        }


        const d = new Date(date);

        if(!isNaN(d)){

            const month =
                d.toLocaleString(
                    "en-IN",
                    {month:"short"}
                );

            if(months[month] !== undefined){

                months[month] += num(
                    p.amount ??
                    p.paidAmount ??
                    p.paymentAmount
                );

            }

        }

    });


    return Object.entries(months)
        .map(([label,value]) => ({
            label,
            value
        }));

}


// =====================================================
// PAYMENT MODE
// =====================================================

function paymentModeData(){

    if(!students.length) return [];

    const modes = {};


    payments.forEach(p => {

        const mode =
            p.paymentMode ||
            p.mode ||
            "Unknown";


        modes[mode] =
            (modes[mode] || 0) +
            num(
                p.amount ??
                p.paidAmount ??
                p.paymentAmount
            );

    });


    return Object.entries(modes)
        .map(([label,value]) => ({
            label,
            value
        }));

}


// =====================================================
// CLASS WISE DUE
// =====================================================

function classDueData(){

    if(!students.length){
        return classes.map(label => ({ label, value:0 }));
    }

    const data = {};


    classes.forEach(c => {

        data[c] = 0;

    });


    demands.forEach(d => {

        const className =
            d.className ||
            d.class ||
            "Unknown";


        if(data[className] === undefined){

            data[className] = 0;

        }


        data[className] += num(
            d.amount ??
            d.demandAmount ??
            d.totalAmount
        );

    });


    payments.forEach(p => {

        const className =
            p.className ||
            p.class ||
            "Unknown";


        if(data[className] === undefined){

            data[className] = 0;

        }


        data[className] -= num(
            p.amount ??
            p.paidAmount ??
            p.paymentAmount
        );

    });


    return Object.entries(data)
        .map(([label,value]) => ({

            label,

            value:Math.max(
                0,
                value
            )

        }));

}


// =====================================================
// ATTENDANCE
// =====================================================

function attendanceData(){

    let present = 0;

    let absent = 0;


    attendance.forEach(a => {

        const status =
            String(
                a.status ||
                a.attendance ||
                ""
            ).toLowerCase();


        if(

            status === "present" ||
            status === "p"

        ){

            present++;

        }


        else if(

            status === "absent" ||
            status === "a"

        ){

            absent++;

        }

    });


    return [

        {
            label:"Present",
            value:present
        },

        {
            label:"Absent",
            value:absent
        }

    ];

}


// =====================================================
// EXAM MARKS
// =====================================================

function examMarksData(){

    const classData = {};


    marks.forEach(m => {

        const className =
            m.className ||
            m.class ||
            "Unknown";


        const mark =
            num(
                m.marks ??
                m.obtainedMarks ??
                m.obtained
            );


        if(!classData[className]){

            classData[className] = {

                total:0,
                count:0

            };

        }


        classData[className].total += mark;

        classData[className].count++;

    });


    return Object.entries(classData)
        .map(([label,x]) => ({

            label,

            value:
                x.count
                    ? Number(
                        (
                            x.total /
                            x.count
                        ).toFixed(2)
                    )
                    : 0

        }));

}


// =====================================================
// STAFF
// =====================================================

function staffData(){

    const teachers =
        staff.filter(s => {

            const role =
                String(
                    s.role ||
                    s.designation ||
                    ""
                ).toLowerCase();

            return (
                role.includes("teacher") ||
                role.includes("faculty")
            );

        }).length;


    const other =
        Math.max(
            0,
            staff.length - teachers
        );


    return [

        {
            label:"Teachers",
            value:teachers
        },

        {
            label:"Other Staff",
            value:other
        }

    ];

}


// =====================================================
// SELECT GRAPH DATA
// =====================================================

function getGraphData(type){

    switch(type){

        case "studentsClass":
            return studentsClassData();

        case "admissionSession":
            return admissionSessionData();

        case "feeSummary":
            return feeSummaryData();

        case "monthlyCollection":
            return monthlyCollectionData();

        case "paymentMode":
            return paymentModeData();

        case "classDue":
            return classDueData();

        case "attendance":
            return attendanceData();

        case "examMarks":
            return examMarksData();

        case "staff":
            return staffData();

        default:
            return [];

    }

}


// =====================================================
// TABLE
// =====================================================

function renderTable(data,title){

    $("tableTitle").textContent =
        title;


    $("reportHead").innerHTML = `

        <tr>
            <th>Category</th>
            <th>Value</th>
        </tr>

    `;


    if(!data.length){

        $("reportBody").innerHTML = `

            <tr>
                <td colspan="2">
                    No data available
                </td>
            </tr>

        `;

        return;

    }


    $("reportBody").innerHTML =
        data.map(x => `

            <tr>

                <td>
                    ${escapeHTML(x.label)}
                </td>

                <td>
                    ${typeof x.value === "number"
                        ? x.value.toLocaleString("en-IN")
                        : x.value}
                </td>

            </tr>

        `).join("");

}


// =====================================================
// GRAPH
// =====================================================

function renderGraph(){

    const type =
        $("graphType").value;


    const chartType =
        $("chartStyle").value;


    const data =
        getGraphData(type);


    let title = "";


    const titles = {

        studentsClass:
            "Students — Class Wise",

        admissionSession:
            "Admissions — Session Wise",

        feeSummary:
            "Fee — Demand / Collection / Due",

        monthlyCollection:
            "Monthly Fee Collection",

        paymentMode:
            "Payment Mode Wise Collection",

        classDue:
            "Class Wise Fee Due",

        attendance:
            "Attendance Present / Absent",

        examMarks:
            "Class Wise Examination Average Marks",

        staff:
            "Staff / Teachers"

    };


    title =
        titles[type] || "School Report";


    if(chart){

        chart.destroy();

    }


    const ctx =
        $("mainChart").getContext("2d");


    const labels =
        data.map(x => x.label);


    const values =
        data.map(x => x.value);


    chart = new Chart(ctx,{

        type:chartType,

        data:{

            labels:labels,

            datasets:[{

                label:title,

                data:values,

                borderWidth:2,

                tension:.35

            }]

        },

        options:{

            responsive:true,

            maintainAspectRatio:false,

            plugins:{

                legend:{

                    display:true

                },

                title:{

                    display:true,

                    text:title,

                    font:{
                        size:18
                    }

                }

            },

            scales:

                chartType === "pie" ||
                chartType === "doughnut"

                ? {}

                : {

                    y:{

                        beginAtZero:true

                    }

                }

        }

    });


    renderTable(
        data,
        title
    );

}


// =====================================================
// ESCAPE HTML
// =====================================================

function escapeHTML(value){

    return String(value ?? "")
        .replaceAll("&","&amp;")
        .replaceAll("<","&lt;")
        .replaceAll(">","&gt;")
        .replaceAll('"',"&quot;")
        .replaceAll("'","&#039;");

}


// =====================================================
// PRINT
// =====================================================

function printReport(){

    window.print();

}


// =====================================================
// EVENTS
// =====================================================

$("graphType")
    .addEventListener(
        "change",
        renderGraph
    );


$("chartStyle")
    .addEventListener(
        "change",
        renderGraph
    );


$("refreshBtn")
    .addEventListener(
        "click",
        loadAllData
    );


$("printBtn")
    .addEventListener(
        "click",
        printReport
    );


// =====================================================
// AUTH
// =====================================================

auth.onAuthStateChanged(async user => {

    if(user){

        await loadAllData();

    }else{

        showStatus(
            "Please login to view reports.",
            "error"
        );

    }

});