import {
    db
} from "./firebase.js";

import {
    collection,
    getDocs,
    query,
    orderBy
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";


/* =========================================================
   GLOBAL DATA
========================================================= */

let websiteData = [];
let notices = [];
let news = [];
let events = [];
let gallery = [];


/* =========================================================
   HELPERS
========================================================= */

function value(obj, ...keys){

    for(const key of keys){

        if(
            obj &&
            obj[key] !== undefined &&
            obj[key] !== null &&
            String(obj[key]).trim() !== ""
        ){

            return obj[key];

        }

    }

    return "";

}


function escapeHTML(text){

    if(text === undefined || text === null){
        return "";
    }

    return String(text)
        .replace(/&/g,"&amp;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;")
        .replace(/"/g,"&quot;")
        .replace(/'/g,"&#039;");

}


function getDateValue(item){

    const raw =
        value(
            item,
            "date",
            "eventDate",
            "noticeDate",
            "publishDate",
            "createdAt"
        );

    if(!raw){
        return "";
    }

    try{

        if(
            raw &&
            typeof raw === "object" &&
            raw.toDate
        ){

            return raw.toDate()
                .toLocaleDateString(
                    "en-IN"
                );

        }

        const d = new Date(raw);

        if(!isNaN(d.getTime())){

            return d.toLocaleDateString(
                "en-IN",
                {
                    day:"2-digit",
                    month:"short",
                    year:"numeric"
                }
            );

        }

    }catch(error){}

    return String(raw);

}


function isPublished(item){

    const status =
        String(
            value(
                item,
                "status",
                "publishStatus"
            )
        ).toLowerCase();

    if(
        status === "draft" ||
        status === "inactive" ||
        status === "unpublished"
    ){

        return false;

    }

    if(
        item.published === false ||
        item.isPublished === false
    ){

        return false;

    }

    return true;

}


/* =========================================================
   LOAD WEBSITE COLLECTION
========================================================= */

async function loadWebsiteData(){

    try{

        const ref =
            collection(
                db,
                "website"
            );

        let snapshot;

        try{

            const q =
                query(
                    ref,
                    orderBy(
                        "createdAt",
                        "desc"
                    )
                );

            snapshot =
                await getDocs(q);

        }catch(orderError){

            console.warn(
                "createdAt ordering unavailable. Loading without order.",
                orderError
            );

            snapshot =
                await getDocs(ref);

        }


        websiteData = [];

        snapshot.forEach(docSnap=>{

            websiteData.push({

                id:docSnap.id,

                ...docSnap.data()

            });

        });


        websiteData =
            websiteData.filter(
                isPublished
            );


        console.log(
            "Website Firebase Data:",
            websiteData
        );


        classifyWebsiteData();

        renderWebsite();


    }catch(error){

        console.error(
            "Website data loading error:",
            error
        );

        showLoadingError();

    }

}


/* =========================================================
   CLASSIFY CMS RECORDS
========================================================= */

function classifyWebsiteData(){

    notices = [];
    news = [];
    events = [];
    gallery = [];


    websiteData.forEach(item=>{

        const type =
            String(
                value(
                    item,
                    "type",
                    "contentType",
                    "category",
                    "section"
                )
            ).toLowerCase()
            .trim();


        /*
         * Notice
         */

        if(
            type.includes("notice") ||
            type.includes("announcement")
        ){

            notices.push(item);

            return;

        }


        /*
         * News
         */

        if(
            type.includes("news")
        ){

            news.push(item);

            return;

        }


        /*
         * Event
         */

        if(
            type.includes("event") ||
            type.includes("activity")
        ){

            events.push(item);

            return;

        }


        /*
         * Gallery
         */

        if(
            type.includes("gallery") ||
            type.includes("photo") ||
            type.includes("image")
        ){

            gallery.push(item);

            return;

        }

    });


    /*
     * If CMS uses a separate "page"
     * or "hero" type, those records
     * are handled by renderWebsite().
     */

}


/* =========================================================
   FIND CONTENT BY TYPE
========================================================= */

function findRecord(...types){

    return websiteData.find(item=>{

        const type =
            String(
                value(
                    item,
                    "type",
                    "contentType",
                    "category",
                    "section"
                )
            ).toLowerCase();

        return types.some(
            t=>type.includes(
                t.toLowerCase()
            )
        );

    });

}


/* =========================================================
   RENDER ALL WEBSITE
========================================================= */

function renderWebsite(){

    renderSchoolInfo();

    renderHero();

    renderAbout();

    renderNotices();

    renderNews();

    renderEvents();

    renderGallery();

    renderContact();

}


/* =========================================================
   SCHOOL INFO
========================================================= */

function renderSchoolInfo(){

    const info =
        findRecord(
            "school",
            "settings",
            "general",
            "header"
        );

    if(!info){
        return;
    }


    const schoolName =
        value(
            info,
            "schoolName",
            "name",
            "title"
        );

    if(schoolName){

        document.getElementById(
            "schoolName"
        ).textContent =
            schoolName;

    }


    const tagline =
        value(
            info,
            "tagline",
            "subtitle",
            "description"
        );

    if(tagline){

        document.getElementById(
            "schoolTagline"
        ).textContent =
            tagline;

    }


    const logo =
        value(
            info,
            "logo",
            "logoUrl",
            "image",
            "imageUrl"
        );

    if(logo){

        document.getElementById(
            "logoContainer"
        ).innerHTML = `

            <img
                src="${escapeHTML(logo)}"
                class="school-logo"
                alt="School Logo"
                onerror="this.style.display='none'"
            >

        `;

    }

}


/* =========================================================
   HERO
========================================================= */

function renderHero(){

    const hero =
        findRecord(
            "hero",
            "banner",
            "homepage"
        );

    if(!hero){
        return;
    }


    const title =
        value(
            hero,
            "title",
            "heading",
            "heroTitle"
        );

    const description =
        value(
            hero,
            "description",
            "content",
            "text",
            "heroDescription"
        );

    const tag =
        value(
            hero,
            "tag",
            "label",
            "subtitle"
        );

    const image =
        value(
            hero,
            "image",
            "imageUrl",
            "bannerImage",
            "photo"
        );


    if(title){

        document.getElementById(
            "heroTitle"
        ).textContent =
            title;

    }


    if(description){

        document.getElementById(
            "heroDescription"
        ).textContent =
            description;

    }


    if(tag){

        document.getElementById(
            "heroTag"
        ).textContent =
            tag;

    }


    if(image){

        document.querySelector(
            ".hero"
        ).style.backgroundImage =

            `linear-gradient(
                rgba(5,35,77,.72),
                rgba(5,35,77,.72)
            ),
            url("${image}")`;

    }

}


/* =========================================================
   ABOUT
========================================================= */

function renderAbout(){

    const about =
        findRecord(
            "about"
        );

    if(!about){
        return;
    }


    const title =
        value(
            about,
            "title",
            "heading"
        );

    const text =
        value(
            about,
            "description",
            "content",
            "text"
        );

    const image =
        value(
            about,
            "image",
            "imageUrl",
            "photo"
        );


    if(title){

        document.getElementById(
            "aboutTitle"
        ).textContent =
            title;

    }


    if(text){

        document.getElementById(
            "aboutText"
        ).textContent =
            text;

    }


    if(image){

        const img =
            document.getElementById(
                "aboutImage"
            );

        img.src = image;

        img.style.display =
            "block";

    }

}


/* =========================================================
   NOTICES
========================================================= */

function renderNotices(){

    const container =
        document.getElementById(
            "noticeContainer"
        );


    if(!notices.length){

        container.innerHTML = `

            <div class="empty">

                <h3>
                    No notices available
                </h3>

                <p>
                    New school notices will appear here.
                </p>

            </div>

        `;

        return;

    }


    notices =
        notices.slice(0,10);


    container.innerHTML =
        notices.map(item=>{

            const title =
                value(
                    item,
                    "title",
                    "heading",
                    "name"
                ) ||
                "School Notice";


            const text =
                value(
                    item,
                    "description",
                    "content",
                    "text",
                    "message"
                );


            const date =
                getDateValue(item);


            return `

                <article
                    class="notice-card"
                >

                    <h3>
                        ${escapeHTML(title)}
                    </h3>

                    ${
                        date
                        ?
                        `<div class="notice-date">
                            ${escapeHTML(date)}
                        </div>`
                        :
                        ""
                    }

                    <p>
                        ${escapeHTML(text)}
                    </p>

                </article>

            `;

        }).join("");

}


/* =========================================================
   NEWS
========================================================= */

function renderNews(){

    const container =
        document.getElementById(
            "newsContainer"
        );


    if(!news.length){

        container.innerHTML = `

            <div class="empty">

                <h3>
                    No news available
                </h3>

                <p>
                    Latest school news will appear here.
                </p>

            </div>

        `;

        return;

    }


    news =
        news.slice(0,6);


    container.innerHTML =
        news.map(item=>{

            return createContentCard(
                item,
                "School News"
            );

        }).join("");

}


/* =========================================================
   EVENTS
========================================================= */

function renderEvents(){

    const container =
        document.getElementById(
            "eventContainer"
        );


    if(!events.length){

        container.innerHTML = `

            <div class="empty">

                <h3>
                    No events available
                </h3>

                <p>
                    Upcoming school events will appear here.
                </p>

            </div>

        `;

        return;

    }


    events =
        events.slice(0,6);


    container.innerHTML =
        events.map(item=>{

            return createContentCard(
                item,
                "School Event"
            );

        }).join("");

}


/* =========================================================
   CONTENT CARD
========================================================= */

function createContentCard(
    item,
    fallback
){

    const title =
        value(
            item,
            "title",
            "heading",
            "name"
        ) ||
        fallback;


    const text =
        value(
            item,
            "description",
            "content",
            "text",
            "message"
        );


    const image =
        value(
            item,
            "image",
            "imageUrl",
            "photo",
            "thumbnail"
        );


    const date =
        getDateValue(item);


    return `

        <article
            class="content-card"
        >

            <div
                class="content-card-image"
            >

                ${
                    image
                    ?
                    `<img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(title)}"
                        onerror="this.parentElement.style.display='none'"
                    >`
                    :
                    `
                    <div style="
                        width:100%;
                        height:100%;
                        display:flex;
                        align-items:center;
                        justify-content:center;
                        font-size:42px;
                    ">
                        🏫
                    </div>
                    `
                }

            </div>


            <div
                class="content-card-body"
            >

                ${
                    date
                    ?
                    `<div class="date">
                        ${escapeHTML(date)}
                    </div>`
                    :
                    ""
                }


                <h3>
                    ${escapeHTML(title)}
                </h3>


                <p>
                    ${escapeHTML(text)}
                </p>

            </div>

        </article>

    `;

}


/* =========================================================
   GALLERY
========================================================= */

function renderGallery(){

    const container =
        document.getElementById(
            "galleryContainer"
        );


    if(!gallery.length){

        container.innerHTML = `

            <div class="empty">

                <h3>
                    No gallery images available
                </h3>

                <p>
                    School gallery images will appear here.
                </p>

            </div>

        `;

        return;

    }


    gallery =
        gallery.slice(0,20);


    container.innerHTML =
        gallery.map(item=>{

            const image =
                value(
                    item,
                    "image",
                    "imageUrl",
                    "photo",
                    "url"
                );


            const title =
                value(
                    item,
                    "title",
                    "name",
                    "caption"
                ) ||
                "School Gallery";


            if(!image){

                return "";

            }


            return `

                <div
                    class="gallery-item"
                    onclick="window.open(
                        '${escapeHTML(image)}',
                        '_blank'
                    )"
                >

                    <img
                        src="${escapeHTML(image)}"
                        alt="${escapeHTML(title)}"
                        loading="lazy"
                    >

                </div>

            `;

        }).join("");

}


/* =========================================================
   CONTACT
========================================================= */

function renderContact(){

    const contact =
        findRecord(
            "contact"
        );

    if(!contact){
        return;
    }


    const address =
        value(
            contact,
            "address",
            "schoolAddress"
        );

    const phone =
        value(
            contact,
            "phone",
            "mobile",
            "contactNumber"
        );

    const email =
        value(
            contact,
            "email",
            "schoolEmail"
        );


    if(address){

        document.getElementById(
            "contactAddress"
        ).textContent =
            address;

    }


    if(phone){

        document.getElementById(
            "contactPhone"
        ).textContent =
            phone;

    }


    if(email){

        document.getElementById(
            "contactEmail"
        ).textContent =
            email;

    }

}


/* =========================================================
   LOADING ERROR
========================================================= */

function showLoadingError(){

    document.getElementById(
        "noticeContainer"
    ).innerHTML = `

        <div class="empty">

            <h3>
                Website data could not be loaded
            </h3>

            <p>
                Please check Firebase configuration,
                Firestore rules and the website collection.
            </p>

        </div>

    `;


    document.getElementById(
        "newsContainer"
    ).innerHTML = `

        <div class="empty">
            Firebase data unavailable.
        </div>

    `;


    document.getElementById(
        "eventContainer"
    ).innerHTML = `

        <div class="empty">
            Firebase data unavailable.
        </div>

    `;


    document.getElementById(
        "galleryContainer"
    ).innerHTML = `

        <div class="empty">
            Firebase data unavailable.
        </div>

    `;

}


/* =========================================================
   START
========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    ()=>{

        loadWebsiteData();

    }
);