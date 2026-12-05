# PM ki Karyasuchi

Paras Mani's shared schedule for the team: follow-ups, client meetings, team meetings, appointments, and who's free. It works on phones, has light and dark themes, voice typing, and smart-fill that turns a sentence like "Steffi kal 4 baje, Paras sir aur Aanya" into a filled-in entry.

It starts with the team (Paras Mani, Aanya, Sreemoyee, Arti Kabra, Deep) and the 28 entries from the Karyasuchi sheet already loaded.

## Put it on Vercel (about 10 minutes, on a laptop)

1. **Install Node.js** from nodejs.org (LTS) if it isn't already installed.
2. **Unzip this folder**, open a terminal inside it, and run:
   ```
   npx vercel
   ```
   Log in when asked, then press Enter to accept each default. You get a preview link.
3. **Add the database.** In the Vercel dashboard, open the project, go to **Storage → Create Database → Upstash for Redis (free plan) → Connect to project**. Vercel adds the database keys for you.
4. **Add settings.** Go to **Settings → Environment Variables** and add:
   - `TEAM_CODE` is a short code the team types once on each phone, such as `paras2026`. Without it, anyone with the link can see and change the board.
   - `ANTHROPIC_API_KEY` *(optional)* switches on smart-fill. Get a key from console.anthropic.com. Without it, the page still fills in dates, times and names itself, just less cleverly.
5. **Go live:**
   ```
   npx vercel --prod
   ```
   Share the `…vercel.app` link and the team code with the team. On phones, "Add to Home Screen" makes it open like an app.

To use your own domain, add it under **Settings → Domains**.

## Upload a file

Tap **Upload file** (bottom right) and pick the Karyasuchi Excel (.xlsx, .xls or .csv) or a PDF. The board shows what's new and what changed. Untick anything you don't want, then tap **Update**.

- **Excel files in the Karyasuchi layout** are read on the phone itself, so they don't need smart-fill. The page recognises the "Follow Up Contacts", "Client/Organisation", "Concerned Team" and "Name / Appointee Details" sheets.
- **Weekly timetables** (days across the top and times down the side, or the other way round) become **Busy** or **Free** blocks for the person you pick, for the next 1–12 weeks, on the "Who's free" board. Back-to-back periods are joined, and lunch and breaks are skipped. Uploading a new version updates the same blocks instead of duplicating them.
- **PDFs and other layouts** are read by Claude, so they need `ANTHROPIC_API_KEY`.

The upload button is on the Today page, on the "Who's free" tab ("Upload timetable"), and in the + menu.

## Notifications

Tap **Alerts** (the bell) on each phone and allow notifications. People then get an alert when:
- someone adds them to a meeting, or a meeting they're in is moved
- someone imports a file
- it's 8 am, with their plan for the day (Vercel Cron, set up in `vercel.json`)
- a meeting of theirs starts in 15 minutes, while the board is open

No setup is needed: the notification keys are created and stored in the database automatically. **On iPhone**, add the board to the Home Screen first (Safari → Share → Add to Home Screen), then tap Alerts from there.

## Something not working?

Open `your-site.vercel.app/api/health`. It shows whether the database, team code and smart-fill are found. Any problem also shows as an orange message at the top of the board.

## Run it on your computer

```
node serve.mjs
```
Then open http://localhost:3000. With no database keys set, data is saved to `.data.json` in this folder.

## What's inside

- `public/index.html` is the whole app (one page).
- `api/data.js`, `api/item.js` and `api/roster.js` read and save the board. Every phone checks for changes every few seconds.
- `api/parse.js` is smart-fill, using the Claude API.
- `lib/store.mjs` handles storage (Upstash Redis on Vercel, a local file otherwise). `lib/seed.mjs` holds the starting data, loaded once the first time the board opens.

## Voice

The mic button uses the browser's own voice typing. It works in Chrome on Android and computers, in Edge, and in Safari on recent iPhones. Where it isn't available, the page tells people to use the mic key on their phone keyboard, which works everywhere.
