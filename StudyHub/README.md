# StudyHub — first working version

A responsive school organizer PWA built with React, TypeScript, Vite, Tailwind CSS and Supabase.

## Included in this starter

- Dashboard overview
- Vocabulary flashcards with a simple review interval
- Calendar with month navigation and event creation
- Homework list with priorities and completion status
- Notes editor
- Pomodoro-style focus timer
- Browser file picker and document opening
- AI assistant chat UI with a configurable server-side endpoint
- Statistics from locally recorded activity
- Dark/light appearance
- PWA manifest and service-worker generation
- Required Supabase email/password sign-in (no public registration)
- Admin-provisioned accounts and per-account private cloud data
- Account-specific local cache plus Supabase cloud sync

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- A modern browser

## Run on Windows

1. Extract the ZIP to a folder, for example `D:\Projects\StudyHub`.
2. Install Node.js LTS from https://nodejs.org/ if it is not installed.
3. Open that folder in VS Code.
4. Open Terminal > New Terminal.
5. Run:

```powershell
npm install
npm run dev
```

6. Open the local URL printed by Vite (normally http://localhost:5173).

To create a production build:

```powershell
npm run build
npm run preview
```

The production files are generated in `dist`.

## Configure private, admin-created accounts (required)

StudyHub is intentionally locked behind sign-in. There is no public registration form. The project owner/admin creates every account from the Supabase dashboard.

1. Create a Supabase project at https://supabase.com.
2. Open **Authentication → Settings** (the wording may appear under **User Signups**).
3. Turn **Allow new users to sign up** **OFF**. This is essential: removing the registration button from the website alone does not disable Supabase's public sign-up API.
4. Open **Project Settings → API** and copy the **Project URL** and **anon/public key**.
5. Copy `.env.example` to `.env.local` and fill in:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

6. In **Supabase → SQL Editor**, run `supabase/schema.sql`. It enables and forces Row Level Security, removes anonymous table privileges, and limits each signed-in account to the row whose `user_id` matches its authenticated user ID.
7. Restart the Vite development server or redeploy the site.
8. Create the first account from the Supabase dashboard: open **Authentication → Users → Add user**. Choose **Create new user** and set the email/password, or use the dashboard's invite option if available. Repeat this for every person you want to allow into StudyHub.
9. Share each person their own sign-in details privately. If a user forgets their password, reset it from **Authentication → Users** in the Supabase dashboard and give them a new temporary password through a private channel.

### Important security rules

- **Do not turn public sign-ups back on.** If the setting is enabled, anyone may be able to create an account through Supabase even though StudyHub has no registration button.
- Account creation is performed by you while signed in to the Supabase project dashboard. StudyHub's browser code never receives an admin API key.
- Never put a Supabase `service_role` or secret key in `.env`, `.env.local`, frontend code, or any `VITE_...` variable. Only the anon/public key belongs in this frontend.
- Keep Row Level Security enabled. Do not remove the per-user policies from `supabase/schema.sql`.
- Every account gets a separate cloud data row and a separate local browser cache. Signing out hides the private workspace; signing in as another account loads that account's data.
- A website login screen is not a substitute for deployment security: use HTTPS and keep the Supabase project credentials private where appropriate.

### How account creation works

The StudyHub app supports **sign in and sign out only**. It does not contain a sign-up route or an in-app admin panel. The Supabase project owner/admin provisions users through the dashboard. This avoids exposing privileged account-creation credentials in the public website.


## Install as an app

- **Windows / Chromium browsers:** run the deployed HTTPS site, then use the browser's Install app option.
- **Android:** open the HTTPS site in Chrome and choose Install app / Add to Home screen.
- **iPhone/iPad:** open in Safari and use Share > Add to Home Screen.

PWA installation generally requires HTTPS, except localhost during development.

## AI assistant connection

The frontend sends `{ "message": "..." }` to `VITE_AI_ENDPOINT` and expects JSON with a `reply` or `message` field.

Example:

```env
VITE_AI_ENDPOINT=https://your-own-server.example/api/study-assistant
```

Build the endpoint as a server-side function. Store the provider's API key only on the server, validate requests, and apply sensible usage limits. Never put a private model API key in `VITE_...` variables.

## Current limitations / next development steps

This is a functional starter, not a finished production service.

- Add a merge/conflict strategy for simultaneous edits from multiple devices.
- Move uploaded files from temporary browser object URLs to Supabase Storage.
- Add proper document text extraction for PDF/DOCX/PPTX. The current file module opens selected files but does not parse their contents.
- Add a secure server-side AI endpoint.
- Add browser notification permission and reminders.
- Add automated tests and accessibility review.

## Project structure

```text
studyhub/
├── public/
│   ├── icon-192.svg
│   └── icon-512.svg
├── src/
│   ├── lib/
│   │   ├── storage.ts
│   │   └── supabase.ts
│   ├── App.tsx
│   ├── main.tsx
│   └── styles.css
├── supabase/
│   └── schema.sql
├── .env.example
├── index.html
├── package.json
├── vite.config.ts
└── README.md
```


## Latest timetable and file library updates

- The timetable editor now uses a real form submission, so saving a lesson works through the Save button or Enter.
- Lessons can use a subject from the suggestions or a custom subject name.
- Custom subjects are stored in the user's existing `studyhub_data.payload.subjects` field and are shared between the timetable and file library.
- The file library has a Google Drive-inspired sidebar, subject folders, search, list/grid views, sorting, upload, rename, and delete actions.
- Select a subject folder in the sidebar before uploading to place new files in that folder.
- The existing private `studyhub-files` Storage bucket and `studyhub_files` metadata table are still used. No new database table is required for custom subjects.
