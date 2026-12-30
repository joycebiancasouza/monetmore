# MonetMore

Personal finance app for iPhone, installed from Safari with "Add to Home Screen". Plain HTML, CSS and JavaScript, with no build step.

- `core.js`: money logic (currency, suggestions, limits, goals, insights, bank CSV). Tests: `node --test`
- `store.js`: saves records on the phone (IndexedDB)
- `app.js`, `styles.css`: screens
- `sw.js`: offline support. Change `V` with every release, or phones keep the old version

Adding `data-preview` to the `<html>` tag starts the app with made-up data and saves nothing.

## Exchange rates
From api.frankfurter.dev (European Central Bank reference rates). Only currency codes and dates are sent. Each entry keeps the rate of its own day.

## Prepared for sharing
Every record has a unique `id`, `updatedAt`, `by` (author) and `space` (budget it belongs to). Deletes are kept as markers. `Core.merge` keeps the newest version of each record; restore already uses it. Sharing a budget still needs sign-in, a sync server with per-space access rules, invitations, and a sync step in `store.js`.

## Pictures
`art-*.webp` are original scenes drawn by code for this app, in the manner of Monet. They are not copies of his paintings.
