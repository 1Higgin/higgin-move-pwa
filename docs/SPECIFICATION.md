# Higgin Move PWA — Specification

**Status:** Agreed baseline
**Project:** Independent PWA
**Primary platform:** iPhone Safari / Home Screen
**Other platforms:** Android and desktop browsers
**Technology:** HTML, CSS and JavaScript

## 1. Purpose and separation

Build an independent fitness and personal activity PWA, using selected
functionality and the exercise catalogue from the Android Personal
Fitness Tracker as a reference.

This is not an Android conversion. It has independent source code,
data structures, versions, releases, documentation and maintenance.

The Android v0.5 project must remain untouched.

## 2. Fresh installation

A fresh installation contains:
- The built-in catalogue of 72 exercises across 12 categories.
- One empty routine named "My Overall Routine".
- No sample workouts or routines.
- No workout history, personal records, notes or measurements.
- No user-entered settings or personal data.
- No active workout.

The catalogue is built-in application data and must survive personal
data resets. The primary Home action is "Add Exercise".

## 3. Navigation and screens

Three main destinations:

### Home
- Overall routine.
- Add Exercise.
- Exercise library.
- Routine and exercise-target editing.
- Start and finish workout.
- Active workout timer.

### Progress
- Workout history.
- Total workout time.
- Daily and weekly activity.
- Weekly session and time targets.
- Average workout duration.
- Recent workouts.

### More
- Optional nutrition tracking.
- Optional hydration tracking.
- Optional sleep tracking.
- Optional body measurements.
- Data export and import.
- Reset controls.
- Application information.

The exercise library and routine editor are accessed from Home.
Avoid unnecessary navigation destinations.

## 4. Exercise catalogue and routines

- Browse all 72 built-in exercises.
- Search and filter by category.
- Add and remove exercises from the routine.
- Edit exercise targets.
- Rename the overall routine.
- Removing an exercise from a routine must not delete it
  from the built-in catalogue.

## 5. Workouts

A workout supports:
- Starting and finishing a session.
- Accurate elapsed-time display.
- Optional exercise completion ticks.
- Session notes.
- Saving even when not all exercises are ticked.
- Reviewing previous sessions.

Each saved workout must preserve a snapshot of the routine and
exercise targets as they existed when that workout began.
Later routine edits must not rewrite historical workouts.

Use timestamps for elapsed-time calculations. Do not rely on a
continuously running JavaScript interval because mobile browsers
can suspend background activity.

## 6. Progress and optional tracking

Calculate progress from saved workout records where practical,
rather than storing duplicate totals unnecessarily.

Required progress:
- Total workout time.
- Number of sessions.
- Daily and weekly activity.
- Average session duration.
- Recent workout history.
- Weekly session and time targets.

Optional personal tracking:
- Nutrition.
- Hydration.
- Sleep.
- Body measurements.

Optional tracking must not interfere with core workout functions.

## 7. Local data and database

Use IndexedDB, the browser's built-in local database.

This is a local database, not an external server or cloud database.
Personal data remains on the device unless the user exports it.

Requirements:
- Export personal data to JSON.
- Import previously exported JSON.
- Validate imports before changing existing data.
- Warn before replacing existing information.
- Provide a backup reminder.
- Recover an interrupted workout where stored information permits.

Browser storage is not guaranteed permanent. Clearing browser data,
uninstalling or storage eviction can cause data loss. Exported backups
are therefore important.

## 8. Reset controls

Provide separate operations:

1. **Reset workout progress:** clear workout history and performance,
   retaining the routine, settings, personal tracking and active workout.
2. **Clear all saved data:** restore the clean-install state, removing
   routines, history, personal tracking, settings and active workout.
   Retain the built-in exercise catalogue.
3. **Reset exercise targets:** restore the selected exercise's defaults.
4. **Remove from routine:** remove an exercise from the routine only.

Every destructive operation requires confirmation.

## 9. PWA and offline operation

Include:
- Web app manifest.
- Application icons.
- Service worker.
- Caching of essential application files.
- Offline launch after successful initial caching.
- Cache versioning and controlled cleanup.
- No broad fallback that disguises missing assets.

The PWA must work in iPhone Safari and when added to the iPhone
Home Screen. It must also work in ordinary browser mode.

PWA installation and service-worker operation require HTTPS outside
local development. Hosting remains undecided.

## 10. Interface standards

Mandatory design rules:
- No duplicate titles, labels, values or instructions.
- One clear primary action per screen.
- No decorative clutter.
- Every visible element must serve a purpose.
- Clear visual hierarchy.
- Consistent controls and navigation.
- No unnecessary repetition of information.

The application must be understandable without requiring a tutorial.

## 11. Proposed project structure

    Higgin_Move_PWA/
    ├── index.html
    ├── manifest.json
    ├── service-worker.js
    ├── README.md
    ├── CHANGELOG.md
    ├── .gitignore
    ├── css/
    │   └── styles.css
    ├── js/
    │   ├── app.js
    │   ├── database.js
    │   ├── exercises.js
    │   ├── routines.js
    │   ├── workouts.js
    │   ├── progress.js
    │   ├── backup.js
    │   └── reset.js
    ├── data/
    │   └── exercises.json
    ├── icons/
    ├── tests/
    └── docs/
        ├── SPECIFICATION.md
        └── DEVELOPMENT_LOG.md

The final structure may be adjusted when implementation requires it.
Keep modules focused and avoid unnecessary dependencies.

## 12. Development sequence

1. Protect and inspect existing Android source; inspect previous PWA
   projects for reusable design principles.
2. Extract and verify the 72-exercise catalogue.
3. Build data structure and core application logic.
4. Build navigation and interface.
5. Implement workouts, timing and progress.
6. Implement optional tracking and reset functions.
7. Implement backup, import and recovery.
8. Implement installation and offline operation.
9. Test, correct and document.
10. Decide hosting and prepare release.

Before modifying existing project material:
- Make a dated backup.
- Preserve untracked files and existing backups.
- Inspect before editing.
- Make controlled changes.
- Verify changes immediately.

Never stage everything indiscriminately with `git add .` or `git add -A`.

## 13. Acceptance tests

Before release, verify:
- Fresh installation starts with the specified empty state.
- All 72 exercises and 12 categories are present.
- Routine editing works.
- Timer remains accurate after background suspension.
- Incomplete exercise ticks do not prevent saving.
- Historical snapshots survive later routine edits.
- Progress calculations are correct.
- Optional tracking works independently.
- Each reset clears only its specified data.
- JSON export and import work.
- Invalid imports cannot corrupt existing data.
- Offline launch works after caching.
- iPhone Safari and Home Screen operation work.
- Android and desktop browsers work.
- No duplicated or unnecessary interface elements remain.

## 14. Scope and estimate

Estimated development effort: 3½–6 working days.
This is an estimate, not a deadline.

No native iOS application, account system, cloud synchronisation,
external API, external database or recurring service dependency
is planned.

## 15. Decisions still open

- HTTPS hosting provider.
- Final application icon and visual identity.
- Licence for public release.
- Final release/versioning policy.

These decisions must not be silently assumed.
