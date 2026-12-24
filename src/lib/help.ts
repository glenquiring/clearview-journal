// Path: src/lib/help.ts   Change type: NEW
// All help text, in one place, written from the screens as built. The help
// panel picks a topic from the screen in view, so a screen cannot show another
// screen's help.

import { findTerms, GLOSSARY } from "./glossary";

export type HelpKey =
  | "glossary"
  | "today" | "journal" | "health" | "reference" | "week" | "tasks" | "expenses" | "reports" | "search" | "capture" | "year" | "import" | "settings" | "more"
  | "entry" | "expense" | "commands";

export interface HelpTopic {
  title: string;
  intro: string;
  sections: { heading: string; items: string[] }[];
  tip?: string;
}

export const HELP: Record<HelpKey, HelpTopic> = {
  glossary: {
    title: "Glossary",
    intro: "Every word on these screens, in plain language, with the question it helps you ask.",
    sections: GLOSSARY.map((g) => ({ heading: g.heading, items: g.terms.map((t) => `${t.word}: ${t.means} ${t.asks}`) })),
  },
  today: {
    title: "Today",
    intro: "One day at a glance: what is scheduled, what is open, and what time you have recorded.",
    sections: [
      { heading: "Moving around", items: [
        "The arrows beside the date go back or forward a day. Choosing Today in the navigation returns to the present day.",
        "Tap an area under the date (Work, Personal and so on) to see only that area. Tap “All” to see everything. An entry with no area shows only under “All”.",
      ] },
      { heading: "Adding entries", items: [
        "Type in “Add to today…” and press Add for a quick task in the area you are looking at, or your first area when “All” is chosen. It goes straight onto today's list.",
        "The plus button opens the full panel, where you choose Task, Appointment, Milestone or Time log.",
        "The microphone opens Speak it in, where Claude sorts what you say into entries.",
      ] },
      { heading: "Schedule", items: [
        "Appointments, time booked for tasks, and time logs for the day, in time order. Each shows its planned time and the actual time recorded so far.",
        "Select an entry to open it, change it, record time, or send it to Outlook.",
      ] },
      { heading: "Today's list", items: [
        "The tasks for today, with how many are done. Tap a task's star to put it on the list or take it off.",
        "A task joins the list by itself on its due date, and on any day you booked time for it. An overdue task stays until it is done or you move its date. These have no star, because the date puts them there.",
        "A task you don't finish stays on the list the next day and says “Unfinished from before”. A finished one leaves the list overnight.",
        "“Could go on today's list” offers up to five more: ones due within a week first, then by priority. Every task is on the Tasks screen.",
        "On any other day, this part of the screen lists your open tasks instead.",
      ] },
      { heading: "Tasks and the timer", items: [
        "Overdue tasks say how many days. A task with steps or a count shows how far along it is.",
        "Check the box to mark a task done. Press the play button to start a timer on it.",
        "Only one timer runs at a time. It shows at the top of the screen; press the square to stop it, and the time is recorded on that entry.",
        "A repeating task shows only when it is due, plus the next one coming.",
      ] },
      { heading: "Quick Tips", items: [
        "One program tip at a time. It changes every two hours: some explain a word, some suggest a habit, and some point to a feature that is easy to miss.",
        "“Take me there” opens the screen the tip is about.",
        "“Learn more” opens the help behind the tip, and “Next tip” shows another. Tap the Quick Tips heading to close the section or open it again.",
      ] },
      { heading: "Next milestone", items: ["The dashed card shows the next milestone on your year plan and how many days away it is."] },
    ],
    tip: "Completing an appointment records its planned time as the time spent, unless you already recorded time on it. You can adjust it afterward. An all-day appointment has no planned hours, so add any time you want counted.",
  },
  journal: {
    title: "Time and contacts",
    intro: "Where your time went, and who you talked with. Log time as you go, keep a record of calls and visits, and see the day and the week by purpose.",
    sections: [
      { heading: "Log time", items: [
        "On the Day tab, say what the time went to, set the start and end, and press “Log the time”.",
        "The buttons 0:15 to 1:30 set the length, counting back from the end time. A new entry starts where the last one ended.",
        "Choose one or more purposes. One stretch of time can serve several: it is split evenly between them in every total.",
      ] },
      { heading: "Log a call or visit", items: [
        "Choose “Log a call or visit”, then the kind: Phone call, Personal visit, Meeting, or Coffee or lunch.",
        "Record who it was with, the outcome (Connected, Left message, No answer, Rescheduled), and notes about the conversation.",
        "Add a follow-up task with a due date in the same form. It keeps the person's name and the purposes.",
      ] },
      { heading: "The day", items: [
        "Logged time is listed in order with its length, kind of contact and purposes. Select an entry to change it.",
        "A stretch of 15 minutes or more between two entries is marked Unlogged. “Fill in” sets the form to that stretch.",
        "“Where the day went” totals the day by purpose.",
      ] },
      { heading: "Week", items: ["The timesheet: purposes down the side, the seven days across, with totals and each purpose's share. Select a day to open it."] },
      { heading: "Calls & visits", items: ["Every call and visit, newest first. Find one by name or by words in the notes, or show one kind only."] },
      { heading: "Plan ahead", items: [
        "Reserve time for several things in one step: choose the day, then give each block a name, a start and an end.",
        "Each block becomes an appointment in Today and Week, and can be sent to Outlook.",
      ] },
    ],
    tip: "Log a call the moment it ends. A record filled in from memory on Friday is mostly guesses.",
  },
  health: {
    title: "Health",
    intro: "A one-minute check-in each day, heart recovery tests from the gym, weight and waist, and the trends and graphs to show your doctor.",
    sections: [
      { heading: "Check-in", items: [
        "For each of Liver, Kidneys and Back, tap the worst the pain got that day: None, Small, Medium or Large. Tap the same one again to clear it.",
        "Add what you like of the rest: hours slept and how rested you felt, energy and mood from 1 to 5, your daily steps, whether you sat for a long stretch, alcoholic drinks, glasses of water, and a note.",
        "Press “Save the check-in”. There is one check-in per day; open any past day with the arrows or the date, change it, and save again.",
      ] },
      { heading: "Trends", items: [
        "Each area has a strip of squares, one per day, darker for more pain, with the count of None, Small, Medium and Large days beside it.",
        "Under each strip is a plain count: Medium or Large days in the last 14 against the 14 before. Days you did not log are left out of both.",
        "“Week by week” lines up harder days with average sleep, average daily steps and alcoholic drinks, so you can see what goes with a bad week.",
        "“Print for my doctor” prints the strips, the weeks, the graphs, every heart recovery test and every logged day. Choose “Save as PDF” to keep or send a copy.",
        "Choose the last 30 days, 90 days or 1 year. The strips, the weeks and the check-in graphs follow that choice.",
      ] },
      { heading: "Reading the graphs", items: [
        "Each graph shows one thing over time, with dates along the bottom and the values up the side. The latest value is written above the graph.",
        "Point at a graph, tap it, or click it and use the left and right arrow keys, to read the value on any day. “Show as a table” lists every value.",
        "Points sit where their dates fall, so a stretch you did not log shows as a gap between points, not as a change.",
        "The side scale fits the values you entered and does not start at zero, so a small change can look steep. Read the numbers, not the slope.",
        "Weight, waist and heart recovery graphs show your whole history. The check-in graphs show the days you chose.",
        "The graphs show what you logged. They do not explain it; a pattern is something to raise with your doctor, not a finding.",
      ] },
      { heading: "Heart recovery: what it is", items: [
        "Heart recovery is how far your heart rate falls after you stop exercising. The journal subtracts the one-minute and two-minute readings from the reading at the end of the effort.",
        "A bigger drop generally goes with better fitness, and it tends to grow over weeks of regular exercise. One test tells you little; the line over six to eight weeks tells you more.",
        "A drop of about 12 beats or fewer in the first minute is a commonly cited flag. It is something to mention to your doctor, not something to judge yourself.",
        "Some medicines change heart rate and so change these numbers. Ask your doctor whether yours do, and how hard you should push.",
      ] },
      { heading: "Heart recovery: doing the test", items: [
        "Use the same machine each time. Warm up for about five minutes, then hold a steady, brisk effort for a set time such as ten minutes: hard enough that talking is difficult, not all out.",
        "Note your heart rate as you stop. Then stand still or walk slowly, the same way every time, and note it again at one minute and at two minutes.",
        "A chest strap reads more accurately than a wrist or the machine's hand grips. Whatever you use, use the same one each time.",
        "Stop, and tell your doctor, if you have chest pain, dizziness or unusual shortness of breath.",
      ] },
      { heading: "Heart recovery: logging it", items: [
        "Enter the date, the machine, the minutes of effort, how you stopped, and the readings. Resting heart rate, the two-minute reading and how hard it felt are optional.",
        "Resting heart rate is best taken sitting quietly before you warm up. A lower resting rate over time also goes with better fitness.",
        "The graphs draw only the tests done the same way as your latest one: same machine, same way of stopping. Other tests stay in the list. A different machine or a different stop changes the numbers for reasons that have nothing to do with fitness.",
        "The trash button removes a test. To correct one, remove it and log it again.",
      ] },
      { heading: "Weight and waist", items: [
        "Enter either or both, with the date. Once a week, on the same morning, compares fairly.",
        "Saving again on the same date replaces that day's measurement. The trash button removes one.",
      ] },
      { heading: "Who can see it", items: [
        "Only you, signed in. It is not in the timesheet or any report, and the Claude connector cannot reach it.",
        "It is included in “Download a backup”, so keep that file somewhere private.",
      ] },
    ],
    tip: "Log at the same time each evening. A steady month of check-ins tells your doctor more than memory can.",
  },
  reference: {
    title: "Documents",
    intro: "Files kept beside the journal, such as the current case document.",
    sections: [
      { heading: "Adding", items: [
        "Choose a PDF, Word or text file up to 25 MB, give it a title and its year or period, and press “Add the document”.",
        "When next year's version is ready, add it the same way. The newest is listed first; earlier ones stay until you remove them.",
      ] },
      { heading: "Opening and removing", items: [
        "Select a document to open it in a new tab. The link is private and lasts an hour.",
        "The trash button removes a document and its file, after you confirm.",
      ] },
      { heading: "Privacy", items: ["Files are stored in your own account. Only your sign-in can open them. They are not included in the journal backup file."] },
    ],
  },
  week: {
    title: "Week",
    intro: "Seven days side by side on a wide screen, or stacked on a phone, Sunday through Saturday.",
    sections: [
      { heading: "Reading the week", items: [
        "Each day lists its appointments by time, then the tasks due and milestones that fall on it.",
        "Today is outlined. Each day shows its planned hours.",
        "Federal holidays and all-day appointments come first on their day.",
      ] },
      { heading: "Moving around", items: [
        "The arrows move a week at a time. “Go to a date” jumps straight to the week holding any date, however far off.",
        "Select a day's heading to open that day.",
        "Select any entry to open it.",
      ] },
      { heading: "Upcoming: everything dated ahead", items: [
        "Press “Upcoming” to list every appointment, federal holiday, milestone, booked time and open task with a due date from today on, soonest first, under a heading for each month. The number on the button counts your own entries, not the holidays.",
        "Each line shows the day, the time if it has one, and how far off it is. Select it to open the entry, or press “Week” to see that week.",
        "Anything that repeats is listed once, at its next date, so a weekly meeting does not crowd out the appointment six months away.",
        "If something you scheduled is missing, check its year. An appointment saved with a date that has passed does not appear here.",
      ] },
    ],
    tip: "Tasks with no due date do not appear in Week. Give a task a due date to see it here.",
  },
  tasks: {
    title: "Tasks",
    intro: "Every open task, grouped by how much it matters.",
    sections: [
      { heading: "Priority groups", items: [
        "Asked for by my supervisor: work the person you report to requested.",
        "Hard deadline: a date that cannot move. These also appear on the Year plan.",
        "Long-term work: work that pays off later.",
        "Annual plan: work from your development plan.",
        "Delegated: handed to someone else; record who in “Delegated to”.",
        "Tasks with no priority come last.",
      ] },
      { heading: "Working the list", items: [
        "Press Task to add one. Check the box to mark it done; the play button starts a timer.",
        "Select a task to open it and set its due date, priority, area, purpose and notes.",
        "The area buttons hold across Today, Week, Tasks and the Year plan: pick one here and it is picked there. Reports and Search cover every area and have their own area choice.",
      ] },
      { heading: "Stars and stalled tasks", items: [
        "Tap the star to put a task on today's list.",
        "“No movement for 9 days” means work on the task has begun but nothing has been finished in a week or more. A task you have not started is never marked this way.",
      ] },
      { heading: "Narrowing the list", items: [
        "“Purpose, part of my job or activity” shows only the tasks with the one you choose.",
        "“Added by” appears once an assistant such as Claude Duet has added tasks. Choose it to review what it added, or “Me, in the app” to see only your own.",
        "A task an assistant added says so under its title.",
      ] },
    ],
    tip: "Set the priority when you add the task. A list where everything is unmarked tells you nothing about what to do first.",
  },
  expenses: {
    title: "Expenses",
    intro: "A simple journal of what you spent and drove for work, kept ready for reimbursement.",
    sections: [
      { heading: "Adding", items: [
        "Press Expense for money spent: who was paid, the amount, the category, and how it was paid.",
        "Press Mileage for a trip: enter the miles, and the amount is worked out from your mileage rate.",
        "Add a photo or PDF of the paper receipt to any expense, up to 5 MB each.",
      ] },
      { heading: "Paid how, and status", items: [
        "Paid with your own card: the line moves through To submit, Submitted, then Reimbursed.",
        "Paid with the organization's card: nothing is owed to you, so it has no status.",
        "The dates you submitted and were reimbursed are kept on the line.",
      ] },
      { heading: "Finding and totals", items: [
        "Move month by month with the arrows, or choose All dates.",
        "Filter by status to see, for example, only what is still to submit.",
        "Totals by category are added up from the lines shown.",
      ] },
      { heading: "Exporting", items: [
        "“Export as CSV” downloads the lines shown, as a file that opens in Excel. Use it for a reimbursement request or to bring into your finance program.",
      ] },
    ],
    tip: "Set your mileage rate once under Settings, Expenses. Each mileage line keeps the rate it was entered with, so a later rate change does not alter old lines.",
  },
  reports: {
    title: "Reports",
    intro: "Time, tasks and expenses for any stretch of dates. Every figure is added up from your entries when the report opens.",
    sections: [
      { heading: "Choosing what to see", items: [
        "Pick Today, This week, This month, Last month, This year, Fiscal year (July to June), or Custom dates.",
        "Narrow by area, or by one purpose, part of your job or activity.",
        "Summary shows totals. Detailed adds the entries and expense lines behind them.",
      ] },
      { heading: "Time", items: [
        "Planned is what you scheduled. Actual is what you recorded. Difference is actual minus planned.",
        "The same time is broken out by area, purpose, part of your job, activity and person.",
        "By purpose shows actual time two ways. “Counted in full” is the whole length of every entry with that purpose. “Split evenly” divides each entry among its purposes, so the column adds up to the total; Share is each purpose's part of it.",
      ] },
      { heading: "Tasks", items: ["Tasks created and completed in the period, the completion rate, and how many are open and overdue right now."] },
      { heading: "Expenses", items: ["Totals by expense category, by area and by status for the period."] },
      { heading: "Timesheet for a supervisor", items: [
        "Choose the Timesheet layout for one page listing your logged time: the date, the time of day, what it was, and the hours.",
        "Sort and subtotal by Purpose, Part of my job, Day or Activity. Each group shows its subtotal, and the list ends with total hours.",
        "To report on one purpose alone, choose it under “Purpose, part of my job or activity”. Only that purpose is reported, and an entry that also served others counts its share.",
        "Calls and visits print by kind, without the person's name, unless you tick “Show who each call or visit was with”. Notes are never printed.",
        "Fill in your name, title, organization and who it is prepared for; they are remembered on this device. Narrow to the Work area so personal time is left out.",
      ] },
      { heading: "Printing", items: ["Print opens the browser's print window with the buttons hidden. Choose “Save as PDF” there to keep a copy."] },
    ],
    tip: "For a monthly summary to share, choose Last month, Summary, then Print.",
  },
  search: {
    title: "Search",
    intro: "Find any entry you have ever made.",
    sections: [
      { heading: "How to search", items: [
        "Type any word from the title, person, place or notes.",
        "Narrow by kind (task, appointment, milestone, time log), by area, by purpose or activity, or by open or done.",
        "Select a result to open it.",
      ] },
    ],
    tip: "Searching a donor's name shows every visit, task and note that mentions them.",
  },
  capture: {
    title: "Speak it in",
    intro: "Say or type what you need to remember, and Claude sorts it into entries for you to confirm.",
    sections: [
      { heading: "Entries", items: [
        "Say several things at once, for example an appointment, a task and an expense.",
        "Press “Sort it out”. Claude proposes entries. Nothing is saved yet.",
        "Untick anything you do not want, use Edit to correct one, then press Add.",
      ] },
      { heading: "Visit notes", items: [
        "Choose Visit notes, pick the appointment, and describe what happened.",
        "Claude drafts a short summary and lists follow-up steps. Edit the summary freely.",
        "Saving adds the summary to the visit's notes and each ticked step as a task.",
      ] },
      { heading: "The microphone", items: [
        "The microphone button works in Google Chrome. Other browsers may not support it.",
        "Anywhere, you can use your device's own dictation instead: Windows key + H on Windows, Search + D on a Chromebook, or the microphone key on a phone keyboard.",
      ] },
      { heading: "Privacy", items: [
        "What you say or type here is sent to Anthropic to be sorted, only when you press the button.",
        "Claude is told to record only what you said. Check names, dates and amounts before adding.",
      ] },
    ],
    tip: "Say the day and time plainly: “lunch with the Rotary chair Tuesday at noon” sorts better than “lunch next week sometime”.",
  },
  year: {
    title: "Year plan",
    intro: "Your development year, month by month: what is pinned to a date.",
    sections: [
      { heading: "What shows here", items: [
        "Milestones, tasks marked Hard deadline, and appointments, each in its month.",
        "Federal holidays, filled in for every year. When one falls on a weekend, the weekday off is shown too, marked “day off”.",
        "An appointment that repeats shows once, at its next date.",
        "Switch between the fiscal year (July to June) and the calendar year. Your choice is remembered on this device.",
        "The arrows move a year at a time. The current month is outlined.",
      ] },
      { heading: "Adding", items: ["Press Milestone to add a dated event or deadline with no time of day, such as a grant report due date or a gala."] },
    ],
    tip: "Put the fixed dates of the year in first: board meetings, appeals, events and report deadlines. Everything else is planned around them.",
  },
  import: {
    title: "Outlook",
    intro: "Move appointments between the journal and Outlook using calendar files. Nothing connects to your work account.",
    sections: [
      { heading: "Send to Outlook", items: [
        "Choose the dates, the area, and what to send: appointments, milestones, and tasks with a due date.",
        "Untick any entry you want to leave out, then press “Download calendar file”.",
        "Open the file in Outlook. On the web or new Outlook: Calendar, “Add calendar”, “Upload from file”. In classic Outlook: File, “Open & Export”, “Import/Export”.",
        "The entries are then marked as sent. “Only what hasn't been sent yet” keeps them out of the next file, so Outlook doesn't get duplicates.",
      ] },
      { heading: "Bring in from Outlook", items: [
        "In Outlook, save or export the calendar (or a single event) as an .ics file.",
        "Choose that file here. Events from the last 30 days onward are ticked. Choose their area and press Import.",
        "Events with a time become appointments. All-day events become milestones.",
        "Importing the same file again adds nothing; events already brought in are greyed out.",
        "A repeating Outlook event brings in its first occurrence only. Times are read as the clock time on this device.",
      ] },
      { heading: "One entry at a time", items: ["Open any saved appointment or milestone and use “Send to Outlook” in its panel."] },
    ],
    tip: "Changing an entry in the journal after sending it does not change it in Outlook. Edit it in Outlook too, or untick “Only what hasn't been sent” and send it again.",
  },
  settings: {
    title: "Settings",
    intro: "Colors, areas, purposes, activities, expense setup and your data.",
    sections: [
      { heading: "Color theme", items: ["Five themes: Navy and teal, Slate and amber, Forest, Plum, and High contrast. The choice follows you to every device."] },
      { heading: "Areas", items: ["Areas are the big divisions of your life, such as Work and Personal. Rename them, choose their color, or add one.", "Untick “Ask for purpose and activity” for an area where you want a plain list, such as Personal. Its forms then leave out purpose, part of my job and activity. Labels already on an entry stay."] },
      { heading: "Purposes", items: [
        "A purpose is what an entry's time serves, such as a campaign or a special project. An entry can have several.",
        "Add one in the box under the list. Rename it by typing over its name. The trash button deletes it; its entries stay.",
      ] },
      { heading: "Parts of my job", items: [
        "A part of your job is one of your duties inside an area, such as Major gifts or Scholarships inside Work. An entry can have several.",
        "Each belongs to an area, chosen when you add it and changeable in its row. It is offered only on entries in that area.",
        "Tasks, Reports and the Timesheet can each be narrowed to one part of your job, the same way as a purpose.",
      ] },
      { heading: "Activities", items: [
        "An activity is what you were doing, such as donor contact or writing. An entry can have several.",
        "Add, rename and delete activities the same way as purposes.",
      ] },
      { heading: "Expenses", items: ["Set the mileage rate in dollars per mile, and name your expense categories."] },
      { heading: "Your data", items: [
        "“Download a backup” saves your whole journal as one file. Photos of paper receipts are not in the file; they stay in storage.",
        "“Restore from a backup” replaces everything with a backup file. It first downloads a safety copy of what you have now.",
      ] },
      { heading: "Connected apps", items: [
        "Lists the apps, such as Claude, that you have allowed to read your tasks, with the day you allowed each and when it last read.",
        "A connected app can read tasks. It cannot see your calendar, time, expenses or documents, and it can never delete a task.",
        "“Allow adding, editing and completing tasks” is off to begin with. Tick it and that app can add tasks, change a task's title, area, priority, due date or notes, and mark tasks done or open again. Untick it and it goes back to reading only, at once.",
        "Tasks an app adds are marked “added by Claude”. Find them in Tasks with the “Added by” filter.",
        "“Remove access” cuts an app off at once. To connect it again you would sign in and allow it again.",
      ] },
      { heading: "Account", items: ["Shows the email you are signed in with, and Sign out."] },
    ],
    tip: "Download a backup at the end of each month and keep it somewhere safe.",
  },
  more: {
    title: "More",
    intro: "The screens that do not fit in the phone's bottom bar.",
    sections: [{ heading: "What is here", items: ["Search, Year plan, Speak it in, Outlook, Health, Documents and Settings. On a wide screen these are all in the left sidebar."] }],
  },
  entry: {
    title: "The entry panel",
    intro: "Every task, appointment, milestone and time log is added and changed in the same panel.",
    sections: [
      { heading: "Four kinds", items: [
        "Task: something to do, with an optional due date and priority.",
        "Appointment: a meeting with a start and end time, a person and a place. Check “All day” for a conference, a trip or a day off; it then has a date and no times.",
        "Milestone: a dated event or deadline with no time of day.",
        "Time log: time already spent, recorded after the fact.",
      ] },
      { heading: "Details", items: [
        "Every entry belongs to one area and can have several purposes, parts of your job and activities, and notes.",
        "Parts of my job are your duties inside the entry's area. The dropdown appears when the area has any, and changes with the area.",
        "Purpose is what the time serves; activity is what you were doing. Each is a dropdown: open it, tick as many as apply, and press Done. Type in its find box to narrow the list or to create a new one.",
        "Repeats: a new entry can repeat daily, on weekdays, weekly, every 2 weeks, monthly, every 3 months or yearly, with an optional end date.",
        "Each repeat is an ordinary entry. Changing one changes only that one. “Stop repeating” removes the untouched future ones.",
      ] },
      { heading: "Steps and counting", items: [
        "Open a saved task to see its progress at the top. Everything there saves at once; you don't need “Save changes”.",
        "Add a step for each piece of the work and check them off. The first unfinished one is marked Next. “Edit steps” lets you reword, move up or delete them.",
        "For repeated work, such as 25 calls, enter the number to reach instead. Then press “One more done” each time, or add several at once. “Undo last” takes back the latest addition.",
        "A task has steps or a number to reach, not both.",
      ] },
      { heading: "Booking time for a task", items: [
        "The due date is when a task must be finished. “Book time” sets the day and hours you will work on it, and puts it in the schedule. You can book more than once for a long task.",
        "Booked time is planned time only. Finishing the task does not record it as time spent; use the timer, or “Add more time”.",
        "If a booking overlaps something else you will see a note, but you can still book it. If the time goes by and the task is not done, it says “Booked time passed” and stays on today's list until you book again, remove the booking or finish it.",
        "Finish a task early and its bookings on later days leave the schedule. Reopen it and they come back.",
      ] },
      { heading: "Is it moving?", items: [
        "The strip shows the last 14 days, today at the right. A solid square is a day you finished a step, raised the count or completed the task. An outlined square is a day you recorded time but finished nothing.",
        "Several outlined squares in a row usually mean the next step is too big. Split it.",
        "Adding a step lowers the share that is done, because there is more to do.",
      ] },
      { heading: "Time", items: [
        "Planned time is the appointment's scheduled start and end.",
        "Actual time is what you recorded, by timer or by adding it by hand. Totals are added up from these, never typed in.",
      ] },
      { heading: "Send to Outlook", items: [
        "Shown on a saved appointment or milestone.",
        "“Outlook on the web” opens a filled-in event for you to save. “Calendar file” downloads a file to open in Outlook. “Copy as text” copies the details.",
        "The entry then shows the date it was sent.",
      ] },
    ],
  },
  expense: {
    title: "The expense panel",
    intro: "One line per purchase or trip.",
    sections: [
      { heading: "Fields", items: [
        "Paid to, date, amount, category and area.",
        "Paid with: your own card (to be reimbursed) or the organization's card.",
        "For mileage: miles, and the rate from Settings. The amount is worked out for you.",
        "You can link the expense to the appointment it belongs to.",
      ] },
      { heading: "Photos", items: [
        "Add a photo or PDF of the paper receipt.",
        "On a new expense, “Fill in from the photo with Claude” reads the payee, date and total. It only fills fields you left empty. Check each value.",
      ] },
    ],
  },
  commands: {
    title: "The command bar",
    intro: "Press Ctrl + K (Command + K on a Mac) anywhere, type what you want in plain words, and choose from the list. On a phone, the same box is at the top of Help.",
    sections: [
      { heading: "Go somewhere", items: ["“reports”, “week”, “go to expenses”, “settings”, “year plan”."] },
      { heading: "Add something", items: [
        "“new task call the print shop Friday” adds the task, due Friday.",
        "“new appointment”, “new milestone”, “log time”, “new expense”, “log mileage” open the panel.",
        "Days understood at the end of a task: today, tomorrow, or a weekday name.",
      ] },
      { heading: "Do something", items: [
        "“start timer” followed by a word from a task's title; “stop timer”.",
        "“find” followed by a word searches your entries.",
        "“theme forest”, “backup”, “print report”.",
      ] },
      { heading: "Ask something", items: ["“how do I send to Outlook” or any word from the help brings up the topic."] },
      { heading: "When nothing matches", items: ["Choose “Send to Claude to sort out” and your words go to Speak it in."] },
    ],
    tip: "Use the arrow keys to move through the list and Enter to choose. Escape closes it.",
  },
};

/** Jobs that cross screens, each answered in a sentence or two. */
export const HOW_TO: { question: string; answer: string; topic: HelpKey }[] = [
  { question: "How do I pick what to do today?", answer: "Tap the star on a task, in Today or Tasks. It goes onto today's list and stays there until it is done or you take the star off.", topic: "today" },
  { question: "What does a word on the screen mean?", answer: "Open Help and choose Glossary, or type the word after “what is” in the box at the top. A small question mark beside a word shows its meaning in place.", topic: "glossary" },
  { question: "How do I hide the Quick Tips?", answer: "On Today, tap the Quick Tips heading. Tap it again to bring them back. This device remembers your choice.", topic: "today" },
  { question: "How do I put a task on a certain day?", answer: "Give it a due date if it must be done that day: it joins today's list when the day comes. To set aside hours for it, open the task and press “Book time”.", topic: "entry" },
  { question: "How do I break a task into steps?", answer: "Open the saved task. At the top, type in “Add a step…” and press Add. Check each one off as you finish it.", topic: "entry" },
  { question: "How do I track repeated work, such as 25 calls?", answer: "Open the saved task, enter the number to reach and press Count. Then press “One more done” after each one.", topic: "entry" },
  { question: "What does “No movement” mean on a task?", answer: "You have begun the task, but have not finished a step, raised its count or completed it for 7 days or more.", topic: "tasks" },
  { question: "How do I send an appointment to Outlook?", answer: "Open the saved appointment and scroll to “Send to Outlook”. Choose Outlook on the web, Calendar file, or Copy as text.", topic: "entry" },
  { question: "How do I send many entries to Outlook at once?", answer: "Open Outlook in the navigation, choose “Send to Outlook”, pick the dates, and download one calendar file to open in Outlook.", topic: "import" },
  { question: "How do I bring my Outlook calendar in?", answer: "Save the calendar from Outlook as an .ics file, then choose it under Outlook, “Bring in from Outlook”.", topic: "import" },
  { question: "How do I set the mileage rate?", answer: "Settings, Expenses, “Mileage rate”. New mileage lines use it; old lines keep the rate they were entered with.", topic: "settings" },
  { question: "How do I get reimbursed?", answer: "In Expenses, filter to “To submit”, press “Export as CSV”, and send the file with your request. Then mark the lines Submitted.", topic: "expenses" },
  { question: "How do I record time I already spent?", answer: "Open Time and contacts, say what the time went to, set the start and end, and press “Log the time”.", topic: "journal" },
  { question: "How do I log a phone call or a visit?", answer: "Time and contacts, “Log a call or visit”. Choose the kind, who it was with, the outcome, and write your notes. Add a follow-up task in the same form.", topic: "journal" },
  { question: "How do I see where my week went?", answer: "Time and contacts, Week tab: a timesheet by purpose and day, with each purpose's share.", topic: "journal" },
  { question: "How do I block time for several things at once?", answer: "Time and contacts, Plan ahead: choose the day, list the blocks with their times, and press “Block the time”.", topic: "journal" },
  { question: "How do I log my pain for the day?", answer: "Health, Check-in. Tap None, Small, Medium or Large for Liver, Kidneys and Back, then “Save the check-in”.", topic: "health" },
  { question: "How do I see whether my pain is improving?", answer: "Health, Trends. Each area shows a strip of days and the count of Medium or Large days in the last 14 against the 14 before.", topic: "health" },
  { question: "How do I show my health log to my doctor?", answer: "Health, Trends, choose 30 or 90 days, then “Print for my doctor”. Pick “Save as PDF” to keep or send it.", topic: "health" },
  { question: "How do I log a heart recovery test?", answer: "Health, Heart recovery. Enter the machine, how you stopped, and your heart rate at the end, after 1 minute and after 2 minutes, then “Save the test”.", topic: "health" },
  { question: "What is heart recovery and what is a good number?", answer: "It is how far your heart rate falls after you stop exercising. A bigger drop generally goes with better fitness. A drop of about 12 or fewer in the first minute is worth mentioning to your doctor. Open Health help for the full explanation.", topic: "health" },
  { question: "How do I read the health graphs?", answer: "Each graph shows one thing over time. Point at it, tap it, or use the arrow keys to read a day's value; “Show as a table” lists them all. The side scale does not start at zero, so read the numbers.", topic: "health" },
  { question: "Why is a heart test missing from the graph?", answer: "The graphs draw only tests done the same way as your latest one: same machine, same way of stopping. Every test is still in the list under the graphs.", topic: "health" },
  { question: "How do I record my weight?", answer: "Health, Weight and waist. Enter the date and either number, then “Save the measurement”.", topic: "health" },
  { question: "Where do I keep the case document?", answer: "Documents. Add the file with its title and year; add the new one each year.", topic: "reference" },
  { question: "How do I make something repeat?", answer: "When adding a new entry, choose how often under Repeats. A task needs a first due date.", topic: "entry" },
  { question: "How do I stop a repeating entry?", answer: "Open any one of them and press “Stop repeating”. Past and completed ones are kept.", topic: "entry" },
  { question: "How do I stop Claude reading my tasks?", answer: "Settings, Connected apps, “Remove access” beside Claude. It is cut off at once.", topic: "settings" },
  { question: "What can a connected app such as Claude see?", answer: "Your tasks only: title, area, priority, due date, purposes, parts of your job, activities and notes. It cannot see your calendar, time, expenses or documents.", topic: "settings" },
  { question: "How do I let Claude add or edit tasks, or mark them done?", answer: "Settings, Connected apps, tick “Allow adding, editing and completing tasks” beside Claude. It is off until you tick it, and it never allows deleting.", topic: "settings" },
  { question: "How do I see appointments months from now?", answer: "Week, then “Upcoming”: every appointment, milestone and dated task ahead, soonest first, by month. Or use “Go to a date” on Week, or open Year plan.", topic: "week" },
  { question: "Why does the form say my date has already passed?", answer: "The date you chose for an appointment or milestone is before today, which usually means the year is wrong. Press the button beside the message to move it to the next time that day comes round, or leave it if you meant it.", topic: "entry" },
  { question: "How do I make an all-day appointment?", answer: "Press +, choose Appointment, pick the date and check “All day”. It can repeat, and it goes to Outlook as an all-day event. It adds nothing to your planned hours.", topic: "entry" },
  { question: "Where are the federal holidays?", answer: "Among your appointments, as all-day items: in the Schedule on Today, on Week and its Upcoming list, and on the Year plan. They fill themselves in for every year. They are not entries, so they can't be opened, are never sent to Outlook and do not need deleting.", topic: "year" },
  { question: "How do I jump to a date far in the future?", answer: "Week, “Go to a date”. Pick the date and the week holding it opens.", topic: "week" },
  { question: "How do I back up my journal?", answer: "Settings, Your data, “Download a backup”.", topic: "settings" },
  { question: "How do I make a timesheet for my director?", answer: "Reports, choose the dates and the Work area, choose the Timesheet layout, then Print. It shows hours by purpose and counts of calls and visits, with no names.", topic: "reports" },
  { question: "How do I print or save a report?", answer: "Open Reports, choose the dates, press Print, and pick “Save as PDF” to keep a copy.", topic: "reports" },
  { question: "How do I add visit notes after seeing a donor?", answer: "Speak it in, Visit notes, pick the visit, describe what happened, and save the draft.", topic: "capture" },
  { question: "How do I stop being asked for a purpose or activity?", answer: "Settings, then Areas. Untick “Ask for purpose and activity” for that area.", topic: "settings" },
  { question: "How do I add or delete a purpose or activity?", answer: "Settings, then Purposes or Activities. Type a name in the box and press Add; the trash button deletes one. You can also create either while adding an entry.", topic: "settings" },
  { question: "How do I add the parts of my job?", answer: "Settings, Parts of my job. Type the name, choose the area it belongs to, and press Add. It then appears as a dropdown on entries in that area.", topic: "settings" },
  { question: "How do I see time by purpose?", answer: "Reports, choose the dates, and look at “By purpose” under Time. It shows the hours counted in full, the hours split evenly, and each purpose's share.", topic: "reports" },
  { question: "How do I change the colors?", answer: "Settings, Color theme. Or press Ctrl + K and type “theme” and a name.", topic: "settings" },
  { question: "How do I use the journal on my phone like an app?", answer: "Open it in the phone's browser, open the browser menu, and choose “Add to Home screen” or “Install”.", topic: "today" },
  { question: "Why doesn't the microphone button work?", answer: "It needs Google Chrome. In other browsers use your device's dictation: Windows key + H, Search + D on a Chromebook, or the phone keyboard's microphone.", topic: "capture" },
];

export interface HelpHit {
  topic: HelpKey;
  title: string;
  heading: string;
  text: string;
}

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9+]+/).filter((w) => w.length > 1);
const STOP = new Set(["how", "do", "the", "an", "to", "my", "is", "it", "of", "in", "on", "for", "can", "what", "where", "why", "does", "and", "or", "me"]);

/** Help lines matching every meaningful word typed, best first: how-to answers, then topic lines. */
export function searchHelp(query: string, limit = 12): HelpHit[] {
  const wanted = words(query).filter((w) => !STOP.has(w));
  if (wanted.length === 0 && findTerms(query).length === 0) return [];
  const has = (text: string) => {
    const t = text.toLowerCase();
    return wanted.length > 0 && wanted.every((w) => t.includes(w));
  };
  // A word asked about by name is answered from the glossary first, under the old names too.
  const hits: HelpHit[] = findTerms(query).map((t) => ({
    topic: "glossary",
    title: HELP.glossary.title,
    heading: t.was ? `${t.word} (was “${t.was}”)` : t.word,
    text: `${t.word}: ${t.means} ${t.asks}`,
  }));
  for (const h of HOW_TO) if (has(`${h.question} ${h.answer}`)) hits.push({ topic: h.topic, title: HELP[h.topic].title, heading: h.question, text: h.answer });
  for (const key of Object.keys(HELP) as HelpKey[]) {
    if (key === "glossary") continue; // answered above
    const topic = HELP[key];
    for (const section of topic.sections) {
      for (const item of section.items) if (has(`${topic.title} ${section.heading} ${item}`)) hits.push({ topic: key, title: topic.title, heading: section.heading, text: item });
    }
    if (topic.tip && has(topic.tip)) hits.push({ topic: key, title: topic.title, heading: "Tip", text: topic.tip });
  }
  return hits.slice(0, limit);
}
