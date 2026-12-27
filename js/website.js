/*
==========================================================
HIMALAYAN PUBLIC SCHOOL - PREMIUM CERTIFICATE GENERATOR
Bonafide | TC | Character Certificate
Logo Top | Watermark | Royal Border | No emoji
==========================================================
*/

import { db, auth } from "../firebase.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const SESSION = "2026-27";
const SCHOOL_NAME = "HIMALAYAN PUBLIC SCHOOL";
const SCHOOL_ADDRESS = "Chakia, East Champaran, Bihar";
const SCHOOL_AFFIL = "Affiliated to CBSE | School Code: HPS-2026";

// Built-in premium crest logo (SVG data URI)
const DEFAULT_LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <defs>
      <linearGradient id="g1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0b2d5c"/>
        <stop offset="100%" stop-color="#1d4ed8"/>
      </linearGradient>
      <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#f5d77a"/>
        <stop offset="100%" stop-color="#c9a227"/>
      </linearGradient>
    </defs>
    <circle cx="100" cy="100" r="92" fill="url(#g1)" stroke="url(#g2)" stroke-width="6"/>
    <circle cx="100" cy="100" r="80" fill="none" stroke="#f5d77a" stroke-width="2" stroke-dasharray="4 4"/>
    <path d="M55 120 L100 60 L145 120 Z" fill="url(#g2)"/>
    <rect x="72" y="120" width="56" height="12" fill="#f5d77a"/>
    <rect x="80" y="136" width="40" height="8" fill="#ffffff" opacity="0.85"/>
    <circle cx="100" cy="100" r="10" fill="#ffffff" opacity="0.9"/>
    <text x="100" y="172" text-anchor="middle" fill="#f5d77a" font-family="Georgia,serif" font-size="15" font-weight="bold">HPS</text>
  </svg>
  `);

let students = [];
let filtered = [];
let schoolLogo = DEFAULT_LOGO;

// =====================================================
// SAFE HELPERS
// =====================================================

function $(id) {
  return document.getElementById(id);
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function escapeHTML(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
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

function studentName(s) {
  return getField(s, ["studentName", "name", "fullName", "student_name"]) || "Unnamed Student";
}

function studentFather(s) {
  return getField(s, ["fatherName", "father", "fathersName", "guardianName", "guardian"]) || "-";
}

function studentMother(s) {
  return getField(s, ["motherName", "mother", "mothersName"]) || "-";
}

function admissionNo(s) {
  return String(
    getField(s, ["admissionNo", "admissionNumber", "admission_no", "admission"]) || "-"
  ).trim();
}

function studentClass(s) {
  return String(
    getField(s, ["className", "class", "standard", "admissionClass"]) || ""
  ).trim();
}

function studentSection(s) {
  return String(getField(s, ["section", "sectionName"]) || "").trim();
}

function studentDob(s) {
  return getField(s, ["dob", "dateOfBirth", "birthDate"]) || "-";
}

function studentAddress(s) {
  return getField(s, ["address", "village", "city", "permanentAddress"]) || "-";
}

function studentCategory(s) {
  return getField(s, ["category", "caste", "religion"]) || "-";
}

function admissionDate(s) {
  const v = getField(s, ["admissionDate", "dateOfAdmission", "createdAt"]);
  return formatDate(v);
}

function formatDate(value) {
  if (!value) return "-";
  try {
    let d;
    if (typeof value === "object" && typeof value.toDate === "function") {
      d = value.toDate();
    } else if (value instanceof Date) {
      d = value;
    } else {
      const s = String(value).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
        const [y, m, day] = s.slice(0, 10).split("-");
        return `${day}/${m}/${y}`;
      }
      d = new Date(s);
    }
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString("en-IN");
  } catch {
    return String(value);
  }
}

function isActive(s) {
  return (
    s &&
    s.active !== false &&
    s.deleted !== true &&
    String(s.status || "").toLowerCase() !== "deleted"
  );
}

function compareClasses(a, b) {
  const A = String(a || "");
  const B = String(b || "");
  const nA = parseInt(A.replace(/\D/g, ""));
  const nB = parseInt(B.replace(/\D/g, ""));
  if (!isNaN(nA) && !isNaN(nB) && nA !== nB) return nA - nB;
  return A.localeCompare(B, undefined, { numeric: true });
}

// =====================================================
// LOAD SCHOOL LOGO FROM SETTINGS
// =====================================================

async function loadSchoolSettings() {
  try {
    const snap = await getDocs(collection(db, "website_settings"));
    if (!snap.empty) {
      const data = snap.docs[0].data();
      const url = getField(data, ["logo", "logoUrl", "schoolLogo", "image"]);
      if (url && /^https?:\/\//i.test(String(url))) {
        schoolLogo = String(url);
        const input = $("logoUrlInput");
        if (input) input.value = schoolLogo;
      }
    }
  } catch (err) {
    console.warn("Settings load skipped:", err);
  }

  const headerLogo = $("headerLogo");
  if (headerLogo) headerLogo.src = schoolLogo;
}

window.applyLogoUrl = function () {
  const input = $("logoUrlInput");
  if (!input) return;

  const url = String(input.value || "").trim();
  if (!url) {
    schoolLogo = DEFAULT_LOGO;
  } else if (/^(https?:\/\/|data:image\/)/i.test(url)) {
    schoolLogo = url;
  } else {
    alert("Valid image URL daalein (https://... ya data:image/...)");
    return;
  }

  const headerLogo = $("headerLogo");
  if (headerLogo) headerLogo.src = schoolLogo;
};

// =====================================================
// LOAD STUDENTS
// =====================================================

window.loadStudents = async function () {
  const tbody = $("studentsTable");
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">Loading students...</td></tr>`;
  }

  try {
    const snap = await getDocs(collection(db, "students"));
    students = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(isActive);

    populateClassFilter();
    applyFilters();
  } catch (err) {
    console.error("Students load error:", err);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="8" class="empty">Students load failed: ${escapeHTML(err.message)}</td></tr>`;
    }
  }
};

function populateClassFilter() {
  const select = $("classFilter");
  if (!select) return;

  const previous = select.value;
  const classes = [
    ...new Set(students.map((s) => studentClass(s)).filter(Boolean))
  ].sort(compareClasses);

  select.innerHTML = `<option value="">All Classes</option>`;
  classes.forEach((cls) => {
    const opt = document.createElement("option");
    opt.value = cls;
    opt.textContent = cls;
    select.appendChild(opt);
  });

  if (previous && [...select.options].some((o) => o.value === previous)) {
    select.value = previous;
  }
}

// =====================================================
// FILTER + RENDER
// =====================================================

function applyFilters() {
  const classFilter = $("classFilter")?.value || "";
  const search = String($("searchInput")?.value || "").trim().toLowerCase();

  filtered = students
    .filter((s) => {
      const cls = studentClass(s);
      if (classFilter && cls !== classFilter) return false;

      if (search) {
        const text = [admissionNo(s), studentName(s), studentFather(s)]
          .join(" ")
          .toLowerCase();
        if (!text.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const ca = studentClass(a);
      const cb = studentClass(b);
      if (ca !== cb) return compareClasses(ca, cb);
      return studentName(a).localeCompare(studentName(b), undefined, {
        numeric: true
      });
    });

  renderStudents();
  updateStats(classFilter);
}

function updateStats(classFilter) {
  setText("statTotal", students.length);
  setText("statFiltered", filtered.length);
  setText("statClass", classFilter || "All");
  setText("statSession", SESSION);
  setText("listInfo", `Showing ${filtered.length} of ${students.length} students`);
}

function renderStudents() {
  const tbody = $("studentsTable");
  if (!tbody) return;

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">Koi student nahi mila.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((s) => {
      return `
<tr>
  <td><strong>${escapeHTML(admissionNo(s))}</strong></td>
  <td>${escapeHTML(studentName(s))}</td>
  <td>${escapeHTML(studentFather(s))}</td>
  <td>${escapeHTML(studentMother(s))}</td>
  <td>${escapeHTML(studentDob(s))}</td>
  <td>${escapeHTML(studentClass(s) || "-")}</td>
  <td>${escapeHTML(studentSection(s) || "-")}</td>
  <td>
    <button class="primary" onclick="generateCertificate('${escapeHTML(s.id)}')">Generate</button>
  </td>
</tr>`;
    })
    .join("");
}

// =====================================================
// CERTIFICATE SHELL (Premium)
// =====================================================

function buildShell(title, metaHtml, bodyHtml) {
  return `
<div class="certificate-box">
  <div class="cert-border-outer">
    <div class="cert-border-inner">

      <div class="cert-watermark">
        <img src="${escapeHTML(schoolLogo)}" alt="Watermark">
      </div>

      <div class="corner tl"></div>
      <div class="corner tr"></div>
      <div class="corner bl"></div>
      <div class="corner br"></div>

      <div class="cert-head">
        <img class="cert-logo" src="${escapeHTML(schoolLogo)}" alt="School Logo">
        <div class="cert-school">
          <h1>${escapeHTML(SCHOOL_NAME)}</h1>
          <div class="sub">${escapeHTML(SCHOOL_ADDRESS)}</div>
          <div class="affil">${escapeHTML(SCHOOL_AFFIL)} | Session: ${escapeHTML(SESSION)}</div>
        </div>
        <img class="cert-logo" src="${escapeHTML(schoolLogo)}" alt="School Logo">
      </div>

      <div class="cert-title-wrap">
        <div class="cert-title">${escapeHTML(title)}</div>
      </div>

      <div class="cert-meta">
        ${metaHtml}
      </div>

      <div class="cert-body">
        ${bodyHtml}
      </div>

      <div class="cert-footer">
        <div>
          <div class="sign-line"></div>
          Class Teacher
        </div>
        <div>
          <div class="sign-line"></div>
          Accountant
        </div>
        <div>
          <div class="sign-line"></div>
          Principal
        </div>
      </div>

      <div class="cert-strip"></div>
    </div>
  </div>
</div>`;
}

function metaBlock(certNo, dateStr) {
  return `
    <div>Certificate No: ${escapeHTML(certNo)}</div>
    <div>Date: ${escapeHTML(dateStr)}</div>
  `;
}

function row(label, value) {
  return `
  <div class="cert-row">
    <div class="label">${escapeHTML(label)}:</div>
    <div class="value">${escapeHTML(value || "-")}</div>
  </div>`;
}

// =====================================================
// GENERATE CERTIFICATE
// =====================================================

window.generateCertificate = function (studentId) {
  const student = students.find((s) => String(s.id) === String(studentId));
  if (!student) {
    alert("Student nahi mila.");
    return;
  }

  const type = $("certType")?.value || "bonafide";
  const dateVal = $("certDate")?.value || new Date().toISOString().slice(0, 10);
  const certDateStr = formatDate(dateVal);

  let certNo = String($("certNumber")?.value || "").trim();
  if (!certNo) {
    const prefix = type === "bonafide" ? "BON" : type === "tc" ? "TC" : "CHR";
    const random = Math.floor(1000 + Math.random() * 9000);
    certNo = `HPS/${prefix}/${SESSION}/${random}`;
  }

  let html = "";

  if (type === "bonafide") {
    html = buildBonafide(student, certNo, certDateStr);
  } else if (type === "tc") {
    html = buildTC(student, certNo, certDateStr);
  } else {
    html = buildCharacter(student, certNo, certDateStr);
  }

  const box = $("certificateBox");
  if (box) box.innerHTML = html;

  const preview = $("previewWrap");
  if (preview) {
    preview.style.display = "block";
    preview.scrollIntoView({ behavior: "smooth", block: "start" });
  }
};

// =====================================================
// BONAFIDE CERTIFICATE
// =====================================================

function buildBonafide(s, certNo, dateStr) {
  const name = studentName(s);
  const father = studentFather(s);
  const mother = studentMother(s);
  const cls = studentClass(s);
  const section = studentSection(s);
  const admNo = admissionNo(s);
  const dob = studentDob(s);
  const admDate = admissionDate(s);
  const address = studentAddress(s);

  const body = `
    ${row("Admission No", admNo)}
    ${row("Student Name", name)}
    ${row("Father's Name", father)}
    ${row("Mother's Name", mother)}
    ${row("Date of Birth", dob)}
    ${row("Class & Section", cls + (section ? " - " + section : ""))}
    ${row("Address", address)}

    <p class="cert-para">
      This is to certify that <b>${escapeHTML(name)}</b>, son/daughter of
      Mr. <b>${escapeHTML(father)}</b> and Mrs. <b>${escapeHTML(mother)}</b>,
      is a bonafide student of this school. He/She is studying in
      <b>${escapeHTML(cls)}${section ? " - " + escapeHTML(section) : ""}</b>
      during the academic session <b>${escapeHTML(SESSION)}</b>.
      His/Her date of birth as per school records is <b>${escapeHTML(dob)}</b>
      and admission number is <b>${escapeHTML(admNo)}</b>
      (Admission Date: ${escapeHTML(admDate)}).
    </p>

    <p class="cert-para">
      This certificate is issued on request for official purposes.
    </p>
  `;

  return buildShell("Bonafide Certificate", metaBlock(certNo, dateStr), body);
}

// =====================================================
// TRANSFER CERTIFICATE (TC)
// =====================================================

function buildTC(s, certNo, dateStr) {
  const name = studentName(s);
  const father = studentFather(s);
  const mother = studentMother(s);
  const cls = studentClass(s);
  const section = studentSection(s);
  const admNo = admissionNo(s);
  const dob = studentDob(s);
  const admDate = admissionDate(s);
  const address = studentAddress(s);
  const category = studentCategory(s);

  const body = `
    ${row("TC No", certNo)}
    ${row("Admission No", admNo)}
    ${row("Student Name", name)}
    ${row("Father's Name", father)}
    ${row("Mother's Name", mother)}
    ${row("Date of Birth", dob)}
    ${row("Category", category)}
    ${row("Class Last Attended", cls + (section ? " - " + section : ""))}
    ${row("Date of Admission", admDate)}
    ${row("Date of Leaving", dateStr)}
    ${row("Address", address)}

    <p class="cert-para">
      This is to certify that <b>${escapeHTML(name)}</b>, son/daughter of
      Mr. <b>${escapeHTML(father)}</b>, was a bonafide student of this school
      and studied in <b>${escapeHTML(cls)}${section ? " - " + escapeHTML(section) : ""}</b>.
      He/She has left the school on <b>${escapeHTML(dateStr)}</b>.
      All dues have been cleared as per records. No objection certificate is
      issued for further admission elsewhere.
    </p>
  `;

  return buildShell("Transfer Certificate", metaBlock(certNo, dateStr), body);
}

// =====================================================
// CHARACTER CERTIFICATE
// =====================================================

function buildCharacter(s, certNo, dateStr) {
  const name = studentName(s);
  const father = studentFather(s);
  const cls = studentClass(s);
  const section = studentSection(s);
  const admNo = admissionNo(s);
  const dob = studentDob(s);

  const body = `
    ${row("Admission No", admNo)}
    ${row("Student Name", name)}
    ${row("Father's Name", father)}
    ${row("Date of Birth", dob)}
    ${row("Class", cls + (section ? " - " + section : ""))}

    <p class="cert-para">
      This is to certify that <b>${escapeHTML(name)}</b>, son/daughter of
      Mr. <b>${escapeHTML(father)}</b>, was a student of this school during
      the academic session <b>${escapeHTML(SESSION)}</b>.
    </p>

    <p class="cert-para">
      During his/her stay in the school, his/her conduct and character were found
      to be <b>Good</b>. He/She was sincere, disciplined and respectful towards
      teachers and elders. He/She took active part in school activities.
    </p>

    <p class="cert-para">
      We wish him/her success in future endeavours.
    </p>
  `;

  return buildShell("Character Certificate", metaBlock(certNo, dateStr), body);
}

// =====================================================
// PREVIEW CLOSE
// =====================================================

window.closePreview = function () {
  const preview = $("previewWrap");
  if (preview) preview.style.display = "none";
  const box = $("certificateBox");
  if (box) box.innerHTML = "";
};

// =====================================================
// EVENTS
// =====================================================

document.addEventListener("DOMContentLoaded", () => {
  const dateEl = $("certDate");
  if (dateEl) dateEl.value = new Date().toISOString().slice(0, 10);

  const classEl = $("classFilter");
  if (classEl) classEl.addEventListener("change", applyFilters);

  const searchEl = $("searchInput");
  if (searchEl) searchEl.addEventListener("input", applyFilters);
});

// =====================================================
// INIT
// =====================================================

onAuthStateChanged(auth, async () => {
  await loadSchoolSettings();
  await loadStudents();
});