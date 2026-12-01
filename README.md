# DMA — Decision Making Algorithms (web)

Web version of the **DMA** desktop application: **M-polar fuzzy ELECTRE-1**, **M-polar fuzzy TOPSIS** and **M-polar fuzzy PROMETHEE**, with user accounts and an admin analytics console.

- The calculator replicates the desktop app screen for screen. The C++ calculations were ported to JavaScript and checked against a compiled build of the original source: ranking text and calculation-steps HTML are byte-for-byte identical.
- Users sign up (name, institute, email, password) and sign in before using the calculators.
- **`/admin`** shows the user database, usage analytics and every run's inputs and results.

## Features

**Calculator**
- All three methods with the original inputs, table (Prev/Next per decision maker, maximize, copy), steps view (Back / Print / Save), TOPSIS bar chart and ELECTRE-1 / PROMETHEE graph window
- Live checks under Weights and Preference functions (count, range, sum), *Equal weights* button
- Import a table from CSV, download a table as CSV, copy or download the ranking as CSV
- Save a whole problem to a file and open it again; History of your last 40 runs on any device
- Autosave: unfinished work is restored after a reload or crash; CLEAR can be undone
- Calculations run in a background worker (page never freezes; Calculate turns into Cancel); very large tables are virtualised
- Works offline after sign-in (activity syncs later); clear messages for every error; app errors are reported to the admin
- Keyboard: Ctrl+Enter calculate, Ctrl+S save, Ctrl+O open, Tab/arrows/Enter move between cells, Ctrl+V paste from Excel, Ctrl+Shift+V paste transposed

**Accounts**
- Sign up with full name, institute, email and password; every field is validated in the browser and again on the server, with inline alerts
- Password strength meter, show/hide, confirm, "keep me signed in"
- Edit profile, change password; passwords stored with scrypt; brute-force protection (rate limits)

**Admin (`/admin`)**
- Sessions & attendance (first tab): start and end a named session. While it runs, everyone who signs in or has the app open is marked present (users see a "live" chip), and everything they do is tagged with the session. Live attendance table (refreshes every 10 s), session activity, past sessions, and attendance CSV export (session name, name, email, institute, time in IST, last active, how they joined, actions, calculations, methods)
- Overview: users, active users, calculations, success rate, app errors, institutes; daily calculations, active users and sign-ups; method usage; top institutes; usage by hour; typical problem sizes; most active users; latest activity
- Users: search, filter, sort, CSV export; per-user profile, usage and activity; edit details, reset password (temporary password), disable/enable, delete
- Activity: filter by event, method, outcome, user, date and text; open any run to see its inputs (tables included), result or error; download a run as a problem file; CSV export with or without inputs

The admin password is fixed in code as a **salted scrypt hash** only (the repository is public). Set `ADMIN_PASSWORD` in Vercel to override it.

## Setup on Vercel

1. Storage → **Create Database → Neon (Postgres)** → connect it to this project (adds `DATABASE_URL`).
2. Environment variable `AUTH_SECRET` (random string) signs sessions.
3. Deploy. Tables are created automatically on first use.

## Run locally

```bash
npm install
DATABASE_URL=postgres://user:pass@localhost:5432/dma AUTH_SECRET=dev npm run dev   # http://localhost:3000
npm test
```

## Layout

```
index.html, css/, fonts/, icons/   app interface
js/app.js                          shell: sign-in gate, toolbar, history, shortcuts, error handling
js/ui/page.js                      a method window (port of the QML pages + new features)
js/ui/auth.js                      sign in / sign up / profile / password dialogs
js/core/                           algorithms and steps writer (port of the C++)
js/services/                       API client, session, analytics queue, safe storage
js/shared/validate.js              field validation shared by browser and server
api/                               Vercel functions: auth, track, admin
lib/                               database, security, HTTP helpers
admin/                             admin console
desktop/SourceCode/                original Qt/C++ source, for reference
```

## Differences from the desktop app

- PROMETHEE averages the decision-maker tables; the desktop code always divided by 2 (identical for 2 decision makers).
- When a cell in another decision maker's table is invalid, the page switches to that table before highlighting the cell.
- Inputs that crash the desktop app or make it print uninitialised memory keep working here.
