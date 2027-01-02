export interface FeatureRelease {
  /** Stable identifier used for rendering and read-state references */
  id: string;
  /** ISO date (YYYY-MM-DD) for sorting and display */
  date: string;
  title: string;
  bullets: string[];
  /** Shown below features in smaller type */
  fixes?: string[];
}

/** Newest first. Edit this list when you ship user-visible changes. */
export const FEATURE_RELEASES: FeatureRelease[] = [
  {
    id: "2027-01-02-goal-sync",
    date: "2027-01-02",
    title: "Your garden, everywhere",
    bullets: [
      "Keep your goals, plants, connections and monthly focus in sync across your devices.",
      "Edit your goals offline and pick up where you left off when you reconnect.",
    ],
  },
  {
    id: "2027-01-01-connected-goals",
    date: "2027-01-01",
    title: "A garden for your goals",
    bullets: [
      "Switch between Month, Year and Dreams and browse past periods with the calendar.",
      "Choose from 18 plants and connect each accomplishment to multiple larger goals.",
      "Find your personality portrait in Settings.",
    ],
  },
  {
    id: "2027-01-01-upwards-redesign",
    date: "2027-01-01",
    title: "A fresh notebook, layered goals and new icons",
    bullets: [
      "Upwards has a new leaf icon, wordmark and favicon across web and mobile.",
      "You now puts your goals first: North star dreams flow into yearly chapter tiles and a monthly checklist with two active goals at a time and one monthly focus shown on Today.",
      "Link any goal to an activity to see the days you worked toward it, and celebrate completed goals with keepsake rosette modals, Today banners and grouped milestone breaks in Journal.",
      "Journal keeps favorite days as subtly tilted taped keepsake cards, adds passport stamps under dates, moves 1SE beside the section tabs, and improves dark-mode map contrast.",
      "The calendar uses clean inline month and year grids, centered day numbers, favorite tints and tiny tilted day emoji stickers.",
      "Project colors now offer eleven quick presets alongside custom Hue, Saturation and Lightness sliders with a live contrast preview.",
      "Settings opens with a compact Upwards card, soft search bar and rounded preference groups with tinted icon badges.",
      "The live timer glows softly along the bottom edge with a tilted LIVE stamp and an orbiting seconds marker.",
    ],
  },
  {
    id: "2026-11-14-all-types",
    date: "2026-11-14",
    title: "Every type, in one place",
    bullets: [
      "A new button on You opens a page with all 32 animals, their five letters and what each one is like.",
      "The page explains what each letter means, marks your own type, and shows your perfect opposite: the type with the other side of all five letters.",
      "All 32 animals now have their own picture, from the Elephant to the Koala.",
    ],
  },
  {
    id: "2026-11-14-type-header",
    date: "2026-11-14",
    title: "A cleaner start to your type",
    bullets: [
      "Your animal's name now comes first, with your five letters small beneath it, instead of five big boxes above it.",
      "The habitat is plain text now, so it no longer looks like one of your trait pills.",
    ],
  },
  {
    id: "2026-11-14-choices-on-cards",
    date: "2026-11-14",
    title: "Your daily answers, on your traits",
    bullets: [
      "A diamond on each trait now shows where your daily answers lean, right beside your test result, instead of in a separate section.",
      "The diamonds also appear on your radar, and each card says whether your answers agree with your test.",
      "Each trait's description now has five steps instead of three, so a score of 15 reads differently from 35, and 85 differently from 65.",
    ],
    fixes: [
      "The habit marks for Openness and Conscientiousness are gone. Counting activities and logged days said little about you.",
    ],
  },
  {
    id: "2026-11-14-animal-types",
    date: "2026-11-14",
    title: "Animals you know, in habitats that fit",
    bullets: [
      "Your type is now a well-known animal, like Lion, Owl or Dog, instead of a sea creature.",
      "The four colour groups are now habitats that match how they feel: Savanna, Night, Farm and Woodland.",
      "The background behind your type takes the two colours of your group.",
    ],
  },
  {
    id: "2026-11-13-choices-sooner",
    date: "2026-11-13",
    title: "Your choices show up sooner",
    bullets: [
      "Each trait in Your choices now appears from your first answer on it, instead of after 10. A few answers are a rough guide, and the page says so.",
    ],
  },
  {
    id: "2026-11-13-sea-types",
    date: "2026-11-13",
    title: "Your sea creature on You",
    bullets: [
      "Your result now has a five-letter code, a one-word sea creature like Dolphin or Lighthouse, and one of four colour groups: Reef, Deep, Shore and Lagoon.",
      "Everyone who has already taken the test gets a type straight away, with no need to retake it.",
      "A small note at the bottom of You says the types are just for fun.",
    ],
  },
  {
    id: "2026-11-13-you-without-an-account",
    date: "2026-11-13",
    title: "Try You without an account",
    bullets: [
      "On you.upwards.live you can take the test and answer the daily question without signing in. Your portrait stays on your phone.",
      "Guests count in the daily question's results too, and signing in later brings your portrait and answers into your account.",
    ],
  },
  {
    id: "2026-11-13-daily-question",
    date: "2026-11-13",
    title: "A question a day on You",
    bullets: [
      "The You tab asks one question a day. Pick the answer closest to you, and change your mind until midnight.",
      "After you answer, see how everyone else answered, as percentages. The results appear once 5 people have answered, and a switch lets you leave your answers out of the count.",
      "A streak keeps count of the days in a row you answer, and Your choices shows which way your answers lean next to your test, without changing it.",
    ],
  },
  {
    id: "2026-11-12-big-five-on-you",
    date: "2026-11-12",
    title: "Your Big Five portrait",
    bullets: [
      "The You tab has a 50-question personality test. Answer one statement at a time, and your place is saved after every answer so you can stop and carry on later.",
      "Your result shows five lines, one for each Big Five trait, scored on your phone. Take the test again whenever you like; your last result stays for comparison.",
      "Ask your own AI to read your recent journal days and see how that portrait compares with your answers. It only happens when you tap, after you see which days are sent.",
    ],
  },
  {
    id: "2026-11-12-tighter-screen-edges",
    date: "2026-11-12",
    title: "Tighter screen edges",
    bullets: [
      "Settings has a switch that pulls the date and the tab bar closer to the top and bottom, for a phone where the installed app already leaves a gap there.",
    ],
  },
  {
    id: "2026-11-11-settings-tab",
    date: "2026-11-11",
    title: "Settings in one place",
    bullets: [
      "Settings is its own tab, and every setting is on one page, in one list. No more sections to switch between.",
      "Sync now, Check for app update, Sync issues and Error logs are all in Settings.",
      "The You tab is only about you. It's empty for now, until it can describe you from your journal and habits.",
      "The compass is gone: the north star, your few words, goals and the knowledge map. Anything you wrote there was deleted.",
    ],
  },
  {
    id: "2026-10-29-three-places",
    date: "2026-10-29",
    title: "Today, Journal, You",
    bullets: [
      "The app is three places. Today is where you log the day. The Journal is where you read it back. You is where that record becomes a picture of you.",
      "The Home tab and its weekly summary are gone. That page restated numbers you can already see on Today.",
      "An old Home link opens You.",
      "On a computer, Upwards says it is made for a phone and stays in a phone-sized window.",
    ],
  },
  {
    id: "2026-10-12-one-record",
    date: "2026-10-12",
    title: "Journal and memories, together",
    bullets: [
      'Your memories now live in the Journal, in the same feed as your days. A memory sits after the days of the year you mention in its "when", like "summer 2019". Ones with no year come last.',
      "Search, the year filter and the photo filter cover memories too. Add a memory with the + button at the top of the Journal.",
      "Deleted memories go to a trash you can open from the Journal, and can be restored from there.",
      "The separate Memories page is gone. Old links open the Journal.",
    ],
  },
  {
    id: "2026-10-12-ai-order",
    date: "2026-10-12",
    title: "Order Today with your AI",
    bullets: [
      "On Today, tap Order with AI and your own AI puts the activities you haven't finished in a suggested order. Each one gets a short reason that quotes your last 7 days.",
      "Pinned activities always stay on top, and finished ones still move to the bottom. Tap Back to my order to undo it.",
      "Every row now has a pin button, so you can pin or unpin without opening the activity.",
      "Without an AI key, Today works exactly as before. The AI only runs when you tap the button, and only your activity names and counts are sent.",
    ],
  },
  {
    id: "2026-10-12-activity-types",
    date: "2026-10-12",
    title: "Simpler activities, pinning, and a calmer Today",
    bullets: [
      "Creating an activity now starts with one question: Habit, Avoid, or Time only. The schedule, count, and timer options appear only when they make sense.",
      "You can pin an activity to the top of Today. Pinned activities show a small pin.",
      "Today lists pinned activities first, then the ones you haven't finished, then the done ones.",
      "The Task order page is gone. Pin what matters instead.",
    ],
  },
  {
    id: "2026-10-12-adaptive-shell",
    date: "2026-10-12",
    title: "A real desktop layout and new navigation",
    bullets: [
      "On a computer, Upwards now fills the window with a sidebar instead of showing a phone-sized frame. On a phone, the bottom bar has four tabs: Home, Today, Journal and You.",
      "Press Ctrl+K (or ⌘K on a Mac) to jump to any page or switch appearance. Ctrl/⌘ plus 1 to 4 opens the tabs.",
      "On a phone, the menu on Today now holds What's new, Feedback, Memories and Settings. Home and Journal moved to the tab bar. The You tab opens Settings for now.",
    ],
  },
  {
    id: "2026-10-11-warm-paper",
    date: "2026-10-11",
    title: "A warmer look",
    bullets: [
      "Upwards now uses warm paper tones and a deep green accent instead of plain black and white, in both light and dark mode.",
      "Text is darker or lighter where it was hard to read, including secondary text, error messages and form borders.",
      "Nothing moves or changes how it works. Set System, Light or Dark under Settings, Appearance.",
    ],
  },
  {
    id: "2026-10-10-one-entry-per-day",
    date: "2026-10-10",
    title: "One journal entry per day, everywhere",
    bullets: [
      "Older journal entries and days now use the same identity on every device, so a day can no longer show up twice.",
      "After this update each device sends anything it hasn't synced yet, then reloads your account once. Nothing you wrote is lost: a day with changes still waiting to sync keeps them on this device until they're sent.",
      "Devices still on an older version will ask you to update before they sync again.",
    ],
  },
  {
    id: "2026-10-09-local-storage-baseline",
    date: "2026-10-09",
    title: "Simpler storage on this device",
    bullets: [
      "Upwards now keeps its data on this device in one simpler format. Devices already up to date carry on as before.",
      "A device last opened on a much older version, or holding data made without an account, keeps that data aside, loads your account, and adds it back without counting anything twice. You'll find it under Sync issues, where you can also download it.",
    ],
  },
  {
    id: "2026-10-08-sign-in-required",
    date: "2026-10-08",
    title: "Sign in to use Upwards",
    bullets: [
      "Upwards now opens to a sign-in screen, so your days, journal and habits are always saved to your account and follow you to every device.",
      "Once you're signed in, everything still works offline and syncs when you're back online. The first sign-in on a new device needs a connection.",
      "If a device still holds data from before you had an account, you can save a backup of it before choosing whether to upload it or replace it with your account's data.",
    ],
  },
  {
    id: "2026-10-08-routines-and-timers",
    date: "2026-10-08",
    title: "Routines, and timers only where they belong",
    bullets: [
      "Recurring memos are now routines: ordinary activities you tick off each day, in a Routines group you can rename. Your existing ones were converted for you.",
      "Each activity has a Track time switch. Turn it off for things you only check off, like medication, and the timer goes away.",
      "Activities you archive or delete stay on the days you used them and disappear from the day after.",
      "Sessions no longer belong to a single day, so one that runs past midnight shows on both days.",
    ],
    fixes: [
      "Forgotten timers left running for more than a day were closed after an hour, so they no longer add hours to every day.",
      "Restoring a backup from before this change now converts it the same way.",
    ],
  },
  {
    id: "2026-10-07-your-birthday",
    date: "2026-10-07",
    title: "Your birthday in the journal",
    bullets: [
      "Add your birthday in Settings and it shows up in your journal every year, like a holiday, with your age.",
      "Only you can see it. It isn't shared with anyone or sent to AI.",
      "If your birthday is on 29 February, it shows on 28 February in years without a leap day.",
    ],
  },
  {
    id: "2026-10-06-holiday-calendars",
    date: "2026-10-06",
    title: "Holidays for where you are",
    bullets: [
      "Choose which holidays appear in your journal in Settings: the United States, Brazil, or a set of celebrations from around the world.",
      "The world set covers Lunar New Year, Holi, Ramadan, Eid, Diwali, Hanukkah, Easter and Day of the Dead.",
      "Holidays follow the calendars you pick, not your language, so you can read in Portuguese and follow the US calendar, or the other way round.",
      "Month banners can now match the seasons where you live, so December shows summer in the Southern Hemisphere.",
    ],
  },
  {
    id: "2026-10-06-clip-format",
    date: "2026-10-06",
    title: "Daily clips in one format",
    bullets: [
      "New daily clips are saved as standard MP4 videos, so they play the same on every phone and browser.",
      "Long videos are trimmed to the first 10 seconds.",
      "If your browser can't make clips, Upwards tells you why instead of failing quietly. Your photos and existing clips aren't affected.",
    ],
  },
  {
    id: "2026-10-06-privacy-opt-ins",
    date: "2026-10-06",
    title: "You choose what's on",
    bullets: [
      "Settings has a new Privacy and extras section with two switches: add my location automatically, and the daily clip.",
      "Automatic location is off until you turn it on, and Upwards never asks your device where you are while it's off.",
      "Turn off the daily clip and the video option, the video filter, and video previews disappear. Clips you already recorded are kept.",
      "Both choices follow your account, so they carry over to your other devices.",
    ],
    fixes: ["Other people can no longer read your profile settings."],
  },
  {
    id: "2026-10-05-edit-any-day",
    date: "2026-10-05",
    title: "Edit any day",
    bullets: [
      "Every day is editable now, including journal entries, habit counts, and sessions from more than a week ago.",
      "Changing a day older than 7 days asks you to confirm first, and tells you what will change.",
      "When you rewrite an older journal day, the earlier version is kept so nothing is lost.",
      "Your journal streak counts every completed day, so filling in a missed day brings the streak back.",
    ],
    fixes: [
      "Photos you remove from an older journal day are kept if an earlier version still uses them.",
    ],
  },
  {
    id: "2026-10-02-midnight-days",
    date: "2026-10-02",
    title: "Days end at midnight",
    bullets: [
      "The day-reset setting is gone. A day now runs from midnight to midnight, so anything you do between 12:00 AM and 4:00 AM belongs to the new day. To log a late-night item on the day before, open yesterday and add it there.",
      'A session that crosses midnight appears on both days with a "from the day before" or "continues the next day" note, and each day counts only its own share of the time.',
      "The running timer always shows the session's full elapsed time.",
    ],
  },
  {
    id: "2026-10-02-simpler-settings",
    date: "2026-10-02",
    title: "A quieter app",
    bullets: [
      "Color palettes are gone. Appearance is now System, Light, or Dark.",
      "The quote at the bottom of Today and the colored washes on hearted journal entries are gone.",
      "Error logs and the GitHub link moved from the More menu to Settings › About.",
      "A session is either a span with a start and end, or a single completion time. You can no longer turn one into the other, and manual entries need both a start and an end.",
    ],
  },
  {
    id: "2026-10-02-backup",
    date: "2026-10-02",
    title: "Backup and restore",
    bullets: [
      "Download a backup of everything you've recorded from Settings — just your data, your data with photos, or your daily clips one year at a time.",
      "Restoring a backup adds what's missing and never counts the same thing twice, even if you restore it again.",
      "When a journal entry in the backup differs from the one you have, both versions wait on the Sync issues page so you can choose.",
      "Your AI key is never included in a backup.",
    ],
    fixes: [
      "Choices you make on the Sync issues page now reach your other devices.",
    ],
  },
  {
    id: "2026-10-02-update-required",
    date: "2026-10-02",
    title: "Safer app updates",
    bullets: [
      "When a newer version of Upwards is needed to keep syncing, the app asks you to update instead of failing quietly.",
      "Changes you made before updating stay on your device and upload as soon as the new version opens.",
    ],
    fixes: [
      "Your other devices now show up in the device list on the Sync issues page.",
    ],
  },
  {
    id: "2026-09-11-memories",
    date: "2026-09-11",
    title: "Memories",
    bullets: [
      "Save past moments outside the daily journal — open Memories from More to capture what you remember and when it happened, in your own words.",
      'Add a free-text time label like "last summer" or "when I was a kid" instead of picking an exact date.',
      "Attach photos and search your memories by text or time label.",
      "Trash a memory to hide it, then restore or delete it permanently from the trash section.",
      "Settings moved into the More menu list so Journal and Memories get the spotlight in the footer grid.",
    ],
    fixes: [
      "The sync status pill now sits in the top-right corner.",
      "Memory cards use compact edit and trash icons aligned with the time label.",
    ],
  },
  {
    id: "2026-09-04-installed-app-polish",
    date: "2026-09-04",
    title: "Installed app polish",
    bullets: [
      "The installed Android app now runs fullscreen and keeps the system status and navigation bars visible.",
      "System bars match your light or dark theme instead of staying stuck on the wrong color.",
    ],
    fixes: [
      "Untimed completions keep their clock time on the timeline after reload.",
      "Session details saves correctly when you add or remove times on an untimed completion.",
      "Sync no longer drops journal entries or habit counts when using multiple devices.",
      "Checking off a habit records the completion time as the end time, so session details open with sensible defaults.",
      "Never habits now appear on the timeline when you log a slip.",
    ],
  },
  {
    id: "2026-08-25-untimed-completion-time",
    date: "2026-08-25",
    title: "Completion time on the timeline",
    bullets: [
      "Untimed completions show the time of day in a clock pill, with AM or PM so it isn't mistaken for a duration.",
      "Opening a session fills start and end with the completion time so you can edit them.",
    ],
    fixes: [
      "Checking off a habit no longer adds a duplicate timeline row every time you reload.",
    ],
  },
  {
    id: "2026-08-24-untimed-completions",
    date: "2026-08-24",
    title: "Completions on the timeline",
    bullets: [
      "Checking off a habit adds it to the timeline even if you didn't time it.",
      "Leave start and end times blank when a duration doesn't matter — you can still add a note.",
      "Timeline notes wrap so you can read everything you wrote.",
    ],
    fixes: ["Session notes on the timeline were cut off."],
  },
  {
    id: "2026-08-23-session-notes",
    date: "2026-08-23",
    title: "Notes on time entries",
    bullets: [
      "Start and end times sit side by side when you add or edit a session.",
      "Add a short note (up to 200 characters). It shows as small text under that session on the timeline.",
    ],
  },
  {
    id: "2026-08-21-simpler-habits",
    date: "2026-08-21",
    title: "Simpler habit edits and archive",
    bullets: [
      'Change a habit\'s schedule or rules and it applies right away — no "from today" setting.',
      "Archive a habit from its edit screen. Archived habits sit at the bottom of the group, and you can unarchive or delete them from there.",
    ],
  },
  {
    id: "2026-08-16-simpler-home",
    date: "2026-08-16",
    title: "A simpler home",
    bullets: [
      "Stats, friends, and the notification bell are gone — the app is just your day, journal, and settings.",
      "Tap a habit name to edit it. Completing a habit still shows its streak on the checkmark.",
    ],
  },
  {
    id: "2026-08-02-journal-search-places-icon",
    date: "2026-08-02",
    title: "Find days by map, filters, and dates",
    bullets: [
      "Open the globe beside Journal search to see where you've written — tap a pin to jump to that day, or a numbered cluster to show only those days.",
      "Filter the archive with chips for hearted days, photos, video, and places.",
      "Use the Dates chip for a year, This month, Last 30/90 days, or a custom range on the calendar.",
      "Attach up to 8 photos on a day (up from 5).",
      "Places are an unordered set for the day — add by search or auto-detect, then open the fullscreen map to pan and zoom.",
      "The app icon is the green swoosh on a transparent background — no more black square.",
    ],
    fixes: [
      "Duplicate places on the same day no longer stack.",
      "Items under Waiting to sync clear after a successful sync.",
    ],
  },
  {
    id: "2026-07-17-theme-aware-chrome-journal-polish",
    date: "2026-07-17",
    title: "Theme-aware chrome & journal polish",
    bullets: [
      "On an installed phone app, the top and bottom bars match your theme.",
      "Journal entries show media on top, day number beside your writing, and photos in a grid.",
      "Month banners with seasonal images (and holiday banners) mark the journal feed as you scroll.",
    ],
  },
  {
    id: "2026-07-17-journal-archive",
    date: "2026-07-17",
    title: "Journal archive",
    bullets: [
      "Open Journal from the menu to scroll through every day you've written — emoji, text, photos, and video in one timeline.",
      "Search by words, emoji, places, or dates, and jump straight into any day by tapping it.",
    ],
  },
  {
    id: "2026-06-28-recurring-memos",
    date: "2026-06-28",
    title: "Recurring memos",
    bullets: [
      "Set memos to repeat on a schedule and they'll show up on your list automatically when they're due.",
    ],
  },
  {
    id: "2026-06-27-stats-refined",
    date: "2026-06-27",
    title: "Stats, refined",
    bullets: [
      "Time-of-day charts now stack by activity (in a group) or by group (on the overview), so you can see what filled each hour instead of one solid bar.",
      "Groups and activities sit right under the 90-day heatmap with sparklines, tracked time, and completion at a glance.",
      "Break days show on sparklines with a small amber mark at the bottom of each day.",
      "Tap a group or activity row to drill in — a chevron shows the way.",
    ],
    fixes: [
      "Group sparklines now count never habits toward completion.",
      "Break days on the overall heatmap show your real completion rate, not 100% by default.",
      "Activity heatmap break days use the same amber styling as off days.",
    ],
  },
  {
    id: "2026-06-23-habit-stats-rebuilt",
    date: "2026-06-23",
    title: "Habit stats, rebuilt",
    bullets: [
      "The Stats page is your performance hub — weekly completion, streaks, a 90-day heatmap, and where your time goes by group.",
      "Open any group to compare habits with sparklines and trends, then dive into one habit for session history, records, and patterns.",
      "Tap a group in Projects to peek at its stats without leaving your day.",
      "Each habit has a compound score that rises with wins and falls with misses — one number that tracks real momentum.",
      "Time-of-day charts reveal when you usually work on habits, from the overview down to a single habit.",
      "Monthly completion trends chart your last year — overall and broken out by group on one view.",
      "The 90-day heatmap is clearer: solid wins, outlined misses, dashed breaks, muted off days.",
    ],
    fixes: ["Never habits no longer show break days on the heatmap."],
  },
  {
    id: "2026-06-10-activity-stats-smarter-day-boundary",
    date: "2026-06-10",
    title: "Activity stats and a smarter day boundary",
    bullets: [
      "Tap any habit to see its stats: streaks, a 90-day heatmap, and a by-day-of-week chart.",
      "Stats adapt to the habit type — timers show session lengths, check-off habits show success rate, 'never' habits show clean days.",
      "Settings for a habit or group moved to a cog icon — tapping the pill itself now opens stats.",
    ],
    fixes: [
      "Habits created after midnight (but before your day reset time) now appear correctly in For Today.",
      "Streak counts no longer reset to 0 when you complete a habit after midnight but before your day reset.",
      "The date picker on manual time entries no longer allows selecting tomorrow when the clock has passed midnight but not yet reached your reset time.",
      "The main calendar (day navigation) and all other date pickers now highlight the correct logical today based on your reset time.",
      "Swiping to the next day is blocked at the correct logical today, not the wall-clock date.",
      "The 'Today' button in the footer correctly identifies the current logical day.",
      "Due-date labels on one-off tasks ('Today', 'Yesterday') now match your reset time.",
      "Marking a habit complete from the Projects drawer now stamps it on the correct logical day.",
    ],
  },
  {
    id: "2026-06-05-archive-memos-error-logs",
    date: "2026-06-05",
    title: "Archive memos and error logs",
    bullets: [
      "Archive memos you want to hide without deleting them — click the archive icon next to the Memos title to view and restore archived memos.",
      "Restore or permanently delete archived memos from a compact dialog.",
      "Error logs page shows all errors and important events from the last 24 hours, automatically cleaned up daily.",
      "Access Error Logs from the More menu to share logs with support when troubleshooting.",
      "Day reset time now uses 1-hour increments from midnight to 8 AM for simpler configuration.",
      "Memo text now properly displays line breaks, matching what you see in the edit dialog.",
    ],
    fixes: [
      "Archived memos now persist correctly after sync.",
      "Day reset dropdown styling now matches the appearance section for consistency.",
    ],
  },
  {
    id: "2026-06-04-overnight-sessions-smarter-timeline",
    date: "2026-06-04",
    title: "Overnight sessions & smarter timeline",
    bullets: [
      "Track sessions that run past midnight — they show up on both days automatically.",
      "Add or edit a session with an end time before the start time; a warning tells you it spans two days and saves correctly.",
      "Edit sessions and check off habits up to 7 days back (up from today-only).",
      "The timeline header now shows your day's reset time so you always know which hours count.",
      "The footer date button shows the day of the week.",
      "Manual time entries now default to a 5-minute window.",
    ],
    fixes: [
      "Habit timers now show only the time tracked today, not the full session.",
    ],
  },
  {
    id: "2026-06-02-friends-notifications",
    date: "2026-06-02",
    title: "Friends and notifications",
    bullets: [
      "Add friends by username; the bell inbox handles friend requests.",
    ],
    fixes: [
      "Projects drawer timers show all-time tracked time per habit again.",
      "Mark habits as done from the Projects drawer; they stay on For Today through the day you finish them.",
    ],
  },
  {
    id: "2026-05-15-new-nav-pinned-memos-group-editing",
    date: "2026-05-15",
    title: "New nav, pinned memos, and simpler group editing",
    bullets: [
      "Notifications button is now a fixed bell in the top-right corner (only on the home screen).",
      "Pinned memos show a pin icon inside the checkbox, matching the visual logic of the For Today section.",
      "Clicking a group or activity name in the Projects drawer opens the edit dialog directly — no separate page needed.",
      "Stats moved to a cleaner /stats page; legacy /activities routes removed.",
    ],
    fixes: [
      "Previous/next day navigation dialog is now centered.",
      "What's New page always opens at the top (newest update first).",
    ],
  },
  {
    id: "2026-05-14-simpler-groups-clearer-sessions-time-edits",
    date: "2026-05-14",
    title: "Simpler groups, clearer sessions, and quicker time edits",
    bullets: [
      "Activity groups and tasks no longer use emoji—names and colors carry the group identity.",
      "The clock-style time picker has -5 min and +5 min shortcuts under the hour, minute, second, and AM/PM controls.",
      "Archived groups and activities are now easier to manage in the Archive view.",
      "Recompute streak counters in case of bugs by pressing the refresh icon in the Today view, to the right of the For Today heading.",
    ],
    fixes: [
      "Session details is streamlined: pick the activity and adjust start and end time only (group and date are no longer shown; the session still belongs to its original day when you save).",
      "Calendars in date dialogs have larger month navigation arrows when the grid is large, a cleaner look when today is also the selected day, and disabled days no longer pick up a gray “filled button” background.",
      "Group pills include clearer accessibility names; delete confirmations and the archived groups/activities drawer were tightened up for reliability.",
      "Activity pills on read-only days (for example when browsing another day’s tasks) line up visually with the interactive version without duplicate layouts.",
      "General polish to buttons and hovers so disabled and interactive states read more consistently across the app.",
    ],
  },
  {
    id: "2026-04-28-smarter-location-tracking-memo-categories",
    date: "2026-04-28",
    title: "Smarter Location Tracking and Memo Categories",
    bullets: [
      "Journal entries now support multiple locations in a single day, kept in visit order.",
      "Locations can be reviewed and edited in a dedicated Locations visited dialog.",
      "Add, replace, and delete stops with built-in location search and map preview.",
      "Location chip on the journal stays clickable even before any location is set, so adding locations is faster.",
      "Added category support to memos, so you can now assign a category to a memo and filter memos by category.",
      "Pinned memos are now easier to spot with a pin icon on each memo card.",
    ],
    fixes: [
      "Removed location transition timers to simplify journaling and keep focus on ordered places visited.",
      "Cleaned up location dialog spacing and action placement for a more consistent layout.",
      "Time edit dialog now has a more consistent layout and spacing, and automatically transitions to the next field when the current field is filled.",
      "Activity tracking from 2+ days ago isn't editable anymore.",
    ],
  },
  {
    id: "2026-04-24-whats-new-feedback",
    date: "2026-04-24",
    title: "What's New and Feedback!",
    bullets: [
      "Open What's new from the More menu to see a running history of improvements.",
      "Send feedback and feature requests from More → Feedback / requests.",
    ],
    fixes: [
      "Dialogs are no longer covered by the on-screen keyboard on mobile.",
      "Edit button on groups and activities allows for archiving.",
      "Deleted memos now actually get deleted.",
      "App doesn't force account log off due to bad internet connection.",
      "Previous days' readonly journal activities are now properly rendered.",
      "Saves temporarily changes made to journal and quick task dialogs if accidentally click outside.",
    ],
  },
];
