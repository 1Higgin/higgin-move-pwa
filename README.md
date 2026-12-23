# Higgin Move PWA

An independent, offline-first fitness and personal activity Progressive Web App.

## Platforms
- Primary: iPhone Safari and iPhone Home Screen.
- Also supports Android and desktop browsers.
- Not a native iOS or Android application.

## Principles
- Local-first operation.
- No accounts, cloud service, external API or remote database.
- Minimal dependencies: HTML, CSS and JavaScript.
- Clear interface with no unnecessary or duplicated controls.
- User-controlled data export and import.

## Main features
- Built-in exercise catalogue: 72 exercises across 12 categories.
- One editable overall routine.
- Workout timer, optional exercise completion and session notes.
- Workout history and progress calculations.
- Optional nutrition, hydration, sleep and measurement tracking.
- JSON backup and restore.
- Offline operation after initial installation and caching.

## Data and privacy
Personal information is stored locally in the browser using IndexedDB.
This is a local browser database, not a cloud or server database.
Users must export backups because browser storage can be cleared,
evicted or lost when application data is removed.

## Project structure
- `index.html` — application entry point.
- `manifest.json` — PWA installation metadata.
- `service-worker.js` — offline caching.
- `css/` — styles.
- `js/` — application modules.
- `data/` — built-in catalogue and application data.
- `icons/` — application icons.
- `tests/` — test material.
- `docs/` — specification and development records.

## Development status
Project preparation. Application code has not yet been written.

See [the specification](docs/SPECIFICATION.md) for the agreed scope
and [the development log](docs/DEVELOPMENT_LOG.md) for progress.

## Hosting
Hosting has not yet been selected. PWA installation and service-worker
operation require HTTPS outside local development.

## Licence
To be decided before public release.
