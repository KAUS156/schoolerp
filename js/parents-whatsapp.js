/*
==========================================================
HPS — PARENTS WHATSAPP CONNECT
==========================================================

Collections:
- students: read (parents auto-loaded)
- teachers: CRUD
- communication_log: write / read

Features:
- Auto-load parents from students
- Class group messaging (no names in message — generic "Dear Parents")
- Teachers CRUD + group messaging (no names — generic "Dear Teachers")
- Single WhatsApp per contact (with name personalization)
- Communication log
==========================================================
*/

import * as fb from "../firebase.js";

import {
    collection,
    getDocs,
    addDoc,
    doc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


const db = fb.db;
const auth = fb.auth;
const authPersistence = fb.authPersistence;


/* =====================================================
   CONFIG
===================================================== */

const STUDENTS_COLLECTION = "students";
const TEACHERS_COLLECTION = "teachers";
const LOG_COLLECTION = "communication_log";


/* =====================================================
   STATE
===================================================== */

let students = [];
let teachers = [];
let logs = [];
let currentUser = null;

let editingTeacherId = null;

let singleRecipient = null;
let singleType = null; // "parent" or "teacher"

let groupType = null; // "class" or "teachers"
let groupRecipients = [];


/* =====================================================
   HELPERS
===================================================== */

const $ = id => document.getElementById(id);

function escapeHTML(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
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

function digitsOnly(v) {
    return String(v || "").replace(/\D/g, "");
}

function normalizePhone(v) {
    const d = digitsOnly(v);
    if (d.length === 10) return d;
    if (d.length === 12 && d.startsWith("91")) return d.slice(2);
    if (d.length === 11 && d.startsWith("0")) return d.slice(1);
    return d;
}

function waLink(phone, message) {
    const p = normalizePhone(phone);
    if (!p) return "";
    const full = p.length === 10 ? "91" + p : p;
    return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

function timeAgo(value) {
    if (!value) return "—";

    let date;

    if (typeof value === "object" && typeof value.toDate === "function") {
        date = value.toDate();
    } else if (value instanceof Date) {
        date = value;
    } else {
        date = new Date(value);
    }

    if (isNaN(date.getTime())) return String(value);

    const diff = (Date.now() - date.getTime()) / 1000;

    if (diff < 60) return "just now";
    if (diff < 3600) return Math.floor(diff / 60) + "m ago";
    if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
    if (diff < 604800) return Math.floor(diff / 86400) + "d ago";

    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function showStatus(text, type = "success") {
    const el = $("message");
    if (!el) { console.log(text); return; }
    el.textContent = text;
    el.className = "show " + type;
    el.style.display = "block";
    clearTimeout(window.__msgTimer);
    window.__msgTimer = setTimeout(() => {
        el.className = "";
        el.style.display = "none";
    }, 4500);
}

function toast(text) {
    const t = $("toast");
    if (!t) return;
    t.textContent = text;
    t.classList.add("show");
    clearTimeout(t.__tid);
    t.__tid = setTimeout(() => t.classList.remove("show"), 2600);
}

function openModal(id) { $(id).classList.add("show"); }
function closeModal(id) { $(id).classList.remove("show"); }

window.closeModal = closeModal;


/* =====================================================
   AUTH + INIT
===================================================== */

async function init() {

    initTabs();
    initFilters();
    initTeacherForm();
    initModalEvents();
    initTemplateEvents();

    try {
        if (authPersistence && typeof authPersistence.then === "function") {
            await authPersistence;
        }
    } catch (e) {
        console.warn("authPersistence:", e);
    }

    const unsub = auth.onAuthStateChanged(async user => {
        unsub();

        currentUser = user;

        if (!user) {
            showStatus("Please login first.", "error");
            return;
        }

        console.log("WhatsApp connect user:", user.email);

        await loadAllData();
    });
}


/* =====================================================
   LOAD ALL DATA
===================================================== */

async function loadAllData() {

    try {

        await Promise.all([
            loadStudents(),
            loadTeachers(),
            loadLogs()
        ]);

        updateStats();
        renderParents();
        renderTeachers();
        renderLogs();

        populateClassDropdowns();

    } catch (error) {
        console.error("Load all error:", error);
        showStatus("Load failed: " + error.message, "error");
    }
}


async function loadStudents() {

    try {
        const snapshot = await getDocs(collection(db, STUDENTS_COLLECTION));

        students = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

        console.log("Students loaded:", students.length);

    } catch (error) {
        console.error("Students load error:", error);
        students = [];
    }
}


async function loadTeachers() {

    try {
        const snapshot = await getDocs(collection(db, TEACHERS_COLLECTION));

        teachers = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

        console.log("Teachers loaded:", teachers.length);

    } catch (error) {
        console.error("Teachers load error:", error);
        teachers = [];
    }
}


async function loadLogs() {

    try {
        const snapshot = await getDocs(collection(db, LOG_COLLECTION));

        logs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

        logs.sort((a, b) => {
            const ta = getRecordTime(b);
            const tb = getRecordTime(a);
            return ta - tb;
        });

    } catch (error) {
        console.error("Logs load error:", error);
        logs = [];
    }
}


function getRecordTime(item) {

    if (!item) return 0;

    const ts = item.timestamp || item.createdAt || item.date;

    if (!ts) return 0;

    if (typeof ts === "object" && ts.toDate) return ts.toDate().getTime();
    if (ts instanceof Date) return ts.getTime();

    const d = new Date(ts);
    return isNaN(d.getTime()) ? 0 : d.getTime();
}


/* =====================================================
   TABS
===================================================== */

function initTabs() {

    document.querySelectorAll(".tab").forEach(btn => {
        btn.addEventListener("click", () => {

            document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
            document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));

            btn.classList.add("active");

            const panel = $(btn.dataset.tab);
            if (panel) panel.classList.add("active");
        });
    });
}


/* =====================================================
   STATS
===================================================== */

function updateStats() {

    const parentsWithWa = students.filter(s =>
        normalizePhone(getField(s, ["mobile", "phone", "contact"]))
    ).length;

    const teachersWithWa = teachers.filter(t =>
        normalizePhone(getField(t, ["whatsapp", "mobile", "phone", "contact"]))
    ).length;

    const classes = new Set(
        students.map(s => String(getField(s, ["className", "class", "standard"]) || "").trim())
               .filter(Boolean)
    ).size;

    $("totalParents").textContent = students.length;
    $("totalTeachers").textContent = teachers.length;
    $("waAvailable").textContent = parentsWithWa + teachersWithWa;
    $("totalClasses").textContent = classes;
    $("totalMessages").textContent = logs.length;
}


/* =====================================================
   CLASS DROPDOWNS
===================================================== */

function populateClassDropdowns() {

    const classes = [
        ...new Set(
            students
                .map(s => String(getField(s, ["className", "class", "standard"]) || "").trim())
                .filter(Boolean)
        )
    ].sort(compareClasses);


    /* Parent class filter */

    const pf = $("parentClassFilter");
    if (pf) {
        const prev = pf.value;
        pf.innerHTML = `<option value="">All Classes</option>` +
            classes.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
        if (prev && classes.includes(prev)) pf.value = prev;
    }


    /* Teacher class dropdown */

    const tc = $("teacherClass");
    if (tc) {
        const prev = tc.value;
        tc.innerHTML = `<option value="">None</option>` +
            classes.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
        if (prev && classes.includes(prev)) tc.value = prev;
    }
}


function compareClasses(a, b) {
    const A = String(a || "");
    const B = String(b || "");
    const nA = parseInt(A.replace(/\D/g, ""));
    const nB = parseInt(B.replace(/\D/g, ""));
    if (!isNaN(nA) && !isNaN(nB) && nA !== nB) return nA - nB;
    return A.localeCompare(B, undefined, { numeric: true });
}


/* =====================================================
   FILTERS (Parents)
===================================================== */

function initFilters() {

    const search = $("parentSearch");
    const classFilter = $("parentClassFilter");
    const sectionFilter = $("parentSectionFilter");

    if (search) search.addEventListener("input", renderParents);
    if (classFilter) classFilter.addEventListener("change", renderParents);
    if (sectionFilter) sectionFilter.addEventListener("change", renderParents);
}


/* =====================================================
   RENDER PARENTS TABLE
===================================================== */

function renderParents() {

    const body = $("parentsBody");
    if (!body) return;

    const search = ($("parentSearch")?.value || "").trim().toLowerCase();
    const cls = $("parentClassFilter")?.value || "";
    const section = $("parentSectionFilter")?.value || "";

    const filtered = students.filter(s => {

        const searchText = [
            getField(s, ["studentName", "name", "fullName"]),
            getField(s, ["admissionNo", "admissionNumber", "admission"]),
            getField(s, ["fatherName", "father"]),
            getField(s, ["motherName", "mother"]),
            getField(s, ["mobile", "phone", "contact"])
        ]
            .map(v => String(v || "").toLowerCase())
            .join(" ");

        const matchSearch = !search || searchText.includes(search);

        const sc = String(getField(s, ["className", "class", "standard"]) || "").trim();
        const ss = String(getField(s, ["section", "sectionName"]) || "").trim();

        const matchClass = !cls || sc === cls;
        const matchSection = !section || ss === section;

        return matchSearch && matchClass && matchSection;
    });

    if (!filtered.length) {
        body.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    <div style="font-size:42px;">🎓</div>
                    <strong>No students found</strong>
                    <p style="margin-top:8px;">Add students from Admissions page.</p>
                </td>
            </tr>
        `;
        return;
    }

    body.innerHTML = filtered.map(s => {

        const studentName = getField(s, ["studentName", "name", "fullName"]) || "-";
        const admissionNo = getField(s, ["admissionNo", "admissionNumber", "admission"]) || "-";
        const fatherName = getField(s, ["fatherName", "father"]) || "";
        const motherName = getField(s, ["motherName", "mother"]) || "";
        const parentName = fatherName || motherName || "-";
        const parentRelation = fatherName ? "Father" : (motherName ? "Mother" : "");
        const cls = getField(s, ["className", "class", "standard"]) || "-";
        const sec = getField(s, ["section", "sectionName"]) || "";
        const mobile = normalizePhone(getField(s, ["mobile", "phone", "contact"]));
        const photo = getField(s, ["photo", "photoURL", "photoUrl", "image"]);
        const status = getField(s, ["status"]) || "active";

        const hasWa = mobile.length === 10;

        const avatarStyle = photo
            ? `background-image:url('${photo}');background-size:cover;background-position:center;`
            : "";

        const avatarContent = photo
            ? ""
            : escapeHTML(studentName.charAt(0).toUpperCase());

        return `
            <tr>

                <td>
                    <div class="avatar-cell">
                        <div class="avatar ${photo ? "photo" : ""}" style="${avatarStyle}">
                            ${avatarContent}
                        </div>
                        <div class="name-block">
                            <strong>${escapeHTML(studentName)}</strong>
                            <small>${escapeHTML(admissionNo)}</small>
                        </div>
                    </div>
                </td>

                <td>
                    <div class="name-block">
                        <strong>${escapeHTML(parentName)}</strong>
                        <small>${escapeHTML(parentRelation)}</small>
                    </div>
                </td>

                <td>
                    <span class="class-badge">
                        ${escapeHTML(cls)}${sec ? " — " + escapeHTML(sec) : ""}
                    </span>
                </td>

                <td>
                    ${hasWa
                        ? `<span class="badge badge-wa">✅ ${escapeHTML(mobile)}</span>`
                        : `<span class="badge badge-nowa">⚠️ Not available</span>`}
                </td>

                <td>
                    <span class="badge badge-${status === "active" ? "active" : "inactive"}">
                        ${status === "active" ? "Active" : "Inactive"}
                    </span>
                </td>

                <td>
                    <div class="action-buttons">
                        <button type="button"
                                class="action wa"
                                onclick="openSingleForParent('${escapeHTML(s.id)}')"
                                ${hasWa ? "" : "disabled"}>
                            💬 WhatsApp
                        </button>
                    </div>
                </td>

            </tr>
        `;
    }).join("");

    $("totalParents").textContent = filtered.length;
}


/* =====================================================
   RENDER TEACHERS TABLE
===================================================== */

function renderTeachers() {

    const body = $("teachersBody");
    if (!body) return;

    $("teacherCount").textContent = teachers.length + " Teachers";

    if (!teachers.length) {
        body.innerHTML = `
            <tr>
                <td colspan="6" class="empty">
                    <div style="font-size:42px;">👨‍🏫</div>
                    <strong>No teachers yet</strong>
                    <p style="margin-top:8px;">Add your first teacher using the form above.</p>
                </td>
            </tr>
        `;
        return;
    }

    body.innerHTML = teachers.map(t => {

        const name = getField(t, ["teacherName", "name", "fullName"]) || "-";
        const mobile = normalizePhone(getField(t, ["mobile", "phone", "contact"]));
        const whatsapp = normalizePhone(getField(t, ["whatsapp", "mobile", "phone", "contact"]));
        const cls = getField(t, ["className", "class", "assignedClass"]) || "-";
        const subject = getField(t, ["subject", "subjects"]) || "-";
        const status = getField(t, ["status"]) || "active";
        const photo = getField(t, ["photo", "photoURL", "photoUrl"]);

        const hasWa = whatsapp.length === 10;
        const avatarStyle = photo
            ? `background-image:url('${photo}');background-size:cover;background-position:center;`
            : "";
        const avatarContent = photo ? "" : escapeHTML(name.charAt(0).toUpperCase());

        return `
            <tr>

                <td>
                    <div class="avatar-cell">
                        <div class="avatar teacher ${photo ? "photo" : ""}" style="${avatarStyle}">
                            ${avatarContent}
                        </div>
                        <div class="name-block">
                            <strong>${escapeHTML(name)}</strong>
                            <small>${escapeHTML(getField(t, ["email"]) || "")}</small>
                        </div>
                    </div>
                </td>

                <td>${mobile ? escapeHTML(mobile) : "—"}</td>

                <td>
                    ${cls !== "-"
                        ? `<span class="class-badge">${escapeHTML(cls)}</span>`
                        : "—"}
                </td>

                <td>${escapeHTML(subject)}</td>

                <td>
                    <span class="badge badge-${status === "active" ? "active" : "inactive"}">
                        ${status === "active" ? "Active" : "Inactive"}
                    </span>
                </td>

                <td>
                    <div class="action-buttons">
                        <button type="button"
                                class="action wa"
                                onclick="openSingleForTeacher('${escapeHTML(t.id)}')"
                                ${hasWa ? "" : "disabled"}>
                            💬 WhatsApp
                        </button>
                        <button type="button"
                                class="action edit"
                                onclick="editTeacher('${escapeHTML(t.id)}')">
                            Edit
                        </button>
                        <button type="button"
                                class="action delete"
                                onclick="deleteTeacher('${escapeHTML(t.id)}')">
                            Delete
                        </button>
                    </div>
                </td>

            </tr>
        `;
    }).join("");
}


/* =====================================================
   RENDER LOGS
===================================================== */

function renderLogs() {

    const box = $("logsList");
    if (!box) return;

    if (!logs.length) {
        box.innerHTML = `
            <div class="empty">
                <div style="font-size:42px;">📭</div>
                <strong>No messages sent yet</strong>
                <p style="margin-top:8px;">Send a WhatsApp message to see it here.</p>
            </div>
        `;
        return;
    }

    box.innerHTML = logs.slice(0, 100).map(item => {

        const typeLabel = item.recipientType === "teacher" ? "👨‍🏫" : "👨‍👩‍👧";

        return `
            <div class="log-item">
                <div>
                    <div class="who">
                        ${typeLabel} ${escapeHTML(item.recipientName || "-")}
                        ${item.extraName ? `<small> • ${escapeHTML(item.extraName)}</small>` : ""}
                        <small> • +91 ${escapeHTML(item.mobile || "-")}</small>
                    </div>
                    <div class="msg">
                        ${escapeHTML(String(item.message || "").slice(0, 180))}${String(item.message || "").length > 180 ? "…" : ""}
                    </div>
                </div>
                <div class="when">${timeAgo(item.timestamp || item.createdAt)}</div>
            </div>
        `;
    }).join("");
}


/* =====================================================
   SINGLE TEMPLATES (with name personalization)
===================================================== */

function buildTemplate(type, recipient) {

    const school = "Himalayan Public School";
    const name = recipient.recipientName || recipient.name || "Parent/Teacher";
    const student = recipient.extraName || "";
    const cls = recipient.className || "";

    const classLine = cls ? ` (${cls})` : "";
    const studentLine = student ? ` for ${student}` : "";

    switch (type) {

        case "fee":
            return `Dear ${name},\n\nThis is a gentle reminder that the school fee${studentLine}${classLine} is due. Kindly pay at the earliest to avoid late charges.\n\nThank you,\n${school}`;

        case "ptm":
            return `Dear ${name},\n\nA Parent-Teacher Meeting${studentLine}${classLine} has been scheduled. Your presence is highly appreciated.\n\nRegards,\n${school}`;

        case "attendance":
            return `Dear ${name},\n\nThis is to inform you that ${student || "your child"}${classLine} was marked absent today. Please inform the class teacher if there is a valid reason.\n\nRegards,\n${school}`;

        case "exam":
            return `Dear ${name},\n\nThe examination schedule${studentLine}${classLine} has been released. Please check the school portal for details.\n\nAll the best,\n${school}`;

        case "holiday":
            return `Dear ${name},\n\nPlease note that the school will remain closed for the upcoming holiday. Classes will resume as per the regular schedule.\n\nRegards,\n${school}`;

        case "meeting":
            return `Dear ${name},\n\nA staff meeting is scheduled. Please attend on time.\n\nRegards,\n${school}`;

        case "custom":
        default:
            return "";
    }
}


/* =====================================================
   GROUP TEMPLATES (NO individual names — generic)
===================================================== */

function buildGroupTemplate(type, gType, className) {

    const school = "Himalayan Public School";

    const salutation = gType === "teachers"
        ? "Dear Teachers"
        : "Dear Parents";

    const classLine = className ? ` (${className})` : "";

    switch (type) {

        case "fee":
            return `${salutation},\n\nThis is a gentle reminder that the school fee${classLine} is due. Kindly pay at the earliest to avoid late charges.\n\nThank you,\n${school}`;

        case "ptm":
            return `${salutation},\n\nA Parent-Teacher Meeting${classLine} has been scheduled. Your presence is highly appreciated.\n\nRegards,\n${school}`;

        case "attendance":
            return `${salutation},\n\nThis is to inform you that some students${classLine} were marked absent today. Please contact the class teacher if there is a valid reason.\n\nRegards,\n${school}`;

        case "exam":
            return `${salutation},\n\nThe examination schedule${classLine} has been released. Please check the school portal for details.\n\nAll the best,\n${school}`;

        case "holiday":
            return `${salutation},\n\nPlease note that the school will remain closed for the upcoming holiday. Classes will resume as per the regular schedule.\n\nRegards,\n${school}`;

        case "meeting":
            return `${salutation},\n\nA staff meeting has been scheduled. Please attend on time.\n\nRegards,\n${school}`;

        default:
            return "";
    }
}


/* =====================================================
   SINGLE WHATSAPP — PARENT
===================================================== */

window.openSingleForParent = function (studentId) {

    const s = students.find(x => x.id === studentId);
    if (!s) return;

    const mobile = normalizePhone(getField(s, ["mobile", "phone", "contact"]));
    if (mobile.length !== 10) {
        showStatus("Is student का mobile number available नहीं है।", "error");
        return;
    }

    const studentName = getField(s, ["studentName", "name", "fullName"]) || "-";
    const fatherName = getField(s, ["fatherName", "father"]) || "";
    const motherName = getField(s, ["motherName", "mother"]) || "";
    const parentName = fatherName || motherName || "Parent";
    const parentRelation = fatherName ? "Father" : (motherName ? "Mother" : "");
    const cls = getField(s, ["className", "class", "standard"]) || "";
    const sec = getField(s, ["section", "sectionName"]) || "";

    singleType = "parent";
    singleRecipient = {
        id: s.id,
        recipientName: parentName,
        extraName: studentName,
        relation: parentRelation,
        className: cls + (sec ? " — " + sec : ""),
        mobile
    };

    $("singleModalTitle").textContent = "💬 Send WhatsApp to Parent";

    $("singleRecipientBox").innerHTML = `
        <div class="row">
            <span class="lbl">Student</span>
            <span class="val">${escapeHTML(studentName)}</span>
        </div>
        <div class="row">
            <span class="lbl">Parent</span>
            <span class="val">${escapeHTML(parentName)}${parentRelation ? " (" + escapeHTML(parentRelation) + ")" : ""}</span>
        </div>
        <div class="row">
            <span class="lbl">Class</span>
            <span class="val">${escapeHTML(cls)}${sec ? " — " + escapeHTML(sec) : ""}</span>
        </div>
        <div class="row">
            <span class="lbl">Mobile</span>
            <span class="val">+91 ${escapeHTML(mobile)}</span>
        </div>
    `;

    $("singleTemplate").value = "fee";
    refreshSingleMessage();

    openModal("singleModal");
};


/* =====================================================
   SINGLE WHATSAPP — TEACHER
===================================================== */

window.openSingleForTeacher = function (teacherId) {

    const t = teachers.find(x => x.id === teacherId);
    if (!t) return;

    const mobile = normalizePhone(getField(t, ["whatsapp", "mobile", "phone", "contact"]));
    if (mobile.length !== 10) {
        showStatus("Is teacher का WhatsApp number available नहीं है।", "error");
        return;
    }

    const teacherName = getField(t, ["teacherName", "name", "fullName"]) || "-";
    const cls = getField(t, ["className", "class", "assignedClass"]) || "";
    const subject = getField(t, ["subject"]) || "";

    singleType = "teacher";
    singleRecipient = {
        id: t.id,
        recipientName: teacherName,
        extraName: subject ? "Subject: " + subject : "",
        className: cls,
        mobile
    };

    $("singleModalTitle").textContent = "💬 Send WhatsApp to Teacher";

    $("singleRecipientBox").innerHTML = `
        <div class="row">
            <span class="lbl">Teacher</span>
            <span class="val">${escapeHTML(teacherName)}</span>
        </div>
        <div class="row">
            <span class="lbl">Class</span>
            <span class="val">${escapeHTML(cls || "—")}</span>
        </div>
        <div class="row">
            <span class="lbl">Subject</span>
            <span class="val">${escapeHTML(subject || "—")}</span>
        </div>
        <div class="row">
            <span class="lbl">WhatsApp</span>
            <span class="val">+91 ${escapeHTML(mobile)}</span>
        </div>
    `;

    $("singleTemplate").value = "meeting";
    refreshSingleMessage();

    openModal("singleModal");
};


function refreshSingleMessage() {

    if (!singleRecipient) return;

    const type = $("singleTemplate").value;

    if (type !== "custom") {
        $("singleMessage").value = buildTemplate(type, singleRecipient);
    }

    $("singleCharCount").textContent = $("singleMessage").value.length;
}


window.sendSingleWhatsApp = async function () {

    if (!singleRecipient) return;

    const message = $("singleMessage").value.trim();
    if (!message) {
        toast("⚠️ Message खाली है");
        return;
    }

    const url = waLink(singleRecipient.mobile, message);
    if (!url) {
        toast("⚠️ Invalid number");
        return;
    }

    await addLogEntry({
        recipientType: singleType,
        recipientId: singleRecipient.id,
        recipientName: singleRecipient.recipientName,
        extraName: singleRecipient.extraName,
        className: singleRecipient.className,
        mobile: singleRecipient.mobile,
        message,
        template: $("singleTemplate").value
    });

    window.open(url, "_blank");

    closeModal("singleModal");
    toast("💬 WhatsApp open हो रहा है");

    await loadLogs();
    renderLogs();
    updateStats();
};


window.copySingleMessage = function () {
    const msg = $("singleMessage").value;
    if (!msg) return;

    if (navigator.clipboard) {
        navigator.clipboard.writeText(msg)
            .then(() => toast("📋 Message copied"))
            .catch(() => toast("⚠️ Copy failed"));
    } else {
        toast("⚠️ Clipboard not available");
    }
};


/* =====================================================
   GROUP MODAL — CLASS GROUP (Parents)
===================================================== */

window.openClassGroupModal = function () {

    groupType = "class";
    groupRecipients = [];

    $("groupModalTitle").textContent = "📤 Send to Class Group";

    const classes = [
        ...new Set(
            students
                .map(s => String(getField(s, ["className", "class", "standard"]) || "").trim())
                .filter(Boolean)
        )
    ].sort(compareClasses);

    $("groupFilters").innerHTML = `
        <div class="form-grid" style="grid-template-columns:1fr 1fr;">
            <div class="form-group">
                <label>Class</label>
                <select id="groupClassSelect">
                    <option value="">Select Class</option>
                    ${classes.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("")}
                </select>
            </div>
            <div class="form-group">
                <label>Section (optional)</label>
                <select id="groupSectionSelect">
                    <option value="">All Sections</option>
                    <option>A</option>
                    <option>B</option>
                    <option>C</option>
                    <option>D</option>
                </select>
            </div>
        </div>
    `;

    $("groupClassSelect").addEventListener("change", updateClassGroupRecipients);
    $("groupSectionSelect").addEventListener("change", updateClassGroupRecipients);

    $("groupTemplate").value = "fee";
    $("groupMessage").value = "";

    updateClassGroupRecipients();

    openModal("groupModal");
};


function updateClassGroupRecipients() {

    const cls = $("groupClassSelect")?.value || "";
    const section = $("groupSectionSelect")?.value || "";

    if (!cls) {
        groupRecipients = [];
        renderGroupRecipients();
        refreshGroupMessage();
        return;
    }

    groupRecipients = students
        .filter(s => {

            const sc = String(getField(s, ["className", "class", "standard"]) || "").trim();
            const ss = String(getField(s, ["section", "sectionName"]) || "").trim();

            if (sc !== cls) return false;
            if (section && ss !== section) return false;

            const mobile = normalizePhone(getField(s, ["mobile", "phone", "contact"]));
            return mobile.length === 10;
        })
        .map(s => {

            const studentName = getField(s, ["studentName", "name", "fullName"]) || "-";
            const fatherName = getField(s, ["fatherName", "father"]) || "";
            const motherName = getField(s, ["motherName", "mother"]) || "";
            const parentName = fatherName || motherName || "Parent";
            const cls2 = getField(s, ["className", "class", "standard"]) || "";
            const sec2 = getField(s, ["section", "sectionName"]) || "";

            return {
                id: s.id,
                recipientType: "parent",
                recipientName: parentName,
                extraName: studentName,
                className: cls2 + (sec2 ? " — " + sec2 : ""),
                mobile: normalizePhone(getField(s, ["mobile", "phone", "contact"]))
            };
        });

    renderGroupRecipients();
    refreshGroupMessage();
}


/* =====================================================
   GROUP MODAL — TEACHERS
===================================================== */

window.openTeachersGroupModal = function () {

    groupType = "teachers";
    groupRecipients = [];

    $("groupModalTitle").textContent = "📤 Send to Teachers Group";

    $("groupFilters").innerHTML = `
        <div class="form-grid" style="grid-template-columns:1fr;">
            <div class="form-group">
                <label>Filter Teachers</label>
                <select id="groupTeacherFilter">
                    <option value="">All Teachers</option>
                    <option value="active">Active Teachers Only</option>
                    <option value="with_class">With Assigned Class</option>
                </select>
            </div>
        </div>
    `;

    $("groupTeacherFilter").addEventListener("change", updateTeachersGroupRecipients);

    $("groupTemplate").value = "meeting";
    $("groupMessage").value = "";

    updateTeachersGroupRecipients();

    openModal("groupModal");
};


function updateTeachersGroupRecipients() {

    const filter = $("groupTeacherFilter")?.value || "";

    groupRecipients = teachers
        .filter(t => {

            const mobile = normalizePhone(getField(t, ["whatsapp", "mobile", "phone", "contact"]));
            if (mobile.length !== 10) return false;

            if (filter === "active") {
                return (getField(t, ["status"]) || "active") === "active";
            }
            if (filter === "with_class") {
                return !!getField(t, ["className", "class", "assignedClass"]);
            }
            return true;
        })
        .map(t => {

            const name = getField(t, ["teacherName", "name", "fullName"]) || "-";
            const cls = getField(t, ["className", "class", "assignedClass"]) || "";
            const subject = getField(t, ["subject"]) || "";

            return {
                id: t.id,
                recipientType: "teacher",
                recipientName: name,
                extraName: subject ? "Subject: " + subject : "",
                className: cls,
                mobile: normalizePhone(getField(t, ["whatsapp", "mobile", "phone", "contact"]))
            };
        });

    renderGroupRecipients();
    refreshGroupMessage();
}


/* =====================================================
   RENDER GROUP RECIPIENTS
===================================================== */

function renderGroupRecipients() {

    $("groupRecipientCount").textContent = groupRecipients.length;

    const list = $("groupRecipientList");

    if (!groupRecipients.length) {
        list.innerHTML = `
            <div class="empty" style="padding:24px;">
                ${groupType === "class"
                    ? "Class select करें to see recipients"
                    : "No teachers with WhatsApp number found"}
            </div>
        `;
        return;
    }

    list.innerHTML = groupRecipients.map((r, idx) => `
        <div class="recipient-row">
            <div class="info">
                <strong>${escapeHTML(r.recipientName)}</strong>
                <small>
                    ${r.extraName ? escapeHTML(r.extraName) + " • " : ""}
                    ${r.className ? escapeHTML(r.className) + " • " : ""}
                    +91 ${escapeHTML(r.mobile)}
                </small>
            </div>
            <button type="button"
                    class="send-btn"
                    onclick="sendToGroupRecipient(${idx})">
                Send
            </button>
        </div>
    `).join("");
}


/* =====================================================
   GROUP MESSAGE — Refresh (NO names)
===================================================== */

function refreshGroupMessage() {

    const type = $("groupTemplate").value;

    if (type === "custom") {
        $("groupCharCount").textContent = $("groupMessage").value.length;
        return;
    }

    let className = "";

    if (groupType === "class") {

        const cls = $("groupClassSelect")?.value || "";
        const sec = $("groupSectionSelect")?.value || "";

        className = cls + (sec ? " - " + sec : "");
    }

    $("groupMessage").value = buildGroupTemplate(type, groupType, className);
    $("groupCharCount").textContent = $("groupMessage").value.length;
}


/* =====================================================
   SEND TO GROUP RECIPIENT (individual — same message)
===================================================== */

window.sendToGroupRecipient = async function (index) {

    const r = groupRecipients[index];
    if (!r) return;

    /*
        Use the exact message from textarea — NO personalization
        All recipients get the same message
    */

    const finalMessage = $("groupMessage").value.trim();

    if (!finalMessage) {
        toast("⚠️ Message खाली है");
        return;
    }

    const url = waLink(r.mobile, finalMessage);
    if (!url) return;

    await addLogEntry({
        recipientType: r.recipientType,
        recipientId: r.id,
        recipientName: r.recipientName,
        extraName: r.extraName,
        className: r.className,
        mobile: r.mobile,
        message: finalMessage,
        template: $("groupTemplate").value
    });

    window.open(url, "_blank");

    toast("💬 WhatsApp open हो रहा है — " + r.recipientName);

    await loadLogs();
    renderLogs();
    updateStats();
};


/* =====================================================
   SEND TO ALL (sequential — same message)
===================================================== */

window.sendToAllGroup = async function () {

    if (!groupRecipients.length) {
        toast("⚠️ No recipients");
        return;
    }

    /*
        Same message for all — NO personalization
    */

    const baseMessage = $("groupMessage").value.trim();

    if (!baseMessage) {
        toast("⚠️ Message खाली है");
        return;
    }

    if (!confirm(
        `Send message to all ${groupRecipients.length} recipients?\n\n` +
        `Browser may block pop-ups. Allow pop-ups for this site.\n\n` +
        `Each WhatsApp chat will open in a new tab.`
    )) {
        return;
    }

    for (let i = 0; i < groupRecipients.length; i++) {

        const r = groupRecipients[i];

        const url = waLink(r.mobile, baseMessage);
        if (!url) continue;

        window.open(url, "_blank");

        await addLogEntry({
            recipientType: r.recipientType,
            recipientId: r.id,
            recipientName: r.recipientName,
            extraName: r.extraName,
            className: r.className,
            mobile: r.mobile,
            message: baseMessage,
            template: $("groupTemplate").value
        });

        await new Promise(res => setTimeout(res, 900));
    }

    toast(`✅ ${groupRecipients.length} messages opened`);

    await loadLogs();
    renderLogs();
    updateStats();

    closeModal("groupModal");
};


window.copyGroupMessage = function () {
    const msg = $("groupMessage").value;
    if (!msg) return;

    if (navigator.clipboard) {
        navigator.clipboard.writeText(msg)
            .then(() => toast("📋 Message copied"))
            .catch(() => toast("⚠️ Copy failed"));
    }
};


window.copyGroupNumbers = function () {

    if (!groupRecipients.length) {
        toast("⚠️ No recipients");
        return;
    }

    const numbers = groupRecipients.map(r => "+91 " + r.mobile).join(", ");

    if (navigator.clipboard) {
        navigator.clipboard.writeText(numbers)
            .then(() => toast(`📋 ${groupRecipients.length} numbers copied`))
            .catch(() => toast("⚠️ Copy failed"));
    }
};


/* =====================================================
   TEMPLATE EVENTS
===================================================== */

function initTemplateEvents() {

    $("singleTemplate").addEventListener("change", refreshSingleMessage);
    $("singleMessage").addEventListener("input", () => {
        $("singleCharCount").textContent = $("singleMessage").value.length;
    });

    $("groupTemplate").addEventListener("change", refreshGroupMessage);
    $("groupMessage").addEventListener("input", () => {
        $("groupCharCount").textContent = $("groupMessage").value.length;
    });
}


/* =====================================================
   MODAL EVENTS
===================================================== */

function initModalEvents() {

    document.querySelectorAll(".overlay").forEach(ov => {
        ov.addEventListener("click", e => {
            if (e.target === ov) ov.classList.remove("show");
        });
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape") {
            document.querySelectorAll(".overlay.show").forEach(o => o.classList.remove("show"));
        }
    });
}


/* =====================================================
   TEACHER CRUD
===================================================== */

function initTeacherForm() {

    const mobile = $("teacherMobile");
    const whatsapp = $("teacherWhatsapp");

    if (mobile && whatsapp) {
        mobile.addEventListener("input", () => {
            if (!whatsapp.value.trim()) {
                whatsapp.placeholder = mobile.value || "Leave blank if same";
            }
        });
    }
}


window.saveTeacher = async function () {

    if (!currentUser) {
        showStatus("Please login first.", "error");
        return;
    }

    const teacherName = $("teacherName").value.trim();
    const mobile = normalizePhone($("teacherMobile").value);
    const whatsappInput = $("teacherWhatsapp").value.trim();
    const whatsapp = whatsappInput ? normalizePhone(whatsappInput) : mobile;
    const email = $("teacherEmail").value.trim();
    const className = $("teacherClass").value;
    const subject = $("teacherSubject").value.trim();
    const designation = $("teacherDesignation").value.trim();
    const status = $("teacherStatus").value;

    if (!teacherName) {
        showStatus("Teacher name भरें।", "error");
        return;
    }

    if (mobile.length !== 10) {
        showStatus("Mobile 10 digits का होना चाहिए।", "error");
        return;
    }

    if (whatsapp.length !== 10) {
        showStatus("WhatsApp 10 digits का होना चाहिए।", "error");
        return;
    }

    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
        showStatus("Email सही format में नहीं है।", "error");
        return;
    }

    const btn = $("saveTeacherBtn");
    btn.disabled = true;
    btn.textContent = "⏳ Saving...";

    try {

        const payload = {
            teacherName,
            mobile,
            whatsapp,
            email,
            className,
            subject,
            designation,
            status,
            updatedAt: serverTimestamp(),
            updatedBy: currentUser.uid
        };

        if (editingTeacherId) {

            await updateDoc(doc(db, TEACHERS_COLLECTION, editingTeacherId), payload);
            showStatus("✅ Teacher updated.", "success");

        } else {

            payload.createdAt = serverTimestamp();
            payload.createdBy = currentUser.uid;

            await addDoc(collection(db, TEACHERS_COLLECTION), payload);
            showStatus("✅ Teacher added.", "success");
        }

        resetTeacherForm();

        await loadTeachers();
        updateStats();
        renderTeachers();

    } catch (error) {
        console.error("Teacher save error:", error);
        showStatus("Save failed: " + error.message, "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "💾 Save Teacher";
    }
};


window.editTeacher = function (id) {

    const t = teachers.find(x => x.id === id);
    if (!t) return;

    editingTeacherId = id;

    $("editTeacherId").value = id;
    $("teacherName").value = getField(t, ["teacherName", "name", "fullName"]);
    $("teacherMobile").value = normalizePhone(getField(t, ["mobile", "phone", "contact"]));
    $("teacherWhatsapp").value = normalizePhone(getField(t, ["whatsapp"]));
    $("teacherEmail").value = getField(t, ["email"]);
    $("teacherClass").value = getField(t, ["className", "class", "assignedClass"]);
    $("teacherSubject").value = getField(t, ["subject"]);
    $("teacherDesignation").value = getField(t, ["designation", "role"]);
    $("teacherStatus").value = getField(t, ["status"]) || "active";

    $("teacherFormTitle").textContent = "✏️ Edit Teacher";
    $("saveTeacherBtn").textContent = "🔄 Update Teacher";

    window.scrollTo({ top: 0, behavior: "smooth" });
    toast("✏️ Edit mode");
};


window.resetTeacherForm = function () {

    editingTeacherId = null;

    $("editTeacherId").value = "";
    $("teacherName").value = "";
    $("teacherMobile").value = "";
    $("teacherWhatsapp").value = "";
    $("teacherEmail").value = "";
    $("teacherClass").value = "";
    $("teacherSubject").value = "";
    $("teacherDesignation").value = "";
    $("teacherStatus").value = "active";

    $("teacherFormTitle").textContent = "➕ Add Teacher";
    $("saveTeacherBtn").textContent = "💾 Save Teacher";
};


window.deleteTeacher = async function (id) {

    const t = teachers.find(x => x.id === id);
    if (!t) return;

    const name = getField(t, ["teacherName", "name"]) || "Teacher";

    if (!confirm(`Delete teacher "${name}"?`)) return;

    try {

        await deleteDoc(doc(db, TEACHERS_COLLECTION, id));
        showStatus("✅ Teacher deleted.", "success");

        await loadTeachers();
        updateStats();
        renderTeachers();

    } catch (error) {
        console.error("Delete error:", error);
        showStatus("Delete failed: " + error.message, "error");
    }
};


/* =====================================================
   LOG ENTRY
===================================================== */

async function addLogEntry(entry) {

    try {
        await addDoc(collection(db, LOG_COLLECTION), {
            ...entry,
            timestamp: serverTimestamp(),
            sentBy: currentUser ? currentUser.uid : "",
            sentByEmail: currentUser ? currentUser.email : ""
        });
    } catch (error) {
        console.error("Log save error:", error);
    }
}


window.clearLog = async function () {

    if (!logs.length) {
        toast("Log already empty");
        return;
    }

    if (!confirm(`Clear all ${logs.length} log entries?`)) return;

    try {

        for (const log of logs) {
            await deleteDoc(doc(db, LOG_COLLECTION, log.id));
        }

        await loadLogs();
        renderLogs();
        updateStats();

        showStatus("✅ Log cleared.", "success");

    } catch (error) {
        console.error("Clear log error:", error);
        showStatus("Clear failed: " + error.message, "error");
    }
};


/* =====================================================
   REFRESH
===================================================== */

$("refreshBtn")?.addEventListener("click", async () => {
    await loadAllData();
    showStatus("✅ Data refreshed.", "success");
    toast("🔄 Refreshed");
});


/* =====================================================
   START
===================================================== */

init();