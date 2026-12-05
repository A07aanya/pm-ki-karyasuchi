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

## Logins and Paras Sir's privacy

Everyone signs in with **their own PIN** (4–6 numbers), so the board always knows who is looking. Nobody can open the board as someone else.

- **The Paras circle** (Paras Mani, Aanya, Sreemoyee) sees everything.
- **Everyone else** (Arti, Deep) sees private entries only as a grey **Busy** block at that time. They don't see the name, notes, agenda or who else is there. The server leaves those details out of what it sends them, so they can't be found in the page or the phone's browser tools. They can still see that Paras is busy, so they never book over it.
- Private by default: **follow-ups, client meetings and appointments**. Team meetings are open to all. Any circle member can switch the 🔒 **Private to the Paras circle** box on or off for each entry.
- People added to a private entry can see it.
- Only the circle can change the team, mark entries private, or reset someone's PIN (avatar → **Team & access**).
- After 5 wrong PINs, that person waits **2 minutes** (a countdown shows on the sign-in screen).

Setup in Vercel → Settings → Environment Variables (then redeploy):
- `TEAM_CODE`: needed by anyone creating their PIN for the first time.
- `CIRCLE_CODE`: an extra code needed only when a **circle** member creates their PIN. Share it only with Paras Sir and Sreemoyee.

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

## Meeting reminders (30 or 45 min before, or any time you choose)

Each person taps the **bell**, then picks *Remind me before my meetings* (15 min, 30 min, 45 min or 1 hour, one or more) and turns on notifications. Reminders go to everyone added to a meeting or appointment.

Vercel's free plan only runs scheduled jobs once a day, so a free timer checks for due reminders every 5 minutes:

1. In Vercel → **Settings → Environment Variables**, add `CRON_SECRET` set to any long random word, then redeploy.
2. Make a free account at **cron-job.org** and choose **Create cronjob**:
   - URL: `https://YOUR-SITE.vercel.app/api/remind?key=YOUR_CRON_SECRET`
   - Schedule: **every 5 minutes**
3. Save. Open the URL yourself once: it should show `{"ok":true,...}`.

## WhatsApp reminders (optional)

This uses Meta's official **WhatsApp Cloud API**. Free test numbers work straight away. For real use, Meta charges a small fee per reminder (about ₹0.12 for a "utility" message in India), billed by Meta.

1. Go to **developers.facebook.com → My Apps → Create app → Business**, then add **WhatsApp**.
2. Under **WhatsApp → API Setup**, copy the **Phone number ID** and create a **permanent access token** (Business Settings → System users → Generate token with `whatsapp_business_messaging`).
3. Under **WhatsApp Manager → Message templates**, create a template:
   - Name: `meeting_reminder` · Category: **Utility** · Language: **English**
   - Body: `Reminder: {{1}} starts at {{2}} (in {{3}} minutes). – PM ki Karyasuchi`
   - Wait for it to be approved (usually minutes).
4. In Vercel, add `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID`, then redeploy. If your template has a different name or language, also add `WHATSAPP_TEMPLATE` and `WHATSAPP_LANG` (for example `en_US`).
5. Each person adds their WhatsApp number under the bell and ticks *Send my meeting reminders on WhatsApp*.

While the app is still in Meta's test mode, add each person's number as a test recipient in **API Setup**.

## Something not working?

Open `your-site.vercel.app/api/health`. It shows whether the database, team code, circle code, smart-fill, reminder key and WhatsApp are set up. Any problem also shows as an orange message at the top of the board.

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
