# Platinum Pulse × VOID Creator Hub

## Start the website on Windows

Extract the ZIP, then double-click `OPEN-ME-IN-VSCODE.code-workspace`. You can
double-click `START-WEBSITE.bat` to install the packages and start the website
from the correct main folder.

A responsive creator performance dashboard for Platinum Pulse and VOID. It includes:

- creator login using only their imported TikTok username
- a private personal dashboard for LIVE hours, diamonds and valid LIVE days
- a day-by-day monthly breakdown of each creator's LIVE hours and diamonds
- sortable global leaderboards for all three performance measures
- incentives and TikTok Campaign Centre pages
- protected admin dashboard with spreadsheet import, export, quick editing and Clear Data
- responsive desktop, tablet and mobile layouts

## Start it in VS Code

1. Extract the ZIP.
2. Open the extracted folder in VS Code.
3. Install Node.js 22 or newer.
4. Run:

```bash
npm install
npm run dev
```

The app opens at `http://localhost:3000`. This is a standard Next.js project.

## Connect Supabase

1. Create a Supabase project.
2. Open **SQL Editor**, paste everything from `supabase/schema.sql`, and run it.
3. Open the included `.env.local` file in the main project folder.
4. Replace its two placeholder values with the project URL and anon key from
   **Project Settings → API**.
5. Save the file.
6. Stop the server with `Ctrl + C`, then run `npm run dev` again.

Never put the Supabase service-role key in this project or any browser-side
environment variable.

## Creator logins

Creators do not need Supabase Auth accounts or passwords. Import the TikTok
Creator Data spreadsheet in the admin area. Any username present in
`creator_metrics` can then enter that TikTok username to open its dashboard.

## Create the admin account

Create one admin Auth user with:

- Email: `admin@login.platinumpulse.app`
- Password: `ppn777`
- Username metadata: `admin`

The included SQL recognises that exact email and assigns its admin permissions
automatically. You do not need a separate admin SQL query.

The supplied `supabase/schema.sql` is the only SQL file you need. It deletes
the old leaderboard tables and rebuilds the totals, daily data, admin access
and RLS rules together. It keeps your Authentication admin user.

There is only one login box. Creators enter their TikTok username. Entering
`ppn777` into that same box signs into the Supabase admin account and opens
Agency Controls. It is not added to the creator table or leaderboard.

## Import creator data

Sign in as `ppn777`, open **Admin**, and choose **Import creator data**. The
import recognises the supplied TikTok Creator Data headings, including:

- `Creator's username`
- `Creator ID`
- `Data period`
- `Group`
- `Creator Network manager`
- `Diamonds`
- `LIVE duration`
- `Valid go LIVE days`
- `LIVE streams`
- `Matches`
- `Profile picture URL` (optional)

Rows are matched by creator username. Every TikTok export is also saved as a
dated snapshot. Uploads do not replace earlier snapshots: they remain stacked
until **Clear data** is used.

Profile pictures are pulled automatically from each TikTok username. If one
does not resolve, the admin can paste a direct image URL into the creator's
quick-edit panel.

## Fill the daily boxes

1. Export the normal TikTok **Creator Data** report for a date range, such as
   `2026-07-01 ~ 2026-07-21`, and import it. This becomes the baseline.
2. Keep the same start date, extend the end date by one day, then export and
   import again, for example `2026-07-01 ~ 2026-07-22`.
3. The hub subtracts each creator's previous totals from the new totals and
   saves the difference into 22 July's box.
4. Repeat with each newer report. Every upload remains stacked.

A single-day report also works and writes its figures directly into that date.
Importing the same period again safely updates that snapshot rather than making
a duplicate. Files can be uploaded out of order: after every import, the hub
sorts every saved snapshot by its end date and recalculates all affected daily
boxes. The newest report remains on the leaderboard even if an older report is
uploaded later.

For example, importing reports ending on 19, 20 and 21 July produces:

- 19 July report: saved baseline
- 20 July box: 20 July total minus 19 July total
- 21 July box: 21 July total minus 20 July total

The first baseline cannot produce a daily box by itself because there is no
earlier report to subtract from it.

### Use it every month

Start each new month with a single-day report for the 1st. That report fills
day 1 directly. Then keep the start date on the 1st and extend the end date by
one day for each later export:

- `2026-08-01 ~ 2026-08-01` fills 1 August
- `2026-08-01 ~ 2026-08-02` fills 2 August by comparison
- `2026-08-01 ~ 2026-08-03` fills 3 August by comparison

Repeat through the end of the month, then begin the next month with its new
single-day report. The private panel automatically supports every month and
year, including 28-, 29-, 30- and 31-day months.

## Incentive tiers

The same automatic tier calculation is used on the creator's private panel,
progress bars and leaderboards. A creator must meet all three requirements in
the same reporting period:

- Tier 1: 40 LIVE hours, 100,000 diamonds and 15 valid LIVE days
- Tier 2: 60 LIVE hours, 250,000 diamonds and 20 valid LIVE days
- Tier 3: 100 LIVE hours, 500,000 diamonds and 30 valid LIVE days

Meeting only one or two requirements does not unlock a tier.

## Clear uploaded data

In Agency Controls, choose **Clear data** and confirm the warning. This deletes
all creator leaderboard rows, daily rows and stacked upload snapshots. It does
not delete the Supabase tables, SQL setup or admin Authentication user.

## Production environment

Set these two public environment variables in the hosting platform before
building:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
```

Then build with:

```bash
npm run build
```

The included SQL uses Row Level Security. Creator metrics can be read for the
username-only dashboard and leaderboard, while only the authenticated admin can
import or edit performance records.
