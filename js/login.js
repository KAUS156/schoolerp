// js/login.js

import {
  auth,
  authPersistence
} from "../firebase.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";


const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const message = document.getElementById("message");


function showMessage(text, type = "error") {
  message.textContent = text;

  message.style.color =
    type === "success"
      ? "#15803d"
      : "#dc2626";
}


function setLoading(loading) {
  loginButton.disabled = loading;

  loginButton.textContent =
    loading
      ? "Logging in..."
      : "Login";
}


/*
  अगर user पहले से login है
*/
onAuthStateChanged(auth, (user) => {

  if (!user) {
    console.log("No authenticated user.");
    return;
  }

  console.log("Already logged in:", user.email);
  console.log("UID:", user.uid);

  if (!user.isAnonymous && user.email) {

    window.location.replace("./admin.html");

  }

});


/*
  LOGIN
*/
loginForm.addEventListener("submit", async (event) => {

  event.preventDefault();


  const email =
    document
      .getElementById("email")
      .value
      .trim()
      .toLowerCase();


  const password =
    document
      .getElementById("password")
      .value;


  if (!email) {

    showMessage("Email भरें।");

    return;

  }


  if (!password) {

    showMessage("Password भरें।");

    return;

  }


  try {

    setLoading(true);

    showMessage(
      "Login verify हो रहा है...",
      "success"
    );


    /*
      Firebase login persistence
    */
    await authPersistence;


    console.log(
      "Firebase Project:",
      auth.app.options.projectId
    );


    console.log(
      "Login Email:",
      email
    );


    /*
      Firebase Authentication
    */
    const credential =
      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );


    const user =
      credential.user;


    console.log(
      "LOGIN SUCCESS"
    );

    console.log(
      "User:",
      user.email
    );

    console.log(
      "UID:",
      user.uid
    );


    /*
      Password सही है
      इसलिए सीधे admin.html
    */

    showMessage(
      "Login successful. Dashboard खुल रहा है...",
      "success"
    );


    setTimeout(() => {

      window.location.replace(
        "./admin.html"
      );

    }, 500);


  } catch (error) {

    console.error(
      "Login Error:",
      error
    );


    /*
      Failed login होने पर logout
    */
    await signOut(auth)
      .catch(() => {});


    let errorMessage =
      "Login failed.";


    switch (error.code) {


      case "auth/invalid-credential":

        errorMessage =
          "Email या password गलत है।";

        break;


      case "auth/invalid-login-credentials":

        errorMessage =
          "Email या password गलत है।";

        break;


      case "auth/user-not-found":

        errorMessage =
          "यह Firebase user मौजूद नहीं है।";

        break;


      case "auth/wrong-password":

        errorMessage =
          "Password गलत है।";

        break;


      case "auth/operation-not-allowed":

        errorMessage =
          "Firebase में Email/Password Login enabled नहीं है।";

        break;


      case "auth/invalid-api-key":

        errorMessage =
          "Firebase API key गलत है।";

        break;


      case "auth/network-request-failed":

        errorMessage =
          "Network error. Internet connection जाँचें।";

        break;


      case "auth/too-many-requests":

        errorMessage =
          "बहुत अधिक login attempts हुए हैं। थोड़ी देर बाद फिर कोशिश करें।";

        break;


      default:

        errorMessage =
          error.message ||
          "Login failed.";

    }


    showMessage(errorMessage);

    setLoading(false);

  }

});