import {
    db,
    auth
} from "../firebase.js";

import {
    collection,
    doc,
    getDoc,
    getDocs,
    addDoc,
    setDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


// =====================================================
// GLOBAL
// =====================================================

let notices = [];
let announcements = [];
let events = [];
let gallery = [];


// =====================================================
// HELPERS
// =====================================================

const $ = id => document.getElementById(id);


function escapeHTML(value){

    return String(value ?? "")
        .replaceAll("&","&amp;")
        .replaceAll("<","&lt;")
        .replaceAll(">","&gt;")
        .replaceAll('"',"&quot;")
        .replaceAll("'","&#039;");

}


function showStatus(message,type="success"){

    const el = $("status");

    if(!el) return;

    el.textContent = message;

    el.className =
        "status show " + type;

    setTimeout(() => {

        el.className = "status";

    },4000);

}


function boolValue(value){

    return value === true ||
           value === "true";

}


function statusBadge(value){

    if(boolValue(value)){

        return `
            <span class="badge green">
                Published
            </span>
        `;

    }

    return `
        <span class="badge orange">
            Draft
        </span>
    `;

}


function today(){

    return new Date()
        .toISOString()
        .split("T")[0];

}


// =====================================================
// AUTH
// =====================================================

auth.onAuthStateChanged(async user => {

    if(!user){

        showStatus(
            "Please login first.",
            "error"
        );

        return;

    }

    await loadAll();

});


// =====================================================
// LOAD ALL
// =====================================================

async function loadAll(){

    try{

        await Promise.all([

            loadSchoolInfo(),

            loadNotices(),

            loadAnnouncements(),

            loadEvents(),

            loadGallery(),

            loadContact()

        ]);

    }catch(error){

        console.error(error);

        showStatus(
            "Website CMS loading error: " +
            error.message,
            "error"
        );

    }

}


// =====================================================
// TABS
// =====================================================

document
.querySelectorAll(".tabs button")
.forEach(button => {

    button.addEventListener(
        "click",
        () => {

            document
            .querySelectorAll(".tabs button")
            .forEach(x =>
                x.classList.remove("active")
            );

            document
            .querySelectorAll(".section")
            .forEach(x =>
                x.classList.remove("active")
            );

            button.classList.add("active");

            const id =
                button.dataset.tab;

            $(id).classList.add("active");

            if(id === "preview"){

                loadWebsitePreview();

            }

        }
    );

});


// =====================================================
// SCHOOL INFORMATION
// =====================================================

async function loadSchoolInfo(){

    try{

        const ref =
            doc(
                db,
                "website_settings",
                "school"
            );

        const snap =
            await getDoc(ref);


        if(!snap.exists()){

            return;

        }


        const d = snap.data();


        $("schoolName").value =
            d.schoolName || "Himalayan Public School";

        $("schoolCode").value =
            d.schoolCode || "";

        $("affiliation").value =
            d.affiliation || "";

        $("affiliationNo").value =
            d.affiliationNo || "";

        $("schoolNo").value =
            d.schoolNo || "";

        $("schoolSession").value =
            d.session || "2026-27";

        $("principalName").value =
            d.principalName || "";

        $("schoolPhone").value =
            d.phone || "";

        $("schoolEmail").value =
            d.email || "";

        $("schoolWebsite").value =
            d.website || "";

        $("schoolAddress").value =
            d.address || "";

        $("schoolAbout").value =
            d.about || "";

        $("schoolLogo").value =
            d.logo || "";

        $("schoolPublished").value =
            String(
                boolValue(d.published)
            );

    }catch(error){

        console.error(
            "School load:",
            error
        );

    }

}


$("schoolForm")
.addEventListener("submit",async e => {

    e.preventDefault();


    try{

        await setDoc(

            doc(
                db,
                "website_settings",
                "school"
            ),

            {

                schoolName:
                    $("schoolName").value.trim(),

                schoolCode:
                    $("schoolCode").value.trim(),

                affiliation:
                    $("affiliation").value.trim(),

                affiliationNo:
                    $("affiliationNo").value.trim(),

                schoolNo:
                    $("schoolNo").value.trim(),

                session:
                    $("schoolSession").value.trim(),

                principalName:
                    $("principalName").value.trim(),

                phone:
                    $("schoolPhone").value.trim(),

                email:
                    $("schoolEmail").value.trim(),

                website:
                    $("schoolWebsite").value.trim(),

                address:
                    $("schoolAddress").value.trim(),

                about:
                    $("schoolAbout").value.trim(),

                logo:
                    $("schoolLogo").value.trim(),

                published:
                    $("schoolPublished").value === "true",

                updatedAt:
                    serverTimestamp()

            },

            {merge:true}

        );


        showStatus(
            "School information saved successfully."
        );


    }catch(error){

        console.error(error);

        showStatus(
            "Save error: " + error.message,
            "error"
        );

    }

});


// =====================================================
// NOTICES
// =====================================================

async function loadNotices(){

    const snap =
        await getDocs(
            collection(
                db,
                "website_notices"
            )
        );


    notices =
        snap.docs.map(d => ({

            id:d.id,
            ...d.data()

        }));


    notices.sort((a,b) =>
        String(b.date || "")
        .localeCompare(
            String(a.date || "")
        )
    );


    renderNotices();

}


function renderNotices(){

    const tbody =
        $("noticeTable");


    const search =
        (
            $("noticeSearch")?.value ||
            ""
        )
        .toLowerCase();


    const list =
        notices.filter(n => {

            const text = [

                n.title,
                n.content,
                n.category

            ].join(" ").toLowerCase();


            return text.includes(search);

        });


    if(!list.length){

        tbody.innerHTML = `

            <tr>
                <td colspan="5"
                    class="empty">
                    No notices found.
                </td>
            </tr>

        `;

        return;

    }


    tbody.innerHTML =
        list.map(n => `

            <tr>

                <td>
                    <strong>
                        ${escapeHTML(n.title)}
                    </strong>
                </td>

                <td>
                    ${escapeHTML(n.date)}
                </td>

                <td>
                    ${escapeHTML(n.category)}
                </td>

                <td>
                    ${statusBadge(n.published)}
                </td>

                <td>

                    <button
                        class="warning"
                        onclick="editNotice('${n.id}')">
                        Edit
                    </button>

                    <button
                        class="danger"
                        onclick="deleteNotice('${n.id}')">
                        Delete
                    </button>

                </td>

            </tr>

        `).join("");

}


$("noticeSearch")
.addEventListener(
    "input",
    renderNotices
);


$("noticeForm")
.addEventListener("submit",async e => {

    e.preventDefault();


    try{

        const id =
            $("noticeId").value;


        const data = {

            title:
                $("noticeTitle").value.trim(),

            date:
                $("noticeDate").value,

            category:
                $("noticeCategory").value,

            content:
                $("noticeContent").value.trim(),

            published:
                $("noticePublished").value === "true",

            updatedAt:
                serverTimestamp()

        };


        if(id){

            await updateDoc(
                doc(
                    db,
                    "website_notices",
                    id
                ),
                data
            );

            showStatus(
                "Notice updated successfully."
            );

        }else{

            await addDoc(
                collection(
                    db,
                    "website_notices"
                ),
                {

                    ...data,

                    createdAt:
                        serverTimestamp()

                }
            );

            showStatus(
                "Notice added successfully."
            );

        }


        resetNoticeForm();

        await loadNotices();

    }catch(error){

        console.error(error);

        showStatus(
            "Notice save error: " +
            error.message,
            "error"
        );

    }

});


window.editNotice = function(id){

    const n =
        notices.find(x =>
            x.id === id
        );

    if(!n) return;


    $("noticeId").value = n.id;

    $("noticeTitle").value =
        n.title || "";

    $("noticeDate").value =
        n.date || "";

    $("noticeCategory").value =
        n.category || "General";

    $("noticeContent").value =
        n.content || "";

    $("noticePublished").value =
        String(
            boolValue(n.published)
        );


    $("noticeFormTitle").textContent =
        "Edit Notice";

    window.scrollTo({
        top:0,
        behavior:"smooth"
    });

};


window.deleteNotice = async function(id){

    if(!confirm(
        "Delete this notice?"
    )) return;


    try{

        await deleteDoc(
            doc(
                db,
                "website_notices",
                id
            )
        );

        showStatus(
            "Notice deleted."
        );

        await loadNotices();

    }catch(error){

        showStatus(
            error.message,
            "error"
        );

    }

};


window.resetNoticeForm = function(){

    $("noticeForm").reset();

    $("noticeId").value = "";

    $("noticeDate").value =
        today();

    $("noticePublished").value =
        "true";

    $("noticeFormTitle").textContent =
        "Add Notice";

};


// =====================================================
// ANNOUNCEMENTS
// =====================================================

async function loadAnnouncements(){

    const snap =
        await getDocs(
            collection(
                db,
                "website_announcements"
            )
        );


    announcements =
        snap.docs.map(d => ({
            id:d.id,
            ...d.data()
        }));


    renderAnnouncements();

}


function renderAnnouncements(){

    const tbody =
        $("announcementTable");


    if(!announcements.length){

        tbody.innerHTML = `

            <tr>
                <td colspan="5"
                    class="empty">
                    No announcements found.
                </td>
            </tr>

        `;

        return;

    }


    tbody.innerHTML =
        announcements.map(a => `

            <tr>

                <td>
                    <strong>
                        ${escapeHTML(a.title)}
                    </strong>
                </td>

                <td>
                    ${escapeHTML(a.date)}
                </td>

                <td>
                    ${escapeHTML(a.priority)}
                </td>

                <td>
                    ${statusBadge(a.published)}
                </td>

                <td>

                    <button
                        class="warning"
                        onclick="editAnnouncement('${a.id}')">
                        Edit
                    </button>

                    <button
                        class="danger"
                        onclick="deleteAnnouncement('${a.id}')">
                        Delete
                    </button>

                </td>

            </tr>

        `).join("");

}


$("announcementForm")
.addEventListener("submit",async e => {

    e.preventDefault();


    try{

        const id =
            $("announcementId").value;


        const data = {

            title:
                $("announcementTitle").value.trim(),

            date:
                $("announcementDate").value,

            priority:
                $("announcementPriority").value,

            content:
                $("announcementContent").value.trim(),

            published:
                $("announcementPublished").value === "true",

            updatedAt:
                serverTimestamp()

        };


        if(id){

            await updateDoc(
                doc(
                    db,
                    "website_announcements",
                    id
                ),
                data
            );

        }else{

            await addDoc(
                collection(
                    db,
                    "website_announcements"
                ),
                {

                    ...data,

                    createdAt:
                        serverTimestamp()

                }
            );

        }


        showStatus(
            "Announcement saved successfully."
        );

        resetAnnouncementForm();

        await loadAnnouncements();

    }catch(error){

        showStatus(
            error.message,
            "error"
        );

    }

});


window.editAnnouncement = function(id){

    const a =
        announcements.find(x =>
            x.id === id
        );

    if(!a) return;


    $("announcementId").value =
        id;

    $("announcementTitle").value =
        a.title || "";

    $("announcementDate").value =
        a.date || "";

    $("announcementPriority").value =
        a.priority || "Normal";

    $("announcementContent").value =
        a.content || "";

    $("announcementPublished").value =
        String(
            boolValue(a.published)
        );

    $("announcementFormTitle").textContent =
        "Edit Announcement";

};


window.deleteAnnouncement = async function(id){

    if(!confirm(
        "Delete this announcement?"
    )) return;


    await deleteDoc(
        doc(
            db,
            "website_announcements",
            id
        )
    );


    showStatus(
        "Announcement deleted."
    );

    await loadAnnouncements();

};


window.resetAnnouncementForm = function(){

    $("announcementForm").reset();

    $("announcementId").value = "";

    $("announcementDate").value =
        today();

    $("announcementPublished").value =
        "true";

    $("announcementFormTitle").textContent =
        "Add Announcement";

};


// =====================================================
// EVENTS
// =====================================================

async function loadEvents(){

    const snap =
        await getDocs(
            collection(
                db,
                "website_events"
            )
        );


    events =
        snap.docs.map(d => ({
            id:d.id,
            ...d.data()
        }));


    renderEvents();

}


function renderEvents(){

    const tbody =
        $("eventTable");


    if(!events.length){

        tbody.innerHTML = `

            <tr>
                <td colspan="6"
                    class="empty">
                    No events found.
                </td>
            </tr>

        `;

        return;

    }


    tbody.innerHTML =
        events.map(e => `

            <tr>

                <td>
                    <strong>
                        ${escapeHTML(e.name)}
                    </strong>
                </td>

                <td>
                    ${escapeHTML(e.date)}
                </td>

                <td>
                    ${escapeHTML(e.time)}
                </td>

                <td>
                    ${escapeHTML(e.venue)}
                </td>

                <td>
                    ${statusBadge(e.published)}
                </td>

                <td>

                    <button
                        class="warning"
                        onclick="editEvent('${e.id}')">
                        Edit
                    </button>

                    <button
                        class="danger"
                        onclick="deleteEvent('${e.id}')">
                        Delete
                    </button>

                </td>

            </tr>

        `).join("");

}


$("eventForm")
.addEventListener("submit",async e => {

    e.preventDefault();


    try{

        const id =
            $("eventId").value;


        const data = {

            name:
                $("eventName").value.trim(),

            date:
                $("eventDate").value,

            time:
                $("eventTime").value,

            venue:
                $("eventVenue").value.trim(),

            organizer:
                $("eventOrganizer").value.trim(),

            description:
                $("eventDescription").value.trim(),

            published:
                $("eventPublished").value === "true",

            updatedAt:
                serverTimestamp()

        };


        if(id){

            await updateDoc(
                doc(
                    db,
                    "website_events",
                    id
                ),
                data
            );

        }else{

            await addDoc(
                collection(
                    db,
                    "website_events"
                ),
                {

                    ...data,

                    createdAt:
                        serverTimestamp()

                }
            );

        }


        showStatus(
            "Event saved successfully."
        );

        resetEventForm();

        await loadEvents();

    }catch(error){

        showStatus(
            error.message,
            "error"
        );

    }

});


window.editEvent = function(id){

    const e =
        events.find(x =>
            x.id === id
        );

    if(!e) return;


    $("eventId").value =
        id;

    $("eventName").value =
        e.name || "";

    $("eventDate").value =
        e.date || "";

    $("eventTime").value =
        e.time || "";

    $("eventVenue").value =
        e.venue || "";

    $("eventOrganizer").value =
        e.organizer || "";

    $("eventDescription").value =
        e.description || "";

    $("eventPublished").value =
        String(
            boolValue(e.published)
        );

    $("eventFormTitle").textContent =
        "Edit Event";

};


window.deleteEvent = async function(id){

    if(!confirm(
        "Delete this event?"
    )) return;


    await deleteDoc(
        doc(
            db,
            "website_events",
            id
        )
    );


    showStatus(
        "Event deleted."
    );

    await loadEvents();

};


window.resetEventForm = function(){

    $("eventForm").reset();

    $("eventId").value = "";

    $("eventDate").value =
        today();

    $("eventPublished").value =
        "true";

    $("eventFormTitle").textContent =
        "Add Event";

};


// =====================================================
// GALLERY
// =====================================================

async function loadGallery(){

    const snap =
        await getDocs(
            collection(
                db,
                "website_gallery"
            )
        );


    gallery =
        snap.docs.map(d => ({
            id:d.id,
            ...d.data()
        }));


    renderGallery();

}


function renderGallery(){

    const tbody =
        $("galleryTable");


    if(!gallery.length){

        tbody.innerHTML = `

            <tr>
                <td colspan="5"
                    class="empty">
                    No gallery images found.
                </td>
            </tr>

        `;

        return;

    }


    tbody.innerHTML =
        gallery.map(g => `

            <tr>

                <td>

                    <img
                        src="${escapeHTML(g.url)}"
                        style="
                        width:70px;
                        height:50px;
                        object-fit:cover;
                        border-radius:6px;
                        "
                        onerror="
                        this.style.display='none'
                        "
                    >

                </td>

                <td>
                    ${escapeHTML(g.title)}
                </td>

                <td>
                    ${escapeHTML(g.category)}
                </td>

                <td>
                    ${statusBadge(g.published)}
                </td>

                <td>

                    <button
                        class="warning"
                        onclick="editGallery('${g.id}')">
                        Edit
                    </button>

                    <button
                        class="danger"
                        onclick="deleteGallery('${g.id}')">
                        Delete
                    </button>

                </td>

            </tr>

        `).join("");

}


$("galleryForm")
.addEventListener("submit",async e => {

    e.preventDefault();


    try{

        const id =
            $("galleryId").value;


        const data = {

            title:
                $("galleryTitle").value.trim(),

            category:
                $("galleryCategory").value,

            url:
                $("galleryUrl").value.trim(),

            description:
                $("galleryDescription").value.trim(),

            published:
                $("galleryPublished").value === "true",

            updatedAt:
                serverTimestamp()

        };


        if(id){

            await updateDoc(
                doc(
                    db,
                    "website_gallery",
                    id
                ),
                data
            );

        }else{

            await addDoc(
                collection(
                    db,
                    "website_gallery"
                ),
                {

                    ...data,

                    createdAt:
                        serverTimestamp()

                }
            );

        }


        showStatus(
            "Gallery image saved successfully."
        );

        resetGalleryForm();

        await loadGallery();

    }catch(error){

        showStatus(
            error.message,
            "error"
        );

    }

});


window.editGallery = function(id){

    const g =
        gallery.find(x =>
            x.id === id
        );

    if(!g) return;


    $("galleryId").value =
        id;

    $("galleryTitle").value =
        g.title || "";

    $("galleryCategory").value =
        g.category || "School";

    $("galleryUrl").value =
        g.url || "";

    $("galleryDescription").value =
        g.description || "";

    $("galleryPublished").value =
        String(
            boolValue(g.published)
        );

    $("galleryFormTitle").textContent =
        "Edit Gallery Image";

};


window.deleteGallery = async function(id){

    if(!confirm(
        "Delete this gallery image?"
    )) return;


    await deleteDoc(
        doc(
            db,
            "website_gallery",
            id
        )
    );


    showStatus(
        "Gallery image deleted."
    );

    await loadGallery();

};


window.resetGalleryForm = function(){

    $("galleryForm").reset();

    $("galleryId").value = "";

    $("galleryPublished").value =
        "true";

    $("galleryFormTitle").textContent =
        "Add Gallery Image";

};


// =====================================================
// CONTACT
// =====================================================

async function loadContact(){

    try{

        const snap =
            await getDoc(
                doc(
                    db,
                    "website_settings",
                    "contact"
                )
            );


        if(!snap.exists()) return;


        const d = snap.data();


        $("contactPhone1").value =
            d.phone1 || "";

        $("contactPhone2").value =
            d.phone2 || "";

        $("contactEmail1").value =
            d.email1 || "";

        $("contactEmail2").value =
            d.email2 || "";

        $("facebookUrl").value =
            d.facebook || "";

        $("instagramUrl").value =
            d.instagram || "";

        $("youtubeUrl").value =
            d.youtube || "";

        $("mapsUrl").value =
            d.maps || "";

        $("contactAddress").value =
            d.address || "";

    }catch(error){

        console.error(error);

    }

}


$("contactForm")
.addEventListener("submit",async e => {

    e.preventDefault();


    try{

        await setDoc(

            doc(
                db,
                "website_settings",
                "contact"
            ),

            {

                phone1:
                    $("contactPhone1").value.trim(),

                phone2:
                    $("contactPhone2").value.trim(),

                email1:
                    $("contactEmail1").value.trim(),

                email2:
                    $("contactEmail2").value.trim(),

                facebook:
                    $("facebookUrl").value.trim(),

                instagram:
                    $("instagramUrl").value.trim(),

                youtube:
                    $("youtubeUrl").value.trim(),

                maps:
                    $("mapsUrl").value.trim(),

                address:
                    $("contactAddress").value.trim(),

                updatedAt:
                    serverTimestamp()

            },

            {merge:true}

        );


        showStatus(
            "Contact information saved successfully."
        );

    }catch(error){

        showStatus(
            error.message,
            "error"
        );

    }

});


// =====================================================
// WEBSITE PREVIEW
// =====================================================

async function loadWebsitePreview(){

    const box =
        $("websitePreview");


    box.innerHTML =
        "Loading website data...";


    try{

        const schoolSnap =
            await getDoc(
                doc(
                    db,
                    "website_settings",
                    "school"
                )
            );


        const school =
            schoolSnap.exists()
                ? schoolSnap.data()
                : {};


        const publishedNotices =
            notices.filter(
                n => boolValue(n.published)
            );


        const publishedAnnouncements =
            announcements.filter(
                n => boolValue(n.published)
            );


        const publishedEvents =
            events.filter(
                n => boolValue(n.published)
            );


        const publishedGallery =
            gallery.filter(
                n => boolValue(n.published)
            );


        box.innerHTML = `

            <div>

                ${
                    school.logo
                    ?
                    `
                    <img
                        src="${escapeHTML(school.logo)}"
                        alt="School Logo">
                    `
                    :
                    ""
                }

                <h3>
                    ${escapeHTML(
                        school.schoolName ||
                        "Himalayan Public School"
                    )}
                </h3>

                <p>
                    ${escapeHTML(
                        school.affiliation || ""
                    )}
                </p>

                <p>
                    ${escapeHTML(
                        school.address || ""
                    )}
                </p>

                <hr style="margin:18px 0">

                <h3>
                    About School
                </h3>

                <p>
                    ${escapeHTML(
                        school.about || ""
                    )}
                </p>

                <hr style="margin:18px 0">

                <h3>
                    Published Notices
                </h3>

                ${
                    publishedNotices.length
                    ?
                    publishedNotices
                    .slice(0,5)
                    .map(n => `
                        <p>
                            <strong>
                                ${escapeHTML(n.title)}
                            </strong>
                            —
                            ${escapeHTML(n.date)}
                        </p>
                    `).join("")
                    :
                    "<p>No published notices.</p>"
                }

                <hr style="margin:18px 0">

                <h3>
                    Announcements
                </h3>

                ${
                    publishedAnnouncements.length
                    ?
                    publishedAnnouncements
                    .slice(0,5)
                    .map(a => `
                        <p>
                            <strong>
                                ${escapeHTML(a.title)}
                            </strong>
                            —
                            ${escapeHTML(a.date)}
                        </p>
                    `).join("")
                    :
                    "<p>No published announcements.</p>"
                }

                <hr style="margin:18px 0">

                <h3>
                    Upcoming Events
                </h3>

                ${
                    publishedEvents.length
                    ?
                    publishedEvents
                    .slice(0,5)
                    .map(e => `
                        <p>
                            <strong>
                                ${escapeHTML(e.name)}
                            </strong>
                            —
                            ${escapeHTML(e.date)}
                            ${e.time
                                ? " " +
                                  escapeHTML(e.time)
                                : ""}
                        </p>
                    `).join("")
                    :
                    "<p>No published events.</p>"
                }

                <hr style="margin:18px 0">

                <h3>
                    Gallery
                </h3>

                ${
                    publishedGallery.length
                    ?
                    publishedGallery
                    .slice(0,8)
                    .map(g => `
                        <img
                            src="${escapeHTML(g.url)}"
                            alt="${escapeHTML(g.title)}"
                            style="
                            width:120px;
                            height:80px;
                            object-fit:cover;
                            margin:5px;
                            border-radius:8px;
                            ">
                    `).join("")
                    :
                    "<p>No published gallery images.</p>"
                }

            </div>

        `;

    }catch(error){

        console.error(error);

        box.innerHTML =
            "Preview error: " +
            escapeHTML(
                error.message
            );

    }

}


// =====================================================
// LOGOUT
// =====================================================

$("logoutBtn")
.addEventListener("click",async () => {

    try{

        await auth.signOut();

        window.location.href =
            "./login.html";

    }catch(error){

        showStatus(
            error.message,
            "error"
        );

    }

});


// =====================================================
// INITIAL FORM DEFAULTS
// =====================================================

$("noticeDate").value =
    today();

$("announcementDate").value =
    today();

$("eventDate").value =
    today();
