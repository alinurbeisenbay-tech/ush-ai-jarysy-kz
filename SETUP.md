# Үш ай жарысы: setup

The site is static (GitHub Pages). Accounts, points and quiz results live in a Google Sheet
that you own, through a small Apps Script (`gas/Code.gs`).

## 1. Create the backend (about 5 minutes)

1. Go to <https://sheets.new> and create an empty Google Sheet. Name it, for example, "Үш ай жарысы KZ".
2. In the sheet: **Extensions → Apps Script**.
3. Delete the sample code, paste the whole of `gas/Code.gs`, and save (Ctrl/Cmd+S).
4. **Deploy → New deployment**. Click the gear icon, choose **Web app**, and set:
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Click **Deploy**, allow the permissions Google asks for (Advanced → Go to project → Allow),
   and copy the **Web app URL**. It ends in `/exec`.
6. Paste that URL into `config.js`:
   ```js
   window.API_URL='https://script.google.com/macros/s/XXXX/exec';
   ```
   Then commit and push. The site switches from "local only" to the shared leaderboard.

The `players` sheet tab is created automatically when the first person registers.

## 2. Admin page

1. In the `players` tab, find your own row and type `1` in the **admin** column (column N).
2. Reopen the site (or pull to refresh). A **Басқару** tab appears in the bottom menu, for admins only.

It has:
- **Quiz editor:** pick a Friday, write up to 10 questions with 4 options each, tap the letter of the
  correct answer, then **Сақтау**. **Алдын ала қарау** shows the quiz the way players see it.
  Unsaved typing is kept on your phone automatically.
- **Results** of the selected quiz.
- **Players** list with a **PIN тазалау** button for anyone who forgot their PIN.

## Updating Code.gs (needed once for the admin page)

1. Open the sheet → Extensions → Apps Script, replace all code with the new `gas/Code.gs`, save.
2. **Deploy → Manage deployments** → pencil icon → Version: **New version** → **Deploy**.
   Do not use "New deployment": that creates a different URL and disconnects the site.

## 3. Weekly quiz questions (sheet format)

Quizzes open on Fridays from 06:00 to 21:00 Kazakhstan time (UTC+5). Questions are **not** in
this repo; they come from a sheet tab named `quiz` with these columns:

| date       | n | question | A | B | C | D | correct |
|------------|---|----------|---|---|---|---|---------|
| 2026-12-18 | 1 | ...      |...|...|...|...| B       |

- `date` is the Friday (dates are listed in `QUIZZES` in `index.html`), `n` is 1–10.
- If you have access to the original group's sheet, copy its `quiz` tab here.
- To test a quiz on another day, add that date to `QUIZ_TEST` in `Code.gs` and
  open the site with `#qtest`.

## 3. Day-to-day admin

- **Forgotten PIN:** in `players`, clear that person's `pin` cell. The next PIN they log in with becomes their new PIN.
- **Changing `Code.gs` later:** Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy.
  This keeps the same URL.

## What differs from the original site

- Kazakhstan time (UTC+5). The competition opens 10 December at 17:00 (`OPEN` in `index.html`).
- One shared leaderboard, no teams.
- Its own browser storage keys (`kz1-…`), so it never mixes with the original site.
- Installs to the phone home screen (`manifest.webmanifest`, `sw.js`, `icons/`).
- "Ертең / Бүгін — … түні" reminder before each holy night.
- Redesigned header path with lanterns, ring counters for dhikr and salawat, and layout fixes.
