# PUPClass – Progress Checklist

A Google Classroom-style LMS. Theme: PUP Manila maroon (#800000) + gold (#F2B705).
**Stack:** Node.js + Express (backend, `server.js`, JSON-file DB `db.json`) · Vanilla JS single-page app (`public/index.html`, hash routing, no build step).

## Run it
```bash
npm install
npm start        # http://localhost:3000
```

## Done
- [x] Project setup (`package.json`, Express static serving)
- [x] Backend: JSON-file storage (`db.json`, auto-created)
- [x] Auth: register, login, session tokens, scrypt password hashing, `/api/me`
- [x] Classes: create (auto 6-char class code), list mine, join by code, class details + people
- [x] Roles per class: teacher (creator) / student (joiner)
- [x] Stream: announcements, class comments
- [x] Classwork: teacher creates assignment/material (title, instructions, due date, points); auto-posts to stream
- [x] Students turn in text + link, can resubmit
- [x] Teacher views submissions, gives grade + feedback
- [x] Students see grades (Classwork list and Grades tab)
- [x] People tab (teachers/students)
- [x] UI: PUP maroon/gold theme, responsive, modals, toasts, empty states, keyboard focus styles
- [x] Frontend and backend wired together

## To do (suggested order)
- [ ] Test every flow with 2 accounts (teacher + student) and fix bugs
- [ ] Leave / unenroll from class; teacher can remove a student
- [ ] Edit and delete posts, comments, classwork
- [ ] Archive or delete class; edit class name/section
- [ ] Topics to group classwork; filter classwork by topic
- [ ] File attachments (multer) on posts, classwork and submissions
- [ ] Teacher gradebook table (all students x all assignments) in Grades tab
- [ ] Return-grade status ("Assigned / Turned in / Graded / Missing / Late")
- [ ] Private comments between student and teacher
- [ ] Co-teachers: invite another teacher by email
- [ ] To-do / calendar page showing upcoming due dates across classes
- [ ] Notifications (new post, new classwork, grade returned)
- [ ] Reset class code; toggle whether students can post
- [ ] Replace `db.json` with SQLite or PostgreSQL
- [ ] Session expiry, rate limiting, input length limits
- [ ] Split `index.html` into separate CSS and JS files
- [ ] Deployment (Render/Railway) + `.env` for PORT
- [ ] Dark mode (optional)

## API reference (all `/api`, header `Authorization: Bearer <token>` except register/login)
| Method | Path | Notes |
|---|---|---|
| POST | /register, /login | `{name?, email, password}` -> `{token, user}` |
| GET | /me | current user |
| GET/POST | /classes | list mine / create `{name, section, subject}` |
| POST | /classes/join | `{code}` |
| GET | /classes/:id | details + people |
| GET/POST | /classes/:id/posts | stream |
| POST | /posts/:pid/comments | `{text}` |
| GET/POST | /classes/:id/work | POST teacher only `{title, description, type, due, points}` |
| POST | /work/:wid/submit | student `{text, link}` |
| GET | /work/:wid/subs | teacher: all; student: own |
| POST | /subs/:sid/grade | teacher `{grade, feedback}` |

## Notes for the next AI tool
- Keep the maroon/gold palette (CSS variables at top of `public/index.html`).
- Frontend globals: `API()` fetch helper, `modal()` dialog builder, `route()` hash router, `cls()` class page with tabs (stream/work/people/grades).
- Permissions are enforced on the server (`need`, `teacher`, `wk` middleware). Keep it that way when adding endpoints.
