import {
    auth,
    db,
    authPersistence
} from "../firebase.js";


import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";


import {
    collection,
    addDoc,
    getDocs,
    doc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";



/* =====================================================
   CONFIG
===================================================== */

const STUDENTS_COLLECTION =
    "students";

const PAYMENTS_COLLECTION =
    "feePayments";



/* =====================================================
   VARIABLES
===================================================== */

let currentUser = null;

let allStudents = [];

let deleteStudentId = null;



/* =====================================================
   DOM
===================================================== */

const form =
    document.getElementById(
        "admissionForm"
    );

const saveBtn =
    document.getElementById(
        "saveBtn"
    );

const resetBtn =
    document.getElementById(
        "resetBtn"
    );

const logoutBtn =
    document.getElementById(
        "logoutBtn"
    );

const statusMessage =
    document.getElementById(
        "statusMessage"
    );

const studentTableBody =
    document.getElementById(
        "studentTableBody"
    );

const searchInput =
    document.getElementById(
        "searchInput"
    );

const classFilter =
    document.getElementById(
        "classFilter"
    );

const sessionFilter =
    document.getElementById(
        "sessionFilter"
    );

const recordCount =
    document.getElementById(
        "recordCount"
    );

const formTitle =
    document.getElementById(
        "formTitle"
    );

const editStudentId =
    document.getElementById(
        "editStudentId"
    );

const deleteModal =
    document.getElementById(
        "deleteModal"
    );

const cancelDelete =
    document.getElementById(
        "cancelDelete"
    );

const confirmDelete =
    document.getElementById(
        "confirmDelete"
    );

const printCurrentBtn =
    document.getElementById(
        "printCurrentBtn"
    );



/* =====================================================
   START
===================================================== */

document.addEventListener(
    "DOMContentLoaded",
    () => {

        setDefaultDates();

        calculateFees();

        setupFeeCalculation();

        checkAuthentication();

    }
);



/* =====================================================
   AUTH
===================================================== */

async function checkAuthentication(){

    try{

        await authPersistence;


        onAuthStateChanged(
            auth,
            async user => {

                console.log(
                    "Firebase user:",
                    user
                );


                if(!user){

                    currentUser =
                        null;


                    showMessage(
                        "Please login first.",
                        "error"
                    );


                    return;

                }


                currentUser =
                    user;


                saveBtn.disabled =
                    false;


                saveBtn.textContent =
                    "Save Admission";


                showMessage(
                    "Admin session active.",
                    "info"
                );


                await loadStudents();

                await generateAdmissionNumber();

            }
        );

    }
    catch(error){

        console.error(
            "Authentication error:",
            error
        );


        showMessage(
            "Authentication error: " +
            error.message,
            "error"
        );

    }

}



/* =====================================================
   DATES
===================================================== */

function getTodayString(){

    const d =
        new Date();


    const year =
        d.getFullYear();


    const month =
        String(
            d.getMonth() + 1
        ).padStart(2,"0");


    const day =
        String(
            d.getDate()
        ).padStart(2,"0");


    return (
        year +
        "-" +
        month +
        "-" +
        day
    );

}


function setDefaultDates(){

    const today =
        getTodayString();


    const admissionDate =
        document.getElementById(
            "admissionDate"
        );


    const paymentDate =
        document.getElementById(
            "paymentDate"
        );


    if(admissionDate){

        admissionDate.value =
            today;

    }


    if(paymentDate){

        paymentDate.value =
            today;

    }

}



/* =====================================================
   FEE CALCULATION
===================================================== */

function getNumber(id){

    const element =
        document.getElementById(id);


    if(!element){

        return 0;

    }


    const value =
        parseFloat(
            element.value
        );


    if(
        isNaN(value) ||
        value < 0
    ){

        return 0;

    }


    return value;

}


function calculateFees(){

    const admissionFee =
        getNumber(
            "admissionFee"
        );


    const annualFee =
        getNumber(
            "annualFee"
        );


    const tuitionFee =
        getNumber(
            "tuitionFee"
        );


    const transportFee =
        getNumber(
            "transportFee"
        );


    const otherFee =
        getNumber(
            "otherFee"
        );


    const paidFee =
        getNumber(
            "paidFee"
        );


    const totalFee =
        admissionFee +
        annualFee +
        tuitionFee +
        transportFee +
        otherFee;


    const dueFee =
        Math.max(
            totalFee - paidFee,
            0
        );


    document.getElementById(
        "totalFeeInput"
    ).value =
        totalFee;


    document.getElementById(
        "dueFee"
    ).value =
        dueFee;

}


function setupFeeCalculation(){

    const fields = [

        "admissionFee",
        "annualFee",
        "tuitionFee",
        "transportFee",
        "otherFee",
        "paidFee"

    ];


    fields.forEach(
        id => {

            const element =
                document.getElementById(
                    id
                );


            if(element){

                element.addEventListener(
                    "input",
                    calculateFees
                );

            }

        }
    );


    document
        .getElementById("session")
        .addEventListener(
            "change",
            async () => {

                if(
                    !editStudentId.value
                ){

                    await generateAdmissionNumber();

                }

            }
        );

}



/* =====================================================
   LOAD STUDENTS
===================================================== */

async function loadStudents(){

    try{

        studentTableBody.innerHTML = `

            <tr>

                <td colspan="12">

                    <div class="loading">

                        Loading student records...

                    </div>

                </td>

            </tr>

        `;


        const snapshot =
            await getDocs(
                collection(
                    db,
                    STUDENTS_COLLECTION
                )
            );


        allStudents = [];


        snapshot.forEach(
            item => {

                allStudents.push({

                    id:
                        item.id,

                    ...item.data()

                });

            }
        );


        allStudents.sort(
            (a,b) => {

                return (
                    getRecordTime(b) -
                    getRecordTime(a)
                );

            }
        );


        renderStudents();

        updateSummary();

    }
    catch(error){

        console.error(
            "Load students error:",
            error
        );


        studentTableBody.innerHTML = `

            <tr>

                <td colspan="12">

                    <div class="empty">

                        <strong>
                            Firebase data could not be loaded.
                        </strong>

                        <p style="margin-top:8px;">
                            ${escapeHtml(
                                error.message
                            )}
                        </p>

                    </div>

                </td>

            </tr>

        `;


        showMessage(
            "Unable to load students: " +
            error.message,
            "error"
        );

    }

}



/* =====================================================
   ADMISSION NUMBER
===================================================== */

async function generateAdmissionNumber(){

    const session =
        document.getElementById(
            "session"
        ).value ||
        "2026-27";


    const year =
        session.split("-")[0];


    const prefix =
        "HPS" +
        year +
        "-";


    let highest =
        0;


    allStudents.forEach(
        student => {

            const admissionNo =
                String(
                    student.admissionNo ||
                    ""
                );


            if(
                admissionNo.startsWith(
                    prefix
                )
            ){

                const number =
                    parseInt(
                        admissionNo
                            .replace(
                                prefix,
                                ""
                            ),
                        10
                    );


                if(
                    !isNaN(number) &&
                    number > highest
                ){

                    highest =
                        number;

                }

            }

        }
    );


    const next =
        String(
            highest + 1
        ).padStart(
            4,
            "0"
        );


    document.getElementById(
        "admissionNo"
    ).value =
        prefix + next;

}



/* =====================================================
   SAVE
===================================================== */

form.addEventListener(
    "submit",
    async event => {

        event.preventDefault();


        console.log(
            "SAVE BUTTON CLICKED"
        );


        if(!currentUser){

            showMessage(
                "Please login first.",
                "error"
            );

            return;

        }


        calculateFees();


        const admissionNo =
            getValue(
                "admissionNo"
            );

        const studentName =
            getValue(
                "studentName"
            );

        const fatherName =
            getValue(
                "fatherName"
            );

        const motherName =
            getValue(
                "motherName"
            );

        const dob =
            getValue(
                "dob"
            );

        const gender =
            getValue(
                "gender"
            );

        const className =
            getValue(
                "className"
            );

        const session =
            getValue(
                "session"
            );

        const mobile =
            getValue(
                "mobile"
            );

        const email =
            getValue(
                "email"
            );

        const category =
            getValue(
                "category"
            );

        const admissionDate =
            getValue(
                "admissionDate"
            );

        const address =
            getValue(
                "address"
            );


        const admissionFee =
            getNumber(
                "admissionFee"
            );

        const annualFee =
            getNumber(
                "annualFee"
            );

        const tuitionFee =
            getNumber(
                "tuitionFee"
            );

        const transportFee =
            getNumber(
                "transportFee"
            );

        const otherFee =
            getNumber(
                "otherFee"
            );

        const totalFee =
            getNumber(
                "totalFeeInput"
            );

        const paidFee =
            getNumber(
                "paidFee"
            );

        const dueFee =
            getNumber(
                "dueFee"
            );

        const paymentMode =
            getValue(
                "paymentMode"
            );

        const paymentDate =
            getValue(
                "paymentDate"
            );


        /* ================= VALIDATION ================= */

        if(
            !admissionNo ||
            !studentName ||
            !fatherName ||
            !dob ||
            !gender ||
            !className ||
            !session ||
            !mobile ||
            !admissionDate ||
            !address
        ){

            showMessage(
                "Please fill all required (*) fields.",
                "error"
            );

            return;

        }


        if(
            !/^[0-9]{10}$/.test(
                mobile
            )
        ){

            showMessage(
                "Mobile number must contain exactly 10 digits.",
                "error"
            );

            return;

        }


        if(
            paidFee > totalFee
        ){

            showMessage(
                "Paid Fee cannot be greater than Total Fee.",
                "error"
            );

            return;

        }


        let feeStatus =
            "Due";


        if(totalFee === 0){

            feeStatus =
                "No Fee";

        }
        else if(
            paidFee >= totalFee
        ){

            feeStatus =
                "Paid";

        }
        else if(
            paidFee > 0
        ){

            feeStatus =
                "Partial";

        }


        const editingId =
            editStudentId.value;


        const studentData = {

            admissionNo,

            studentName,

            fatherName,

            motherName,

            dob,

            gender,

            className,

            session,

            mobile,

            email,

            category,

            admissionDate,

            address,


            /* FEE */

            admissionFee,

            annualFee,

            tuitionFee,

            transportFee,

            otherFee,

            totalFee,

            paidFee,

            dueFee,

            paymentMode,

            paymentDate,

            feeStatus,


            /* STATUS */

            status:
                "active",

            admissionStatus:
                "approved"

        };


        try{

            saveBtn.disabled =
                true;


            saveBtn.textContent =
                editingId
                    ? "Updating..."
                    : "Saving...";


            /* ================= UPDATE ================= */

            if(editingId){

                await updateDoc(
                    doc(
                        db,
                        STUDENTS_COLLECTION,
                        editingId
                    ),
                    {

                        ...studentData,

                        updatedAt:
                            serverTimestamp(),

                        updatedBy:
                            currentUser.uid

                    }
                );


                showMessage(
                    "Admission updated successfully.",
                    "success"
                );

            }


            /* ================= NEW ================= */

            else{

                const studentRef =
                    await addDoc(
                        collection(
                            db,
                            STUDENTS_COLLECTION
                        ),
                        {

                            ...studentData,

                            createdAt:
                                serverTimestamp(),

                            createdBy:
                                currentUser.uid

                        }
                    );


                console.log(
                    "Student saved:",
                    studentRef.id
                );


                /* ================= PAYMENT ================= */

                if(
                    paidFee > 0
                ){

                    try{

                        await addDoc(
                            collection(
                                db,
                                PAYMENTS_COLLECTION
                            ),
                            {

                                studentId:
                                    studentRef.id,

                                admissionNo,

                                studentName,

                                fatherName,

                                className,

                                session,

                                amount:
                                    paidFee,

                                paymentMode,

                                paymentDate,

                                purpose:
                                    "Admission Fee",

                                createdAt:
                                    serverTimestamp(),

                                createdBy:
                                    currentUser.uid

                            }
                        );

                    }
                    catch(paymentError){

                        console.warn(
                            "Payment record error:",
                            paymentError
                        );


                        showMessage(
                            "Student saved, but payment record could not be created: " +
                            paymentError.message,
                            "info"
                        );

                    }

                }


                showMessage(
                    "Admission saved successfully. Admission No: " +
                    admissionNo,
                    "success"
                );

            }


            /* ================= RESET ================= */

            await resetForm();


            await loadStudents();


            await generateAdmissionNumber();

        }
        catch(error){

            console.error(
                "SAVE ERROR:",
                error
            );


            showMessage(
                "Admission save failed: " +
                error.message,
                "error"
            );

        }
        finally{

            saveBtn.disabled =
                false;


            saveBtn.textContent =
                "Save Admission";

        }

    }
);



/* =====================================================
   RENDER TABLE
===================================================== */

function renderStudents(){

    const search =
        searchInput.value
            .trim()
            .toLowerCase();


    const selectedClass =
        classFilter.value;


    const selectedSession =
        sessionFilter.value;


    const filtered =
        allStudents.filter(
            student => {

                const searchable = [

                    student.admissionNo,

                    student.studentName,

                    student.fatherName,

                    student.motherName,

                    student.mobile,

                    student.email,

                    student.className,

                    student.session

                ]
                .map(
                    value =>
                        String(
                            value || ""
                        ).toLowerCase()
                )
                .join(" ");


                const searchMatch =
                    !search ||
                    searchable.includes(
                        search
                    );


                const classMatch =
                    !selectedClass ||
                    student.className ===
                        selectedClass;


                const sessionMatch =
                    !selectedSession ||
                    student.session ===
                        selectedSession;


                return (
                    searchMatch &&
                    classMatch &&
                    sessionMatch
                );

            }
        );


    recordCount.textContent =
        filtered.length +
        " Records";


    if(
        filtered.length === 0
    ){

        studentTableBody.innerHTML = `

            <tr>

                <td colspan="12">

                    <div class="empty">

                        <div style="font-size:40px;">
                            🎓
                        </div>

                        <strong>
                            No admission records found
                        </strong>

                        <p style="margin-top:7px;">
                            Add a student or change the filter.
                        </p>

                    </div>

                </td>

            </tr>

        `;

        return;

    }


    studentTableBody.innerHTML =
        filtered.map(
            student => {

                const total =
                    Number(
                        student.totalFee || 0
                    );


                const paid =
                    Number(
                        student.paidFee || 0
                    );


                const due =
                    Number(
                        student.dueFee ??
                        Math.max(
                            total - paid,
                            0
                        )
                    );


                const status =
                    getFeeStatus(
                        total,
                        paid,
                        due
                    );


                return `

<tr>


<td>

    <div class="student-name">

        ${escapeHtml(
            student.admissionNo ||
            "-"
        )}

    </div>

    <div class="small-text">

        ID:
        ${escapeHtml(
            student.id
        )}

    </div>

</td>


<td>

    <div class="student-name">

        ${escapeHtml(
            student.studentName ||
            "-"
        )}

    </div>

    <div class="small-text">

        ${escapeHtml(
            student.gender ||
            ""
        )}

    </div>

</td>


<td>

    ${escapeHtml(
        student.fatherName ||
        "-"
    )}

</td>


<td>

    <span class="class-badge">

        ${escapeHtml(
            student.className ||
            "-"
        )}

    </span>

</td>


<td>

    ${escapeHtml(
        student.session ||
        "-"
    )}

</td>


<td>

    ${escapeHtml(
        student.mobile ||
        "-"
    )}

</td>


<td>

    ₹${formatMoney(total)}

</td>


<td class="paid">

    ₹${formatMoney(paid)}

</td>


<td class="due">

    ₹${formatMoney(due)}

</td>


<td>

    ${getFeeStatusBadge(
        status
    )}

</td>


<td>

    ${formatDate(
        student.admissionDate
    )}

</td>


<td>

    <div class="action-buttons">


        <button
            class="action edit"
            onclick="editStudent('${student.id}')"
        >
            Edit
        </button>


        <button
            class="action print-row"
            onclick="printStudent('${student.id}')"
        >
            Print
        </button>


        <button
            class="action delete"
            onclick="openDeleteModal('${student.id}')"
        >
            Delete
        </button>


    </div>

</td>


</tr>

`;

            }
        ).join("");

}



/* =====================================================
   EDIT
===================================================== */

window.editStudent =
    function(id){

        const student =
            allStudents.find(
                item =>
                    item.id === id
            );


        if(!student){

            showMessage(
                "Student record not found.",
                "error"
            );

            return;

        }


        editStudentId.value =
            student.id;


        setValue(
            "admissionNo",
            student.admissionNo
        );

        setValue(
            "studentName",
            student.studentName
        );

        setValue(
            "fatherName",
            student.fatherName
        );

        setValue(
            "motherName",
            student.motherName
        );

        setValue(
            "dob",
            student.dob
        );

        setValue(
            "gender",
            student.gender
        );

        setValue(
            "className",
            student.className
        );

        setValue(
            "session",
            student.session
        );

        setValue(
            "mobile",
            student.mobile
        );

        setValue(
            "email",
            student.email
        );

        setValue(
            "category",
            student.category
        );

        setValue(
            "admissionDate",
            student.admissionDate
        );

        setValue(
            "address",
            student.address
        );


        /* FEE */

        setValue(
            "admissionFee",
            student.admissionFee || 0
        );

        setValue(
            "annualFee",
            student.annualFee || 0
        );

        setValue(
            "tuitionFee",
            student.tuitionFee || 0
        );

        setValue(
            "transportFee",
            student.transportFee || 0
        );

        setValue(
            "otherFee",
            student.otherFee || 0
        );

        setValue(
            "paidFee",
            student.paidFee || 0
        );

        setValue(
            "paymentMode",
            student.paymentMode ||
            "Cash"
        );

        setValue(
            "paymentDate",
            student.paymentDate ||
            getTodayString()
        );


        calculateFees();


        formTitle.textContent =
            "Edit Student Admission";


        saveBtn.textContent =
            "Update Admission";


        window.scrollTo({

            top:0,

            behavior:"smooth"

        });


        showMessage(
            "Editing student: " +
            (
                student.studentName ||
                ""
            ),
            "info"
        );

    };



/* =====================================================
   RESET
===================================================== */

async function resetForm(){

    form.reset();


    editStudentId.value =
        "";


    formTitle.textContent =
        "New Student Admission";


    saveBtn.textContent =
        "Save Admission";


    document.getElementById(
        "session"
    ).value =
        "2026-27";


    [
        "admissionFee",
        "annualFee",
        "tuitionFee",
        "transportFee",
        "otherFee",
        "paidFee"
    ].forEach(
        id => {

            document.getElementById(
                id
            ).value =
                "0";

        }
    );


    document.getElementById(
        "paymentMode"
    ).value =
        "Cash";


    setDefaultDates();


    calculateFees();


    if(currentUser){

        await generateAdmissionNumber();

    }

}


resetBtn.addEventListener(
    "click",
    async () => {

        await resetForm();

        clearMessage();

    }
);



/* =====================================================
   DELETE
===================================================== */

window.openDeleteModal =
    function(id){

        const student =
            allStudents.find(
                item =>
                    item.id === id
            );


        if(!student){

            return;

        }


        deleteStudentId =
            id;


        deleteModal.style.display =
            "flex";

    };


cancelDelete.addEventListener(
    "click",
    () => {

        deleteStudentId =
            null;

        deleteModal.style.display =
            "none";

    }
);


confirmDelete.addEventListener(
    "click",
    async () => {

        if(!deleteStudentId){

            return;

        }


        try{

            confirmDelete.disabled =
                true;


            confirmDelete.textContent =
                "Deleting...";


            await deleteDoc(
                doc(
                    db,
                    STUDENTS_COLLECTION,
                    deleteStudentId
                )
            );


            deleteStudentId =
                null;


            deleteModal.style.display =
                "none";


            showMessage(
                "Admission deleted successfully.",
                "success"
            );


            await loadStudents();


            await generateAdmissionNumber();

        }
        catch(error){

            console.error(
                "Delete error:",
                error
            );


            showMessage(
                "Delete failed: " +
                error.message,
                "error"
            );

        }
        finally{

            confirmDelete.disabled =
                false;


            confirmDelete.textContent =
                "Delete";

        }

    }
);



/* =====================================================
   SEARCH
===================================================== */

searchInput.addEventListener(
    "input",
    renderStudents
);


classFilter.addEventListener(
    "change",
    renderStudents
);


sessionFilter.addEventListener(
    "change",
    renderStudents
);



/* =====================================================
   LOGOUT
===================================================== */

logoutBtn.addEventListener(
    "click",
    async () => {

        try{

            await signOut(
                auth
            );


            window.location.href =
                "./login.html";

        }
        catch(error){

            console.error(
                "Logout error:",
                error
            );


            showMessage(
                "Logout failed: " +
                error.message,
                "error"
            );

        }

    }
);



/* =====================================================
   PRINT CURRENT
===================================================== */

printCurrentBtn.addEventListener(
    "click",
    () => {

        const editingId =
            editStudentId.value;


        if(editingId){

            printStudent(
                editingId
            );

            return;

        }


        calculateFees();


        const data =
            getFormDataForPrint();


        if(
            !data.studentName
        ){

            showMessage(
                "Enter student details before printing.",
                "error"
            );

            return;

        }


        printAdmissionDocument(
            data
        );

    }
);



/* =====================================================
   PRINT STUDENT
===================================================== */

window.printStudent =
    function(id){

        const student =
            allStudents.find(
                item =>
                    item.id === id
            );


        if(!student){

            showMessage(
                "Student record not found.",
                "error"
            );

            return;

        }


        printAdmissionDocument(
            student
        );

    };



/* =====================================================
   PRINT DOCUMENT
===================================================== */

function printAdmissionDocument(
    student
){

    const total =
        Number(
            student.totalFee || 0
        );


    const paid =
        Number(
            student.paidFee || 0
        );


    const due =
        Number(
            student.dueFee ??
            Math.max(
                total-paid,
                0
            )
        );


    const status =
        getFeeStatus(
            total,
            paid,
            due
        );


    const printWindow =
        window.open(
            "",
            "_blank",
            "width=950,height=850"
        );


    if(!printWindow){

        showMessage(
            "Please allow pop-ups for printing.",
            "error"
        );

        return;

    }


    printWindow.document.write(`

<!DOCTYPE html>

<html>

<head>

<meta charset="UTF-8">

<title>
HPS Admission Receipt
</title>


<style>

body{

    font-family:
        Arial,
        sans-serif;

    margin:0;

    padding:25px;

    color:#111827;

}

.receipt{

    max-width:900px;

    margin:auto;

    border:
        2px solid #123b73;

    padding:25px;

}

.header{

    text-align:center;

    border-bottom:
        2px solid #123b73;

    padding-bottom:15px;

    margin-bottom:20px;

}

.header h1{

    margin:0;

    color:#123b73;

    font-size:27px;

}

.header p{

    margin:5px 0;

    font-size:13px;

}

.title{

    text-align:center;

    margin:16px 0;

    font-size:19px;

    font-weight:bold;

    color:#123b73;

}

table{

    width:100%;

    border-collapse:collapse;

    margin-bottom:18px;

}

th,
td{

    border:
        1px solid #cbd5e1;

    padding:9px;

    font-size:13px;

}

th{

    background:#f1f5f9;

}

.amount{

    text-align:right;

}

.total{

    font-weight:bold;

}

.footer{

    display:flex;

    justify-content:space-between;

    margin-top:65px;

}

.signature{

    width:180px;

    text-align:center;

    border-top:
        1px solid #111;

    padding-top:7px;

}

@media print{

    body{

        padding:0;

    }

}

</style>

</head>


<body>


<div class="receipt">


<div class="header">

<h1>
Himalayan Public School
</h1>

<p>
Student Admission & Fee Receipt
</p>

<p>
Academic Session:
<strong>
${escapeHtml(
    student.session || "-"
)}
</strong>
</p>

</div>



<div class="title">
ADMISSION DETAILS
</div>


<table>


<tr>

<th>
Admission No.
</th>

<td>
${escapeHtml(
    student.admissionNo || "-"
)}
</td>

<th>
Admission Date
</th>

<td>
${formatDate(
    student.admissionDate
)}
</td>

</tr>


<tr>

<th>
Student Name
</th>

<td>
${escapeHtml(
    student.studentName || "-"
)}
</td>

<th>
Class
</th>

<td>
${escapeHtml(
    student.className || "-"
)}
</td>

</tr>


<tr>

<th>
Father's Name
</th>

<td>
${escapeHtml(
    student.fatherName || "-"
)}
</td>

<th>
Mother's Name
</th>

<td>
${escapeHtml(
    student.motherName || "-"
)}
</td>

</tr>


<tr>

<th>
Date of Birth
</th>

<td>
${formatDate(
    student.dob
)}
</td>

<th>
Gender
</th>

<td>
${escapeHtml(
    student.gender || "-"
)}
</td>

</tr>


<tr>

<th>
Mobile
</th>

<td>
${escapeHtml(
    student.mobile || "-"
)}
</td>

<th>
Category
</th>

<td>
${escapeHtml(
    student.category || "-"
)}
</td>

</tr>


<tr>

<th>
Address
</th>

<td colspan="3">
${escapeHtml(
    student.address || "-"
)}
</td>

</tr>


</table>



<div class="title">
FEE DETAILS
</div>


<table>


<tr>

<th>
Fee Head
</th>

<th class="amount">
Amount
</th>

<th>
Fee Head
</th>

<th class="amount">
Amount
</th>

</tr>


<tr>

<td>
Admission Fee
</td>

<td class="amount">
₹${formatMoney(
    student.admissionFee || 0
)}
</td>

<td>
Annual Fee
</td>

<td class="amount">
₹${formatMoney(
    student.annualFee || 0
)}
</td>

</tr>


<tr>

<td>
Tuition Fee
</td>

<td class="amount">
₹${formatMoney(
    student.tuitionFee || 0
)}
</td>

<td>
Transport Fee
</td>

<td class="amount">
₹${formatMoney(
    student.transportFee || 0
)}
</td>

</tr>


<tr>

<td>
Other Fee
</td>

<td class="amount">
₹${formatMoney(
    student.otherFee || 0
)}
</td>

<td class="total">
Total Fee
</td>

<td class="amount total">
₹${formatMoney(total)}
</td>

</tr>


<tr>

<td>
Paid Fee
</td>

<td class="amount">
₹${formatMoney(paid)}
</td>

<td class="total">
Due Fee
</td>

<td class="amount total">
₹${formatMoney(due)}
</td>

</tr>


<tr>

<th>
Payment Mode
</th>

<td>
${escapeHtml(
    student.paymentMode || "-"
)}
</td>

<th>
Fee Status
</th>

<td>
${status}
</td>

</tr>


</table>


<p>

<strong>
Note:
</strong>

This is a computer-generated
admission and fee receipt.

</p>


<div class="footer">

<div class="signature">
Parent / Guardian
</div>

<div class="signature">
Admission In-charge
</div>

<div class="signature">
Principal
</div>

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

}



/* =====================================================
   FORM DATA FOR PRINT
===================================================== */

function getFormDataForPrint(){

    return {

        admissionNo:
            getValue(
                "admissionNo"
            ),

        studentName:
            getValue(
                "studentName"
            ),

        fatherName:
            getValue(
                "fatherName"
            ),

        motherName:
            getValue(
                "motherName"
            ),

        dob:
            getValue(
                "dob"
            ),

        gender:
            getValue(
                "gender"
            ),

        className:
            getValue(
                "className"
            ),

        session:
            getValue(
                "session"
            ),

        mobile:
            getValue(
                "mobile"
            ),

        email:
            getValue(
                "email"
            ),

        category:
            getValue(
                "category"
            ),

        admissionDate:
            getValue(
                "admissionDate"
            ),

        address:
            getValue(
                "address"
            ),

        admissionFee:
            getNumber(
                "admissionFee"
            ),

        annualFee:
            getNumber(
                "annualFee"
            ),

        tuitionFee:
            getNumber(
                "tuitionFee"
            ),

        transportFee:
            getNumber(
                "transportFee"
            ),

        otherFee:
            getNumber(
                "otherFee"
            ),

        totalFee:
            getNumber(
                "totalFeeInput"
            ),

        paidFee:
            getNumber(
                "paidFee"
            ),

        dueFee:
            getNumber(
                "dueFee"
            ),

        paymentMode:
            getValue(
                "paymentMode"
            ),

        paymentDate:
            getValue(
                "paymentDate"
            )

    };

}



/* =====================================================
   SUMMARY
===================================================== */

function updateSummary(){

    document.getElementById(
        "totalAdmissions"
    ).textContent =
        allStudents.length;


    document.getElementById(
        "sessionAdmissions"
    ).textContent =
        allStudents.filter(
            student =>
                student.session ===
                "2026-27"
        ).length;


    const today =
        getTodayString();


    document.getElementById(
        "todayAdmissions"
    ).textContent =
        allStudents.filter(
            student =>
                student.admissionDate ===
                today
        ).length;


    const total =
        allStudents.reduce(
            (sum,student) =>
                sum +
                Number(
                    student.totalFee || 0
                ),
            0
        );


    const due =
        allStudents.reduce(
            (sum,student) =>
                sum +
                Number(
                    student.dueFee || 0
                ),
            0
        );


    document.getElementById(
        "totalFee"
    ).textContent =
        "₹" +
        formatMoney(total);


    document.getElementById(
        "totalDue"
    ).textContent =
        "₹" +
        formatMoney(due);

}



/* =====================================================
   FEE STATUS
===================================================== */

function getFeeStatus(
    total,
    paid,
    due
){

    total =
        Number(total || 0);

    paid =
        Number(paid || 0);

    due =
        Number(due || 0);


    if(total === 0){

        return "No Fee";

    }


    if(
        due <= 0 &&
        paid >= total
    ){

        return "Paid";

    }


    if(
        paid > 0 &&
        due > 0
    ){

        return "Partial";

    }


    return "Due";

}


function getFeeStatusBadge(
    status
){

    if(status === "Paid"){

        return `
            <span class="fee-paid">
                Paid
            </span>
        `;

    }


    if(status === "Partial"){

        return `
            <span class="fee-partial">
                Partial
            </span>
        `;

    }


    if(status === "Due"){

        return `
            <span class="fee-due">
                Due
            </span>
        `;

    }


    return `
        <span>
            No Fee
        </span>
    `;

}



/* =====================================================
   HELPERS
===================================================== */

function getValue(id){

    const element =
        document.getElementById(id);


    if(!element){

        return "";

    }


    return element.value.trim();

}


function setValue(
    id,
    value
){

    const element =
        document.getElementById(id);


    if(element){

        element.value =
            value ?? "";

    }

}


function formatMoney(
    value
){

    return Number(
        value || 0
    ).toLocaleString(
        "en-IN",
        {
            minimumFractionDigits:0,
            maximumFractionDigits:2
        }
    );

}


function formatDate(
    value
){

    if(!value){

        return "-";

    }


    const date =
        new Date(value);


    if(
        isNaN(
            date.getTime()
        )
    ){

        return escapeHtml(
            String(value)
        );

    }


    return date.toLocaleDateString(
        "en-IN",
        {
            day:"2-digit",
            month:"short",
            year:"numeric"
        }
    );

}


function getRecordTime(
    student
){

    if(
        student.createdAt &&
        typeof
        student.createdAt.toMillis ===
        "function"
    ){

        return student.createdAt.toMillis();

    }


    if(student.admissionDate){

        const d =
            new Date(
                student.admissionDate
            );


        if(
            !isNaN(
                d.getTime()
            )
        ){

            return d.getTime();

        }

    }


    return 0;

}


function escapeHtml(
    value
){

    return String(
        value ?? ""
    )
    .replace(
        /&/g,
        "&amp;"
    )
    .replace(
        /</g,
        "&lt;"
    )
    .replace(
        />/g,
        "&gt;"
    )
    .replace(
        /"/g,
        "&quot;"
    )
    .replace(
        /'/g,
        "&#039;"
    );

}


function showMessage(
    message,
    type="info"
){

    statusMessage.textContent =
        message;


    statusMessage.className =
        "status " + type;

}


function clearMessage(){

    statusMessage.textContent =
        "";


    statusMessage.className =
        "status";

}