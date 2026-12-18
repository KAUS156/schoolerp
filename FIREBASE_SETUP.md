# Firebase setup — Himalayan Public School

This project now uses Firebase Authentication + Cloud Firestore for login and attendance. Existing non-Firebase school modules are preserved as the original zero-data/localStorage demo so the UI does not break.

## 1. Create Firebase project
1. Create a Firebase project.
2. Register a Web App.
3. Copy the Web App configuration into `js/firebase.js`.
4. Enable Authentication > Sign-in method > Email/Password.
5. Create a Firestore database.

Firebase currently documents the modular browser CDN pattern using SDK 12.18.0; this project uses that pattern.

## 2. Create user accounts
Create the initial accounts in Firebase Authentication.

Then create a Firestore document in `users` with the same Authentication UID.

### Admin
`users/{ADMIN_UID}`
```json
{
  "name": "School Admin",
  "email": "admin@example.com",
  "role": "admin"
}
```

### Teacher
`users/{TEACHER_UID}`
```json
{
  "name": "Teacher Name",
  "email": "teacher@example.com",
  "role": "teacher",
  "assignedClasses": ["Class 5", "Class 6"]
}
```

### Student
`users/{STUDENT_UID}`
```json
{
  "name": "Student Name",
  "email": "student@example.com",
  "role": "student",
  "studentId": "STUDENT_DOCUMENT_ID"
}
```

### Parent
`users/{PARENT_UID}`
```json
{
  "name": "Parent Name",
  "email": "parent@example.com",
  "role": "parent",
  "studentId": "STUDENT_DOCUMENT_ID"
}
```

## 3. Create student documents
Collection: `students`

Example document:
```json
{
  "admissionNo": "HPS001",
  "name": "Student Name",
  "className": "Class 5",
  "section": "A",
  "parentName": "Parent Name",
  "mobile": ""
}
```

The document ID is the value used as `studentId` in the user profile.

## 4. Attendance
Attendance document IDs are generated as:
`YYYY-MM-DD_STUDENT_DOCUMENT_ID`

Fields include:
- date
- studentId
- studentName
- className
- section
- status: Present / Absent / Leave
- markedBy
- markedByName
- createdAt
- updatedAt

Teacher: can create attendance records.
Admin: can update/delete attendance records.
Student: can see only their own attendance.
Parent: can see only the linked child's attendance.

## 5. Deploy rules
Deploy `firestore.rules` using Firebase CLI or paste the rules into Firestore Rules in the Firebase Console.

## Important security note
Do not store passwords inside Firestore. Firebase Authentication manages passwords.

The browser must not contain a Firebase Admin SDK service-account key. If you later want the Admin dashboard to create Firebase Authentication accounts for teachers/students/parents, use a trusted backend or Cloud Function with the Firebase Admin SDK.
