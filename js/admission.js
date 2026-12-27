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

const STUDENTS_COLLECTION = "students";
const PAYMENTS_COLLECTION = "feePayments";


/* =====================================================
   VARIABLES
===================================================== */

let currentUser = null;
let allStudents = [];
let deleteStudentId = null;
let photoBase64 = "";
let photoRemoved = false;


/* =====================================================
   DOM
===================================================== */

const form = document.getElementById("admissionForm");
const saveBtn = document.getElementById("saveBtn");
const resetBtn = document.getElementById("resetBtn");
const logoutBtn = document.getElementById("logoutBtn");
const statusMessage = document.getElementById("statusMessage");
const studentTableBody = document.getElementById("studentTableBody");
const searchInput = document.getElementById("searchInput");
const classFilter = document.getElementById("classFilter");
const sessionFilter = document.getElementById("sessionFilter");
const recordCount = document.getElementById("recordCount");
const formTitle = document.getElementById("formTitle");
const editStudentId = document.getElementById("editStudentId");
const deleteModal = document.getElementById("deleteModal");
const cancelDelete = document.getElementById("cancelDelete");
const confirmDelete = document.getElementById("confirmDelete");
const printCurrentBtn = document.getElementById("printCurrentBtn");

const photoInput = document.getElementById("photoInput");
const photoPreview = document.getElementById("photoPreview");
const removePhotoBtn = document.getElementById("removePhotoBtn");


/* =====================================================
   START
===================================================== */

document.addEventListener("DOMContentLoaded", () => {
    setDefaultDates();
    calculateFees();
    setupFeeCalculation();
    setupPhotoHandlers();
    setupFilterEvents();
    checkAuthentication();
});


/* =====================================================
   AUTH
===================================================== */

async function checkAuthentication() {
    try {
        if (authPersistence && typeof authPersistence.then === "function") {
            await authPersistence;
        }

        onAuthStateChanged(auth, async user => {
            console.log("Firebase user:", user);

            if (!user) {
                currentUser = null;
                showMessage("Please login first.", "error");
                return;
            }

            currentUser = user;
            saveBtn.disabled = false;
            saveBtn.textContent = "💾 Save Admission";
            showMessage("Admin session active.", "info");

            await loadStudents();
            await generateAdmissionNumber();
        });
    } catch (error) {
        console.error("Authentication error:", error);
        showMessage("Authentication error: " + error.message, "error");
    }
}


/* =====================================================
   PHOTO HANDLERS
===================================================== */

function setupPhotoHandlers() {
    if (photoInput) {
        photoInput.addEventListener("change", handlePhotoChange);
    }

    if (removePhotoBtn) {
        removePhotoBtn.addEventListener("click", removePhoto);
    }

    renderPhotoPreview();
}


async function handlePhotoChange(event) {
    const file = event.target.files[0];

    if (!file) {
        return;
    }

    if (!file.type.startsWith("image/")) {
        showMessage("Please select a valid image file.", "error");
        event.target.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showMessage("Image too large. Max 5MB allowed.", "error");
        event.target.value = "";
        return;
    }

    try {
        photoBase64 = await compressImage(file);
        photoRemoved = false;
        renderPhotoPreview();
    } catch (error) {
        console.error("Photo processing error:", error);
        showMessage("Photo processing failed: " + error.message, "error");
        event.target.value = "";
    }
}


function removePhoto() {
    photoBase64 = "";
    photoRemoved = true;
    if (photoInput) photoInput.value = "";
    renderPhotoPreview();
}


function renderPhotoPreview() {
    if (!photoPreview) return;

    if (photoBase64) {
        photoPreview.innerHTML = `<img src="${photoBase64}" alt="Student Photo">`;
        if (removePhotoBtn) removePhotoBtn.classList.add("show");
    } else {
        photoPreview.innerHTML = "No Photo";
        if (removePhotoBtn) removePhotoBtn.classList.remove("show");
    }
}


/*
    Compress the image client-side:
    - max dimension 300px
    - JPEG quality 0.7
    Result: ~15-40KB base64 — safe for Firestore.
*/
function compressImage(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = e => {
            const img = new Image();

            img.onload = () => {
                const maxSize = 300;
                let w = img.width;
                let h = img.height;

                if (w > maxSize || h > maxSize) {
                    if (w > h) {
                        h = Math.round((h * maxSize) / w);
                        w = maxSize;
                    } else {
                        w = Math.round((w * maxSize) / h);
                        h = maxSize;
                    }
                }

                const canvas = document.createElement("canvas");
                canvas.width = w;
                canvas.height = h;

                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, w, h);

                const dataUrl = canvas.toDataURL("image/jpeg", 0.7);
                resolve(dataUrl);
            };

            img.onerror = () => reject(new Error("Image could not be loaded"));
            img.src = e.target.result;
        };

        reader.onerror = () => reject(new Error("File could not be read"));
        reader.readAsDataURL(file);
    });
}


/* =====================================================
   DATES
===================================================== */

function getTodayString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}


function setDefaultDates() {
    const today = getTodayString();

    const admissionDate = document.getElementById("admissionDate");
    const paymentDate = document.getElementById("paymentDate");

    if (admissionDate && !admissionDate.value) admissionDate.value = today;
    if (paymentDate && !paymentDate.value) paymentDate.value = today;
}


/* =====================================================
   FEE CALCULATION
===================================================== */

function getNumber(id) {
    const element = document.getElementById(id);
    if (!element) return 0;

    const value = parseFloat(element.value);
    if (isNaN(value) || value < 0) return 0;
    return value;
}


function calculateFees() {
    const admissionFee = getNumber("admissionFee");
    const annualFee = getNumber("annualFee");
    const tuitionFee = getNumber("tuitionFee");
    const transportFee = getNumber("transportFee");
    const otherFee = getNumber("otherFee");
    const paidFee = getNumber("paidFee");

    const totalFee =
        admissionFee + annualFee + tuitionFee + transportFee + otherFee;

    const dueFee = Math.max(totalFee - paidFee, 0);

    const totalFeeInput = document.getElementById("totalFeeInput");
    const dueFeeInput = document.getElementById("dueFee");

    if (totalFeeInput) totalFeeInput.value = totalFee;
    if (dueFeeInput) dueFeeInput.value = dueFee;
}


function setupFeeCalculation() {
    const fields = [
        "admissionFee",
        "annualFee",
        "tuitionFee",
        "transportFee",
        "otherFee",
        "paidFee"
    ];

    fields.forEach(id => {
        const element = document.getElementById(id);
        if (element) {
            element.addEventListener("input", calculateFees);
        }
    });

    const sessionEl = document.getElementById("session");
    if (sessionEl) {
        sessionEl.addEventListener("change", async () => {
            if (!editStudentId.value) {
                await generateAdmissionNumber();
            }
        });
    }
}


/* =====================================================
   FILTER EVENTS
===================================================== */

function setupFilterEvents() {
    if (searchInput) searchInput.addEventListener("input", renderStudents);
    if (classFilter) classFilter.addEventListener("change", renderStudents);
    if (sessionFilter) sessionFilter.addEventListener("change", renderStudents);
}


/* =====================================================
   LOAD STUDENTS
===================================================== */

async function loadStudents() {
    try {
        studentTableBody.innerHTML = `
            <tr>
                <td colspan="13">
                    <div class="loading">Loading student records...</div>
                </td>
            </tr>
        `;

        const snapshot = await getDocs(collection(db, STUDENTS_COLLECTION));

        allStudents = [];
        snapshot.forEach(item => {
            allStudents.push({ id: item.id, ...item.data() });
        });

        allStudents.sort((a, b) => getRecordTime(b) - getRecordTime(a));

        renderStudents();
        updateSummary();
    } catch (error) {
        console.error("Load students error:", error);

        studentTableBody.innerHTML = `
            <tr>
                <td colspan="13">
                    <div class="empty">
                        <strong>Firebase data could not be loaded.</strong>
                        <p style="margin-top:8px;">${escapeHtml(error.message)}</p>
                    </div>
                </td>
            </tr>
        `;

        showMessage("Unable to load students: " + error.message, "error");
    }
}


/* =====================================================
   ADMISSION NUMBER
===================================================== */

async function generateAdmissionNumber() {
    const sessionEl = document.getElementById("session");
    const session = sessionEl ? (sessionEl.value || "2026-27") : "2026-27";

    const year = session.split("-")[0];
    const prefix = "HPS" + year + "-";

    let highest = 0;

    allStudents.forEach(student => {
        const admissionNo = String(student.admissionNo || "");

        if (admissionNo.startsWith(prefix)) {
            const number = parseInt(admissionNo.replace(prefix, ""), 10);
            if (!isNaN(number) && number > highest) {
                highest = number;
            }
        }
    });

    const next = String(highest + 1).padStart(4, "0");

    const admissionNoEl = document.getElementById("admissionNo");
    if (admissionNoEl) admissionNoEl.value = prefix + next;
}


/* =====================================================
   SAVE FORM
===================================================== */

if (form) {
    form.addEventListener("submit", async event => {
        event.preventDefault();

        console.log("SAVE BUTTON CLICKED");

        if (!currentUser) {
            showMessage("Please login first.", "error");
            return;
        }

        calculateFees();

        const admissionNo = getValue("admissionNo");
        const rollNo = getValue("rollNo").trim();
        const studentName = getValue("studentName").trim();
        const fatherName = getValue("fatherName").trim();
        const motherName = getValue("motherName").trim();
        const dob = getValue("dob");
        const gender = getValue("gender");
        const className = getValue("className");
        const session = getValue("session");
        const mobile = getValue("mobile").trim();
        const email = getValue("email").trim();
        const category = getValue("category");
        const admissionDate = getValue("admissionDate");
        const address = getValue("address").trim();

        const admissionFee = getNumber("admissionFee");
        const annualFee = getNumber("annualFee");
        const tuitionFee = getNumber("tuitionFee");
        const transportFee = getNumber("transportFee");
        const otherFee = getNumber("otherFee");
        const totalFee = getNumber("totalFeeInput");
        const paidFee = getNumber("paidFee");
        const dueFee = getNumber("dueFee");
        const paymentMode = getValue("paymentMode");
        const paymentDate = getValue("paymentDate");


        /* ========== VALIDATION ========== */

        if (
            !admissionNo || !studentName || !fatherName || !dob ||
            !gender || !className || !session || !mobile ||
            !admissionDate || !address
        ) {
            showMessage("Please fill all required (*) fields.", "error");
            return;
        }

        if (!/^[0-9]{10}$/.test(mobile)) {
            showMessage("Mobile number must contain exactly 10 digits.", "error");
            return;
        }

        if (paidFee > totalFee) {
            showMessage("Paid Fee cannot be greater than Total Fee.", "error");
            return;
        }

        let feeStatus = "Due";
        if (totalFee === 0) feeStatus = "No Fee";
        else if (paidFee >= totalFee) feeStatus = "Paid";
        else if (paidFee > 0) feeStatus = "Partial";

        const editingId = editStudentId ? editStudentId.value : "";


        /* ========== BUILD PAYLOAD ========== */

        const studentData = {
            admissionNo,
            rollNo,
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
            status: "active",
            admissionStatus: "approved"
        };


        /* ========== PHOTO ========== */

        const editingStudent = editingId
            ? allStudents.find(s => s.id === editingId)
            : null;

        if (photoBase64) {
            /* New photo selected */
            studentData.photo = photoBase64;
        } else if (photoRemoved) {
            /* User explicitly removed */
            studentData.photo = "";
        } else if (editingStudent && editingStudent.photo) {
            /* Keep existing photo */
            studentData.photo = editingStudent.photo;
        } else {
            studentData.photo = "";
        }


        /* ========== SAVE ========== */

        try {
            saveBtn.disabled = true;
            saveBtn.textContent = editingId ? "⏳ Updating..." : "⏳ Saving...";

            /* ---- UPDATE ---- */

            if (editingId) {
                await updateDoc(
                    doc(db, STUDENTS_COLLECTION, editingId),
                    {
                        ...studentData,
                        updatedAt: serverTimestamp(),
                        updatedBy: currentUser.uid
                    }
                );

                showMessage("✅ Admission updated successfully.", "success");
            }

            /* ---- NEW ---- */

            else {
                const studentRef = await addDoc(
                    collection(db, STUDENTS_COLLECTION),
                    {
                        ...studentData,
                        createdAt: serverTimestamp(),
                        createdBy: currentUser.uid
                    }
                );

                console.log("Student saved:", studentRef.id);

                /* Payment record */

                if (paidFee > 0) {
                    try {
                        await addDoc(
                            collection(db, PAYMENTS_COLLECTION),
                            {
                                studentId: studentRef.id,
                                admissionNo,
                                rollNo,
                                studentName,
                                fatherName,
                                className,
                                session,
                                amount: paidFee,
                                paymentMode,
                                paymentDate,
                                purpose: "Admission Fee",
                                createdAt: serverTimestamp(),
                                createdBy: currentUser.uid
                            }
                        );
                    } catch (paymentError) {
                        console.warn("Payment record error:", paymentError);
                        showMessage(
                            "Student saved, but payment record could not be created: " +
                            paymentError.message,
                            "info"
                        );
                    }
                }

                showMessage(
                    "✅ Admission saved successfully. Admission No: " + admissionNo,
                    "success"
                );
            }

            /* ========== RESET + RELOAD ========== */

            await resetForm();
            await loadStudents();
            await generateAdmissionNumber();

        } catch (error) {
            console.error("SAVE ERROR:", error);
            showMessage("Admission save failed: " + error.message, "error");
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = "💾 Save Admission";
        }
    });
}


/* =====================================================
   RENDER TABLE
===================================================== */

function renderStudents() {
    const search = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const selectedClass = classFilter ? classFilter.value : "";
    const selectedSession = sessionFilter ? sessionFilter.value : "";

    const filtered = allStudents.filter(student => {
        const searchable = [
            student.admissionNo,
            student.rollNo,
            student.studentName,
            student.fatherName,
            student.motherName,
            student.mobile,
            student.email,
            student.className,
            student.session
        ]
            .map(v => String(v || "").toLowerCase())
            .join(" ");

        const searchMatch = !search || searchable.includes(search);
        const classMatch = !selectedClass || student.className === selectedClass;
        const sessionMatch = !selectedSession || student.session === selectedSession;

        return searchMatch && classMatch && sessionMatch;
    });

    if (recordCount) recordCount.textContent = filtered.length + " Records";

    if (filtered.length === 0) {
        studentTableBody.innerHTML = `
            <tr>
                <td colspan="13">
                    <div class="empty">
                        <div style="font-size:42px;">🎓</div>
                        <strong>No admission records found</strong>
                        <p style="margin-top:8px;">
                            Add a student or change the filter.
                        </p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    studentTableBody.innerHTML = filtered.map(student => {
        const total = Number(student.totalFee || 0);
        const paid = Number(student.paidFee || 0);
        const due = Number(student.dueFee ?? Math.max(total - paid, 0));
        const status = getFeeStatus(total, paid, due);

        const photoHtml = student.photo
            ? `<img src="${student.photo}"
                    style="width:38px;height:38px;border-radius:50%;
                           object-fit:cover;border:1px solid #cbd5e1;
                           vertical-align:middle;margin-right:8px;"
                    alt="">`
            : `<div style="width:38px;height:38px;border-radius:50%;
                           background:#dbeafe;color:#1e40af;
                           display:inline-flex;align-items:center;
                           justify-content:center;font-weight:800;
                           vertical-align:middle;margin-right:8px;
                           font-size:14px;">
                    ${escapeHtml((student.studentName || "?").charAt(0).toUpperCase())}
               </div>`;

        return `
        <tr>

            <td>
                <div class="student-name">
                    ${escapeHtml(student.admissionNo || "-")}
                </div>
                <div class="small-text">
                    ID: ${escapeHtml(student.id)}
                </div>
            </td>

            <td>
                <strong>${escapeHtml(student.rollNo || "-")}</strong>
            </td>

            <td>
                <div style="display:flex;align-items:center;">
                    ${photoHtml}
                    <div>
                        <div class="student-name">
                            ${escapeHtml(student.studentName || "-")}
                        </div>
                        <div class="small-text">
                            ${escapeHtml(student.gender || "")}
                        </div>
                    </div>
                </div>
            </td>

            <td>${escapeHtml(student.fatherName || "-")}</td>

            <td>
                <span class="class-badge">
                    ${escapeHtml(student.className || "-")}
                </span>
            </td>

            <td>${escapeHtml(student.session || "-")}</td>

            <td>${escapeHtml(student.mobile || "-")}</td>

            <td>₹${formatMoney(total)}</td>

            <td class="paid">₹${formatMoney(paid)}</td>

            <td class="due">₹${formatMoney(due)}</td>

            <td>${getFeeStatusBadge(status)}</td>

            <td>${formatDate(student.admissionDate)}</td>

            <td>
                <div class="action-buttons">

                    <button
                        class="action edit"
                        onclick="editStudent('${student.id}')"
                    >Edit</button>

                    <button
                        class="action print-row"
                        onclick="printStudent('${student.id}')"
                    >Print</button>

                    <button
                        class="action delete"
                        onclick="openDeleteModal('${student.id}')"
                    >Delete</button>

                </div>
            </td>

        </tr>
        `;
    }).join("");
}


/* =====================================================
   EDIT
===================================================== */

window.editStudent = function (id) {
    const student = allStudents.find(item => item.id === id);

    if (!student) {
        showMessage("Student record not found.", "error");
        return;
    }

    editStudentId.value = student.id;

    setValue("admissionNo", student.admissionNo);
    setValue("rollNo", student.rollNo || "");
    setValue("studentName", student.studentName);
    setValue("fatherName", student.fatherName);
    setValue("motherName", student.motherName);
    setValue("dob", student.dob);
    setValue("gender", student.gender);
    setValue("className", student.className);
    setValue("session", student.session);
    setValue("mobile", student.mobile);
    setValue("email", student.email);
    setValue("category", student.category);
    setValue("admissionDate", student.admissionDate);
    setValue("address", student.address);

    /* FEE */
    setValue("admissionFee", student.admissionFee || 0);
    setValue("annualFee", student.annualFee || 0);
    setValue("tuitionFee", student.tuitionFee || 0);
    setValue("transportFee", student.transportFee || 0);
    setValue("otherFee", student.otherFee || 0);
    setValue("paidFee", student.paidFee || 0);
    setValue("paymentMode", student.paymentMode || "Cash");
    setValue("paymentDate", student.paymentDate || getTodayString());

    /* PHOTO */
    if (photoInput) photoInput.value = "";
    photoBase64 = student.photo || "";
    photoRemoved = false;
    renderPhotoPreview();

    calculateFees();

    formTitle.textContent = "✏️ Edit Student Admission";
    saveBtn.textContent = "🔄 Update Admission";

    window.scrollTo({ top: 0, behavior: "smooth" });

    showMessage(
        "Editing student: " + (student.studentName || ""),
        "info"
    );
};


/* =====================================================
   RESET
===================================================== */

async function resetForm() {
    form.reset();

    editStudentId.value = "";
    formTitle.textContent = "📝 New Student Admission";
    saveBtn.textContent = "💾 Save Admission";

    const sessionEl = document.getElementById("session");
    if (sessionEl) sessionEl.value = "2026-27";

    [
        "admissionFee",
        "annualFee",
        "tuitionFee",
        "transportFee",
        "otherFee",
        "paidFee"
    ].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = "0";
    });

    const paymentModeEl = document.getElementById("paymentMode");
    if (paymentModeEl) paymentModeEl.value = "Cash";

    /* Reset photo */
    photoBase64 = "";
    photoRemoved = false;
    if (photoInput) photoInput.value = "";
    renderPhotoPreview();

    setDefaultDates();
    calculateFees();

    if (currentUser) {
        await generateAdmissionNumber();
    }
}


if (resetBtn) {
    resetBtn.addEventListener("click", async () => {
        await resetForm();
        clearMessage();
    });
}


/* =====================================================
   DELETE
===================================================== */

window.openDeleteModal = function (id) {
    const student = allStudents.find(item => item.id === id);
    if (!student) return;

    deleteStudentId = id;
    deleteModal.classList.add("show");
};


if (cancelDelete) {
    cancelDelete.addEventListener("click", () => {
        deleteStudentId = null;
        deleteModal.classList.remove("show");
    });
}


if (confirmDelete) {
    confirmDelete.addEventListener("click", async () => {
        if (!deleteStudentId) return;

        try {
            confirmDelete.disabled = true;
            confirmDelete.textContent = "⏳ Deleting...";

            await deleteDoc(doc(db, STUDENTS_COLLECTION, deleteStudentId));

            deleteStudentId = null;
            deleteModal.classList.remove("show");

            showMessage("✅ Admission deleted successfully.", "success");

            await loadStudents();
            await generateAdmissionNumber();
        } catch (error) {
            console.error("Delete error:", error);
            showMessage("Delete failed: " + error.message, "error");
        } finally {
            confirmDelete.disabled = false;
            confirmDelete.textContent = "Delete";
        }
    });
}


/* =====================================================
   LOGOUT
===================================================== */

if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
        try {
            await signOut(auth);
            window.location.href = "./login.html";
        } catch (error) {
            console.error("Logout error:", error);
            showMessage("Logout failed: " + error.message, "error");
        }
    });
}


/* =====================================================
   PRINT CURRENT
===================================================== */

if (printCurrentBtn) {
    printCurrentBtn.addEventListener("click", () => {
        const editingId = editStudentId ? editStudentId.value : "";

        if (editingId) {
            printStudent(editingId);
            return;
        }

        calculateFees();

        const data = getFormDataForPrint();

        if (!data.studentName) {
            showMessage("Enter student details before printing.", "error");
            return;
        }

        printAdmissionDocument(data);
    });
}


/* =====================================================
   PRINT STUDENT
===================================================== */

window.printStudent = function (id) {
    const student = allStudents.find(item => item.id === id);

    if (!student) {
        showMessage("Student record not found.", "error");
        return;
    }

    printAdmissionDocument(student);
};


/* =====================================================
   PRINT DOCUMENT
===================================================== */

function printAdmissionDocument(student) {
    const total = Number(student.totalFee || 0);
    const paid = Number(student.paidFee || 0);
    const due = Number(student.dueFee ?? Math.max(total - paid, 0));
    const status = getFeeStatus(total, paid, due);

    const printWindow = window.open("", "_blank", "width=950,height=900");

    if (!printWindow) {
        showMessage("Please allow pop-ups for printing.", "error");
        return;
    }

    const photoHtml = student.photo
        ? `<img src="${student.photo}"
                style="width:95px;height:115px;object-fit:cover;
                       border:1px solid #123b73;border-radius:4px;"
                alt="Photo">`
        : `<div style="width:95px;height:115px;border:1px dashed #94a3b8;
                       border-radius:4px;display:flex;align-items:center;
                       justify-content:center;color:#94a3b8;font-size:11px;
                       background:#f8fafc;">
                No Photo
           </div>`;

    printWindow.document.write(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>HPS Admission Receipt</title>

<style>
body{font-family:Arial,sans-serif;margin:0;padding:25px;color:#111827;}
.receipt{max-width:920px;margin:auto;border:2px solid #123b73;padding:25px;}
.header{display:flex;justify-content:space-between;align-items:center;
        border-bottom:2px solid #123b73;padding-bottom:15px;margin-bottom:20px;gap:15px;}
.header-text{flex:1;text-align:center;}
.header h1{margin:0;color:#123b73;font-size:27px;}
.header p{margin:5px 0;font-size:13px;}
.title{text-align:center;margin:16px 0;font-size:19px;font-weight:bold;color:#123b73;}
table{width:100%;border-collapse:collapse;margin-bottom:18px;}
th,td{border:1px solid #cbd5e1;padding:9px;font-size:13px;}
th{background:#f1f5f9;}
.amount{text-align:right;}
.total{font-weight:bold;}
.footer{display:flex;justify-content:space-between;margin-top:65px;}
.signature{width:180px;text-align:center;border-top:1px solid #111;padding-top:7px;}
@media print{body{padding:0;}}
</style>
</head>
<body>

<div class="receipt">

<div class="header">
  <div style="width:95px;"></div>
  <div class="header-text">
    <h1>Himalayan Public School</h1>
    <p>Student Admission &amp; Fee Receipt</p>
    <p>Academic Session: <strong>${escapeHtml(student.session || "-")}</strong></p>
  </div>
  ${photoHtml}
</div>

<div class="title">ADMISSION DETAILS</div>

<table>
  <tr>
    <th>Admission No.</th>
    <td>${escapeHtml(student.admissionNo || "-")}</td>
    <th>Roll No.</th>
    <td>${escapeHtml(student.rollNo || "-")}</td>
  </tr>
  <tr>
    <th>Admission Date</th>
    <td>${formatDate(student.admissionDate)}</td>
    <th>Class</th>
    <td>${escapeHtml(student.className || "-")}</td>
  </tr>
  <tr>
    <th>Student Name</th>
    <td>${escapeHtml(student.studentName || "-")}</td>
    <th>Gender</th>
    <td>${escapeHtml(student.gender || "-")}</td>
  </tr>
  <tr>
    <th>Father's Name</th>
    <td>${escapeHtml(student.fatherName || "-")}</td>
    <th>Mother's Name</th>
    <td>${escapeHtml(student.motherName || "-")}</td>
  </tr>
  <tr>
    <th>Date of Birth</th>
    <td>${formatDate(student.dob)}</td>
    <th>Category</th>
    <td>${escapeHtml(student.category || "-")}</td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td>${escapeHtml(student.mobile || "-")}</td>
    <th>Email</th>
    <td>${escapeHtml(student.email || "-")}</td>
  </tr>
  <tr>
    <th>Address</th>
    <td colspan="3">${escapeHtml(student.address || "-")}</td>
  </tr>
</table>

<div class="title">FEE DETAILS</div>

<table>
  <tr>
    <th>Fee Head</th>
    <th class="amount">Amount</th>
    <th>Fee Head</th>
    <th class="amount">Amount</th>
  </tr>
  <tr>
    <td>Admission Fee</td>
    <td class="amount">₹${formatMoney(student.admissionFee || 0)}</td>
    <td>Annual Fee</td>
    <td class="amount">₹${formatMoney(student.annualFee || 0)}</td>
  </tr>
  <tr>
    <td>Tuition Fee</td>
    <td class="amount">₹${formatMoney(student.tuitionFee || 0)}</td>
    <td>Transport Fee</td>
    <td class="amount">₹${formatMoney(student.transportFee || 0)}</td>
  </tr>
  <tr>
    <td>Other Fee</td>
    <td class="amount">₹${formatMoney(student.otherFee || 0)}</td>
    <td class="total">Total Fee</td>
    <td class="amount total">₹${formatMoney(total)}</td>
  </tr>
  <tr>
    <td>Paid Fee</td>
    <td class="amount">₹${formatMoney(paid)}</td>
    <td class="total">Due Fee</td>
    <td class="amount total">₹${formatMoney(due)}</td>
  </tr>
  <tr>
    <th>Payment Mode</th>
    <td>${escapeHtml(student.paymentMode || "-")}</td>
    <th>Fee Status</th>
    <td>${status}</td>
  </tr>
</table>

<p><strong>Note:</strong> This is a computer-generated admission and fee receipt.</p>

<div class="footer">
  <div class="signature">Parent / Guardian</div>
  <div class="signature">Admission In-charge</div>
  <div class="signature">Principal</div>
</div>

</div>

<script>
window.onload = function(){ window.print(); };
<\/script>

</body>
</html>
    `);

    printWindow.document.close();
}


/* =====================================================
   FORM DATA FOR PRINT
===================================================== */

function getFormDataForPrint() {
    return {
        admissionNo: getValue("admissionNo"),
        rollNo: getValue("rollNo").trim(),
        studentName: getValue("studentName").trim(),
        fatherName: getValue("fatherName").trim(),
        motherName: getValue("motherName").trim(),
        dob: getValue("dob"),
        gender: getValue("gender"),
        className: getValue("className"),
        session: getValue("session"),
        mobile: getValue("mobile").trim(),
        email: getValue("email").trim(),
        category: getValue("category"),
        admissionDate: getValue("admissionDate"),
        address: getValue("address").trim(),
        admissionFee: getNumber("admissionFee"),
        annualFee: getNumber("annualFee"),
        tuitionFee: getNumber("tuitionFee"),
        transportFee: getNumber("transportFee"),
        otherFee: getNumber("otherFee"),
        totalFee: getNumber("totalFeeInput"),
        paidFee: getNumber("paidFee"),
        dueFee: getNumber("dueFee"),
        paymentMode: getValue("paymentMode"),
        paymentDate: getValue("paymentDate"),
        photo: photoBase64
    };
}


/* =====================================================
   HELPERS
===================================================== */

function getValue(id) {
    const el = document.getElementById(id);
    return el ? el.value : "";
}


function setValue(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val !== undefined && val !== null ? val : "";
}


function getRecordTime(record) {
    if (!record) return 0;

    const ts = record.createdAt || record.updatedAt || record.admissionDate;

    if (!ts) return 0;

    if (typeof ts === "object" && typeof ts.toDate === "function") {
        return ts.toDate().getTime();
    }

    if (ts instanceof Date) return ts.getTime();

    const d = new Date(ts);
    return isNaN(d.getTime()) ? 0 : d.getTime();
}


function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-IN");
}


function formatDate(value) {
    if (!value) return "-";

    try {
        if (typeof value === "object" && typeof value.toDate === "function") {
            return value.toDate().toLocaleDateString("en-IN");
        }

        if (value instanceof Date) {
            return value.toLocaleDateString("en-IN");
        }

        const d = new Date(value);
        if (isNaN(d.getTime())) return String(value);

        return d.toLocaleDateString("en-IN");
    } catch {
        return String(value);
    }
}


function getFeeStatus(total, paid, due) {
    if (total === 0) return "No Fee";
    if (paid >= total) return "Paid";
    if (paid > 0) return "Partial";
    return "Due";
}


function getFeeStatusBadge(status) {
    const map = {
        "Paid":    { bg: "#dcfce7", color: "#166534", label: "Paid" },
        "Partial": { bg: "#fef3c7", color: "#92400e", label: "Partial" },
        "Due":     { bg: "#fee2e2", color: "#991b1b", label: "Due" },
        "No Fee":  { bg: "#e2e8f0", color: "#475569", label: "No Fee" }
    };

    const s = map[status] || map["Due"];

    return `
        <span style="display:inline-block;padding:4px 10px;
                     border-radius:20px;font-size:11px;font-weight:700;
                     background:${s.bg};color:${s.color};">
            ${s.label}
        </span>
    `;
}


function showMessage(text, type = "success") {
    if (!statusMessage) {
        console.log(type.toUpperCase() + ":", text);
        return;
    }

    statusMessage.textContent = text;
    statusMessage.style.display = "block";

    if (type === "error") {
        statusMessage.style.background = "#fee2e2";
        statusMessage.style.color = "#991b1b";
    } else if (type === "info") {
        statusMessage.style.background = "#dbeafe";
        statusMessage.style.color = "#1e40af";
    } else {
        statusMessage.style.background = "#dcfce7";
        statusMessage.style.color = "#166534";
    }

    clearTimeout(window.__msgTimer);
    window.__msgTimer = setTimeout(() => {
        statusMessage.style.display = "none";
    }, 5000);
}


function clearMessage() {
    if (statusMessage) {
        statusMessage.style.display = "none";
        statusMessage.textContent = "";
    }
}


function updateSummary() {
    /* Optional hook — currently only renders records count */
    if (recordCount) {
        recordCount.textContent = allStudents.length + " Records";
    }
}