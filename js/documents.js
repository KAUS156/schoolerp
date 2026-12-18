// documents.js — Firestore-backed student and teacher directory
import { auth, db } from "../firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
let students = [];
let teachers = [];
let activeType = "students";

const studentFields = {
  name: ["name","studentName","fullName","firstName"],
  code: ["admissionNo","admissionNumber","studentId","rollNo","registrationNo","id"],
  className: ["className","class","grade","standard"],
  section: ["section"],
  phone: ["phone","mobile","contactNumber","fatherPhone","guardianPhone"],
  documents: ["documents","document","documentUrl","documentsUrl","fileUrl","photoUrl","aadhaarUrl","birthCertificateUrl","transferCertificateUrl"]
};
const teacherFields = {
  name: ["name","teacherName","fullName","staffName","firstName"],
  code: ["employeeId","staffId","teacherId","id"],
  subject: ["subject","subjects","qualification","designation"],
  phone: ["phone","mobile","contactNumber"],
  documents: ["documents","document","documentUrl","documentsUrl","fileUrl","photoUrl","aadhaarUrl","certificateUrl","resumeUrl"]
};

function pick(obj, keys) {
  for (const key of keys) {
    const value = obj?.[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return "";
}
function plain(value) {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(plain).filter(Boolean).join(", ");
  if (typeof value === "object") {
    if (typeof value.toDate === "function") return value.toDate().toLocaleDateString("en-IN");
    if (value.url || value.downloadURL || value.downloadUrl) return value.url || value.downloadURL || value.downloadUrl;
    return "";
  }
  return String(value);
}
function safeUrl(value) {
  const raw = plain(value).trim();
  if (!raw) return "";
  try {
    const u = new URL(raw, location.href);
    return ["http:", "https:"].includes(u.protocol) ? u.href : "";
  } catch { return ""; }
}
function collectLinks(record, fieldNames) {
  const found = [];
  for (const field of fieldNames) {
    const value = record?.[field];
    if (Array.isArray(value)) {
      value.forEach((item, i) => {
        const url = safeUrl(item);
        if (url) found.push({ label: item?.name || item?.title || `Document ${i+1}`, url });
      });
    } else if (value && typeof value === "object" && !value.toDate) {
      for (const [key, item] of Object.entries(value)) {
        const url = safeUrl(item?.url || item?.downloadURL || item?.downloadUrl || item);
        if (url) found.push({ label: item?.name || key, url });
      }
    } else {
      const url = safeUrl(value);
      if (url) found.push({ label: field.replace(/Url|URL|url/g, " ").replace(/([A-Z])/g," $1"), url });
    }
  }
  // Also detect common URL fields stored at the top level.
  for (const [key, value] of Object.entries(record || {})) {
    if (/url|document|certificate|aadhaar|aadhar|photo|image|file/i.test(key)) {
      const url = safeUrl(value);
      if (url && !found.some(x => x.url === url)) found.push({ label: key, url });
    }
  }
  return found;
}
async function readCollection(name) {
  const snap = await getDocs(collection(db, name));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function loadAll() {
  $("error").style.display = "none";
  $("status").textContent = "Loading all student and teacher records…";
  try {
    // Students are read from the students collection. Teacher data is read from
    // teachers; staff is used as a fallback only when teachers is empty.
    const [s, t] = await Promise.all([
      readCollection("students"),
      readCollection("teachers").catch(() => [])
    ]);
    students = s;
    teachers = t.length ? t : await readCollection("staff").catch(() => []);
    $("studentCount").textContent = students.length.toLocaleString("en-IN");
    $("teacherCount").textContent = teachers.length.toLocaleString("en-IN");
    $("status").textContent = `Loaded ${students.length} students and ${teachers.length} teachers.`;
    render();
  } catch (err) {
    console.error("Documents page load error:", err);
    $("status").textContent = "Data could not be loaded.";
    $("error").textContent = `${err.code || "Error"}: ${err.message || err}. Check Firestore rules and collection names.`;
    $("error").style.display = "block";
    $("tableBody").innerHTML = '<tr><td class="empty">Unable to load records.</td></tr>';
  }
}
function makeCell(value) {
  const td = document.createElement("td");
  td.textContent = plain(value) || "—";
  return td;
}
function render() {
  const isStudent = activeType === "students";
  const rows = isStudent ? students : teachers;
  const fields = isStudent ? studentFields : teacherFields;
  const query = $("search").value.trim().toLowerCase();
  $("studentsTab").classList.toggle("active", isStudent);
  $("teachersTab").classList.toggle("active", !isStudent);
  $("tableHead").replaceChildren();
  const columns = isStudent
    ? [["Name","name"],["Admission / Student ID","code"],["Class","className"],["Section","section"],["Phone","phone"],["Documents","documents"]]
    : [["Name","name"],["Employee / Staff ID","code"],["Subject / Designation","subject"],["Phone","phone"],["Documents","documents"]];
  columns.forEach(([label]) => { const th = document.createElement("th"); th.textContent = label; $("tableHead").append(th); });
  const filtered = rows.filter(row => {
    const haystack = [row.id, ...Object.values(row).map(plain)].join(" ").toLowerCase();
    return haystack.includes(query);
  });
  $("tableBody").replaceChildren();
  if (!filtered.length) {
    const tr = document.createElement("tr"), td = document.createElement("td");
    td.colSpan = columns.length; td.className = "empty";
    td.textContent = rows.length ? "No matching records found." : `No ${isStudent ? "student" : "teacher"} records found in the database.`;
    tr.append(td); $("tableBody").append(tr); return;
  }
  const fragment = document.createDocumentFragment();
  filtered.forEach(row => {
    const tr = document.createElement("tr");
    columns.forEach(([label, key]) => {
      if (key === "documents") {
        const td = document.createElement("td");
        const links = collectLinks(row, fields.documents);
        if (!links.length) td.textContent = "No document link";
        else links.forEach((item, index) => {
          if (index) td.append(document.createTextNode(" · "));
          const a = document.createElement("a");
          a.href = item.url; a.target = "_blank"; a.rel = "noopener noreferrer";
          a.textContent = item.label || `Open ${index+1}`;
          td.append(a);
        });
        tr.append(td);
      } else {
        tr.append(makeCell(pick(row, fields[key] || [])));
      }
    });
    fragment.append(tr);
  });
  $("tableBody").append(fragment);
  $("status").textContent = `Showing ${filtered.length.toLocaleString("en-IN")} of ${rows.length.toLocaleString("en-IN")} ${isStudent ? "students" : "teachers"}.`;
}

$("studentsTab").addEventListener("click", () => { activeType = "students"; render(); });
$("teachersTab").addEventListener("click", () => { activeType = "teachers"; render(); });
$("search").addEventListener("input", render);
$("refreshButton").addEventListener("click", loadAll);
$("logoutButton").addEventListener("click", async () => {
  try { await signOut(auth); location.href = "./login.html"; }
  catch (err) { alert("Logout failed: " + err.message); }
});
onAuthStateChanged(auth, user => {
  if (!user) { location.replace("./login.html"); return; }
  loadAll();
});
