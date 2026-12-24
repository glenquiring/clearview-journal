# ClearView Journal — Phases 1 to 3, and 5 to 7

Calendar and time on one ledger. Phase 1 delivers: sign-in, the Today screen, quick add,
one entry sheet for tasks / appointments / milestones / time logs, the timer, areas,
five color themes, and installability on phone and Chromebook.

**Stack:** Vite + React + TypeScript, Supabase (Postgres, Auth, Row Level Security), Vercel.

## Files (all NEW)

| Path | Purpose |
|---|---|
| `supabase/migrations/001_ledger.sql` | Tables `areas`, `commitments`, `time_blocks`, `settings`; owner-only security |
| `src/lib/types.ts` | Ledger record shapes |
| `src/lib/dates.ts` | Local-date helpers (avoids the "tomorrow after midday" bug) |
| `src/lib/ledger.ts` | All ledger math; nothing is stored as a total |
| `src/lib/ledger.test.ts` | Unit tests for the math |
| `src/lib/store.tsx` | The only code that reads/writes the database |
| `src/lib/themes.ts` | The palette system; five themes |
| `src/lib/supabase.ts` | Database connection |
| `src/App.tsx`, `src/main.tsx`, `src/styles.css` | App shell and styling |
| `src/views/LoginView.tsx`, `TodayView.tsx`, `SettingsView.tsx` | Screens |
| `src/components/EntrySheet.tsx` | Create / edit sheet |
| `public/*` | App icons |
| `vite.config.ts`, `tsconfig.json`, `index.html`, `package.json` | Build setup |

## Deployment sequence

1. **Supabase — create the project.** Dashboard → Clearview Philanthropy → New project,
   name `clearview-journal`, region West US. Review the cost Supabase quotes before confirming.
2. **Supabase — run the migration.** SQL Editor → paste all of `supabase/migrations/001_ledger.sql` → Run.
3. **Supabase — lock sign-up and create your login.** Authentication → Sign In / Providers →
   turn off "Allow new users to sign up". Authentication → Users → Add user → your email and a
   password, with "Auto confirm user" on.
4. **Supabase — copy two values.** Project Settings → API: the Project URL and the publishable (anon) key.
5. **GitHub.** Create a private repository `clearview-journal` and push this folder to it.
6. **Vercel.** Add New → Project → import the repository (Vite is detected automatically).
   Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from step 4. Deploy.
7. **Domain.** Vercel → project → Settings → Domains → add `journal.clearviewdonorcrm.com`,
   then add the DNS record Vercel shows at the domain's registrar.
8. **Supabase — site URL.** Authentication → URL Configuration → Site URL
   `https://journal.clearviewdonorcrm.com` (so password-reset links point at the app).
9. **Test** with the checklist below.
10. **Install.** On the phone and Chromebook, open the address and choose "Add to Home Screen" / "Install".

## Test checklist

- [ ] Sign in; four areas appear (Work, Development Plan, Personal, Home)
- [ ] Type a task and press Add; it appears under Tasks
- [ ] + → Appointment with date and times; it appears under Schedule
- [ ] Press play on a task; the timer runs; Stop; the time shows in Schedule
- [ ] Open the appointment → Mark done; Schedule shows "actual" equal to the plan
- [ ] Open it again; Time recorded lists the block; remove it and add a different time
- [ ] + → Milestone two weeks out; the countdown card appears
- [ ] Tap an area chip; its entries hide; tap again
- [ ] Settings → pick each theme; sign in on a second device and see the same theme
- [ ] Settings → add, rename, recolor and delete an area
- [ ] Sign in on phone and computer; an entry made on one appears on the other after reload

## Local development

```
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev
npm test
npm run build
```

## Phase 2 (added December 2026)

| Path | Change | Purpose |
|---|---|---|
| `supabase/migrations/002_tags.sql` | NEW | `tags` and `commitment_tags`, owner-only security |
| `src/lib/outlook.ts` | NEW | Calendar file, Outlook-web link, and plain text for an entry |
| `src/lib/display.ts`, `src/lib/now.ts` | NEW | Shared row wording; shared clock |
| `src/lib/phase2.test.ts` | NEW | Tests for week, year plan, tiers, search, Outlook hand-off |
| `src/components/TagPicker.tsx`, `TaskRow.tsx` | NEW | Tag type-ahead; shared task row |
| `src/views/WeekView.tsx`, `YearView.tsx`, `TasksView.tsx`, `SearchView.tsx` | NEW | The four new screens |
| `src/lib/store.tsx`, `ledger.ts`, `dates.ts`, `types.ts` | REPLACEMENT | Tags, paged loading (13 months), week/year/search math |
| `src/App.tsx`, `src/views/TodayView.tsx`, `SettingsView.tsx`, `src/components/EntrySheet.tsx`, `src/styles.css` | REPLACEMENT | Five-item navigation, tags, Outlook buttons |

**Deployment sequence for Phase 2:** run `002_tags.sql` in Supabase first, then deploy the code. The migration only adds tables, so the Phase 1 app keeps working in between.

**Phase 2 test checklist**

- [ ] Week: seven days, planned and actual hours at the top; tap a day to open it in Today
- [ ] Year: twelve months July to June; switch to Calendar year; add a milestone
- [ ] Tasks: grouped by priority; a hard deadline demands a due date; overdue shows in red
- [ ] Open an entry, type a new tag, press Enter, save; the tag shows on the row as #tag
- [ ] Tasks: filter by a tag
- [ ] Search: find an entry by a word in its title, person, place, notes or tag
- [ ] Open an appointment: Outlook web opens a prefilled event; Calendar file downloads; Copy as text pastes cleanly
- [ ] After any of the three, the entry shows "Sent" with the date
- [ ] Settings (gear on Today): rename, recolor and delete a tag

## Phase 3: the expense journal (added December 2026)

| Path | Change | Purpose |
|---|---|---|
| `supabase/migrations/003_expenses.sql` | NEW | `expense_lines`, `expense_categories`, `expense_photos`; mileage rate in `settings`; private `expense-photos` storage |
| `src/lib/expenses.ts`, `expenses.test.ts` | NEW | Money in whole cents, mileage, totals, CSV export; tests |
| `src/lib/photo.ts` | NEW | Checks and shrinks photos before upload |
| `src/components/ExpenseSheet.tsx` | NEW | Create or edit an expense or mileage line, with photos |
| `src/views/ExpensesView.tsx` | NEW | The Expenses screen |
| `src/lib/store.tsx`, `types.ts` | REPLACEMENT | Expense records and actions |
| `src/App.tsx`, `src/components/EntrySheet.tsx`, `src/views/SettingsView.tsx`, `src/styles.css` | REPLACEMENT | Navigation, expenses on an entry, mileage rate and categories |

**Rules the database enforces:** a line holds an amount, or miles with a rate, never both; the line's total is worked out by the database and cannot be typed in; organization-card lines carry no reimbursement status; photo files sit in a private folder only their owner can reach.

**Wording:** the image attached to an expense is a "photo of the paper receipt". The bare word "receipt" is kept free for a later phase.

**Deployment sequence for Phase 3:** run `003_expenses.sql` in Supabase first, then deploy the code. The migration only adds, so the Phase 2 app keeps working in between.

**Phase 3 test checklist**

- [ ] Expenses: add an expense with an amount, category and linked entry
- [ ] Add a photo from the phone camera; it shows as a small preview that opens full size
- [ ] Add mileage: miles and rate show the total before saving; the first rate entered appears in Settings
- [ ] Change the rate in Settings; an older mileage line keeps its own rate and total
- [ ] An organization-card line shows no reimbursement choice and is not counted in "To submit"
- [ ] Filter To submit → Export as CSV → open the file in Excel
- [ ] "Mark these as submitted" moves the total from To submit to Awaiting payment
- [ ] Open a linked appointment from Today; its Expenses section shows the lines and their total
- [ ] Settings: rename, add and delete an expense category

## Phases 5 to 7: reports, Claude capture, repeats and import (added December 19, 2026)

The bottom bar is now Today, Week, Tasks, Expenses, More. Year plan, Reports, Search, Speak it in, Import from Outlook and Settings are under More.

### Files

| Path | Change |
|---|---|
| `supabase/migrations/004_repeats_import.sql` | NEW: `repeats` table; `repeat_id`, `repeat_on`, `external_uid` on `commitments` |
| `supabase/functions/capture/index.ts` | NEW: Edge Function that asks Claude to sort dictated text or read a photo |
| `src/lib/reports.ts`, `repeats.ts`, `icsImport.ts`, `backup.ts`, `capture.ts` | NEW |
| `src/lib/phase5to7.test.ts`, `capture.test.ts` | NEW |
| `src/views/ReportsView.tsx`, `MoreView.tsx`, `ImportView.tsx`, `CaptureView.tsx` | NEW |
| `src/App.tsx`, `src/lib/store.tsx`, `types.ts`, `ledger.ts`, `src/components/EntrySheet.tsx`, `ExpenseSheet.tsx`, `src/views/TodayView.tsx`, `TasksView.tsx`, `SettingsView.tsx`, `src/styles.css` | REPLACEMENT |

### Phase 5: reports and backup

- **Reports** (More → Reports): today, this week, this month, last month, this year, fiscal year (July to June) or custom dates; filter by area and tag; Summary or Detailed. Planned and actual time by area, tag and person; tasks created, completed, open and overdue; expenses by category, area and status. Every figure is added up from the ledger when the screen opens. **Print** uses the browser's print dialog, which also saves a PDF.
- **Backup** (Settings → Your data): downloads the whole journal as one JSON file. Photos of paper receipts are not in the file; their records are, and the photos stay in storage.
- **Restore** replaces everything with a backup file. It first downloads a safety copy of the current journal. It is not all-or-nothing: if it stops partway, restore again from either file.

### Phase 7: repeating entries and Outlook import

- A new entry can repeat: every day, every weekday, every week, every 2 weeks, every month, every 3 months or every year, with an optional end date. Each occurrence is an ordinary entry that can be edited, completed or deleted by itself. The journal keeps them created about 5 weeks ahead (daily and weekly), 14 weeks (monthly) or 13 months (yearly), topping up when the app opens.
- Task lists show a repeating task when it is due, plus the next one coming. **Stop repeating** (in any occurrence) removes untouched future occurrences and keeps past and completed ones.
- **Import from Outlook**: in Outlook, save a calendar as an `.ics` file, then choose it under More → Import from Outlook. Timed events become appointments, all-day events become milestones. Importing the same file again adds nothing. A repeating Outlook event brings in its first occurrence only. Times are read as the clock time on the device.

### Phase 6: Claude capture

- **Speak it in** (microphone on Today, or under More): say or type commitments and expenses; Claude sorts them into proposed entries; nothing is saved until confirmed. **Visit notes** drafts a summary of a donor visit and its follow-up tasks, saved onto the visit.
- In a new expense, after adding a photo of a paper receipt: **Fill in from the photo with Claude**.
- What is said or photographed is sent to Anthropic through the Edge Function. Nothing is sent until one of those buttons is pressed.

Capture needs three things done once, by the owner:

1. Deploy the function: Supabase dashboard → Edge Functions → Deploy a new function, name `capture`, paste `supabase/functions/capture/index.ts` (or `supabase functions deploy capture` with the Supabase CLI).
2. Create an API key in the Claude Console (console.anthropic.com). Usage is billed there, separately from a Claude subscription.
3. Supabase dashboard → Edge Functions → Secrets: add `ANTHROPIC_API_KEY` (the key) and `OWNER_EMAIL` (the journal's sign-in email). Only that sign-in can use the function.

Until then the capture screens say it isn't set up, and everything else works.

### Deployment sequence for Phases 5 to 7

1. Run `supabase/migrations/004_repeats_import.sql` (additive; safe with the Phase 3 app still live).
2. Merge the branch to `main`; Vercel deploys.
3. Capture steps above, whenever wanted.

### Test checklist

1. More → Reports → This month: totals match Today and Expenses. Print shows the report without buttons or the bottom bar.
2. Settings → Download a backup: a `.json` file arrives.
3. New task, Repeats: Every week, with a due date: one appears in Tasks; next week's appears on its day in Week.
4. Open it → Stop repeating: future ones are gone.
5. Import a small `.ics` from Outlook: check one event's time against Outlook.
6. After capture setup: Speak it in → "Call the foundation office Friday at 10" → one appointment proposed for the right Friday.

## Navigation, help and the command bar (added December 19, 2026)

- **Navigation:** on a screen 900 pixels wide or more, a left sidebar lists every screen. On a phone, the bottom bar holds Today, Week, Tasks, Expenses, Reports, Search and More.
- **Help:** the round question-mark button at the bottom right opens a panel on the help for the screen in view, with all topics, a "How do I…" list and a search box. All text is in `src/lib/help.ts`; the panel takes its topic from the current screen in `src/App.tsx`, so a screen cannot show another screen's help. When a screen changes, update its topic there.
- **Command bar:** Ctrl + K (Command + K on a Mac), or the Commands button in the sidebar, or the box at the top of Help. Plain words are matched on the device in `src/lib/commands.ts`: go to a screen, "new task … Friday", new appointment / milestone / expense / mileage, start and stop the timer, find, theme, backup, print report, and help questions. "Send to Claude to sort out" hands the words to Speak it in.

| Path | Change |
|---|---|
| `src/lib/help.ts`, `src/lib/commands.ts`, `src/lib/commands.test.ts` | NEW |
| `src/components/HelpPanel.tsx`, `CommandBar.tsx`, `CommandList.tsx` | NEW |
| `src/App.tsx`, `src/views/SearchView.tsx`, `CaptureView.tsx`, `MoreView.tsx`, `ReportsView.tsx`, `src/styles.css` | REPLACEMENT |

## Journal, contact log and reference documents (added December 20, 2026)

- **Journal** (`src/views/JournalView.tsx`, `src/lib/journal.ts`): log time in one form; log a call, visit, meeting, or coffee or lunch with outcome, notes and a follow-up task; the day's time in order with unlogged gaps; a week timesheet by category; a contact list; and Plan ahead, which blocks time for several things in one step. An entry with several categories is split evenly between them.
- **Categories** are rows in `tags` with `kind = 'category'` (migration 006). Category and tag names are data in the database, not in this repository.
- **Reference** (`src/views/ReferenceView.tsx`, `src/lib/documents.ts`): files kept at hand, in the private `documents` bucket. Not part of the backup file.
- **Outlook** (`src/components/OutlookExport.tsx`): send many entries in one calendar file.

Deployment: run `006_categories.sql` and `007_contacts_documents.sql` before this code goes live (the app reads the new columns).

## Working with an assistant (added December 21, 2026)

`supabase/migrations/008_agent_doorway.sql` adds database functions for an AI assistant that reaches the journal through a database connection rather than through the app. Only the database owner's connection can call them; the app's sign-ins and the public cannot.

| Function | What it does |
|---|---|
| `journal_lists()` | The owner's areas, categories and tags, and the allowed priorities, contact kinds and outcomes |
| `journal_upsert_tasks(items)` | Add or update up to 500 tasks and milestones in one call. Each item carries the sender's own `id`; sending it again updates the same entry. Returns what was added, updated and not saved, with reasons |
| `journal_log_time(items)` | Log time already spent, including calls and visits |
| `journal_tasks(which)` | Read tasks: `open`, `overdue`, `due_soon`, `done_recently`, `all` |
| `journal_summary()` | Counts and hours for a morning brief |

**Subcategories** (`009_subcategories.sql`) are a third kind of label in `tags` (`kind = 'subcategory'`), each tied to one area and offered only on entries in it. Run 009 before 008.

Entries added this way carry `source` (for example `duet`) and show "added by Duet" in the app; Tasks has an "Added by" filter.

## Not yet built

Phase 4 (promises) is built and tested but not in this repository yet.

## Seeing what is ahead (added December 22, 2026)

- **Week → Upcoming:** every appointment, milestone and open task with a due date from today on, soonest
  first, under a heading per month, with how far off each is. Anything that repeats is listed once.
- **Week → Go to a date:** jumps to the week holding any date.
- **Year plan:** now shows appointments in their month, beside milestones and hard deadlines.
- **Entry form:** an appointment or milestone dated in the past shows a warning and a one-press change to
  the next time that day comes round. This catches a future appointment saved with the wrong year, which
  would otherwise be hidden: time blocks older than the loading window are not loaded.

## Health log (added December 21, 2026)

A Health screen with three parts:

- **Check-in:** one per day. Pain in three areas (Liver, Kidneys, Back) as None, Small, Medium or Large, the
  worst of the day; hours slept and how rested; energy and mood from 1 to 5; minutes of movement and whether
  there was a long stretch of sitting; alcoholic drinks, glasses of water, and notes. Any past day can be
  opened and changed.
- **Trends:** a strip of days for each area, counts of each level, Medium or Large days in the last 14
  against the 14 before, a week-by-week table beside sleep, movement and drinks, and a page to print.
- **Weight and waist:** dated measurements in pounds and inches.

- **Heart recovery:** a test logged after a steady effort at the gym: heart rate at the end, after one
  minute and after two, with the machine, the minutes of effort and how the effort was stopped. The drops
  are worked out, never stored. Graphs draw only the tests done the same way as the latest one (same
  machine, same way of stopping), so the line compares like with like.
- **Graphs:** `TrendChart`, one line and one axis per graph, for sleep, rested, energy, mood, movement,
  drinks, water, weight, waist and each heart recovery measure. Values are readable by pointer, touch and
  arrow keys, and every graph has a table view. Check-in graphs follow the chosen span (30 days, 90 days,
  1 year); weight, waist and heart recovery show the whole history.

Tables `health_days` (one row per day), `health_measures` and `health_heart_tests`, migrations `012_health.sql`
and `013_heart_tests.sql`, with the same
owner-only rule and connected-app refusal as every other table. Nothing derived is stored. The health log
is in the backup file; restoring a backup made before it existed leaves the health log untouched. It is not
in Reports, the Timesheet or the MCP server.

## MCP server (read tasks; add, edit, complete and reopen behind a switch)

`supabase/functions/mcp` lets Claude work with the journal's tasks after the owner signs in once.

- **Read-only tools:** `list_tasks`, `get_task`.
- **Tools that change something:** `add_task`, `edit_task`, `complete_task`, `reopen_task`. Supabase cannot issue a
  "write" scope, so these are refused until the owner ticks "Allow adding, editing and completing tasks" for that
  app in Settings → Connected apps (table `mcp_permissions`, off by default, one row per connected app).
- **Never:** deleting a task, making repeating tasks, calendar, time, expenses, documents, restoring.
- **Address:** `https://<project-ref>.supabase.co/functions/v1/mcp`
- **Sign-in:** Supabase Auth's OAuth 2.1 server. The app's `/oauth/consent` page asks before an app connects.
- **Database:** migrations `010_mcp_server.sql`, `011_mcp_write.sql` and `017_mcp_edit.sql`. A restrictive rule on every table
  refuses a connected app's token; the server works through functions only it may call.
  **Any table added later needs the same rule.**
- **Log and limit:** each call's time, tool and result go to `mcp_calls` (never titles or notes). 60 calls a minute.
- Tasks added through the server carry `source = 'claude'`; a `request_key` makes a retry harmless.

Setting it up:

1. Apply migrations 010 and 011.
2. Supabase dashboard → Authentication → OAuth Server: turn it on, set the authorization path to
   `/oauth/consent`, and allow dynamic client registration. Check that the Site URL is the journal's address.
3. Deploy the `mcp` function with JWT verification **off** (the function checks the token itself, so that a
   request without one gets the 401 that tells Claude where to sign in).
4. In Claude, add a custom connector with the address above and sign in when asked.

## Today's list, steps and movement (added December 22, 2026)

| Path | Change | Purpose |
|---|---|---|
| `supabase/migrations/014_today_steps.sql` | NEW | `starred_on` and `count_target` on `commitments`; tables `task_steps` and `task_counts`, owner-only and closed to connected apps |
| `src/lib/progress.ts`, `progress.test.ts` | NEW | Progress, the 14-day strip, stalled tasks, today's list; tests |
| `src/components/TaskProgress.tsx` | NEW | Progress, steps and counting at the top of a task |
| `src/components/TaskRow.tsx`, `EntrySheet.tsx`, `src/views/TodayView.tsx`, `SettingsView.tsx`, `src/App.tsx`, `src/lib/store.tsx`, `types.ts`, `backup.ts`, `backup.test.ts`, `help.ts`, `src/styles.css` | REPLACEMENT | Stars, today's list, saving, backup, help |

**Deployment sequence:** run `014_today_steps.sql` in Supabase **first**, then deploy the code. The migration only adds, so the present app keeps working in between. The new code cannot load the journal until the migration has run.

**Test checklist**

- [ ] Today: tap a star under "Could go on today's list"; the task moves up and the count changes
- [ ] Add a task on Today; it lands on today's list
- [ ] Open a task, add three steps, check one off; the row shows "1 of 3 steps"
- [ ] Edit steps: reword one, move one up, delete one
- [ ] Open another task, enter a number to reach, press "One more done", then "Undo last"
- [ ] Run a timer on a task with no step finished; today's square is outlined
- [ ] The next day, an unfinished task says "Carried over"
- [ ] Settings: download a backup

## Daily steps (added December 23, 2026)

- The health check-in asks for daily steps instead of minutes of movement. Run `supabase/migrations/015_daily_steps.sql` **before** deploying the code. Minutes logged earlier are kept.

## Due today and booked time (added December 23, 2026)

- The Today screen is now called On Deck; the list on it is still today's list.
- A task joins today's list on its due date, on a day it is booked for, or when a booking went by unfinished. The rule is `listReason` in `src/lib/progress.ts`.
- "Book time" (`src/components/BookTime.tsx`, NEW) adds a `planned` time block to a task. No migration.
- Finishing a task hides its bookings on later days (`currentBlocks` in `src/lib/ledger.ts`); the records stay. Finishing a task does not record booked time as time spent.

## Glossary, plainer names and Quick Tips (added December 23, 2026)

No migration, and no change to the Edge Functions. Only the words on the screens changed; the database and the
connected-app tools keep the old names (category, subcategory, tag, Directive, Invest).

| Path | Change | Purpose |
|---|---|---|
| `src/lib/glossary.ts`, `glossary.test.ts` | NEW | Every word, its meaning, the question it helps you ask, and its old name; tests |
| `src/lib/tips.ts` | NEW | The 25 program tips and the two-hour turn |
| `src/components/QuickTips.tsx`, `WordHelp.tsx` | NEW | Quick Tips on Today; the question mark beside a word |
| `src/lib/help.ts`, `commands.ts`, `types.ts`, `display.ts`, `src/App.tsx`, `src/styles.css`, screens and pickers | REPLACEMENT | New names, question lines, Glossary topic |

| Was | Now |
|---|---|
| On Deck | Today |
| Journal (the screen) | Time and contacts ("Time" in the phone's bottom bar) |
| Directive | Asked for by my supervisor |
| Invest | Long-term work |
| Category / Subcategory / Tag | Purpose / Part of my job / Activity |
| Time only | Worked on, nothing finished |
| Carried over | Unfinished from before |
| Touched / Allocated | Counted in full / Split evenly |
| Reference | Documents |

**To add a word or a tip:** edit `glossary.ts` or `tips.ts` only. Keep the number of tips sharing no factor with 12, or
someone who opens the journal at the same hour each day will never see some of them; a test checks this.

## Plain areas (added December 23, 2026)

- `supabase/migrations/016_area_asks.sql` (NEW) adds `areas.asks_purpose`, on by default. Run it **before** deploying the code.
- Settings, Areas: untick "Ask for purpose and activity" and that area's forms leave out purpose, part of my job and activity. The rule is `asksPurpose` in `src/lib/labels.ts`. Labels already saved on an entry stay, and still show when it is opened.

## Tips that point to features (added December 23, 2026)

37 program tips, twelve of them for features that are easy to miss, such as Upcoming on Week. A tip with `open` in `src/lib/tips.ts` gets a "Take me there" button. No migration.

**When you add a feature, add a tip for it.** Keep the total sharing no factor with 12 (37, 41, 43...); a test checks this.

## Federal holidays (added December 23, 2026)

`src/lib/holidays.ts` works out the eleven federal holidays for any year from the rules in 5 U.S.C. 6103, with the weekday off when one falls on a weekend. Shown among the appointments as all-day items: the Schedule on Today, Week, Upcoming (to the end of next calendar year) and the Year plan. Nothing is stored. Tests compare 2026 and 2027 with OPM's list. A holiday added or changed by Congress needs an edit to that file.

## All-day appointments (added December 23, 2026)

- [ ] Run `supabase/migrations/018_all_day.sql` before deploying. It lets a repeating appointment have no times.
- An all-day appointment is an appointment with a date (`due_date`) and no planned time block. It adds nothing to planned hours, and marking it done records no time.
- "All day" in the entry form switches either way. Going from timed to all-day removes the planned time; recorded time stays.
