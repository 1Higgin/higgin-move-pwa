# Development Log — Higgin Move PWA

## 2026-12-23 — Project preparation

### Agreed
- Independent PWA, separate from Android Personal Fitness Tracker.
- Primary platform: iPhone Safari and Home Screen.
- Also support Android and desktop browsers.
- Offline-first, local-first operation.
- No accounts, cloud service, external API or remote database.
- IndexedDB is the planned local browser database.
- Built-in catalogue: 72 exercises in 12 categories.
- Fresh installation has one empty routine named "My Overall Routine".
- Three main navigation destinations: Home, Progress and More.
- JSON export/import and separate reset operations are required.
- Interface must avoid duplicate and unnecessary elements.
- Hosting has not been selected.

### Workspace
`/home/higgin/Higgin_Move_PWA`

Initial directories:
- css/
- data/
- icons/
- js/
- tests/

### Current status
- Workspace created.
- Specification agreed.
- Documentation baseline being prepared.
- No application code written.
- No Android project files modified.

### Next work
1. Complete documentation and Git preparation.
2. Inspect existing PWA projects for reusable design principles.
3. Inspect Android source without modifying it.
4. Extract and verify the 72-exercise catalogue.
5. Establish the first application development baseline.

### Working rules
- Work on Oscar by default.
- Preserve Android v0.5.
- Back up before modifying existing files.
- Inspect before editing and verify after editing.
- Preserve untracked files and existing backups.
- Stage explicit Git paths only.
- Keep the project self-contained and maintainable.
