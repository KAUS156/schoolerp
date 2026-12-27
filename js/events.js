/*
==========================================================
HIMALAYAN PUBLIC SCHOOL — EVENTS & ACTIVITIES
==========================================================

Features:
- Create / Edit / Delete events
- Firebase Firestore storage
- Filters by type, status, class, date
- Search
- Stats
- Print single event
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


const auth = fb.auth;
const db = fb.db;
const authPersistence = fb.authPersistence;


/* =====================================================
   CONFIG
===================================================== */

const EVENTS_COLLECTION = "events";

const SESSION = "2026-27";


/* =====================================================
   STATE
===================================================== */

let currentUser = null;
let allEvents = [];
let deleteEventId = null;


/* =====================================================
   DOM
===================================================== */

const $ = id => document.getElementById(id);

const form = $("eventForm");
const editEventId = $("editEventId");
const formTitle = $("formTitle");
const editingHint = $("editingHint");
const saveEventBtn = $("saveEventBtn");
const resetFormBtn = $("resetFormBtn");
const printFormBtn = $("printFormBtn");
const refreshBtn = $("refreshBtn");

const eventsTableBody = $("eventsTableBody");
const searchInput = $("searchInput");
const typeFilter = $("typeFilter");
const statusFilter = $("statusFilter");
const classFilter = $("classFilter");
const dateFilter = $("dateFilter");
const recordCount = $("recordCount");

const totalEventsEl = $("totalEvents");
const upcomingEventsEl = $("upcomingEvents");
const completedEventsEl = $("completedEvents");
const cancelledEventsEl = $("cancelledEvents");
const thisMonthEventsEl = $("thisMonthEvents");

const deleteModal = $("deleteModal");
const cancelDelete = $("cancelDelete");
const confirmDelete = $("confirmDelete");

const statusMessage = $("statusMessage");


/* =====================================================
   START
===================================================== */

document.addEventListener("DOMContentLoaded", async () => {

    setDefaultDates();

    setupFormEvents();
    setupFilterEvents();
    setupModalEvents();

    await checkAuthAndLoad();
});


/* =====================================================
   AUTH
===================================================== */

async function checkAuthAndLoad() {

    try {

        if (authPersistence && typeof authPersistence.then === "function") {
            await authPersistence;
        }

        /*
            Wait for auth state
        */

        const unsub = auth.onAuthStateChanged(async user => {
            unsub();

            currentUser = user;

            if (!user) {
                showStatus("Please login first.", "error");
                return;
            }

            console.log("Events page user:", user.email);

            await loadEvents();

        });

    } catch (error) {

        console.error("Auth error:", error);
        showStatus("Auth error: " + error.message, "error");
    }
}


/* =====================================================
   DATES
===================================================== */

function getTodayString() {

    const d = new Date();

    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");

    return `${y}-${m}-${day}`;
}


function setDefaultDates() {

    const today = getTodayString();

    const startDateEl = $("eventStartDate");

    if (startDateEl && !startDateEl.value) {
        startDateEl.value = today;
    }
}


/* =====================================================
   LOAD EVENTS
===================================================== */

async function loadEvents() {

    try {

        eventsTableBody.innerHTML = `
            <tr>
                <td colspan="10" class="empty">
                    Loading events...
                </td>
            </tr>
        `;

        const snapshot = await getDocs(collection(db, EVENTS_COLLECTION));

        allEvents = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));

        allEvents.sort((a, b) => {
            /*
                Sort by startDate ascending (nearest first)
                Then by title
            */
            const dateCmp = String(a.startDate || "").localeCompare(
                String(b.startDate || "")
            );
            if (dateCmp !== 0) return dateCmp;
            return String(a.title || "").localeCompare(String(b.title || ""));
        });

        console.log("Events loaded:", allEvents.length);

        updateStats();
        renderEvents();

    } catch (error) {

        console.error("Load events error:", error);

        eventsTableBody.innerHTML = `
            <tr>
                <td colspan="10" class="empty">
                    <strong style="color:#dc2626;">Failed to load events</strong>
                    <p style="margin-top:8px;color:#64748b;font-size:12px;">
                        ${escapeHTML(error.message || "")}
                    </p>
                </td>
            </tr>
        `;

        showStatus("Load failed: " + error.message, "error");
    }
}


/* =====================================================
   STATS
===================================================== */

function updateStats() {

    const today = getTodayString();

    const monthStart = today.slice(0, 7) + "-01";
    const monthEnd = today.slice(0, 7) + "-31";

    let upcoming = 0;
    let ongoing = 0;
    let completed = 0;
    let cancelled = 0;
    let thisMonth = 0;

    allEvents.forEach(ev => {

        const status = String(ev.status || "").trim();

        if (status === "Upcoming") upcoming++;
        else if (status === "Ongoing") ongoing++;
        else if (status === "Completed") completed++;
        else if (status === "Cancelled") cancelled++;

        const sd = String(ev.startDate || "");

        if (sd >= monthStart && sd <= monthEnd) {
            thisMonth++;
        }
    });

    totalEventsEl.textContent = allEvents.length;
    upcomingEventsEl.textContent = upcoming;
    completedEventsEl.textContent = completed;
    cancelledEventsEl.textContent = cancelled;
    thisMonthEventsEl.textContent = thisMonth;
}


/* =====================================================
   FORM EVENTS
===================================================== */

function setupFormEvents() {

    form.addEventListener("submit", handleSaveEvent);

    resetFormBtn.addEventListener("click", () => {
        resetForm();
        clearMessage();
    });

    printFormBtn.addEventListener("click", () => {

        const id = editEventId.value;

        if (id) {
            printEvent(id);
            return;
        }

        /* Print current form data */

        const data = getFormData();

        if (!data.title) {
            showStatus("Enter at least event title before printing.", "error");
            return;
        }

        printEventData(data);
    });

    refreshBtn.addEventListener("click", async () => {
        await loadEvents();
        showStatus("Events refreshed.", "success");
    });

    /*
        Auto-set end date = start date when start date changes
        and end date is empty
    */

    const startDateEl = $("eventStartDate");
    const endDateEl = $("eventEndDate");

    if (startDateEl && endDateEl) {

        startDateEl.addEventListener("change", () => {

            if (!endDateEl.value && startDateEl.value) {
                endDateEl.value = startDateEl.value;
            }
        });
    }
}


/* =====================================================
   FILTER EVENTS
===================================================== */

function setupFilterEvents() {

    searchInput.addEventListener("input", renderEvents);
    typeFilter.addEventListener("change", renderEvents);
    statusFilter.addEventListener("change", renderEvents);
    classFilter.addEventListener("change", renderEvents);
    dateFilter.addEventListener("change", renderEvents);
}


/* =====================================================
   MODAL EVENTS
===================================================== */

function setupModalEvents() {

    cancelDelete.addEventListener("click", () => {
        deleteEventId = null;
        deleteModal.classList.remove("show");
    });

    confirmDelete.addEventListener("click", async () => {

        if (!deleteEventId) return;

        try {

            confirmDelete.disabled = true;
            confirmDelete.textContent = "Deleting...";

            await deleteDoc(doc(db, EVENTS_COLLECTION, deleteEventId));

            deleteEventId = null;
            deleteModal.classList.remove("show");

            showStatus("Event deleted successfully.", "success");

            await loadEvents();

        } catch (error) {

            console.error("Delete error:", error);
            showStatus("Delete failed: " + error.message, "error");

        } finally {

            confirmDelete.disabled = false;
            confirmDelete.textContent = "Delete";
        }
    });
}


/* =====================================================
   FORM DATA
===================================================== */

function getFormData() {

    return {
        title: $("eventTitle").value.trim(),
        eventType: $("eventType").value,
        startDate: $("eventStartDate").value,
        endDate: $("eventEndDate").value || $("eventStartDate").value,
        startTime: $("eventStartTime").value,
        endTime: $("eventEndTime").value,
        venue: $("eventVenue").value.trim(),
        className: $("eventClass").value,
        organizer: $("eventOrganizer").value.trim(),
        description: $("eventDescription").value.trim(),
        status: $("eventStatus").value
    };
}


/* =====================================================
   SAVE EVENT (create / update)
===================================================== */

async function handleSaveEvent(e) {

    e.preventDefault();

    if (!currentUser) {
        showStatus("Please login first.", "error");
        return;
    }

    const data = getFormData();

    /* ===== VALIDATION ===== */

    if (!data.title) {
        showStatus("Event title भरें।", "error");
        return;
    }

    if (!data.eventType) {
        showStatus("Event type चुनें।", "error");
        return;
    }

    if (!data.startDate) {
        showStatus("Start date select करें।", "error");
        return;
    }

    if (data.endDate && data.endDate < data.startDate) {
        showStatus("End date start date से पहले नहीं हो सकती।", "error");
        return;
    }

    if (data.startTime && data.endTime && data.endTime <= data.startTime) {
        showStatus("End time start time से बाद का होना चाहिए।", "error");
        return;
    }

    const editingId = editEventId.value;

    const payload = {
        title: data.title,
        eventType: data.eventType,
        startDate: data.startDate,
        endDate: data.endDate,
        startTime: data.startTime,
        endTime: data.endTime,
        venue: data.venue,
        className: data.className,
        organizer: data.organizer,
        description: data.description,
        status: data.status,
        session: SESSION,
        updatedAt: serverTimestamp(),
        updatedBy: currentUser.uid
    };

    try {

        saveEventBtn.disabled = true;
        saveEventBtn.textContent = editingId ? "⏳ Updating..." : "⏳ Saving...";

        if (editingId) {

            await updateDoc(
                doc(db, EVENTS_COLLECTION, editingId),
                payload
            );

            showStatus("✅ Event updated successfully.", "success");

        } else {

            payload.createdAt = serverTimestamp();
            payload.createdBy = currentUser.uid;

            await addDoc(collection(db, EVENTS_COLLECTION), payload);

            showStatus("✅ Event added successfully.", "success");
        }

        resetForm();
        await loadEvents();

    } catch (error) {

        console.error("Save error:", error);
        showStatus("Save failed: " + error.message, "error");

    } finally {

        saveEventBtn.disabled = false;
        saveEventBtn.textContent = "💾 Save Event";
    }
}


/* =====================================================
   RESET FORM
===================================================== */

function resetForm() {

    form.reset();

    editEventId.value = "";
    formTitle.textContent = "➕ Add New Event";
    editingHint.textContent = "";
    saveEventBtn.textContent = "💾 Save Event";

    setDefaultDates();

    /* Restore defaults */

    $("eventType").value = "";
    $("eventStatus").value = "Upcoming";
    $("eventClass").value = "";
}


/* =====================================================
   RENDER EVENTS TABLE
===================================================== */

function renderEvents() {

    const search = searchInput.value.trim().toLowerCase();
    const typeVal = typeFilter.value;
    const statusVal = statusFilter.value;
    const classVal = classFilter.value;
    const dateVal = dateFilter.value;

    const filtered = allEvents.filter(ev => {

        const searchText = [
            ev.title,
            ev.venue,
            ev.organizer,
            ev.description,
            ev.eventType
        ]
            .map(v => String(v || "").toLowerCase())
            .join(" ");

        const matchesSearch = !search || searchText.includes(search);
        const matchesType = !typeVal || ev.eventType === typeVal;
        const matchesStatus = !statusVal || ev.status === statusVal;
        const matchesClass = !classVal || ev.className === classVal;

        /*
            Date filter: event's date range contains the selected date
        */

        const matchesDate = !dateVal ||
            (
                ev.startDate <= dateVal &&
                (ev.endDate || ev.startDate) >= dateVal
            );

        return matchesSearch && matchesType && matchesStatus && matchesClass && matchesDate;
    });

    recordCount.textContent = filtered.length + " Events";

    if (!filtered.length) {

        eventsTableBody.innerHTML = `
            <tr>
                <td colspan="10" class="empty">
                    <div style="font-size:42px;">🎉</div>
                    <strong>No events found</strong>
                    <p style="margin-top:8px;">
                        Add an event or change the filter.
                    </p>
                </td>
            </tr>
        `;
        return;
    }

    eventsTableBody.innerHTML = filtered.map((ev, idx) => {

        const typeClass = "type-" + String(ev.eventType || "other").toLowerCase();
        const statusClass = "status-" + String(ev.status || "upcoming").toLowerCase();

        const dateStr = formatDateRange(ev.startDate, ev.endDate);
        const timeStr = formatTimeRange(ev.startTime, ev.endTime);

        return `
            <tr>

                <td>${idx + 1}</td>

                <td>
                    <div class="event-title">
                        ${escapeHTML(ev.title || "-")}
                    </div>
                    ${ev.description
                        ? `<div class="event-desc">${escapeHTML(ev.description)}</div>`
                        : ""}
                </td>

                <td>
                    <span class="type-badge ${typeClass}">
                        ${escapeHTML(ev.eventType || "-")}
                    </span>
                </td>

                <td>
                    <div class="date-cell">
                        <strong>${escapeHTML(dateStr)}</strong>
                    </div>
                </td>

                <td>
                    <div class="date-cell">
                        <strong>${escapeHTML(timeStr)}</strong>
                    </div>
                </td>

                <td>
                    ${escapeHTML(ev.venue || "-")}
                </td>

                <td>
                    ${ev.className
                        ? `<span class="type-badge type-academic">${escapeHTML(ev.className)}</span>`
                        : `<span style="color:#94a3b8;font-size:11.5px;">All Classes</span>`}
                </td>

                <td>
                    ${escapeHTML(ev.organizer || "-")}
                </td>

                <td>
                    <span class="status-badge ${statusClass}">
                        ${escapeHTML(ev.status || "-")}
                    </span>
                </td>

                <td>
                    <div class="action-buttons">
                        <button
                            class="action edit"
                            onclick="editEvent('${escapeHTML(ev.id)}')"
                            type="button"
                        >Edit</button>

                        <button
                            class="action print-row"
                            onclick="printEvent('${escapeHTML(ev.id)}')"
                            type="button"
                        >Print</button>

                        <button
                            class="action delete"
                            onclick="openDeleteModal('${escapeHTML(ev.id)}')"
                            type="button"
                        >Delete</button>
                    </div>
                </td>

            </tr>
        `;
    }).join("");
}


/* =====================================================
   EDIT EVENT
===================================================== */

window.editEvent = function (id) {

    const ev = allEvents.find(e => e.id === id);

    if (!ev) {
        showStatus("Event not found.", "error");
        return;
    }

    editEventId.value = ev.id;

    $("eventTitle").value = ev.title || "";
    $("eventType").value = ev.eventType || "";
    $("eventStartDate").value = ev.startDate || "";
    $("eventEndDate").value = ev.endDate || "";
    $("eventStartTime").value = ev.startTime || "";
    $("eventEndTime").value = ev.endTime || "";
    $("eventVenue").value = ev.venue || "";
    $("eventClass").value = ev.className || "";
    $("eventOrganizer").value = ev.organizer || "";
    $("eventDescription").value = ev.description || "";
    $("eventStatus").value = ev.status || "Upcoming";

    formTitle.textContent = "✏️ Edit Event";
    editingHint.textContent = "Editing: " + (ev.title || "event");
    saveEventBtn.textContent = "🔄 Update Event";

    window.scrollTo({ top: 0, behavior: "smooth" });

    showStatus("Editing event: " + (ev.title || ""), "info");
};


/* =====================================================
   DELETE MODAL
===================================================== */

window.openDeleteModal = function (id) {

    const ev = allEvents.find(e => e.id === id);

    if (!ev) return;

    deleteEventId = id;
    deleteModal.classList.add("show");
};


/* =====================================================
   PRINT EVENT
===================================================== */

window.printEvent = function (id) {

    const ev = allEvents.find(e => e.id === id);

    if (!ev) {
        showStatus("Event not found.", "error");
        return;
    }

    printEventData(ev);
};


function printEventData(ev) {

    const printWindow = window.open("", "_blank", "width=900,height=800");

    if (!printWindow) {
        showStatus("Please allow pop-ups for printing.", "error");
        return;
    }

    const dateStr = formatDateRange(ev.startDate, ev.endDate);
    const timeStr = formatTimeRange(ev.startTime, ev.endTime);

    printWindow.document.write(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>${escapeHTML(ev.title || "Event")} — HPS</title>

<style>
body{font-family:Arial,sans-serif;margin:0;padding:25px;color:#111827;}
.receipt{max-width:900px;margin:auto;border:2px solid #7c3aed;padding:25px;}
.header{text-align:center;border-bottom:2px solid #7c3aed;padding-bottom:15px;margin-bottom:20px;}
.header h1{margin:0;color:#7c3aed;font-size:26px;}
.header p{margin:5px 0;font-size:13px;color:#64748b;}
.title{text-align:center;margin:16px 0;font-size:20px;font-weight:bold;color:#7c3aed;}
.subtitle{text-align:center;margin:10px 0 20px;font-size:14px;color:#475569;}
table{width:100%;border-collapse:collapse;margin-bottom:18px;}
th,td{border:1px solid #cbd5e1;padding:10px;font-size:13px;text-align:left;}
th{background:#f1f5f9;width:30%;}
.desc-box{background:#f8fafc;border:1px solid #cbd5e1;padding:14px;border-radius:6px;font-size:13px;line-height:1.6;min-height:60px;}
.footer{text-align:center;margin-top:40px;padding-top:20px;border-top:1px dashed #cbd5e1;font-size:11px;color:#64748b;}
@media print{body{padding:0;}}
</style>
</head>
<body>

<div class="receipt">

<div class="header">
    <h1>Himalayan Public School</h1>
    <p>Event Notice / Activity Report</p>
    <p>Academic Session: <strong>${escapeHTML(ev.session || SESSION)}</strong></p>
</div>

<div class="title">
    ${escapeHTML(ev.title || "Untitled Event")}
</div>

<div class="subtitle">
    ${escapeHTML(ev.eventType || "")} ${ev.className ? "• " + escapeHTML(ev.className) : ""}
</div>

<table>
    <tr>
        <th>Event Type</th>
        <td>${escapeHTML(ev.eventType || "-")}</td>
    </tr>
    <tr>
        <th>Date</th>
        <td>${escapeHTML(dateStr)}</td>
    </tr>
    <tr>
        <th>Time</th>
        <td>${escapeHTML(timeStr)}</td>
    </tr>
    <tr>
        <th>Venue</th>
        <td>${escapeHTML(ev.venue || "-")}</td>
    </tr>
    <tr>
        <th>Class</th>
        <td>${escapeHTML(ev.className || "All Classes")}</td>
    </tr>
    <tr>
        <th>Organizer</th>
        <td>${escapeHTML(ev.organizer || "-")}</td>
    </tr>
    <tr>
        <th>Status</th>
        <td><strong>${escapeHTML(ev.status || "-")}</strong></td>
    </tr>
</table>

<h3 style="color:#7c3aed;margin-bottom:8px;">Description</h3>
<div class="desc-box">
    ${ev.description ? escapeHTML(ev.description) : "<em>No description provided.</em>"}
</div>

<div class="footer">
    <p>Generated by HPS School Management ERP</p>
    <p>Date: ${new Date().toLocaleDateString("en-IN")}</p>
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
   HELPERS
===================================================== */

function formatDateRange(startDate, endDate) {

    if (!startDate) return "-";

    const start = formatDate(startDate);

    if (!endDate || endDate === startDate) {
        return start;
    }

    return start + " — " + formatDate(endDate);
}


function formatTimeRange(startTime, endTime) {

    if (!startTime && !endTime) return "-";

    const start = startTime ? formatTime(startTime) : "";
    const end = endTime ? formatTime(endTime) : "";

    if (!start && !end) return "-";
    if (!end) return start;
    if (!start) return end;

    return start + " — " + end;
}


function formatTime(time) {

    if (!time) return "-";

    const parts = String(time).split(":");
    let hour = Number(parts[0]);
    const minute = parts[1] || "00";

    const ampm = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;

    return `${hour}:${minute} ${ampm}`;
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


function escapeHTML(value) {

    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function showStatus(text, type = "success") {

    if (!statusMessage) {
        console.log(type.toUpperCase() + ":", text);
        return;
    }

    statusMessage.textContent = text;
    statusMessage.className = "show " + type;

    clearTimeout(window.__evMsgTimer);

    window.__evMsgTimer = setTimeout(() => {
        statusMessage.className = "";
        statusMessage.style.display = "none";
    }, 5000);
}


function clearMessage() {

    if (statusMessage) {
        statusMessage.className = "";
        statusMessage.textContent = "";
    }
}