import {
    auth,
    db,
    authPersistence
} from "../firebase.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
    collection,
    getDocs,
    addDoc,
    updateDoc,
    deleteDoc,
    doc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


/* =========================================
   VARIABLES
========================================= */

let teachers = [];

let editingId = null;

const TEACHERS_COLLECTION = "teachers";

const SESSION = "2026-27";


/* =========================================
   AUTH PERSISTENCE
========================================= */

await authPersistence;


/* =========================================
   AUTH CHECK
========================================= */

onAuthStateChanged(
    auth,
    async user => {

        if(!user){

            window.location.replace(
                "./login.html"
            );

            return;

        }


        console.log(
            "Staff authenticated:",
            user.email
        );


        await loadTeachers();

    }
);


/* =========================================
   LOAD TEACHERS
========================================= */

async function loadTeachers(){

    try{

        showLoading();


        const snapshot =
            await getDocs(
                collection(
                    db,
                    TEACHERS_COLLECTION
                )
            );


        teachers =
            snapshot.docs.map(
                d => ({
                    id:d.id,
                    ...d.data()
                })
            );


        console.log(
            "Teachers loaded:",
            teachers
        );


        renderTeachers();

        updateStats();


    }catch(error){

        console.error(
            "Teacher loading error:",
            error
        );


        showMessage(
            "Teacher data load error: " +
            error.message,
            "error"
        );


        document.getElementById(
            "teacherTable"
        ).innerHTML = `

            <tr>

                <td
                    colspan="10"
                    class="empty"
                >

                    ⚠️ Teacher data load नहीं हुआ।

                    <br><br>

                    ${escapeHtml(
                        error.message
                    )}

                </td>

            </tr>

        `;

    }

}


/* =========================================
   ADD TEACHER
========================================= */

document
.getElementById("saveBtn")
.addEventListener(
    "click",
    addTeacher
);


async function addTeacher(){

    const data =
        getFormData();


    const validation =
        validateTeacher(data);


    if(!validation.valid){

        alert(
            validation.message
        );

        return;

    }


    try{

        setButtonLoading(
            "saveBtn",
            true,
            "Saving..."
        );


        await addDoc(
            collection(
                db,
                TEACHERS_COLLECTION
            ),
            {

                teacherName:
                    data.teacherName,

                name:
                    data.teacherName,

                fullName:
                    data.teacherName,

                mobile:
                    data.mobile,

                phone:
                    data.mobile,

                email:
                    data.email,

                subject:
                    data.subject,

                className:
                    data.className,

                designation:
                    data.designation,

                gender:
                    data.gender,

                dob:
                    data.dob,

                joiningDate:
                    data.joiningDate,

                qualification:
                    data.qualification,

                experience:
                    data.experience,

                salary:
                    data.salary,

                status:
                    data.status,

                address:
                    data.address,

                session:
                    SESSION,

                createdAt:
                    serverTimestamp(),

                createdBy:
                    auth.currentUser?.uid ||
                    "",

                createdByEmail:
                    auth.currentUser?.email ||
                    ""

            }
        );


        showMessage(
            "✅ Teacher successfully add हो गया.",
            "success"
        );


        clearForm();

        await loadTeachers();


    }catch(error){

        console.error(
            "Add teacher error:",
            error
        );


        showMessage(
            "Teacher save error: " +
            error.message,
            "error"
        );


    }finally{

        setButtonLoading(
            "saveBtn",
            false,
            "💾 Add Teacher"
        );

    }

}


/* =========================================
   UPDATE TEACHER
========================================= */

document
.getElementById("updateBtn")
.addEventListener(
    "click",
    updateTeacher
);


async function updateTeacher(){

    if(!editingId){

        alert(
            "Edit teacher select नहीं किया गया."
        );

        return;

    }


    const data =
        getFormData();


    const validation =
        validateTeacher(data);


    if(!validation.valid){

        alert(
            validation.message
        );

        return;

    }


    try{

        setButtonLoading(
            "updateBtn",
            true,
            "Updating..."
        );


        await updateDoc(
            doc(
                db,
                TEACHERS_COLLECTION,
                editingId
            ),
            {

                teacherName:
                    data.teacherName,

                name:
                    data.teacherName,

                fullName:
                    data.teacherName,

                mobile:
                    data.mobile,

                phone:
                    data.mobile,

                email:
                    data.email,

                subject:
                    data.subject,

                className:
                    data.className,

                designation:
                    data.designation,

                gender:
                    data.gender,

                dob:
                    data.dob,

                joiningDate:
                    data.joiningDate,

                qualification:
                    data.qualification,

                experience:
                    data.experience,

                salary:
                    data.salary,

                status:
                    data.status,

                address:
                    data.address,

                session:
                    SESSION,

                updatedAt:
                    serverTimestamp(),

                updatedBy:
                    auth.currentUser?.uid ||
                    "",

                updatedByEmail:
                    auth.currentUser?.email ||
                    ""

            }
        );


        showMessage(
            "✅ Teacher successfully update हो गया.",
            "success"
        );


        clearForm();

        await loadTeachers();


    }catch(error){

        console.error(
            "Update teacher error:",
            error
        );


        showMessage(
            "Teacher update error: " +
            error.message,
            "error"
        );


    }finally{

        setButtonLoading(
            "updateBtn",
            false,
            "✏️ Update Teacher"
        );

    }

}


/* =========================================
   DELETE TEACHER
========================================= */

window.deleteTeacher =
async function(id){

    const teacher =
        teachers.find(
            t => t.id === id
        );


    const name =
        getField(
            teacher,
            [
                "teacherName",
                "name",
                "fullName"
            ]
        ) ||
        "this teacher";


    const confirmed =
        confirm(
            `क्या आप "${name}" को delete करना चाहते हैं?\n\nयह action वापस नहीं किया जा सकता।`
        );


    if(!confirmed){

        return;

    }


    try{

        await deleteDoc(
            doc(
                db,
                TEACHERS_COLLECTION,
                id
            )
        );


        if(editingId === id){

            clearForm();

        }


        showMessage(
            "Teacher successfully delete हो गया.",
            "success"
        );


        await loadTeachers();


    }catch(error){

        console.error(
            "Delete teacher error:",
            error
        );


        showMessage(
            "Teacher delete error: " +
            error.message,
            "error"
        );

    }

};


/* =========================================
   EDIT TEACHER
========================================= */

window.editTeacher =
function(id){

    const teacher =
        teachers.find(
            t => t.id === id
        );


    if(!teacher){

        alert(
            "Teacher record नहीं मिला."
        );

        return;

    }


    editingId = id;


    document.getElementById(
        "teacherName"
    ).value =
        getField(
            teacher,
            [
                "teacherName",
                "name",
                "fullName"
            ]
        );


    document.getElementById(
        "mobile"
    ).value =
        getField(
            teacher,
            [
                "mobile",
                "phone",
                "phoneNumber"
            ]
        );


    document.getElementById(
        "email"
    ).value =
        getField(
            teacher,
            [
                "email",
                "emailAddress"
            ]
        );


    document.getElementById(
        "subject"
    ).value =
        getField(
            teacher,
            [
                "subject",
                "subjects",
                "teachingSubject"
            ]
        );


    document.getElementById(
        "className"
    ).value =
        getField(
            teacher,
            [
                "className",
                "class",
                "standard",
                "assignedClass"
            ]
        );


    document.getElementById(
        "designation"
    ).value =
        getField(
            teacher,
            [
                "designation",
                "post",
                "position"
            ]
        );


    document.getElementById(
        "gender"
    ).value =
        getField(
            teacher,
            [
                "gender"
            ]
        );


    document.getElementById(
        "dob"
    ).value =
        getField(
            teacher,
            [
                "dob",
                "dateOfBirth"
            ]
        );


    document.getElementById(
        "joiningDate"
    ).value =
        getField(
            teacher,
            [
                "joiningDate",
                "joinDate"
            ]
        );


    document.getElementById(
        "qualification"
    ).value =
        getField(
            teacher,
            [
                "qualification",
                "education"
            ]
        );


    document.getElementById(
        "experience"
    ).value =
        getField(
            teacher,
            [
                "experience",
                "experienceYears"
            ]
        );


    document.getElementById(
        "salary"
    ).value =
        getField(
            teacher,
            [
                "salary",
                "monthlySalary"
            ]
        );


    document.getElementById(
        "status"
    ).value =
        getField(
            teacher,
            [
                "status"
            ]
        ) || "active";


    document.getElementById(
        "address"
    ).value =
        getField(
            teacher,
            [
                "address"
            ]
        );


    /* EDIT UI */

    document
    .getElementById("editLabel")
    .classList.add("show");


    document
    .getElementById("formCard")
    .classList.add("edit-mode");


    document.getElementById(
        "saveBtn"
    ).style.display =
        "none";


    document.getElementById(
        "updateBtn"
    ).style.display =
        "inline-block";


    window.scrollTo({
        top:0,
        behavior:"smooth"
    });

};


/* =========================================
   GET FORM DATA
========================================= */

function getFormData(){

    return {

        teacherName:
            document.getElementById(
                "teacherName"
            ).value.trim(),

        mobile:
            document.getElementById(
                "mobile"
            ).value.trim(),

        email:
            document.getElementById(
                "email"
            ).value.trim(),

        subject:
            document.getElementById(
                "subject"
            ).value.trim(),

        className:
            document.getElementById(
                "className"
            ).value.trim(),

        designation:
            document.getElementById(
                "designation"
            ).value,

        gender:
            document.getElementById(
                "gender"
            ).value,

        dob:
            document.getElementById(
                "dob"
            ).value,

        joiningDate:
            document.getElementById(
                "joiningDate"
            ).value,

        qualification:
            document.getElementById(
                "qualification"
            ).value.trim(),

        experience:
            document.getElementById(
                "experience"
            ).value.trim(),

        salary:
            Number(
                document.getElementById(
                    "salary"
                ).value
            ) || 0,

        status:
            document.getElementById(
                "status"
            ).value,

        address:
            document.getElementById(
                "address"
            ).value.trim()

    };

}


/* =========================================
   VALIDATION
========================================= */

function validateTeacher(data){

    if(!data.teacherName){

        return {
            valid:false,
            message:
                "Teacher Name भरें."
        };

    }


    if(!data.mobile){

        return {
            valid:false,
            message:
                "Mobile number भरें."
        };

    }


    if(
        !/^[0-9]{10}$/.test(
            data.mobile
        )
    ){

        return {
            valid:false,
            message:
                "Mobile number 10 digit होना चाहिए."
        };

    }


    if(!data.subject){

        return {
            valid:false,
            message:
                "Subject भरें."
        };

    }


    if(
        data.email &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            data.email
        )
    ){

        return {
            valid:false,
            message:
                "Valid email address डालें."
        };

    }


    return {
        valid:true,
        message:""
    };

}


/* =========================================
   RENDER TEACHERS
========================================= */

function renderTeachers(){

    const table =
        document.getElementById(
            "teacherTable"
        );


    const search =
        document.getElementById(
            "searchInput"
        ).value
        .trim()
        .toLowerCase();


    const statusFilter =
        document.getElementById(
            "statusFilter"
        ).value;


    let records =
        teachers.filter(
            teacher => {

                const name =
                    getField(
                        teacher,
                        [
                            "teacherName",
                            "name",
                            "fullName"
                        ]
                    );


                const subject =
                    getField(
                        teacher,
                        [
                            "subject",
                            "subjects"
                        ]
                    );


                const cls =
                    getField(
                        teacher,
                        [
                            "className",
                            "class",
                            "standard"
                        ]
                    );


                const mobile =
                    getField(
                        teacher,
                        [
                            "mobile",
                            "phone"
                        ]
                    );


                const email =
                    getField(
                        teacher,
                        [
                            "email"
                        ]
                    );


                const designation =
                    getField(
                        teacher,
                        [
                            "designation",
                            "post"
                        ]
                    );


                const status =
                    getField(
                        teacher,
                        [
                            "status"
                        ]
                    ) || "active";


                const searchable = [

                    name,
                    subject,
                    cls,
                    mobile,
                    email,
                    designation

                ]
                .join(" ")
                .toLowerCase();


                const matchesSearch =
                    !search ||
                    searchable.includes(
                        search
                    );


                const matchesStatus =
                    !statusFilter ||
                    String(status).toLowerCase() ===
                    statusFilter;


                return (
                    matchesSearch &&
                    matchesStatus
                );

            }
        );


    if(!records.length){

        table.innerHTML = `

            <tr>

                <td
                    colspan="10"
                    class="empty"
                >

                    👨‍🏫 कोई teacher record नहीं मिला।

                </td>

            </tr>

        `;

        return;

    }


    table.innerHTML =
        records.map(
            teacher => {

                const name =
                    getField(
                        teacher,
                        [
                            "teacherName",
                            "name",
                            "fullName"
                        ]
                    ) ||
                    "Unnamed Teacher";


                const initial =
                    name
                    .charAt(0)
                    .toUpperCase();


                const subject =
                    getField(
                        teacher,
                        [
                            "subject",
                            "subjects",
                            "teachingSubject"
                        ]
                    ) ||
                    "-";


                const cls =
                    getField(
                        teacher,
                        [
                            "className",
                            "class",
                            "standard",
                            "assignedClass"
                        ]
                    ) ||
                    "-";


                const mobile =
                    getField(
                        teacher,
                        [
                            "mobile",
                            "phone",
                            "phoneNumber"
                        ]
                    ) ||
                    "-";


                const email =
                    getField(
                        teacher,
                        [
                            "email",
                            "emailAddress"
                        ]
                    ) ||
                    "-";


                const designation =
                    getField(
                        teacher,
                        [
                            "designation",
                            "post",
                            "position"
                        ]
                    ) ||
                    "-";


                const qualification =
                    getField(
                        teacher,
                        [
                            "qualification",
                            "education"
                        ]
                    ) ||
                    "-";


                const joiningDate =
                    getField(
                        teacher,
                        [
                            "joiningDate",
                            "joinDate"
                        ]
                    ) ||
                    "-";


                const status =
                    getField(
                        teacher,
                        [
                            "status"
                        ]
                    ) ||
                    "active";


                const statusText =
                    String(status)
                    .toLowerCase() ===
                    "inactive"
                    ? "Inactive"
                    : "Active";


                const statusClass =
                    statusText === "Active"
                    ? "badge-active"
                    : "badge-inactive";


                return `

                    <tr>

                        <td>

                            <div class="teacher">

                                <div class="avatar">

                                    ${escapeHtml(
                                        initial
                                    )}

                                </div>

                                <div>

                                    <strong>

                                        ${escapeHtml(
                                            name
                                        )}

                                    </strong>

                                    <small>

                                        ID:
                                        ${escapeHtml(
                                            teacher.id
                                        )}

                                    </small>

                                </div>

                            </div>

                        </td>


                        <td>

                            <span class="badge badge-blue">

                                ${escapeHtml(
                                    subject
                                )}

                            </span>

                        </td>


                        <td>

                            ${escapeHtml(
                                cls
                            )}

                        </td>


                        <td>

                            ${escapeHtml(
                                mobile
                            )}

                        </td>


                        <td>

                            ${escapeHtml(
                                email
                            )}

                        </td>


                        <td>

                            ${escapeHtml(
                                designation
                            )}

                        </td>


                        <td>

                            ${escapeHtml(
                                qualification
                            )}

                        </td>


                        <td>

                            ${escapeHtml(
                                joiningDate
                            )}

                        </td>


                        <td>

                            <span
                                class="badge ${statusClass}"
                            >

                                ${statusText}

                            </span>

                        </td>


                        <td>

                            <button
                                class="warning action-btn"
                                onclick="editTeacher('${teacher.id}')"
                            >

                                ✏️ Edit

                            </button>


                            <button
                                class="danger action-btn"
                                onclick="deleteTeacher('${teacher.id}')"
                            >

                                🗑️ Delete

                            </button>

                        </td>

                    </tr>

                `;

            }
        ).join("");

}


/* =========================================
   STATS
========================================= */

function updateStats(){

    const total =
        teachers.length;


    let active = 0;

    let inactive = 0;


    const subjects =
        new Set();


    const classes =
        new Set();


    teachers.forEach(
        teacher => {

            const status =
                String(
                    getField(
                        teacher,
                        ["status"]
                    ) || "active"
                )
                .toLowerCase();


            if(status === "inactive"){

                inactive++;

            }else{

                active++;

            }


            const subject =
                getField(
                    teacher,
                    [
                        "subject",
                        "subjects",
                        "teachingSubject"
                    ]
                );


            if(subject){

                if(
                    Array.isArray(subject)
                ){

                    subject.forEach(
                        s =>
                            subjects.add(
                                String(s)
                            )
                    );

                }else{

                    subjects.add(
                        String(subject)
                    );

                }

            }


            const cls =
                getField(
                    teacher,
                    [
                        "className",
                        "class",
                        "standard",
                        "assignedClass"
                    ]
                );


            if(cls){

                classes.add(
                    String(cls)
                );

            }

        }
    );


    document.getElementById(
        "totalTeachers"
    ).textContent =
        total;


    document.getElementById(
        "activeTeachers"
    ).textContent =
        active;


    document.getElementById(
        "inactiveTeachers"
    ).textContent =
        inactive;


    document.getElementById(
        "totalSubjects"
    ).textContent =
        subjects.size;


    document.getElementById(
        "totalClasses"
    ).textContent =
        classes.size;

}


/* =========================================
   SEARCH
========================================= */

document
.getElementById("searchInput")
.addEventListener(
    "input",
    renderTeachers
);


document
.getElementById("statusFilter")
.addEventListener(
    "change",
    renderTeachers
);


/* =========================================
   CLEAR FORM
========================================= */

document
.getElementById("clearBtn")
.addEventListener(
    "click",
    clearForm
);


function clearForm(){

    editingId = null;


    document.getElementById(
        "teacherName"
    ).value = "";


    document.getElementById(
        "mobile"
    ).value = "";


    document.getElementById(
        "email"
    ).value = "";


    document.getElementById(
        "subject"
    ).value = "";


    document.getElementById(
        "className"
    ).value = "";


    document.getElementById(
        "designation"
    ).value = "";


    document.getElementById(
        "gender"
    ).value = "";


    document.getElementById(
        "dob"
    ).value = "";


    document.getElementById(
        "joiningDate"
    ).value = "";


    document.getElementById(
        "qualification"
    ).value = "";


    document.getElementById(
        "experience"
    ).value = "";


    document.getElementById(
        "salary"
    ).value = "";


    document.getElementById(
        "status"
    ).value = "active";


    document.getElementById(
        "address"
    ).value = "";


    document
    .getElementById("editLabel")
    .classList.remove("show");


    document
    .getElementById("formCard")
    .classList.remove("edit-mode");


    document.getElementById(
        "saveBtn"
    ).style.display =
        "inline-block";


    document.getElementById(
        "updateBtn"
    ).style.display =
        "none";

}


/* =========================================
   REFRESH
========================================= */

document
.getElementById("refreshBtn")
.addEventListener(
    "click",
    loadTeachers
);


/* =========================================
   DASHBOARD
========================================= */

document
.getElementById("dashboardBtn")
.addEventListener(
    "click",
    () => {

        window.location.href =
            "./admin.html";

    }
);


/* =========================================
   HELPERS
========================================= */

function getField(
    data,
    fields
){

    if(!data){

        return "";

    }


    for(
        const field of fields
    ){

        if(
            data[field] !== undefined &&
            data[field] !== null &&
            data[field] !== ""
        ){

            return data[field];

        }

    }


    return "";

}


function escapeHtml(value){

    return String(
        value ?? ""
    )
    .replaceAll(
        "&",
        "&amp;"
    )
    .replaceAll(
        "<",
        "&lt;"
    )
    .replaceAll(
        ">",
        "&gt;"
    )
    .replaceAll(
        '"',
        "&quot;"
    )
    .replaceAll(
        "'",
        "&#039;"
    );

}


function showMessage(
    text,
    type
){

    const message =
        document.getElementById(
            "message"
        );


    if(!message){

        return;

    }


    let className =
        "info-message";


    if(type === "success"){

        className =
            "success-message";

    }


    if(type === "error"){

        className =
            "error-message";

    }


    message.textContent =
        text;


    message.className =
        "message " +
        className;


    message.style.display =
        "block";


    setTimeout(
        () => {

            message.style.display =
                "none";

        },
        4500
    );

}


function showLoading(){

    const table =
        document.getElementById(
            "teacherTable"
        );


    if(table){

        table.innerHTML = `

            <tr>

                <td
                    colspan="10"
                    class="empty"
                >

                    ⏳ Firebase से
                    Teacher data load हो रहा है...

                </td>

            </tr>

        `;

    }

}


function setButtonLoading(
    id,
    loading,
    text
){

    const button =
        document.getElementById(id);


    if(!button){

        return;

    }


    button.disabled =
        loading;


    button.textContent =
        text;

}