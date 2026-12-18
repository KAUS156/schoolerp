import {
  auth,
  db,
  googleProvider
} from "./config.js";

import {
  signInWithEmailAndPassword,
  signInWithPopup,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js";

import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js";


// =====================================================
// ROLE → PAGE
// =====================================================

const ROLE_PAGES = {
  admin: "admin.html",
  teacher: "teacher.html",
  student: "student.html",
  parent: "parent.html"
};


// =====================================================
// VALID ROLES
// =====================================================

const VALID_ROLES = [
  "admin",
  "teacher",
  "student",
  "parent"
];


// =====================================================
// GET USER PROFILE
// =====================================================

export async function getUserProfile(user) {

  if (!user) {
    return null;
  }

  try {

    const userRef = doc(
      db,
      "users",
      user.uid
    );

    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      return null;
    }

    const data = snap.data();

    return {
      uid: user.uid,

      email:
        user.email ||
        data.email ||
        "",

      name:
        user.displayName ||
        data.name ||
        "",

      photoURL:
        user.photoURL ||
        data.photoURL ||
        "",

      role:
        data.role ||
        "",

      active:
        data.active !== false,

      ...data
    };

  } catch (error) {

    console.error(
      "Firestore profile error:",
      error
    );

    if (
      error.code ===
      "permission-denied"
    ) {

      throw new Error(
        "Firestore permission denied. Please check Firestore Rules."
      );
    }

    throw error;
  }
}


// =====================================================
// SAVE SESSION
// =====================================================

function saveSession(profile) {

  localStorage.setItem(
    "HPS_USER",
    JSON.stringify(profile)
  );

  localStorage.setItem(
    "HPS_ROLE",
    profile.role
  );

  localStorage.setItem(
    "HPS_AUTH",
    "1"
  );
}


// =====================================================
// CLEAR SESSION
// =====================================================

function clearSession() {

  localStorage.removeItem(
    "HPS_USER"
  );

  localStorage.removeItem(
    "HPS_ROLE"
  );

  localStorage.removeItem(
    "HPS_AUTH"
  );
}


// =====================================================
// REDIRECT BY ROLE
// =====================================================

function redirectByRole(role) {

  const page =
    ROLE_PAGES[role];

  if (!page) {

    throw new Error(
      "Invalid school role."
    );
  }

  window.location.replace(page);
}


// =====================================================
// COMPLETE LOGIN
// =====================================================

async function completeLogin(user) {

  if (!user) {

    throw new Error(
      "Authentication failed."
    );
  }


  const profile =
    await getUserProfile(user);


  // ---------------------------------------------------
  // NO FIRESTORE PROFILE
  // ---------------------------------------------------

  if (!profile) {

    await signOut(auth);

    clearSession();

    throw new Error(
      "This account is not registered in the HPS School system. Please contact the school administrator."
    );
  }


  // ---------------------------------------------------
  // ACCOUNT DISABLED
  // ---------------------------------------------------

  if (profile.active === false) {

    await signOut(auth);

    clearSession();

    throw new Error(
      "Your school account is inactive. Please contact the administrator."
    );
  }


  // ---------------------------------------------------
  // INVALID ROLE
  // ---------------------------------------------------

  if (
    !VALID_ROLES.includes(
      profile.role
    )
  ) {

    await signOut(auth);

    clearSession();

    throw new Error(
      "Your account does not have a valid school role."
    );
  }


  // ---------------------------------------------------
  // SAVE SESSION
  // ---------------------------------------------------

  saveSession(profile);


  // ---------------------------------------------------
  // REDIRECT
  // ---------------------------------------------------

  redirectByRole(
    profile.role
  );
}


// =====================================================
// EMAIL + PASSWORD LOGIN
// =====================================================

export async function loginWithEmail(
  email,
  password
) {

  email =
    String(email || "")
      .trim();


  if (
    !email ||
    !password
  ) {

    throw new Error(
      "Please enter email and password."
    );
  }


  try {

    const result =
      await signInWithEmailAndPassword(
        auth,
        email,
        password
      );


    await completeLogin(
      result.user
    );

  } catch (error) {

    console.error(
      "Email login error:",
      error
    );


    // Our custom errors
    if (
      error.message &&
      (
        error.message.includes(
          "not registered"
        ) ||
        error.message.includes(
          "inactive"
        ) ||
        error.message.includes(
          "valid school role"
        ) ||
        error.message.includes(
          "Firestore permission"
        )
      )
    ) {

      throw error;
    }


    switch (error.code) {

      case "auth/invalid-credential":

        throw new Error(
          "Invalid email or password."
        );


      case "auth/user-not-found":

        throw new Error(
          "No account found with this email."
        );


      case "auth/wrong-password":

        throw new Error(
          "Incorrect password."
        );


      case "auth/invalid-email":

        throw new Error(
          "Please enter a valid email address."
        );


      case "auth/too-many-requests":

        throw new Error(
          "Too many login attempts. Please try again later."
        );


      case "auth/user-disabled":

        throw new Error(
          "This Firebase account has been disabled."
        );


      default:

        throw new Error(
          error.message ||
          "Login failed."
        );
    }
  }
}


// =====================================================
// GOOGLE LOGIN
// =====================================================

export async function loginWithGoogle() {

  try {

    const result =
      await signInWithPopup(
        auth,
        googleProvider
      );


    await completeLogin(
      result.user
    );

  } catch (error) {

    console.error(
      "Google login error:",
      error
    );


    // Our custom errors
    if (
      error.message &&
      (
        error.message.includes(
          "not registered"
        ) ||
        error.message.includes(
          "inactive"
        ) ||
        error.message.includes(
          "valid school role"
        ) ||
        error.message.includes(
          "Firestore permission"
        )
      )
    ) {

      throw error;
    }


    switch (error.code) {

      case "auth/popup-closed-by-user":

        throw new Error(
          "Google login was cancelled."
        );


      case "auth/popup-blocked":

        throw new Error(
          "Google popup was blocked. Please allow popups and try again."
        );


      case "auth/account-exists-with-different-credential":

        throw new Error(
          "An account already exists with this email using another login method."
        );


      case "auth/unauthorized-domain":

        throw new Error(
          "This website domain is not authorized in Firebase Authentication."
        );


      default:

        throw new Error(
          error.message ||
          "Google login failed."
        );
    }
  }
}


// =====================================================
// CURRENT USER
// =====================================================

export function getCurrentUser() {

  return auth.currentUser;
}


// =====================================================
// REQUIRE ROLE
// =====================================================

export function requireRole(
  requiredRole
) {

  return new Promise(
    (resolve, reject) => {

      let finished = false;

      const unsubscribe =
        onAuthStateChanged(
          auth,
          async user => {

            if (finished) {
              return;
            }


            if (!user) {

              finished = true;

              unsubscribe();

              clearSession();

              window.location.replace(
                "login.html"
              );

              reject(
                new Error(
                  "Please login first."
                )
              );

              return;
            }


            try {

              const profile =
                await getUserProfile(
                  user
                );


              if (!profile) {

                await signOut(auth);

                clearSession();

                finished = true;

                unsubscribe();

                window.location.replace(
                  "login.html"
                );

                reject(
                  new Error(
                    "School account is not authorized."
                  )
                );

                return;
              }


              if (
                profile.active === false
              ) {

                await signOut(auth);

                clearSession();

                finished = true;

                unsubscribe();

                window.location.replace(
                  "login.html"
                );

                reject(
                  new Error(
                    "School account is inactive."
                  )
                );

                return;
              }


              if (
                !VALID_ROLES.includes(
                  profile.role
                )
              ) {

                await signOut(auth);

                clearSession();

                finished = true;

                unsubscribe();

                window.location.replace(
                  "login.html"
                );

                reject(
                  new Error(
                    "Invalid school role."
                  )
                );

                return;
              }


              saveSession(profile);


              // -----------------------------------------
              // WRONG DASHBOARD
              // -----------------------------------------

              if (
                requiredRole &&
                profile.role !== requiredRole
              ) {

                const correctPage =
                  ROLE_PAGES[
                    profile.role
                  ];

                finished = true;

                unsubscribe();


                if (correctPage) {

                  window.location.replace(
                    correctPage
                  );

                } else {

                  window.location.replace(
                    "login.html"
                  );
                }


                reject(
                  new Error(
                    "You are not authorized for this page."
                  )
                );

                return;
              }


              finished = true;

              unsubscribe();

              resolve(profile);

            } catch (error) {

              console.error(
                "Role check error:",
                error
              );

              finished = true;

              unsubscribe();

              reject(error);
            }

          },

          error => {

            if (finished) {
              return;
            }

            finished = true;

            reject(error);
          }
        );
    }
  );
}


// =====================================================
// LOGOUT
// =====================================================

export async function logout() {

  try {

    await signOut(auth);

  } catch (error) {

    console.error(
      "Logout error:",
      error
    );

  } finally {

    clearSession();

    window.location.replace(
      "login.html"
    );
  }
}


// =====================================================
// GLOBAL FUNCTIONS
// =====================================================

window.loginWithEmail =
  loginWithEmail;

window.loginWithGoogle =
  loginWithGoogle;

window.requireRole =
  requireRole;

window.logout =
  logout;

window.getCurrentUser =
  getCurrentUser;

window.getUserProfile =
  getUserProfile;