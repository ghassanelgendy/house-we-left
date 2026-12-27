# Build log

Newest first. Record decisions with their reason, Amplify skill usage, costs
and "aha" moments on the day they happen; the article needs them.

## Amplify skill usage

| Date | What the skill was used for | Evidence |
|---|---|---|
| 2026-12-11 | Read the skill's reference files to learn what Gen 3 offers (no storage feature, no realtime, 6 MB request cap, RLS helper pattern) before designing | `docs/research/01-amplify-stack.md` |
| 2026-12-11 | Read the skill again for the backend milestone: second local stack ports, migration rules, cookie sessions with `createServerAuth`, service-role client, `private.my_house_ids()`, S3 and Bedrock integration syntax, pause and resume. Checked quotas and plan state read-only | Design doc sections "Who is calling", "Keeping the backend awake", M6 runbook |
| 2026-12-11 | M6: `aws amplifygen3 local init --type fullstack` in the build VM folder (kept `amplify.jsonc`, client SDK already installed); learned what it writes and what to commit | `references/backend-local-setup.md`, `getting-started.md` |
| 2026-12-11 | M6: started the local stack with `local run --port 3101 --db-port 5433 --gui-port 54333 --mail-port 8026` and `PORT=3100`, in the background; read the dev-server env and trust rules, and checked the CORS preflight from `http://localhost:3100` | `references/backend-local-run.md`, `backend-local-dev-server.md` |
| 2026-12-11 | M6: `local migration create --description` for "create core tables" and "media fallback table"; file naming, never edit an applied file, one transaction per file | `references/backend-migrations-create.md`, `backend-migrations-applied.md` |
| 2026-12-11 | M6: `local gen-types --output-file src/db.types.ts` (not `>`, not `--out`) | `references/backend-migrations-seed-types.md` |
| 2026-12-11 | M6: grants and RLS: select-only grants to `authenticated`, column grants that hide token and secret hashes, nothing for `anon`, `grant all ... to service_role`, RLS on every table | `references/backend-auth-grants-rls.md` |
| 2026-12-11 | M6: the shared-rows pattern: `private.my_house_ids()` as `security definer` with `set search_path = ''` in a schema `/rest/rpc` does not serve; policies `house_id in (select private.my_house_ids())`; tested as two users and signed out through the Data API | `references/backend-auth-policies.md` |
| 2026-12-11 | M6: roles and keys (`apikey` on every call, Bearer only for a user JWT, SigV4 = `service_role`); the Data API paths, error codes and the 1 MiB cap on signed requests, which shaped the media fallback into 384 KiB parts | `references/backend-auth-keys.md`, `backend-auth-data-api.md` |
| 2026-12-11 | M6: audited with `local db lint --schema public,private` (and `--level performance`): only `no_api_grant` on `usage` and `media`, which is the intended "server only" design | `references/backend-auth-grants-rls.md`, `backend-postgres-best-practices.md` |
| 2026-12-11 | M6: browser client `createClient(url, key, { auth: { sessionStore: 'cookie' } })`; sign-up and sign-in error codes, status 0 for an unreachable backend | `references/backend-sdk-client.md`, `backend-sdk-auth.md` |
| 2026-12-11 | M6: `createServerAuth` with the publishable key and `getUser()` in route handlers; `setCookies` written back from the Next.js 16 proxy (the renamed middleware); auth flows for the test script | `references/backend-sdk-auth.md`, `backend-sdk-server.md` |
| 2026-12-11 | M6: service-role client `createClient(url, { awsCredentialsProvider: fromNodeProviderChain() })` behind `server-only`; `createServerAdmin` to delete the policy test's users | `references/backend-sdk-admin.md` |
| 2026-12-11 | M6: indexes on every foreign key, `(select auth.uid())` in the helper, atomic counters as one SQL statement each (`bump_usage`, `take_invite_join`) | `references/backend-postgres-best-practices.md` |
| 2026-12-11 | M6: S3 through `@aws-sdk/client-s3` with `BUCKET_NAME` and `BUCKET_REGION` in route handlers only, random keys, 6 MB request cap; no bucket was created or connected | `references/integration-aws.md` ("Amazon S3"), `what-not-to-do.md` |
| 2026-12-11 | M6: 60 s function and 10 s middleware limits (the proxy gives up on a session read after 3 s), 6 MB request body | `references/troubleshooting-runtime.md` |
| 2026-12-11 | M6: the pause and resume runbook in the README (`app get` status and BCU-hours, `backend resume`, refused when the month's BCU-hours are used up) | `references/backend-environments.md` |
| 2026-12-11 | M6: sequencing and hand-off checks (local only, no deploy, no `--force`, no `local reset`); test users deleted by email afterwards | `references/agent-workflows.md`, `backend-auth-policies.md` |
| 2026-12-11 | Review fixes: new migration `20261211190031_atomic_limits_join_and_media_store.sql` by `local migration create` (applied files untouched; a corrective comment for the 512/384 KiB note), `plpgsql` functions with `set search_path = ''`, execute for `service_role` only; types regenerated; `db lint` clean apart from the intended `no_api_grant` | `references/backend-migrations-create.md`, `backend-postgres-best-practices.md` |
| 2026-12-11 | Server code reads `AMPLIFY_BACKEND_*` at run time through a computed `process.env` key, while `next.config.ts` keeps the skill's `env` recipe for the browser client; the admin and auth clients get a `fetch` that aborts after 8 s (`global.fetch`, `createServerAuth({ fetch })`) | `references/backend-page-with-login.md` §4, `backend-sdk-client.md`, `backend-endpoint.md` |
| 2026-12-11 | Deploy readiness (no deploy: quotas are 0): checked `amplify.jsonc`, `package.json` and `next.config.ts` against the skill. The Next.js adapter is the build command (`npx @aws-amplifygen3/adapter-nextjs`, nothing to install, `output_directory` `.amplify`, `build` script stays `next build`), Next 16.5.1 is in range and the Node.js-runtime `proxy.ts` needs 16.2 or later | `SKILL.md`, `references/getting-started.md` ("Framework Adapters"), `core-app.md` |
| 2026-12-11 | Ran the platform's build locally on the VM in a copy of the app: `npm ci`, then `npx @aws-amplifygen3/adapter-nextjs` (38 s; `.amplify/` with a `default` and a `middleware` compute on `NodeJs-24.x`); started the built compute bundle (`AWS_LAMBDA_HTTP_ENDPOINT`) and `next start` on spare ports against the local stack and checked cookies, Origin, `APP_ORIGINS`, health, the 4 MB cap and media headers with curl. `"type": "module"` is fine. No `deploy` has a dry run | `references/getting-started.md` ("When `.amplify` is missing"), `troubleshooting-build.md`, `debugging-build-runtime.md`, `deployment-deploy.md` |
| 2026-12-11 | The local backend refused sign-up from the `next start` origin (`INVALID_ORIGIN`): it trusts only the dev server `local run` started. Did not change `trustedOrigins`; signed in through the trusted origin and sent the cookie to the production server instead | `references/backend-local-dev-server.md`, `backend-auth-config.md` |
| 2026-12-11 | Wrote `docs/deploy-day.md` from the skill: `create`, `deploy` (preview by default), `var set APP_ORIGINS` then redeploy, never `var set` an `AMPLIFY_*` name, `integration connect s3 --name media --id`, `migration list --env`, `db lint --env`, `backend gen-types --env`, `backend info`, `logs get`, `backend resume`, production last with the owner's yes. Read-only: `app list`, `app get`, Service Quotas for `amplifygen3` | `references/core-env.md`, `core-var.md`, `backend-deploy.md`, `backend-environments.md`, `backend-endpoint.md`, `backend-migrations-applied.md`, `backend-migrations-seed-types.md`, `integration-aws.md`, `backend-troubleshooting-deploy-failures.md`, `troubleshooting-runtime.md`, `firewall.md`, `what-not-to-do.md`, `agent-workflows.md` |

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-11 | The demo house is bundled with the web app and makes no backend call | The free plan pauses an unused backend after 7 days; the ship gate is pass/fail on the app being reachable |
| 2026-12-11 | Every screen talks to a `HouseStore` interface with demo, local and cloud implementations | The parts a judge sees first cannot be broken by a backend problem, and visitors can build a house with no account |
| 2026-12-11 | A relative's version is always a copy of an existing version | Room keys are inherited, so pins and comparisons need no "is this the same room?" matching |
| 2026-12-11 | The model returns a room graph; our code places the rooms | Models are weak at coordinates; a deterministic placer cannot overlap rooms and is testable |
| 2026-12-11 | All cloud writes go through route handlers with one `authorise` function; RLS is select-only | One authorisation path for owners and guests, with server-side validation of every plan |
| 2026-12-11 | Media goes through the app (4 MB cap) instead of presigned URLs | Voice notes are about 1.2 MB; removes bucket CORS and expiring links |
| 2026-12-11 | Layers are built before the editor | The disagreement view is the hero feature and needs only the demo data |
| 2026-12-11 | Media types are an exact allow-list shared by browser and server (`src/lib/media/mediaTypes.ts`) plus a first-bytes check; media answers carry `CSP: default-src 'none'; sandbox` and `nosniff` | A "starts with audio/" check let `audio/x+xml` XHTML run script on the app's origin |
| 2026-12-11 | Every limit is one atomic step in Postgres (`create_house`, `create_invite`, `join_new_member`, a per-house `media_bytes` counter) | Check-then-insert let concurrent requests pass caps; a failed member insert used up a join slot |
| 2026-12-11 | The 200 MB cap counts a byte counter on the house, raised before storing and lowered only after a delete succeeds | Simplest way to make files orphaned by a failed request still count, without listing S3 |
| 2026-12-11 | A typed name already used in the house answers 409; only choosing from the list replaces a secret. The list shows the house's relatives from every link | Prevents silent takeover by typing someone's name, while a relative whose old link was switched off can still come back |
| 2026-12-11 | Moving a local house never deletes it unless every pin id reads back from the account; pins whose file is gone move as words with a note; a 409 id is replaced by a new one | The old count check let a move drop memories and then delete the only copy |
| 2026-12-11 | M7 "Describe your house" is built behind `DESCRIBE_ENABLED=1` and calls no model yet: forced `record_rooms` tool on Nova Lite, a parser that only repairs what the schema allows (and notes each repair), one retry inside 20 s, 10 calls per user and 150 per day through `bump_usage`, signed-in users only. The three golden responses are hand-written in the Converse output shape and say so | Bedrock Converse is refused on the account; the real `ConverseCommand` call is wired in `src/lib/server/bedrock.ts` but has never run. Everything up to the model call is tested with saved responses |
| 2026-12-11 | Signed-in houses: a relative's "Start my version" copies the owner's plan (same room keys) or starts empty with the wizard, and is saved at once; the house re-reads every 30 s only while the tab is visible and nothing is unsaved, backing off to 5 minutes on errors; uploads with media time out after 60 s, other calls after 10 s; each refusal has its own page (signed out, link switched off, expired, removed, offline) in both languages | Two reviewers found the cloud house had no Share or Edit tab, so the core family flow could not be done in the app. Polling only while visible keeps the free plan's compute hours down |
| 2026-12-11 | A security review found that an invited relative could upload a file typed `audio/x+xml` that would run script as the owner. Media types are now an exact allow-list shared by browser and server, with a first-byte check, and every media response is sandboxed | Fixed before any deploy; 191 policy checks now cover it |
| 2026-12-11 | The Boska font from Fontshare loads after the page renders instead of blocking it | A Fontshare outage hung page load. With the font host blocked the page now loads in 84 ms |
| 2026-12-11 | Ready to deploy, not deployed: the platform's build command (`npx @aws-amplifygen3/adapter-nextjs`) passes on the build VM, and a production server against the local stack passed sign-in, Origin, upload-size, media-header and Range checks. The deploy waits for the owner's quotas and sign-in (owner-todo 2) | The account's Amplify quotas are 0; proving the build first means deploy day is only account steps ([deploy-day.md](deploy-day.md)) |
| 2026-12-11 | State at the end of the day: 371 unit tests pass and `npm run check` passes; smoke test 16 of 16 at 390x844 and 1280x800; policy test 191 of 191 on the local Amplify stack. Print, Download everything and Delete are built; signed-in houses have the Share tab, "Start my version", visible-tab refresh and per-reason error pages in English and Arabic | Recorded so the article, video script and checklist quote checked numbers only |

## Aha moments

*   2026-12-11: the Amplify skill showed that anonymous sign-in does not
    exist in Gen 3 and that `auth.uid()` returns text, not a UUID. Both
    would have cost a day if found during the build instead of from the
    skill's reference files.

*   2026-12-11: five independent reviewers of the design agreed on one thing
    nobody had planned for: the demo deliberately never touches the backend,
    so judge traffic does not keep the free-plan backend awake. Reliability
    for the first screen created a risk for every other screen. Fix: a health
    route and a daily external ping.

*   2026-12-11: the skill's endpoint reference lists `AMPLIFY_APP_URL`, the
    environment's own origin, set on production but not on preview. The
    Origin check now accepts it, so production needs no `APP_ORIGINS` unless
    a custom domain is added; preview still does.

*   2026-12-11: the worst bug of the day was found by reading, not by a test.
    A security reviewer with a fresh context saw that "starts with audio/"
    lets `audio/x+xml` through, which a browser runs as a page with script
    on the app's origin. It was caught before any deploy, and the policy test
    now covers it.

*   2026-12-11: a third-party font host can take the whole page down. When
    the font host stalled, the page waited for it; loading the font after
    render made the page independent of it (84 ms with the host blocked).

## Costs

| Date | Item | Cost |
|---|---|---|
| 2026-12-11 | Nothing deployed yet | 0 USD |

## Review notes

*   2026-12-11: a fresh reviewer read the placer with no knowledge of how it
    was written and found that a room described as "behind" the hall was
    placed on top of the front door. All 58 tests passed at the time, because
    no test asserted the entrance stays clear. Fixed with a keep-out area and
    a stricter plan validator that checks every door sits on a wall the two
    rooms really share; the 300 random-graph test now runs that validator.

*   2026-12-11: five independent reviews in all, including a frontend review
    of the signed-in house, each from a fresh context. Between them they
    found and got fixed: a critical stored XSS
    through media types (before any deploy), a critical path where moving a
    house to an account could lose media, an open redirect, three ways
    autosave could overwrite newer work, and smaller issues. Details:
    [designs/house-we-left-review.md](designs/house-we-left-review.md) and the
    decisions above.

## 2026-12-13: Stitch symmetry pass

- Arabic: dropped Aref Ruqaa (calligraphic, hard to read); Arabic text is IBM Plex Sans Arabic only, as in the Stitch export.
- One control height: bar chips 40 px, buttons 48 px; `.btn-pair` / `.btn-stack` make buttons that sit together the same size.
- /houses follows the Stitch screen: status badge, equal CTA pair, equal 88 px house cards with edge colour, dashed divider, device panel.
- Houses in this browser are saved to the account automatically on /houses; sign-up signs in directly (falls back to a sign-in if sign-up returns no session) and lands on /houses.

## 2026-12-13: Splash and Arabic faces

- First-load splash: a house drawn line by line on the blueprint stage (0.9 s, then a 0.26 s fade). Pure CSS, no clicks taken, skipped under reduced motion.
- Arabic: Noto Naskh Arabic for headings, Noto Sans Arabic for text. The language button's "العربية" no longer falls back from the mono face (which has no Arabic letters).

## 2026-12-16: Owner's phone test, fixes

Found by the owner trying the live app on phones. No Amplify work in this change.

- **"Couldn't save" on every edit.** Free-shape resize wrote half-unit sizes (0.5 steps, minimum 0.5); the plan contract is whole units, minimum 2, so the server (and the local store) refused every save with "That was not accepted". Aha: the tests covered the resize maths and the plan validator separately, never the two together. `resizeInPlan` (`src/lib/plan/resize.ts`) now rounds, repairs doors, validates; a randomised test runs pulls through `validatePlan`.
- **Voice notes lost on Chrome.** Chrome's MP4 recorder reports `audio/mp4;codecs=mp4a.40.2`; the media-type list allowed parameters only on webm and ogg, and a test even asserted the refusal. Parameters are now allowed on `audio/mp4` and `video/mp4` (still a strict character check).
- **Room cap 20 to 100** for a drawn plan (`MAX_ROOMS`); the wizard and the description keep 20 (`MAX_QUICK_ROOMS`).
- **Save errors no longer push the page.** The line in the header is always one short word; the sentence and Retry float over the page. Aha: a leftover `transform` from the panel's entry animation (`fill-mode: both`) trapped every `position: fixed` child inside the panel; fixed to `backwards`.
- **Phones:** tabs are a bottom bar; the pinned plan is about 34 svh instead of 44; furniture grips are 52 px with a visible halo; free-shape handles grow on coarse pointers; the demo's memory card on the landing page is as tall as its text (scrolls inside if very long) instead of a fixed 122 px that cut it off.
- **Guided tour** (`src/components/tour`, no dependency): opens once on a person's own house, and from "How to use" on any screen. English and Arabic.

## 2026-12-16: Take a relative's room into my version

- "See others' rooms" in the Edit tab draws everyone's rooms over mine in the shared frame (aligned on the front door). Right-click, or press and hold on a phone (500 ms), on a room offers to add it to MY version (same room key, so its memories stay in it, doors copied where both rooms exist) or to put my room where they drew it. The same choices are listed under the plan for keyboard users. `adoptRoom` (`src/lib/plan/adopt.ts`) is pure and refuses with a reason (overlap, no free place) instead of saving an invalid plan; `alignTransform` / `unalignRect` bring a room from the aligned frame back into my plan's own turn and shift.
- Aha: `alignPlan` turns and shifts each plan its own way, so a room cannot be copied by coordinates. The test checks that every room of every demo version survives align then unalign exactly.
- Editor canvas zoom and pan (`useCanvasView`): mouse wheel zooms at the pointer, Space + drag (or middle button) pans, two fingers pinch and pan, and a −/%/+ bar does the same for keyboard and touch. View-only state: the plan is never touched. Handle sizes divide by the zoom, so touch targets stay 44 px.
- Adoption grew: a room taken from a relative now brings its furniture (`unalignFurniture` undoes the quarter turns on u, v and rot; ids are re-minted), "use their furniture" replaces mine in a room, the right-click menu also offers memories, edit-in-my-plan and chat for each room under the pointer, and the Layers tab has the same "take it" buttons for the selected room (saved through the Edit tab's saver so a stale cached plan cannot overwrite it).
- Room chat: `room_messages` table (server-only, no client policy, like `usage`), `GET/POST /api/houses/[id]/chat` (members only, 500 characters, 1000 lines per person per day, client id makes a retry safe), polled every 3 s while open and the tab is showing. Polling rather than websockets: no extra service, stays inside the free plan. Needs migration 20261216000001 on deploy.
- Matching rooms drawn separately (`src/lib/plan/match.ts`): a hall 2 wide and a hall 3 wide in the same place are one room even with different keys. Score = containment of the smaller in the larger (not overlap over union, which punishes size differences), plus name and kind agreement, minus distance; same kind or name required; best pairs first, each room used once. Used by Layers and the join-page questions (`alignedVersions(house, true)` gives matched rooms one key) and by adoption, which moves MY room instead of adding a twin.
- Chat pop-up: `ChatPop` polls every 5 s across all rooms (`GET /chat` without `room`), ignores my own lines and a room whose chat is open, announces only what is written after it started, and a press opens that room's chat (switching to the Edit tab; `chatBus` carries the request).
- Findability fix: the right-click / press-and-hold menu was only in "See others' rooms" and chat only showed in a shared cloud house, so on a local house neither was visible. The main editor now has the room menu (chat, memories, see others, remove, add a room on bare canvas) via `useRoomMenu`, and where chat is unavailable the button is shown disabled with the reason (local house, or nobody else in the house yet).
- 2026-12-16 deploy mix-up: the `hwl` profile's default region is us-east-1, so `aws amplifygen3 deploy` created a second app there instead of updating the real one in eu-north-1 (production = https://house-we-left.amplify.app). Deleted the stray app. Every amplifygen3 command for this project must carry `--region eu-north-1`.
- Right-click menu everywhere: `PlanContextMenu` (rooms carry `data-room-key`) gives Walk, Layers and the version start the same menu; the editor and "see others" keep their own (`data-own-menu`). Over anything that is not a room the browser's menu stays.
- Rooms inside rooms: `clash` (rect.ts) replaces plain overlap in validation, snapping and resizing: a room wholly inside a larger one is legal (pantry in a kitchen); half-in is not; two rooms inside one may not overlap each other; moving or growing a room never swallows another (it only keeps what it already held). "Room inside this room" (toolbar and right-click) puts a 4, 3 or 2 unit square in free ground inside the selected room; rooms are drawn biggest first so the inner one is on top and pressable.
- Adopted rooms are exact: "See others' rooms" now draws in MY plan's own frame (their outlines are unaligned into it) and `adoptRoom` no longer pulls a free-floating room against a wall; it uses their exact spot unless that ground is taken (then `exact: false`). Test: the placed rect equals the drawn outline for every demo version pair.
- Chat is the house's: one window, a room is an optional tag on a line (`_house` when none); the server accepts a missing room. No new migration (same table).
- Delete from the lists: every house in "Houses saved in this browser" (`/build`) and in the account list (`/houses`) now has a Delete button (`ListDelete`) that asks once ("Delete “{title}” for good? …") before calling `deleteHouse`. A house you did not create answers `forbidden` from the server and the list says only its creator can delete it. The type-the-name confirmation stays in the house's Keep tab. No server or schema change: `DELETE /api/houses/[id]` already existed.
- Right-click menus sit above everything: the editor, house-screen and "see others" menus are rendered into `document.body` (so no transformed or clipped parent can trap them) at z-index 1000, above chat (80), chat pop-ups (90) and the tour (100).
- Duplicate a room: `duplicate` in the editor reducer copies name, kind, size and furniture (new ids) with a new key, makes a door to each room the copy touches, and either lands exactly at `x,y` or changes nothing (no `x,y`: nearest free ground, ring by ring). Reached from the right-click menu ("Duplicate this room"), Ctrl/Cmd+D, and Alt + drag a room (Photoshop style): the original stays, a copy follows the pointer and is built from the start of the drag each move, so one undo removes it; an occupied place shows the usual refusal and keeps the last good spot. Alt is read on pointer-down (`altHeld`). Note: some Linux window managers grab Alt + drag for themselves.
- 2026-12-16: production deploy `txvfmzt5e4` (owner said yes) with `AWS_PROFILE=hwl --region eu-north-1`: delete-from-lists, duplicate room (menu, Ctrl+D, Alt-drag), menus above everything. No new migrations; /health 200. The `hackathon` profile's session had expired; `hwl` owns the app.

## 2026-12-21: Sign-in-aware flow, live joins, chat rebuilt

No Amplify commands run in this change (nothing deployed). One new migration, `20261221000001_chat_reads.sql`, must be applied before the "Seen by" line works; the rest of the code is safe without it (the chat treats a failed read-receipt call as "show less").

- **Newly joined people show up live.** The house is re-read every 10 s (was 30 s) and a re-read that finds a new member says "Sara joined the house." in a visible banner (also read out politely). The owner's invite list re-reads when the member count changes, so "joined 2 of 12" is current.
- **Create and share in fewer steps.** Signed in: the new-house form no longer asks for the owner's name (taken from the account, `nameFromAccount`), the house is created in the account directly (falls back to this browser if the account cannot be reached; it is saved to the account on the next visit), and a cloud house opens in the editor while it is empty. An "Invite family" button sits under the title for the owner. The Share tab makes the first invite link by itself when none is live, and offers the phone's share sheet (`navigator.share`) next to Copy.
- **Auto-sync without asking.** The move code in `HousesPage` is now `src/components/auth/syncLocal.ts` (one run at a time page-wide, remembers what it tried). It runs on `/build` and when a local house is opened while signed in (the editor is replaced by "Saving…" during the move, then the account copy opens), as well as on `/houses`.
- **No name asked twice.** The join page offers "Join as {account name}" when signed in, and prefills the last name used in this browser otherwise; the new-house form prefills it too.
- **Lag.** Sending a chat line, and deleting a memory, now show at once and are confirmed in the background (a failed line says so and offers Try again / Delete; a refused delete puts the memory back). Aha: the chat's own save waited for the server's answer before clearing the box.
- **Duplicate chat notifications: root cause.** The server cut the `after` cursor to milliseconds, but Postgres stores microseconds, so the line the cursor came from was "newer" than itself and came back on every poll; the pop-up then re-announced it after its 9 s timer. Fixed at the source (the cursor is used as the database wrote it) and in the client (a line is announced once, by id). A second bug: a chat that was empty at the first poll swallowed its first line as "history".
- **Chat is one thing now** (`ChatHub`, replacing `ChatPop` and the chat state in the Edit tab): one poller for the whole screen (3 s open, 6 s closed, only while visible), a "Chat" button on every tab with the number of unread lines, pop-ups that open it, and the window itself (`RoomChat`, now only drawing). Right-click and toolbar entries still open it via `requestChat`.
- **Seen.** `chat_reads` (server-only table, like `room_messages`), `GET/POST /api/houses/[id]/chat/seen`. The window marks the chat read while it is open; under your newest line it says "Sent", "Seen by Sara" or "Seen by everyone". Read-receipt wording is my reading of "seen reaction"; message emoji reactions are not built.
- Tests: `src/lib/chat.test.ts` (merge, unread, seen-by), `src/lib/personName.test.ts`. `npm run check`: 425 tests pass. Not exercised in a browser (no Chrome on the build VM, so `npm run smoke` did not run).
- **Deployed 2026-12-21, owner's yes.** Preview `sy95of3nb6` first (applied `room_chat` and `chat_reads`; `db lint --env preview`: no errors, only the intended `no_api_grant` warnings on server-only tables), then production `6j63wzzjoc` (`chat_reads` applied, 6 migrations, 0 pending; `/api/health` ok; production lint the same). Late hardening included: pop-ups skip lines older than the stored read mark. Still not clicked through in a browser.

## 2026-12-21: Goldfish review loop (EGM) on chat and sync

Installed Google's Elephant-Goldfish Model plugin (`egm@egm`). Its skills do not load into a running session, so I followed its review-loop skill by hand: the spec `docs/designs/chat-and-sync.md` is the Elephant's draft, and each round used a fresh read-only subagent (a Goldfish) with no conversation history.
- **Round 1** found four real bugs, all fixed: a failed memory delete showed no error (the error sat in the closed confirm box); `syncLocalHouses` could move one house twice (lock was set after an await); a language switch mid-move re-ran the sync and could reopen the editor; the read mark used the server's "now", so a line that landed after the last poll could be marked read without being shown. Also fixed: a second auto-made invite link on remount. Accepted and written down (spec section 7): cursor can miss a line committed out of order, no rate limit on `chat/seen`.
- **Round 2** (the fixes) found nothing above a nit. Aha: the review caught the delete bug that my own tests could not, because the unit tests have no DOM.
- Added: the unread count in the browser tab title (`titleWithUnread`, tested). 426 unit tests pass. Not yet deployed to production.
- **Deployed 2026-12-21, owner's yes.** Preview `7j1rghfxpi`, then production `urgkncwskt` (code only, no migrations; 6 applied). Carries the Goldfish round 1 fixes and the tab-title badge. Watch item: about 1 in 10 `/api/health` calls on both preview and production took about 3 s and the production one hit the 3 s `HEALTH_TIMEOUT_MS` (503 "The database did not answer"). The health route and server code did not change in this release, so this looks like free-plan Postgres connection latency, not a regression; consider raising the health timeout (a daily uptime monitor would otherwise send false alarms).

## 2026-12-21: Internationalisation (8 languages)

Expanded the app from English and Arabic to eight languages: English (`en`), Arabic (`ar`), Spanish (`es`), French (`fr`), Turkish (`tr`), Persian (`fa`), Urdu (`ur`), and Hindi (`hi`), with RTL support for `ar`, `fa`, and `ur`.
- Added central locale registry (`src/lib/i18n/locales.ts`), language picker (`LocaleProvider` and `ServerLanguageSwitch`), script fonts (Latin Extended for Turkish, Devanagari for Hindi, Arabic script for Arabic/Persian/Urdu), and six full translation files (`src/lib/i18n/translations/{es,fr,tr,fa,ur,hi}.ts`) validated for key and `{placeholder}` parity (`translations.test.ts` and `locales.test.ts`).
- Added migration `migrations/20261221000002_more_locales.sql` widening `houses_locale_check` to all eight locales.
- `npm run check`: 438 unit tests pass, typecheck, lint, and production build green.
- **Deployed 2026-12-21, owner's yes.** Preview `y13ugylb0o`, then production `fds96u3h3l` (1 migration applied: `20261221000002_more_locales`, 6 already applied).
- **Hardening & launch polish (2026-12-21):** Raised `/api/health` timeout from 3 s to 7 s (`maxDuration = 15`) after observing a cold-start 503 right after deploy; added `Accept-Language` auto-detection (`localeFromAcceptLanguage`) so international visitors land in their own language before choosing from the picker; updated Bedrock `Describe your house` system prompt to support all eight languages; added OpenGraph and Twitter social preview metadata with `public/og-image.jpg`.

## 2026-12-22: Judge-ready pass (speed, one clear path, official diagram)

Nothing deployed. Amplify skill read again for the managed firewall and platform facts shown in the diagram.

- **Front page is static, once per language.** `/` was rendered per request only to read a cookie and `Accept-Language`. Now `/` is English and `/ar`, `/es`, ... are prerendered; a small script in the head sends a visitor to their language. The example house is in the first paint too.
- **Aha: right-to-left pages turned around while loading.** `LocaleProvider` set the direction again on its first run, with the default language, before the real one arrived. Skipping that first run took the Arabic front page's layout shift from 0.597 to 0.004.
- **Aha: the language menu cost every English visitor the Arabic and Hindi fonts** (about 370 KB), because its options are written in those scripts. The menu now uses system fonts.
- GSAP removed; CSS and one IntersectionObserver do the same work.
- **Fewer choices.** The front page has one main action and one second action. "Party code" and "session" became "house code" and "house".
- **Voice notes without a recording can be read by the device's own voice**, labelled "Your device's voice, not Laila's." It never pretends to be the person.
- Room names stay inside their walls, pins stay clear of names, and the Keep tab's plan fits on a phone.
- The AWS diagram was redrawn with the official AWS Architecture Icons (package of 2026-07-31). S3 is shown as optional: production reports `media: "table"`, so no bucket is attached.
- Checks: 441 unit tests and 16 of 16 browser journeys pass; no sideways scrolling on six pages in eight languages at 360 and 390 px. The policy test was not re-run (no server or schema change).
- New wording in the six languages other than English and Arabic has not been read by a native speaker.
- **Goldfish review (two fresh reviewers, EGM).** One read the code, one read the README and article as a judge. The code reviewer found two serious bugs in this same change: two tabs in different languages could send the front page back and forth between `/` and `/es` for ever, and a front page reached by a link inside the app lost its scripted layout. Both fixed, with six smaller ones (speech carrying on into the next room, a foreign voice reading English, English text shown before the visitor's language arrived, and others). Each language and navigation fix was then replayed in a browser. **Aha:** all 441 unit tests and 16 journeys were green while both bugs were there.
- **Entrance animation hid the main paragraph.** It started fully transparent, so the largest paint waited for the animation. It now slides in, readable from the first frame. Tried and reverted: preloading the Arabic font on right-to-left pages made the first paint later.
- **Aha: one timing is not a measurement.** Single runs had said 1.0 s for the front page; nine runs gave a median of 1.7 s (0.9 to 2.7, shared machine). The live site before this change: median 3.0 s, same method. Docs now quote medians.
- **Touch targets.** Measured every control in a phone browser against the design doc's 44 px rule. The bars, tabs, person buttons and layer buttons were 40 px; all are now at least 44 px. Exception: small rooms on the plan are as large as the plan allows; "Next room" reaches each of them.
- **Two layout flaws seen while checking that.** On phones each person's row in Layers broke onto two lines; it now fits on one. On short pages the paper changed shade partway down; it now reaches the bottom. Checks afterwards: 441 unit tests, 16 of 16 journeys, no sideways scrolling in eight languages.
- **The editor was the hardest screen; it is simpler now.** On a phone it opened half scrolled (the wizard's scroll position carried over), Redo sat alone on a second line, three greyed-out buttons did nothing until a room was chosen, a private house showed a dead "House chat" button, and a seven-stop tour covered all of it. Now: it opens at the top with Add, Undo and Redo on one row; room actions appear with the room; chat is one line of explanation; the tour that opens by itself has three stops, and "How to use" still shows all seven.
- Small green words ("Saved") were 4.15:1 on paper; the new `--fern-text` colour passes 4.5:1.
- **Aha:** the earlier size and contrast check had only visited pages by address. Walking through the wizard and editor like a visitor found what it missed.
- **Aha: right name, wrong account.** The notes still said to sign in to `hackathon`, but `aws amplifygen3 app list` shows no app there. The live app belongs to `hwl`. `docs/standards.md` and the owner list are corrected. Nothing was deployed.
- **The walk now works from the keyboard alone.** Pressing "Start the walk" removed the button that held the focus, so a keyboard visitor was sent back to the top of the page, and a screen reader heard "Room 1 of 7" without the room's name. Focus now moves to the button that carries the walk on, and each room is announced by name. Checked in English and Arabic: Enter alone goes from the start through all seven rooms and back.
- If a language file cannot be loaded, the page now goes back to the language it has; Persian and Urdu visitors would have seen English in a right-to-left layout.
- Speed on a simulated slow phone, largest element shown, median of 5, same script and hour: this version on the build machine 0.94 s (front page) and 1.08 s (example house); the live version 2.39 s and 4.35 s. The first pair is not from Amplify Hosting, so measure again on the preview deploy before quoting it.

## 2026-12-23: Judge-ready version on preview

- `aws amplifygen3 deploy -e preview` with the Amplify skill: 1 min 04 s, no new migrations. 16 of 16 journeys pass on the preview URL, and the keyboard walk works there.
- Largest element shown on a simulated slow phone, median of 5, both on Amplify Hosting in the same hour: front page 0.97 s on preview and 2.37 s on production; example house 1.08 s and 4.35 s. Page weight: 331 KB and 1,069 KB; 354 KB and 805 KB.
- Production still runs the 2026-12-21 version. Signing in and cloud houses were not retested on this preview; no server code changed.
- **Adding the voice notes is now one command.** `npm run add-voices` checks the recordings, explains what is wrong with a bad one, and switches the good ones on. Trying the written steps first showed they would have failed: a test insisted that every clip was still pending, and refused clips over 25 s while the guide allowed 30. Playback, pause and the "could not be played" message were checked in a browser with stand-in sound, then the stand-ins were removed.
- **The video films itself, mostly.** `scripts/film.mjs` drives the real app in a browser and records 11 of the 13 shots at their scripted length, 2:15 in all, with a visible pointer. Nothing is mocked except the microphone in shot 10. Shots 11 (signed in) and 12 (terminal), the narration and the final cut stay with the owner. The script's timings and two shot descriptions were corrected to match the app.
- **Aha: the access test had not heard of the new features.** It last ran on 2026-12-11, before the family chat, "Seen by" and house codes existed. Extended and run on the local stack: the chat is private, and one real hole turned up. `/api/join` took 5-digit codes with no limit, and the other route counted tries by an address a caller can forge. Both now share one limit of 300 tries a day for the whole app, counted by the skill's atomic `bump_usage` pattern. 400 of 400 guesses got through before; 237 of 237 checks pass after. Invite links and QR codes are not affected. Deploy this before pushing it: the repository is public.
- **Live on production**, with the owner's yes: deployment `r560ao2tub`, 1 min 01 s, no new migrations, after the same version passed on preview. On the live site: 16 of 16 journeys; largest element 1.14 s on the front page and 1.15 s in the example house (medians of 5; before: 2.37 s and 4.35 s); the new code limit counted exactly the two test tries. The joins counter shows 4 joins ever, so there is no sign of mass joining, but wrong guesses were not recorded before today and access logs are off.
- Teta Aida's Arabic description is now set in Amiri instead of Noto Naskh, on the front page and in "How it started". Six faces were compared with her real text. The page weighs the same (436 KB locally) and paints as fast.
- When the day's house-code tries are used up, the join page now says so and points to the link or QR code, in all eight languages; it used to say the saved houses could not be reached.
- Goldfish review (one fresh AI reviewer reading as a judge). Fixed: the README called row level security a "second lock", but the server's client bypasses it, so `authorise` is the only check on server requests; it now says so. Also said that "Describe your house" is on in the live app, and named the 5-digit house code. A second review, of claims against code, was stopped before it reported.
- Final README: all five diagrams are visible (AWS, inside the app, words to rooms, database, chat). The two new ones are Mermaid, drawn from `src/app/api/describe` and `migrations/`. The detailed diagram no longer says Bedrock is off, and its session arrow starts at the app. The Layers picture now shows "3 of 5 remember the kitchen here".
- Second Goldfish review (a fresh AI reviewer checked every README and article claim against the code). **It found a real hole:** a lucky 5-digit guess could replace a relative's secret and act as them. A code now only lets someone new in and no longer lists the relatives; coming back takes the link or QR code. One address's own limit is counted before the shared one. Also fixed: "Download everything" left out the family chat (now `chat.txt`), and the privacy page named a font host the app no longer uses. README, diagrams and article corrected to match.

## 2026-12-24: House-code fix live

- **Live on production**, with the owner's yes: deployment `vsiq7to3r2`, 47 s, no new migrations, after the same version passed on preview (`rhs2rgtn0k`). 16 of 16 journeys pass on both. A house code sent together with a relative's id is now refused (403) on the live site; before the deploy the same request was looked up like any other.
- Not tried on the live site: the chat download in a real shared house. It is covered by unit tests only.
- Owner's note: on the front page's "In her words, drawn" card the room names were dark on dark rooms with a pale outline. They are now light with no visible outline. It was the only plan where the text colour followed the paper but the rooms did not.

## 2026-12-25: The example house without recordings

- The owner cannot get real recordings, so the example house no longer promises any. Its six "voice notes" that said "This recording is still to come" are now written memories, and every written memory there can be read aloud by the visitor's device, labelled as the device's voice. AI voices were ruled out: the app is about keeping real ones.
- A memory still becomes a voice note by itself if a clip is ever added with `npm run add-voices`.
