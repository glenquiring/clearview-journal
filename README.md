# ClearView Journal — Phases 1 to 3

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

## Not yet built

Promises (Phase 4); reports and backup (Phase 5); Claude capture (Phase 6); repeating entries and Outlook import (Phase 7).
