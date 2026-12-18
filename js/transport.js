import {
    db,
    auth,
    authPersistence
} from "../firebase.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
    collection,
    getDocs,
    doc,
    updateDoc,
    addDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


/* =====================================================
   GLOBAL DATA
===================================================== */

let allStudents = [];
let filteredStudents = [];
let editingStudent = null;


/* =====================================================
   DOM HELPERS
===================================================== */

const $ = id => document.getElementById(id);

function escapeHTML(value){

    if(value === null || value === undefined){
        return "";
    }

    return String(value)
        .replaceAll("&","&amp;")
        .replaceAll("<","&lt;")
        .replaceAll(">","&gt;")
        .replaceAll('"',"&quot;")
        .replaceAll("'","&#039;");
}


function money(value){

    const number = Number(value || 0);

    return "₹" + number.toLocaleString("en-IN");
}


function showMessage(text,type="success"){

    const box = $("message");

    if(!box) return;

    box.textContent = text;

    box.className =
        "message show " + type;

    setTimeout(() => {

        box.className = "message";

    },5000);
}


/* =====================================================
   NORMALIZE STUDENT
===================================================== */

function normalizeStudent(id,data){

    const d = data || {};

    /*
       Different admission versions may use
       different field names.
    */

    const transportRaw =
        d.transportRequired ??
        d.transport ??
        d.transportTaken ??
        d.usesTransport ??
        d.busRequired ??
        false;

    let transport = false;

    if(
        transportRaw === true ||
        transportRaw === 1 ||
        String(transportRaw).toLowerCase() === "yes" ||
        String(transportRaw).toLowerCase() === "true" ||
        String(transportRaw).toLowerCase() === "required"
    ){
        transport = true;
    }


    const student = {

        id:id,

        name:
            d.studentName ||
            d.name ||
            d.fullName ||
            "",

        admissionNo:
            d.admissionNo ||
            d.admissionNumber ||
            d.admission_number ||
            "",

        fatherName:
            d.fatherName ||
            d.father ||
            "",

        className:
            d.className ||
            d.class ||
            d.admissionClass ||
            "",

        section:
            d.section ||
            "A",

        session:
            d.session ||
            d.academicSession ||
            "2026-27",

        mobile:
            d.mobile ||
            d.parentMobile ||
            d.fatherMobile ||
            d.phone ||
            "",

        transport:transport,

        route:
            d.transportRoute ||
            d.route ||
            d.busRoute ||
            "",

        vehicleNo:
            d.vehicleNo ||
            d.vehicleNumber ||
            d.busNumber ||
            "",

        vehicleType:
            d.vehicleType ||
            d.busType ||
            "",

        pickupPoint:
            d.pickupPoint ||
            d.transportPickup ||
            d.pickup ||
            "",

        dropPoint:
            d.dropPoint ||
            d.transportDrop ||
            d.drop ||
            "",

        driverName:
            d.driverName ||
            d.transportDriver ||
            d.driver ||
            "",

        driverMobile:
            d.driverMobile ||
            d.transportDriverMobile ||
            "",

        transportFee:
            Number(
                d.transportFee ||
                d.monthlyTransportFee ||
                d.busFee ||
                0
            ),

        raw:d
    };

    return student;
}


/* =====================================================
   AUTHENTICATION
===================================================== */

onAuthStateChanged(auth, async user => {

    if(!user){

        document.body.innerHTML = `
            <div style="
                min-height:100vh;
                display:flex;
                align-items:center;
                justify-content:center;
                font-family:Arial;
                background:#f1f5f9;
                padding:20px;
                text-align:center;
            ">
                <div>
                    <h2>Authentication Required</h2>
                    <p style="margin-top:10px">
                        Please login as school administrator.
                    </p>
                </div>
            </div>
        `;

        return;
    }

    try{

        await loadStudents();

    }catch(error){

        console.error(
            "Transport loading error:",
            error
        );

        showMessage(
            "Transport data load error: " +
            error.message,
            "error"
        );
    }

});


/* =====================================================
   LOAD STUDENTS
===================================================== */

async function loadStudents(){

    const tbody = $("transportTable");

    if(tbody){

        tbody.innerHTML = `
            <tr>
                <td colspan="13" class="empty">
                    Loading students...
                </td>
            </tr>
        `;
    }


    /*
       Main source:
       students collection
    */

    let snapshot;

    try{

        snapshot =
            await getDocs(
                collection(db,"students")
            );

    }catch(error){

        console.error(
            "Students collection error:",
            error
        );

        throw error;
    }


    allStudents = [];

    snapshot.forEach(item => {

        const student =
            normalizeStudent(
                item.id,
                item.data()
            );

        allStudents.push(student);

    });


    /*
       If students collection is empty,
       try admissions collection.
    */

    if(allStudents.length === 0){

        try{

            const admissionSnapshot =
                await getDocs(
                    collection(db,"admissions")
                );

            admissionSnapshot.forEach(item => {

                const student =
                    normalizeStudent(
                        item.id,
                        item.data()
                    );

                allStudents.push(student);

            });

        }catch(error){

            console.warn(
                "Admissions fallback failed:",
                error
            );

        }

    }


    updateStats();

    applyFilters();

    renderRouteSummary();

}


/* =====================================================
   FILTERS
===================================================== */

function applyFilters(){

    const classValue =
        $("classFilter")?.value || "";

    const sectionValue =
        $("sectionFilter")?.value || "";

    const routeValue =
        ($("routeFilter")?.value || "")
        .trim()
        .toLowerCase();

    const searchValue =
        ($("searchInput")?.value || "")
        .trim()
        .toLowerCase();

    const statusValue =
        $("statusFilter")?.value || "yes";


    filteredStudents =
        allStudents.filter(student => {

            if(
                classValue &&
                student.className !== classValue
            ){
                return false;
            }

            if(
                sectionValue &&
                student.section !== sectionValue
            ){
                return false;
            }

            if(
                routeValue &&
                !student.route
                    .toLowerCase()
                    .includes(routeValue)
            ){
                return false;
            }


            if(statusValue === "yes" &&
               !student.transport){

                return false;
            }


            if(statusValue === "no" &&
               student.transport){

                return false;
            }


            if(searchValue){

                const searchable = [

                    student.name,
                    student.admissionNo,
                    student.fatherName,
                    student.mobile,
                    student.route,
                    student.vehicleNo,
                    student.pickupPoint

                ]
                .join(" ")
                .toLowerCase();


                if(!searchable.includes(searchValue)){

                    return false;

                }

            }

            return true;

        });


    renderStudents();

}


/* =====================================================
   RENDER STUDENTS
===================================================== */

function renderStudents(){

    const tbody =
        $("transportTable");

    if(!tbody) return;


    if(filteredStudents.length === 0){

        tbody.innerHTML = `
            <tr>
                <td colspan="13" class="empty">
                    No students found.
                </td>
            </tr>
        `;

        return;
    }


    tbody.innerHTML =
        filteredStudents
        .map((student,index) => {

            return `

            <tr>

                <td>${index + 1}</td>

                <td>
                    <strong>
                        ${escapeHTML(student.name)}
                    </strong>
                </td>

                <td>
                    ${escapeHTML(student.admissionNo)}
                </td>

                <td>
                    ${escapeHTML(student.className)}
                </td>

                <td>
                    ${escapeHTML(student.section)}
                </td>

                <td>
                    ${escapeHTML(student.mobile)}
                </td>

                <td>

                    ${
                        student.transport

                        ? `<span class="badge yes">
                            YES
                           </span>`

                        : `<span class="badge no">
                            NO
                           </span>`
                    }

                </td>

                <td>
                    ${escapeHTML(student.route || "-")}
                </td>

                <td>
                    ${escapeHTML(student.vehicleNo || "-")}
                </td>

                <td>
                    ${escapeHTML(student.pickupPoint || "-")}
                </td>

                <td>
                    ${escapeHTML(student.driverName || "-")}
                </td>

                <td>
                    ${money(student.transportFee)}
                </td>

                <td>

                    <div class="action-buttons">

                        <button
                            class="primary small"
                            onclick="editTransport('${student.id}')">
                            Edit
                        </button>

                        <button
                            class="success small"
                            onclick="printStudent('${student.id}')">
                            Print
                        </button>

                    </div>

                </td>

            </tr>

            `;

        })
        .join("");

}


/* =====================================================
   STATS
===================================================== */

function updateStats(){

    const total =
        allStudents.length;

    const transportStudents =
        allStudents.filter(
            student => student.transport
        );

    const withoutTransport =
        total -
        transportStudents.length;


    const monthlyFee =
        transportStudents.reduce(
            (sum,student) =>
                sum + Number(student.transportFee || 0),
            0
        );


    const routes =
        new Set(
            transportStudents
                .map(s => s.route)
                .filter(Boolean)
        );


    $("totalStudents").textContent =
        total;

    $("transportStudents").textContent =
        transportStudents.length;

    $("withoutTransport").textContent =
        withoutTransport;

    $("totalMonthlyFee").textContent =
        money(monthlyFee);

    $("totalRoutes").textContent =
        routes.size;

}


/* =====================================================
   ROUTE SUMMARY
===================================================== */

function renderRouteSummary(){

    const tbody =
        $("routeTable");

    if(!tbody) return;


    const map = {};


    allStudents
        .filter(student => student.transport)
        .forEach(student => {

            const route =
                student.route ||
                "Route Not Assigned";


            if(!map[route]){

                map[route] = {

                    count:0,
                    fee:0,
                    vehicle:"",
                    driver:""

                };

            }


            map[route].count++;

            map[route].fee +=
                Number(
                    student.transportFee || 0
                );


            if(!map[route].vehicle &&
               student.vehicleNo){

                map[route].vehicle =
                    student.vehicleNo;

            }


            if(!map[route].driver &&
               student.driverName){

                map[route].driver =
                    student.driverName;

            }

        });


    const routes =
        Object.entries(map);


    if(routes.length === 0){

        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    No transport routes found.
                </td>
            </tr>
        `;

        return;
    }


    tbody.innerHTML =
        routes
        .map(([route,data]) => {

            return `

            <tr>

                <td>
                    <strong>
                        ${escapeHTML(route)}
                    </strong>
                </td>

                <td>
                    ${data.count}
                </td>

                <td>
                    ${money(data.fee)}
                </td>

                <td>
                    ${escapeHTML(data.vehicle || "-")}
                </td>

                <td>
                    ${escapeHTML(data.driver || "-")}
                </td>

                <td>

                    <button
                        class="primary small"
                        onclick="filterRoute('${encodeURIComponent(route)}')">
                        View Students
                    </button>

                </td>

            </tr>

            `;

        })
        .join("");

}


/* =====================================================
   EDIT TRANSPORT
===================================================== */

window.editTransport =
function(id){

    const student =
        allStudents.find(
            s => s.id === id
        );

    if(!student){

        showMessage(
            "Student record not found.",
            "error"
        );

        return;
    }


    editingStudent =
        student;


    $("studentInfo").innerHTML = `

        <strong>
            ${escapeHTML(student.name)}
        </strong>

        <br>

        Admission No:
        ${escapeHTML(student.admissionNo)}

        <br>

        Class:
        ${escapeHTML(student.className)}

        ${student.section
            ? " - " + escapeHTML(student.section)
            : ""}

        <br>

        Parent Mobile:
        ${escapeHTML(student.mobile)}

    `;


    $("transportRequired").value =
        student.transport
        ? "Yes"
        : "No";


    $("transportRoute").value =
        student.route || "";


    $("vehicleNo").value =
        student.vehicleNo || "";


    $("vehicleType").value =
        student.vehicleType || "";


    $("pickupPoint").value =
        student.pickupPoint || "";


    $("dropPoint").value =
        student.dropPoint || "";


    $("driverName").value =
        student.driverName || "";


    $("driverMobile").value =
        student.driverMobile || "";


    $("transportFee").value =
        student.transportFee || 0;


    $("transportSession").value =
        student.session || "2026-27";


    $("transportModal")
        .classList
        .add("show");

};


/* =====================================================
   SAVE TRANSPORT
===================================================== */

async function saveTransport(){

    if(!editingStudent){

        showMessage(
            "Please select a student.",
            "error"
        );

        return;
    }


    const button =
        $("saveTransport");

    button.disabled = true;

    button.textContent =
        "Saving...";


    try{

        const transportRequired =
            $("transportRequired").value === "Yes";


        const transportData = {

            transportRequired:
                transportRequired,

            transport:
                transportRequired,

            transportRoute:
                $("transportRoute").value.trim(),

            route:
                $("transportRoute").value.trim(),

            vehicleNo:
                $("vehicleNo").value.trim(),

            vehicleNumber:
                $("vehicleNo").value.trim(),

            vehicleType:
                $("vehicleType").value.trim(),

            pickupPoint:
                $("pickupPoint").value.trim(),

            dropPoint:
                $("dropPoint").value.trim(),

            driverName:
                $("driverName").value.trim(),

            driverMobile:
                $("driverMobile").value.trim(),

            transportFee:
                Number(
                    $("transportFee").value || 0
                ),

            academicSession:
                $("transportSession").value.trim(),

            updatedAt:
                serverTimestamp()

        };


        /*
           First update students collection.
        */

        await updateDoc(
            doc(
                db,
                "students",
                editingStudent.id
            ),
            transportData
        );


        /*
           Also update admission record
           when same ID exists.
        */

        try{

            await updateDoc(
                doc(
                    db,
                    "admissions",
                    editingStudent.id
                ),
                transportData
            );

        }catch(error){

            console.log(
                "Admission sync skipped:",
                error.message
            );

        }


        /*
           Separate transport collection.
           This gives you a dedicated transport record.
        */

        try{

            await addDoc(
                collection(
                    db,
                    "transport"
                ),
                {

                    studentId:
                        editingStudent.id,

                    admissionNo:
                        editingStudent.admissionNo,

                    studentName:
                        editingStudent.name,

                    className:
                        editingStudent.className,

                    section:
                        editingStudent.section,

                    transportRequired:
                        transportRequired,

                    route:
                        transportData.route,

                    vehicleNo:
                        transportData.vehicleNo,

                    vehicleType:
                        transportData.vehicleType,

                    pickupPoint:
                        transportData.pickupPoint,

                    dropPoint:
                        transportData.dropPoint,

                    driverName:
                        transportData.driverName,

                    driverMobile:
                        transportData.driverMobile,

                    transportFee:
                        transportData.transportFee,

                    session:
                        transportData.academicSession,

                    updatedAt:
                        serverTimestamp()

                }

            );

        }catch(error){

            console.warn(
                "Transport collection save skipped:",
                error.message
            );

        }


        closeModal();


        showMessage(
            "Transport details saved successfully.",
            "success"
        );


        await loadStudents();


    }catch(error){

        console.error(
            "Transport save error:",
            error
        );


        showMessage(
            "Save failed: " +
            error.message,
            "error"
        );

    }


    button.disabled = false;

    button.textContent =
        "Save Transport Details";

}


/* =====================================================
   FILTER ROUTE
===================================================== */

window.filterRoute =
function(encoded){

    const route =
        decodeURIComponent(encoded);

    $("routeFilter").value =
        route;

    $("statusFilter").value =
        "yes";

    applyFilters();

};


/* =====================================================
   PRINT STUDENT
===================================================== */

window.printStudent =
function(id){

    const student =
        allStudents.find(
            s => s.id === id
        );

    if(!student){

        showMessage(
            "Student not found.",
            "error"
        );

        return;
    }


    const printWindow =
        window.open(
            "",
            "_blank",
            "width=900,height=700"
        );


    if(!printWindow){

        showMessage(
            "Please allow popup for printing.",
            "error"
        );

        return;
    }


    printWindow.document.write(`

<!DOCTYPE html>

<html>

<head>

<title>Transport Record</title>

<style>

body{
    font-family:Arial;
    padding:35px;
    color:#111827;
}

.school{
    text-align:center;
    border-bottom:2px solid #111827;
    padding-bottom:15px;
    margin-bottom:25px;
}

.school h1{
    margin-bottom:5px;
}

.title{
    text-align:center;
    margin-bottom:25px;
}

table{
    width:100%;
    border-collapse:collapse;
}

td,th{
    border:1px solid #999;
    padding:10px;
    text-align:left;
}

th{
    width:35%;
    background:#f3f4f6;
}

.signature{
    margin-top:80px;
    display:flex;
    justify-content:space-between;
}

@media print{
    button{
        display:none;
    }
}

</style>

</head>

<body>

<div class="school">

<h1>HIMALAYAN PUBLIC SCHOOL</h1>

<p>Transport Management</p>

<p>
Session:
${escapeHTML(student.session || "2026-27")}
</p>

</div>

<h2 class="title">
Student Transport Record
</h2>

<table>

<tr>
<th>Student Name</th>
<td>${escapeHTML(student.name)}</td>
</tr>

<tr>
<th>Admission Number</th>
<td>${escapeHTML(student.admissionNo)}</td>
</tr>

<tr>
<th>Class</th>
<td>${escapeHTML(student.className)}</td>
</tr>

<tr>
<th>Section</th>
<td>${escapeHTML(student.section)}</td>
</tr>

<tr>
<th>Father Name</th>
<td>${escapeHTML(student.fatherName)}</td>
</tr>

<tr>
<th>Parent Mobile</th>
<td>${escapeHTML(student.mobile)}</td>
</tr>

<tr>
<th>Transport</th>
<td>${student.transport ? "YES" : "NO"}</td>
</tr>

<tr>
<th>Route</th>
<td>${escapeHTML(student.route || "-")}</td>
</tr>

<tr>
<th>Vehicle Number</th>
<td>${escapeHTML(student.vehicleNo || "-")}</td>
</tr>

<tr>
<th>Vehicle Type</th>
<td>${escapeHTML(student.vehicleType || "-")}</td>
</tr>

<tr>
<th>Pickup Point</th>
<td>${escapeHTML(student.pickupPoint || "-")}</td>
</tr>

<tr>
<th>Drop Point</th>
<td>${escapeHTML(student.dropPoint || "-")}</td>
</tr>

<tr>
<th>Driver</th>
<td>${escapeHTML(student.driverName || "-")}</td>
</tr>

<tr>
<th>Driver Mobile</th>
<td>${escapeHTML(student.driverMobile || "-")}</td>
</tr>

<tr>
<th>Monthly Transport Fee</th>
<td>${money(student.transportFee)}</td>
</tr>

</table>

<div class="signature">

<div>
Parent Signature
</div>

<div>
Transport In-charge
</div>

<div>
Principal
</div>

</div>

<script>
window.onload = function(){
    window.print();
};
<\/script>

</body>

</html>

`);

    printWindow.document.close();

};


/* =====================================================
   PRINT TRANSPORT LIST
===================================================== */

function printTransportList(includeAll=false){

    const students =
        includeAll
        ? allStudents
        : filteredStudents;


    if(students.length === 0){

        showMessage(
            "No students available for printing.",
            "error"
        );

        return;
    }


    const printWindow =
        window.open(
            "",
            "_blank",
            "width=1200,height=800"
        );


    if(!printWindow){

        showMessage(
            "Please allow popup for printing.",
            "error"
        );

        return;
    }


    const title =
        includeAll
        ? "All Student Transport Status"
        : "Transport Student List";


    printWindow.document.write(`

<!DOCTYPE html>

<html>

<head>

<title>${title}</title>

<style>

body{
    font-family:Arial;
    padding:25px;
}

h1,h2,p{
    text-align:center;
}

table{
    width:100%;
    border-collapse:collapse;
    margin-top:20px;
}

th,td{
    border:1px solid #777;
    padding:7px;
    font-size:12px;
}

th{
    background:#eee;
}

.footer{
    margin-top:30px;
    display:flex;
    justify-content:space-between;
}

@media print{
    .no-print{
        display:none;
    }
}

</style>

</head>

<body>

<h1>HIMALAYAN PUBLIC SCHOOL</h1>

<h2>${title}</h2>

<p>
Session: 2026-27
</p>

<table>

<thead>

<tr>

<th>#</th>
<th>Student</th>
<th>Admission No.</th>
<th>Class</th>
<th>Section</th>
<th>Parent Mobile</th>
<th>Transport</th>
<th>Route</th>
<th>Vehicle</th>
<th>Pickup</th>
<th>Driver</th>
<th>Monthly Fee</th>

</tr>

</thead>

<tbody>

${
students.map((student,index) => `

<tr>

<td>${index + 1}</td>

<td>${escapeHTML(student.name)}</td>

<td>${escapeHTML(student.admissionNo)}</td>

<td>${escapeHTML(student.className)}</td>

<td>${escapeHTML(student.section)}</td>

<td>${escapeHTML(student.mobile)}</td>

<td>${student.transport ? "YES" : "NO"}</td>

<td>${escapeHTML(student.route || "-")}</td>

<td>${escapeHTML(student.vehicleNo || "-")}</td>

<td>${escapeHTML(student.pickupPoint || "-")}</td>

<td>${escapeHTML(student.driverName || "-")}</td>

<td>${money(student.transportFee)}</td>

</tr>

`).join("")

}

</tbody>

</table>

<div class="footer">

<div>
Transport In-charge
</div>

<div>
Principal
</div>

</div>

<script>
window.onload=function(){
    window.print();
};
<\/script>

</body>

</html>

`);

    printWindow.document.close();

}


/* =====================================================
   MODAL
===================================================== */

function closeModal(){

    $("transportModal")
        .classList
        .remove("show");

    editingStudent = null;

}


/* =====================================================
   EVENTS
===================================================== */

$("classFilter")
?.addEventListener(
    "change",
    applyFilters
);

$("sectionFilter")
?.addEventListener(
    "change",
    applyFilters
);

$("routeFilter")
?.addEventListener(
    "input",
    applyFilters
);

$("searchInput")
?.addEventListener(
    "input",
    applyFilters
);

$("statusFilter")
?.addEventListener(
    "change",
    applyFilters
);


$("refreshBtn")
?.addEventListener(
    "click",
    loadStudents
);


$("printBtn")
?.addEventListener(
    "click",
    () => printTransportList(false)
);


$("printAllBtn")
?.addEventListener(
    "click",
    () => printTransportList(true)
);


$("saveTransport")
?.addEventListener(
    "click",
    saveTransport
);


$("closeModal")
?.addEventListener(
    "click",
    closeModal
);


$("cancelModal")
?.addEventListener(
    "click",
    closeModal
);


/* close modal outside box */

$("transportModal")
?.addEventListener(
    "click",
    event => {

        if(
            event.target ===
            $("transportModal")
        ){

            closeModal();

        }

    }
);


/* =====================================================
   INITIAL SESSION
===================================================== */

const sessionInput =
    $("transportSession");

if(sessionInput){

    sessionInput.value =
        "2026-27";

}

if($("sessionText")){

    $("sessionText").textContent =
        "2026-27";

}