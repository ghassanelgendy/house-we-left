# End-to-end tests

Two plain Node scripts, no test framework. Each prints `PASS` or `FAIL` per
check and exits non-zero on any `FAIL`.

## smoke.mjs: the app with no backend

Runs the critical journeys (CUJs 1, 2, 5 and 6 of
`docs/designs/house-we-left.md`) in the installed Google Chrome through
`playwright-core`, against a production build. It needs no `AMPLIFY_*`
variables: the demo and houses kept in the browser work without a backend.

```bash
npm run build && npx next start -p 3000 &
node e2e/smoke.mjs            # or: npm run smoke
```

- `BASE_URL` points it at another server (default `http://localhost:3000`).
- It uses Chrome (`channel: "chrome"`). Without Chrome installed, set
  `CHROME_PATH` to a Chrome or Chromium binary.
- `HEADED=1` shows the browser.

What it checks, at 390x844 with touch and again at 1280x800:

1. Landing: the headline, a tap on the Kitchen shows Teta Aida's memory, no
   sideways scroll, and the text is in the server HTML (readable without script).
2. Arabic: with the `hwl_locale=ar` cookie the page is `dir="rtl" lang="ar"`
   and the plan stays `dir="ltr"`.
3. Demo walk: Next room, switching to Karim keeps the room, Layers shows
   "3 of 5" for the kitchen, "How it started" draws 8 rooms.
4. Demo Keep: Print and Download, no Delete; the download is a ZIP holding
   `house.json`.
5. Build: a house from the wizard with three rooms, a room moved with the
   keyboard (announced, and still moved after a reload).
6. Memory: a written memory added, still there after a reload, deleted.
7. The local house deleted from Keep, gone from `/build`.
8. `/privacy`, the 404 page, `/icon.svg`, `/api/health` (200 or 503, JSON).

Policies:

- It does not start or stop the server.
- Each viewport gets a fresh browser context, so it leaves nothing behind;
  the house it builds is deleted by check 7.
- Any console error, failed request or 4xx/5xx answer fails the check it
  happened in, unless that check expects it (the 404 page).
- A check that finds a bug in the app stays failing until the app is fixed;
  do not loosen the check to make it pass.

## policies.mjs: the backend's access rules

Signs up two throwaway users and checks, through the Data API and the app's
routes, that nobody reads or changes another family's house. It needs the
local Amplify stack running: see "Run the backend locally" in the top-level
[README](../README.md#run-the-backend-locally). Then:

```bash
node e2e/policies.mjs
```

`API` (default `http://localhost:3101`), `APP` (default
`http://localhost:3100`) and `KEY` (default `hpk_v1.local`) point it
elsewhere. It deletes its house and both users at the end.
