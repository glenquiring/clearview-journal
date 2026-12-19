# ClearView Journal — Phase 1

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

## Not in Phase 1

Week / Year plan / Tasks screens, tags, search, Outlook buttons (Phase 2); expenses (Phase 3);
reports and backup (Phase 4); Claude capture (Phase 5); repeating entries and Outlook import (Phase 6).
