# The House We Left

*   **Author:** Ghassan
*   **Status:** Approved (standing approval from the owner; reviewed 2026-12-11)
*   **Date:** 2026-12-11

--------------------------------------------------------------------------------

## Overview

The House We Left is a web app where a family rebuilds a home that no longer
exists. One person draws a simple floor plan. Relatives open an invite link and
add their own version of the plan, plus text, photos and voice notes pinned
inside rooms. Where relatives remember the house differently, both versions are
kept and shown as layers. A visitor can then walk through the house room by
room and hear the real recordings.

It is an entry for the AWS "Amplify your Ideas" competition (deadline
2027-01-15 23:59 PT, category `#personal-expression`). The competition scores
four things at 25% each: technical innovation and originality, craft and
execution, usefulness and impact, creativity and storytelling. The app must be
live on AWS Amplify on the free tier, with a public repo, a video under three
minutes and a 500-word article. See
[requirements-checklist.md](../requirements-checklist.md).

Source material: [research overview](../research/00-overview.md) and the four
research files it indexes.

## The Problem

When a family home is sold or demolished, nobody holds a floor plan. The house
exists only in the memories of the people who lived in it, and those memories
disagree and fade. Existing tools do not fit:

*   Floor planners (Planner 5D, Sweet Home 3D) are built for one person
    designing a future room. One genealogy blogger spent two hours for "a lousy
    sketch".
*   Family-story products (Remento, StoryWorth) keep stories but have no place.
*   Forum advice treats differing memories as errors to correct.

The app's answer: drawing takes minutes (a question-by-question wizard or a
spoken description produces a first plan), each relative keeps their own
version, and the voice a visitor hears in a room is always a real recording.

**Demo user:** grandchildren of a grandparents' house that was sold and
demolished. The demo house is invented; no real family data.

## Goals

1.  **A judge understands the product in 60 seconds with no sign-up.** The home
    page leads to a demo house that opens in a walk-through: tap a room, see
    the pins, hear a voice note, switch on the layers and see "3 of 5 remember
    the kitchen here".
2.  **The demo keeps working when the backend is down.** The demo house is
    bundled with the web app (plan data in the repo, media in `public/`). It
    makes no backend or model call. The free plan pauses a backend after 7
    unused days; the ship gate must still pass.
3.  **A visitor can build their own house without an account.** The wizard,
    editor, pins and walk-through work on a house stored in the browser
    (local mode). An account is needed only to share with family.
4.  **A family can build one house together.** Owner signs up with email and
    password. Relatives join by invite link and type only their name. Each
    relative has one plan version and can add pins.
5.  **Disagreement is kept and shown.** Overlay of all versions aligned on the
    front door, a per-room agreement count, questions built from the
    differences, and a walk-through "as Teta remembers it" that morphs the
    walls when you switch person while the same recording keeps playing.
6.  **A spoken or typed description becomes a first plan**, in English or
    Egyptian Arabic, labelled as a guess. The app works fully with AI off.
7.  **It works on a 360 px phone and by keyboard**, in English and Arabic.
8.  **Privacy is built in:** consent tick per recording, revocable invite
    links, delete house, export everything, no synthetic voices.
9.  **Running cost stays inside the AWS free plan**, with daily caps on model
    calls.
10. **Every submission requirement is met** and traceable in
    `docs/requirements-checklist.md`.

## Non-Goals

*   3D walk-through, isometric view, AI-generated images of rooms.
*   Voice cloning, synthetic narration, or a chatbot of a relative.
*   Automatic speech transcription. Captions are typed. (Amazon Transcribe is
    not on the free plan.)
*   Non-rectangular rooms, curved walls, furniture, real-world measurements.
*   Realtime collaboration. Relatives see changes after a refresh or poll.
*   Native apps, payments, public gallery of houses.
*   Therapy or dementia claims.
*   More than two languages.
*   Multi-floor houses, pan and pinch zoom (the plan always fits the screen),
    viewer-only roles, undo for a deleted house.

## Open Questions

*   **Who enters this app.** The rules allow one entry per person or team.
    Missed Sales is the first entry, so this one needs a different entrant with
    their own Builder Center profile, repo and free-plan AWS account. Owner
    decision; tracked in [owner-todo.md](../owner-todo.md). Does not block
    building.
*   **A free-plan AWS account with non-zero Amplify quotas.** The `hackathon`
    account has quota 0 for apps and backends. Until an account works, backend
    features are verified only on the local Amplify stack. Tracked in
    owner-todo.
*   **Whether a free-plan account can create and attach an S3 bucket.** If
    not, media bytes go in a database table behind the same routes (see
    "Media").
*   **Whether Bedrock answers on the free plan.** If not, "describe your house"
    is hidden and the wizard is the only quick-start path.
*   **Demo voice notes must be real recordings.** The owner must record or
    collect five to eight short clips. Until then the demo shows captions and a
    clear "recording to be added" state. Tracked in owner-todo.
*   **Final name.** The owner has called it both "The House We Left" and "The
    House We Remember". The name is one constant in `src/lib/brand.ts`.

## Critical User Journeys (CUJs)

### CUJ 1: Judge walks the demo house

*   **Given**: a signed-out visitor on a phone or desktop; the backend may be
    paused.
*   **When**: they open `/`, tap "Walk through a house", tap "Start", then tap
    "Next room" several times, then turn on "Everyone's versions".
*   **Then**: the plan draws, a marker moves room to room, each room shows its
    pins, a voice note plays from the tap with its caption visible, and the
    layers view shows coloured outlines per relative with an agreement count
    per room. No network request to the backend is made.

### CUJ 2: Visitor builds a house in five minutes

*   **Given**: a signed-out visitor.
*   **When**: they tap "Rebuild your house", answer the wizard ("first room
    when you come in?", "what is to its left?" ...) for six rooms, and finish.
*   **Then**: a plan with six non-overlapping rooms and doors appears in the
    editor. They can drag, resize, rename, undo, add a text pin, and reload the
    page without losing the house. Nothing is sent to a server.

### CUJ 3: Owner shares with family

*   **Given**: a visitor with a local house.
*   **When**: they sign up, the house is saved to their account, they create an
    invite link and send it.
*   **Then**: a relative opening the link types a name, sees the house, can
    start "my version" from the owner's plan, move rooms, and add a voice note
    with the consent tick. The owner sees the relative's version as a layer
    after a refresh. The owner can revoke the link, after which it shows "this
    link was switched off".

### CUJ 4: Describe the house in words

*   **Given**: a signed-in owner, the model reachable, daily cap not reached.
    (Signed-out visitors see the replayed example in the demo instead.)
*   **When**: they type or dictate "تدخل من الباب تلاقي الصالة، على الشمال
    المطبخ وجنبه الحمام" and tap "Draw it".
*   **Then**: within 15 seconds a plan appears with the kitchen left of the
    hall, labelled "a first guess, please correct it", with flip and rotate
    buttons. If the model fails or the cap is reached, the owner is told why
    and sent to the wizard with their text kept.

### CUJ 5: Record a memory

*   **Given**: a member viewing a room on a phone.
*   **When**: they tap "Add a memory", choose voice, record up to 5 minutes,
    tick consent, type a caption, save.
*   **Then**: the pin appears in the room; in the walk-through the recording
    plays on entering the room. If the microphone is blocked they are offered
    "upload an audio file". Upload errors keep the recording and offer retry.

### CUJ 6: Keep, print, leave

*   **Given**: an owner.
*   **When**: they tap "Print", "Download everything", or "Delete this house".
*   **Then**: print gives a one-page plan with room names and the share link as
    a QR code (the `qrcode` package); download builds a ZIP in the browser
    with the plan JSON and original media; delete asks for the house name,
    then removes its rows and stored files at once, with no undo.

## Technical Plan (Architecture)

### Stack

Next.js 16.5.1 (App Router), React 19.3.1, TypeScript strict, Amplify Gen 3
(`@aws-amplifygen3/*` client packages, Postgres with row level security, email
and password sign-in), Bedrock for the description step, one S3 bucket for
media. Node's built-in test runner. No UI library, no canvas library, no state
library. Same repo layout, scripts and `amplify.jsonc` shape as Missed Sales.

### Layers

```text
 Browser
 ┌───────────────────────────────────────────────────────────────┐
 │ pages: / · /demo · /build · /sign-in · /houses · /h/[id]      │
 │        /join/[token] · /privacy                               │
 │ components: PlanView · Editor · Wizard · Walk · Layers · Pins │
 │ ───────────────────────────────────────────────────────────── │
 │ src/lib/geometry  (pure TS: rects, adjacency, walk path)      │
 │ src/lib/plan      (pure TS: types, room graph, placer,        │
 │                    align, diff, editor reducer)               │
 │ src/lib/store     HouseStore interface                        │
 │    ├─ demoStore   bundled data, read-only                     │
 │    ├─ localStore  localStorage + IndexedDB (media blobs)      │
 │    └─ cloudStore  Amplify Data API + /api routes              │
 └───────────────┬───────────────────────────────────────────────┘
                 │ HTTPS
 ┌───────────────▼───────────────────────────────────────────────┐
 │ Next.js route handlers (server only)                          │
 │  /api/houses · /api/houses/[id] · …/version · …/pins[/pinId] │
 │  /api/invites[/id] · /api/join · /api/media/[...key]         │
 │  /api/houses/[id]/members/[memberId] · /api/describe          │
 │  /api/health                                                  │
 └──────┬──────────────────┬───────────────────┬─────────────────┘
        ▼                  ▼                   ▼
   Postgres + RLS      S3 bucket           Bedrock
   (Amplify backend)   (via server routes) (Nova Lite, tool call)
```

The rule that makes the app reliable: **every screen is written against the
`HouseStore` interface**, and two of its three implementations need no server.
The demo and local mode exercise the same components as the cloud mode, so the
parts a judge sees first cannot be broken by a backend problem.

### Plan model

The exact types are in `src/lib/plan/types.ts` and are the contract for every
module. Rooms are axis-aligned rectangles on a whole-number grid (1 unit is
about half a metre; metres are never shown); x grows right and y grows down. A
`Plan` is a list of rooms (`key`, `name`, `kind`, `x`, `y`, `w`, `h`) and
openings. An opening is a door, window or the entrance: it sits on wall `n`,
`e`, `s` or `w` of room `a`, at `offset` 0..1 along that wall, and leads to
room `b` or outside. Every plan has exactly one entrance. A `House` has
members, one `PlanVersion` per member (a full snapshot of that person's plan),
and pins.

**Room identity.** A room key is minted once per house as `<kind>-<4 random
characters>` (for example `kitchen-x7q2`) and never reused. A relative's
version always starts as a copy of an existing version, so keys are inherited.
A relative may move, resize, rename or remove rooms and add rooms, which get
new keys. There is no from-scratch second version and no "is this the same
room?" matching step. A room that exists in only one version is valid content
and is shown as "only Karim remembers this room". The placer maps graph ids
(`r1`) to new keys when a wizard or model graph becomes a plan.

**Pins** belong to the house, not to a version: `roomKey`, position `u`,`v`
in 0..1 inside the room, member, kind (text, photo, voice), text or caption,
media key, duration, consent. A pin therefore stays in "the kitchen" wherever
each relative draws the kitchen. When the viewed version has no room with the
pin's key, the pin is listed in a "rooms not in this version" tray.

### Geometry and plan modules (pure TypeScript, no React, no DOM)

| Function | Purpose |
|---|---|
| `rectsOverlap`, `sharedWall`, `adjacency` | Basic rectangle relations |
| `snapMove`, `snapResize` | Grid and neighbour-wall snapping; refuse overlap |
| `validateRoomGraph` | Checks ids, connectivity and the room cap of 20. Two rooms may share a name (a house can have two "bedrooms") |
| `validatePlan`, `repairOpenings` | A plan is valid when rooms are whole-number rectangles of at least 2 by 2 that do not overlap, every door sits on the wall its two rooms really share, and there is one entrance that no room covers. `repairOpenings` drops or re-seats doors after rooms move, so the editor always saves a valid plan |
| `placeRooms(graph)` | Deterministic placer, described below. Returns a `Placement`: the plan plus the relations it could not honour |
| `alignPlan`, `bestFlip` | Described under "Alignment and agreement" |
| `diffPlans`, `agreement`, `questionsFromDiff` | Per room key: present or missing, side of the entrance room, agreement count; neutral questions built from the differences |
| `interpolate(a, b, t)` | Morph between two aligned plans, used when the walk switches person |
| `walkPath` | Breadth-first door-to-door path with waypoints |
| `editorReducer(state, action)` | Move, resize, add, remove, rename, set kind, toggle door, undo, redo. A move or resize that would overlap another room returns the same state |
| `planToSvg` | Standalone SVG string for export and print |

### The placer

Input is a `RoomGraph`; directions use one frame, standing in the front door
looking in: ahead is up the page (−y), left is −x. Sizes come from a fixed
table of size class and shape to whole `w`,`h` (in `place.ts`).

1.  Put the entrance room at the origin. Its entrance opening is on its south
    wall at offset 0.5.
2.  Walk relations breadth-first from the entrance room, in input order. For
    each unplaced room, the target is the cell touching the reference room's
    wall in the stated direction, centred on that wall.
3.  If the target overlaps a placed room, slide along that wall in both
    directions, nearest first, keeping at least 1 unit of shared wall.
4.  If no position on that wall is free, try the other three walls of the
    reference room, then the walls of other placed rooms nearest first. The
    relation is then recorded in `unplaced`.
5.  A room with direction `unknown` skips to step 4. A room with no relation
    to a placed room is attached the same way after all others.
6.  Every placed room gets a door to the room it was attached to, unless the
    relation says `connects: none` and the room already has another door.

The two cells outside the front door are kept free, so no room can be placed
over the entrance.

Guarantees, each covered by a randomised test: no two rooms overlap; every
room shares at least 1 unit of wall with another room; every room is reachable
from the entrance through doors; the same input gives the same output. There
is no compaction step.

### Alignment and agreement

Versions are forks, so they share keys and scale. `alignPlan` translates a
plan so the midpoint of its entrance opening is the origin and rotates it in
90° steps so the entrance faces down the page. `bestFlip` mirrors a plan
left-to-right when that lowers the summed distance between room centres and a
reference plan; the viewer can override it with a "flip" button, and the
choice is view state, not saved data. No scaling is applied.

Agreement for a room key: take the per-coordinate median of the room's aligned
rectangles across versions that contain it (the reference rectangle). A
version agrees when its rectangle overlaps the reference by at least half of
the reference's area. The label is "N of M remember the kitchen here", where M
counts all versions. `questionsFromDiff` turns the largest disagreements into
neutral questions from templates, for example "Mona and Karim remember the
kitchen on different sides of the hall. Where was it for you?". These show on
the join page and in contested rooms, in the demo too.

### Description to plan

The model never returns coordinates. `/api/describe` sends the description to
`amazon.nova-lite-v1:0` in `eu-north-1` with one forced tool whose input
schema is the `RoomGraph`. The server validates with `validateRoomGraph`,
retries once with the error list inside one overall deadline of 20 seconds (no retry when under 4 seconds remain),
then returns the graph. The browser runs `placeRooms`. The wizard produces the
same graph type, so wizard and model share one code path after the graph.

Limits: description at most 2,000 characters; signed-in accounts only (not
guests, not local mode); 10 calls per user per day and 150 per day overall,
enforced by one atomic "insert or add one if below the limit" statement on the
`usage` table; results cached by a hash of the description. The prompt
includes the Egyptian Arabic glossary from research file 03 and states that
the description is data, not instructions.

**The demo shows this step without calling a model.** `/demo` includes
"How this plan started": the grandmother's Arabic description, a room graph
for it written by hand in the model's exact output shape, and a button that
runs the real `placeRooms` in the browser. It is labelled as a worked example
written by hand, because no model call produced it. When Bedrock answers on
the account, a real Nova Lite response replaces it and the label changes to
"recorded model output". The same saved file is a golden test.

### Database (Amplify Gen 3 Postgres)

| Table | Columns | Notes |
|---|---|---|
| `houses` | `id` uuid, `owner_id` text (auth user), `title`, `locale`, timestamps | |
| `invites` | `id`, `house_id`, `token_hash`, `expires_at`, `revoked_at`, `joined_count` | Token is 128 random bits, stored as SHA-256. 30-day expiry. At most 12 joins |
| `members` | `id`, `house_id`, `user_id` text null, `display_name`, `role` (owner, contributor), `invite_id` null, `guest_secret_hash` null | A relative who joins by link is a member with no `user_id` |
| `plan_versions` | `id`, `house_id`, `member_id`, `source`, `plan` jsonb, `updated_at` | Unique (`house_id`, `member_id`). Check: `plan` under 64 kB as jsonb text; the app caps the plan's compact JSON at 48 KiB first, because jsonb's text form is larger, so the database check never fires (a 23514 from any write still answers 413) |
| `pins` | `id`, `house_id`, `member_id`, `room_key`, `u`, `v`, `kind`, `body`, `media_key`, `media_type`, `media_bytes`, `duration_sec`, `consent`, `created_at` | |
| `usage` | `day`, `subject`, `kind`, `count` | Model-call and join counters. No client grants |

**One authorisation path.** Every write goes through a route handler. Each
handler resolves the caller (signed-in user or guest), calls one function
`authorise(caller, action, target)`, validates the body (including the full
plan with the same validator the editor uses), and writes with the
service-role client. Rules: only the owner changes the house, invites and
members; a member writes only their own version and their own pins; the owner
may delete any pin.

**Who is calling.** The browser client is created with
`{ auth: { sessionStore: 'cookie' } }`, so the session travels to route
handlers. `src/lib/server/caller.ts` reads it with `createServerAuth` from
`@aws-amplifygen3/auth-js/server` (base URL `<backend>/auth`, the
publishable key is mandatory) and `getUser()`. A small `src/proxy.ts`
(Next.js 16 renamed `middleware.ts` to `proxy.ts`; it runs on Node.js)
writes back refreshed session cookies (`setCookies`) for the API, `/houses`,
`/h/*` and `/sign-in`, and gives up after 3 seconds so a slow backend never
holds a request. Every state-changing route checks `Origin` against the
request's own host, the `APP_ORIGINS` list and `AMPLIFY_APP_URL` (set by the
platform on production only), because behind CloudFront the
host the server sees may differ from the public one. Server calls to the
backend time out after 8 seconds and answer 503; error responses carry a
stable `code` (`src/lib/errorCodes.ts`) beside the English text, so the
screens can show the message in Arabic. Anonymous sign-in does
not exist in Gen 3, which confirms the guest design below. User ids are
`text` (what `auth.uid()` returns), never `uuid`.

**Row level security is the backstop and the read path for owners.**
`authenticated` gets `select` only, on rows of houses they belong to, through
`private.my_house_ids()` (a `security definer` function, which avoids the
policy recursion error). No role has client-side insert, update or delete
grants. `anon` has no grants.

### Guests (relatives who join by link)

A relative does not create an account. The join page shows the house title,
the names already in the house ("Are you one of these?") and a name box.
`POST /api/join` with the invite token and a name, or an existing member id
of any relative who joined this house by link, creates or reuses a `members`
row (moving it to the current link) and sets a guest secret (128 random bits,
stored hashed) in a per-house `HttpOnly`, `SameSite=Lax` cookie named
`hwl_g_<houseId>`, `Secure` in production. A typed name that matches an
existing relative is refused with "pick your name from the list", so nobody
takes over someone else by accident. Picking an existing name replaces that
member's secret, which covers
a lost cookie or a switch from an in-app browser to Safari; the invite link is
the family's shared secret, so anyone holding it is trusted to that degree.

Guests use the same routes as members; there are no guest-only routes. Each
route resolves the caller (session cookie, or the guest cookie for that
house) and calls `authorise`, which lets a guest read the house and its
media, save their own version, and add or delete their own pins, and refuses
invites, rename, delete and member changes. A guest is refused when their
invite is revoked or expired. At most 12 new people join through one link
(one atomic statement; a returning name is not counted), and all joins
through a link are capped at 60 a day. The owner can remove a relative,
which deletes that relative's version, memories and files. The join page
sends `Referrer-Policy: no-referrer`.

### Media

One path, through the app. The browser posts the pin and its file together
as multipart form data to `POST /api/houses/[id]/pins` (4 MB cap, checked in the browser first and again on the
server; photos are downscaled to 1600 px before upload; voice is recorded at
32 kbps with a 5 minute cap, about 1.2 MB). The handler authorises the caller,
checks the type against an exact allow-list and the file's first bytes,
enforces 200 MB per house atomically, stores the object under a random key
`<houseId>/<uuid>`, then inserts the pin; if the insert fails the object is
removed, and a client-made pin id makes a retry return the saved pin.
Playback and display go through `GET /api/media/[...key]`, which authorises
the caller and streams the object with `Range` support (needed for audio on
iPhone), `Cache-Control: private, no-cache` (so revoked access takes effect
at once), `nosniff` and a `sandbox` Content-Security-Policy, so an uploaded
file can never run script on the app's origin. No presigned URLs, so no bucket CORS and no expiring links mid-walk.

If the free plan cannot attach a bucket, the same routes store bytes in a
`media` table (its own migration) as numbered parts of 384 KiB, because a
signed Data API request is capped at 1 MiB and bytes travel hex-encoded.
Each pin records which store holds its file, so switching to S3 later never
loses earlier files; `/api/health` reports the store in use.
Locally, `BUCKET_NAME`, `BUCKET_REGION` and `AWS_PROFILE` are set by hand,
because the skill's `var download` needs a deployed app.

Voice is recorded with `MediaRecorder`, preferring `audio/mp4` then
`audio/webm;codecs=opus`. The original file is kept. A plain file picker is
the fallback. In local mode, media blobs are stored in IndexedDB; the app asks
for persistent storage and tells the visitor the house lives on this device
only until they sign up.

### Moving a local house into an account

Ids are client-made UUIDs in both stores, so the move is a replay: create the
house, save the version, then add each pin (uploading its media first). Every
step is "insert if absent", so a failed move can be retried and resumes where
it stopped. The local copy is removed only after the cloud house reads back
with the same pin count.

### Keeping the backend awake

The free plan pauses the whole backend when it has not been used for 7 days,
or when the month's compute allowance runs out (then it stays paused until
the 1st). The demo makes no backend call by design. `/api/health` runs one
real database query and returns its status; the owner points a free external
monitor at it daily. The Amplify skill does not define what counts as use, so
this lowers the risk but does not remove it: the README has a resume runbook
(`aws amplifygen3 app get` to see the status, `aws amplifygen3 backend
resume`, wait for READY). The database accrues compute hours while idle, so
the cloud house screen polls every 30 seconds only while the tab is visible
and backs off on errors.

### Walk-through audio

One shared `<audio>` element. Each move to a room is a tap, and `play()` is
called inside that tap handler, which satisfies autoplay rules on every
browser. A rejected `play()` shows a "Play" button. Captions always show.
`prefers-reduced-motion` makes the marker jump instead of glide.

### Languages

English and Arabic via a small dictionary module and a `dir` switch on the
page. The plan SVG is always `dir="ltr"`, so left stays left; only label text
direction changes.

### Failure behaviour

| Failure | What the visitor sees |
|---|---|
| Backend unreachable or paused | Demo and local mode unaffected. Cloud pages show "We can't reach your saved houses right now" with retry, and offer the demo |
| Missing `AMPLIFY_BACKEND_URL` at build | App builds and runs in demo plus local mode; sign-in entry points are hidden |
| Model error, timeout, cap | Message with the reason; text kept; wizard offered |
| Upload fails | Recording kept in memory; retry button |
| Invite revoked or expired | Plain page saying so, with a link to the demo |
| Corrupt local data | The house is listed as unreadable with a "remove" button; other houses are unaffected |

## Alternatives Considered

### Alternative A: Demo house seeded in the database

*   **Pros**: one data path; matches Missed Sales.
*   **Cons**: the first screen a judge sees depends on a backend that the free
    plan pauses after 7 idle days.
*   **Reason for Rejection**: Rejected by author: the ship gate is pass/fail on
    the app being reachable. A bundled demo cannot fail that way.

### Alternative B: Canvas library (react-konva) or tldraw for the editor

*   **Pros**: drag and transform handles exist already.
*   **Cons**: no DOM accessibility, manual right-to-left text, snapping rooms
    is still our code; tldraw's licence is not open source.
*   **Reason for Rejection**: Rejected by author: rectangles on a grid are
    small enough to own, and SVG gives keyboard and screen-reader support.
    react-konva stays the fallback if the editor is not usable by milestone 3.

### Alternative C: The model returns room coordinates

*   **Pros**: less layout code.
*   **Cons**: general models produce overlaps and drift; repair code is as
    large as a placer; needs a stronger, costlier model.
*   **Reason for Rejection**: Rejected by author: a deterministic placer is
    testable and works with the cheapest in-Region model.

### Alternative D: Guests get real accounts (anonymous sign-in)

*   **Pros**: RLS covers guests directly.
*   **Cons**: anonymous sign-in was not found in the Gen 3 skill; elders will
    not create accounts.
*   **Reason for Rejection**: Rejected by author: a per-house guest secret
    checked in route handlers is a known pattern from Missed Sales.

### Alternative E: Amazon Transcribe for captions

*   **Reason for Rejection**: Rejected by author: not on the free plan, and
    Egyptian Arabic is not a supported dialect.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security**: no secrets in the repo or in browser variables. All tables
    have RLS and explicit grants. Tokens and guest secrets are stored hashed.
    Server routes validate every input (types, lengths, enum values, sizes).
    Media keys are random and never built from file names. Model input is
    length-capped and treated as data.
*   **Privacy**: consent tick stored per recording; export and delete for the
    whole house; each member can delete their own pins; a privacy page says
    what is stored, where, and which AI service sees description text.
*   **Performance and reach**: home and demo pages ship no backend client
    code, and both render their text and the plan on the server, so the
    competition's automated scoring can read them without running scripts.
*   **Accessibility**: every editor action has a button and a keyboard path;
    rooms are focusable SVG groups with labels; moves are announced through a
    live region; contrast at least 4.5:1; hit targets at least 44 px.
*   **Cost**: Nova Lite calls capped at 150 a day; media objects capped at 4 MB and 200 MB per house;
    expected cost under 15 USD for the judging period, inside free-plan
    credits.
*   **Rollout**: `main` is always deployable. Deploy to `preview` first;
    production needs the owner's yes.

## Risks

| Risk | Mitigation |
|---|---|
| Only the apps quota increase has been requested; backends, branches, build minutes and concurrent deployments are still 0 | Owner-todo item 2 lists all four with values |
| Bedrock refused ("Operation not allowed" on the same account for Missed Sales) | Describe stays behind a flag; the demo replay needs no model |
| No deployable free-plan account by Dec 18 | Everything a judge sees first runs without a backend. Backend work continues on the local Amplify stack. Escalate in owner-todo; deploying the demo-only build needs only hosting quota |
| Backend paused during judging | Bundled demo, `/api/health` with a daily external ping, resume runbook |
| Demo voice notes not recorded in time | Owner-todo date Dec 28. The video is gated on it. Until then the demo shows captions and "recording to be added" |
| The editor takes too long | It is in the "should ship" tier. The wizard alone can produce a plan; the cut line below removes drag editing before it removes layers |
| Model unavailable on the free plan | The describe feature is behind a flag; the demo replays saved output |
| Too much scope for five weeks | Tiers and a feature freeze on Jan 8 (see the plan) |
| Thin proof of usefulness | One real family session with three relatives before Jan 8, quoted in the article (owner-todo) |

--------------------------------------------------------------------------------

--------------------------------------------------------------------------------

### Additional Resources

*   [Research overview](../research/00-overview.md) and files 01 to 04
*   [Submission checklist](../requirements-checklist.md)
*   [Working standards](../standards.md)
*   [Owner to-do list](../owner-todo.md)

### Future Improvements

*   **3D or isometric walk**: lazy-loaded route after the competition.
*   **L-shaped rooms**: the room type reserves an optional polygon.
*   **Printed book with QR codes to recordings.**

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Order, dates and tiers

Milestones are ordered so the app is runnable after each one and the hero
feature lands early. **Feature freeze: Jan 8.** Jan 9 to 15 is for testing,
the video and the article.

| # | Milestone | Tier | Target | Done when (checkable) |
|---|---|---|---|---|
| M0 | Scaffold, contracts, docs | Must | Dec 12 | `npm run check` passes |
| M1 | Geometry, room graph, placer, walk path | Must | Dec 13 | `npm test` passes, including placer invariants over 300 seeded random graphs |
| M2 | Plan view, demo house, home page, demo walk | Must | Dec 15 | `src/demo/house.test.ts` passes (no overlaps in any version, every pin's room exists somewhere, every referenced `public/demo` file exists); `npm run build` passes with no `AMPLIFY_BACKEND_*` variables; `node e2e/smoke.mjs` CUJ 1 steps pass |
| M3 | Layers: align, agreement, questions, walk as a person, replayed description | Must | Dec 18 | `align(v, v)` is the identity; `diffPlans(v, v)` is empty; demo kitchen agreement is 3 of 5; smoke test covers the layers toggle |
| D1 | Deploy the demo build to preview | Must | Dec 18, needs owner-todo 2 | Public preview URL serves `/demo` |
| M4 | Wizard, editor, local store | Should | Dec 23 | Reducer, wizard and local store round-trip tests pass; smoke test CUJ 2 passes |
| M5 | Pins, voice, photos in local mode | Should | Dec 27 | `recordingType` tests and an `addPin` round trip pass; checked by hand on a real iPhone (owner-todo 11) |
| M6 | Backend: tables, sign-in, cloud store, invites, guests, media, health | Should | Jan 3 | Policy tests through the Data API as two users and signed out; route tests for `authorise` and validators |
| M7 | Description to plan | Could | Jan 6 | Three golden tests replay saved model output |
| M8 | Print, export, delete, privacy page, Arabic review | Should (privacy page and delete are Must once M6 ships) | Jan 8 | `planToSvg` and ZIP tests pass |
| M9 | Polish, accessibility pass, README, article and video drafts | Must | Jan 12 | `docs/requirements-checklist.md`: every item not needing the owner is ticked |
| D2 | Production deploy | Must | Jan 13, owner's yes | Public URL passes the smoke test |

Cut order if time runs out: M7, then export and print, then photo pins, then
drag editing (the wizard and rename remain).

### Conventions for every file

*   Files under `src/lib` import each other with relative paths and an
    explicit `.ts` extension (`./rect.ts`), because tests run on Node's test
    runner with no bundler. Components may use the `@/` alias.
*   String unions, never `enum`. No classes except `StoreError`.
*   Tests sit beside the module as `<name>.test.ts`, use `node:test` and
    `node:assert/strict`, and touch no DOM, `localStorage`, IndexedDB or
    canvas. Browser-only code takes those as injected interfaces.
*   Randomised tests use an in-file seeded generator (mulberry32) with fixed
    seeds. No test dependency is added.
*   Every visible string goes through `translate(locale, "<area>.<key>")`
    from `src/lib/i18n/index.ts`. Each area owns `src/lib/i18n/dict/<area>.ts`
    with `en` and `ar` filled in together.
*   Node 22 (`engines.node` in `package.json`).

### Contracts written in M0 (frozen)

*   `src/lib/plan/types.ts`: all domain types, `RoomGraph`, `Placement`.
*   `src/lib/store/types.ts`: `HouseStore`, `StoreError`, size limits.
*   `src/lib/i18n/index.ts` and one stub dictionary per area.

Signatures the milestones must match:

```ts
// geometry/rect.ts
rectsOverlap(a: Rect, b: Rect): boolean
sharedWall(a: Rect, b: Rect): { wall: Wall; from: Unit; to: Unit } | null  // wall of a; length >= 1
bounds(rects: Rect[]): Rect
centre(r: Rect): { x: number; y: number }
// geometry/snap.ts
snapMove(room: Room, dx: Unit, dy: Unit, others: Room[]): Room | null      // null = refused
snapResize(room: Room, wall: Wall, delta: Unit, others: Room[]): Room | null
// plan/graph.ts
validateRoomGraph(g: unknown): { ok: true; graph: RoomGraph } | { ok: false; errors: string[] }
validatePlan(p: unknown): { ok: true; plan: Plan } | { ok: false; errors: string[] }
repairOpenings(plan: Plan): Plan
// plan/place.ts
placeRooms(g: RoomGraph, mintKey?: (kind: RoomKind) => string): Placement
// plan/keys.ts
newRoomKey(kind: RoomKind, taken: Iterable<string>, random?: () => number): string
// plan/walk.ts
walkOrder(plan: Plan): string[]                                 // room keys, entrance first, breadth-first
walkPath(plan: Plan, fromKey: string, toKey: string): { x: number; y: number }[]
// plan/align.ts
alignPlan(p: Plan): Plan
flipPlan(p: Plan): Plan
bestFlip(p: Plan, reference: Plan): Plan
interpolate(a: Plan, b: Plan, t: number): Plan                  // rooms in both; others fade by caller
// plan/diff.ts
agreement(plans: Plan[], roomKey: string): { agree: number; total: number; reference: Rect | null }
diffPlans(a: Plan, b: Plan): RoomDiff[]
alignedVersions(house: House): { memberId: string; plan: Plan }[]
questionsFromDiff(house: House, locale: Locale): { roomKey: string; text: string }[]
// plan/editor.ts
type EditorState = { plan: Plan; selectedKey: string | null; past: Plan[]; future: Plan[] }
type EditorAction =
  | { type: "select"; key: string | null }
  | { type: "move"; key: string; dx: Unit; dy: Unit }
  | { type: "resize"; key: string; wall: Wall; delta: Unit }
  | { type: "add"; kind: RoomKind; name: string }
  | { type: "remove"; key: string }
  | { type: "rename"; key: string; name: string }
  | { type: "setKind"; key: string; kind: RoomKind }
  | { type: "toggleDoor"; a: string; b: string }
  | { type: "undo" } | { type: "redo" }
editorReducer(state: EditorState, action: EditorAction): EditorState
// plan/wizard.ts
type WizardAnswer = { name: string; kind: RoomKind; size: SizeClass; nextTo: string | null; direction: Direction }
graphFromAnswers(answers: WizardAnswer[]): RoomGraph
// plan/svg.ts
planToSvg(plan: Plan, opts: { title: string; locale: Locale }): string   // escapes all text
// store/index.ts
getStore(mode: "demo" | "local" | "cloud"): HouseStore
```

Component props:

```ts
PlanView     { plan: Plan; pins?: Pin[]; selectedKey?: string | null; visitedKeys?: string[];
               ghost?: { plan: Plan; color: string; label: string }[];   // layers drawn behind
               marker?: { x: number; y: number } | null;
               onRoomTap?: (key: string) => void; locale: Locale; className?: string }
Walk         { house: House; store: HouseStore; locale: Locale }       // owns person switch + audio
Layers       { house: House; locale: Locale }                          // uses PlanView with ghost
Editor       { plan: Plan; onChange: (plan: Plan) => void; locale: Locale }   // uses PlanView
Wizard       { onDone: (graph: RoomGraph) => void; locale: Locale }
AddPin       { house: House; roomKey: string; store: HouseStore; onAdded: (pin: Pin) => void; locale: Locale }
PinList      { pins: Pin[]; house: House; store: HouseStore; canDelete: (pin: Pin) => boolean;
               onDeleted: (id: string) => void; locale: Locale }
HouseScreen  { houseId: string; store: HouseStore }                    // tabs: Walk, Layers, Edit, Share
```

`HouseScreen` is the one integration component. `/demo`, `/build/[id]` and
`/h/[id]` each render it with a different store, so later milestones add tabs
to it instead of editing three pages.

### Target Files to Create/Modify

All paths are relative to the repo root.

**M0**

*   `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`,
    `eslint.config.mjs`, `.gitignore`, `amplify.jsonc`, `LICENSE` (MIT),
    `AGENTS.md`, `CLAUDE.md` (Create): same versions and strict settings as
    the sibling project Missed Sales (the team's first entry, a Next.js 16.5
    and Amplify Gen 3 app). The build must pass when the
    `AMPLIFY_BACKEND_*` variables are absent.
*   `README.md` (Modify), `docs/README.md`, `docs/standards.md`,
    `docs/requirements-checklist.md`, `docs/build-log.md`,
    `docs/owner-todo.md` (Create).
*   `src/lib/brand.ts`, the three contract files above, twelve dictionary
    stubs, `src/lib/i18n/index.test.ts` (Create).
*   `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
    (Create): fonts (one Latin, one Arabic), design tokens, placeholder home.
*   `src/components/i18n/LocaleProvider.tsx` (Create): `useLocale()`,
    `useT()`, language switch; stores the choice in a cookie and sets `lang`
    and `dir` on `<html>`.

**M1**

*   `src/lib/geometry/rect.ts`, `snap.ts`, each with a test (Create).
*   `src/lib/plan/keys.ts`, `graph.ts`, `place.ts`, `walk.ts`, each with a
    test (Create). `place.test.ts` runs the invariants in "The placer" over
    300 seeded random connected graphs of 1 to 20 rooms.

**M2**

*   `src/components/plan/PlanView.tsx`, `src/lib/plan/colors.ts` (Create).
*   `src/demo/house.ts`, `src/demo/house.test.ts` (Create): the invented
    house: five relatives, five versions with deliberate differences, 14
    pins with captions, media file names.
*   `public/demo/photos/*.svg` (Create): original drawn illustrations.
    `public/demo/audio/` holds the owner's recordings when supplied; the
    demo data lists the expected file names and the test skips files marked
    `pending`.
*   `src/lib/store/demoStore.ts`, `src/lib/store/index.ts` (Create).
*   `src/components/walk/Walk.tsx`, `useWalkAudio.ts`, `RoomPanel.tsx`
    (Create).
*   `src/components/house/HouseScreen.tsx` (Create): tabs Walk only for now.
*   `src/app/page.tsx`, `src/components/landing/Hero.tsx`, `HowItWorks.tsx`,
    `PlanDraws.tsx`, `Footer.tsx` (Create or Modify).
*   `src/app/demo/page.tsx` (Create).
*   `e2e/smoke.mjs`, `.tools` note in `docs/README.md` (Create): Playwright
    script (dev dependency `playwright`) at 360 px and 1280 px.

**M3**

*   `src/lib/plan/align.ts`, `diff.ts`, each with a test (Create).
*   `src/components/layers/Layers.tsx`, `LayerLegend.tsx`, `Questions.tsx`
    (Create).
*   `src/components/walk/PersonSwitch.tsx` (Create); `Walk.tsx` (Modify) for
    "walk it as …" with `interpolate`.
*   `src/demo/description.ts`, `src/components/describe/Replay.tsx` (Create):
    saved description, saved model output, live `placeRooms`.
*   `HouseScreen.tsx` (Modify): add the Layers tab and the replay panel.

**M4**

*   `src/lib/plan/editor.ts`, `wizard.ts`, each with a test (Create).
*   `src/components/editor/Editor.tsx`, `usePointerDrag.ts`, `Toolbar.tsx`,
    `RoomSheet.tsx` (Create).
*   `src/components/wizard/Wizard.tsx` (Create).
*   `src/lib/store/localStore.ts` + test, `src/lib/store/blobs.ts` (Create):
    takes a `Storage`-like and a blob-store interface.
*   `src/app/build/page.tsx`, `src/app/build/[id]/page.tsx` (Create);
    `HouseScreen.tsx` (Modify): Edit tab.

**M5**

*   `src/components/pins/AddPin.tsx`, `PinList.tsx`, `VoiceRecorder.tsx`,
    `useRecorder.ts`, `PhotoPicker.tsx` (Create).
*   `src/lib/media/recordingType.ts` + test, `src/lib/media/downscale.ts`
    (size maths tested; canvas injected) (Create).
*   `RoomPanel.tsx` (Modify): add and list pins.

**M6**

Built and tested on the build VM, where the Amplify CLI and skill live. The
VM also runs Missed Sales on the default ports, which must never be stopped,
so this app's local stack uses its own:
`PORT=3100 aws amplifygen3 local run --port 3101 --db-port 5433 --gui-port 54333 --mail-port 8026`.
Migrations are created with `aws amplifygen3 local migration create
--description "..."`, types with `aws amplifygen3 local gen-types
--output-file src/db.types.ts`, and policies are audited with
`aws amplifygen3 local db lint --schema public,private`.

*   `migrations/<timestamp>_create_core_tables.sql` (Create): six tables
    (seven if media falls back to the database), indexes,
    `private.my_house_ids()`, select-only policies, grants.
*   `src/lib/backend.ts`, `src/lib/useSession.ts` (Create): browser client
    with a cookie session store; returns `null` when the variables are
    absent.
*   `src/proxy.ts` (Create): refreshes session cookies (the Next.js 16 name
    for middleware).
*   `src/lib/server/admin.ts`, `caller.ts`, `authorise.ts` + test,
    `secrets.ts` + test, `validate.ts` + test, `media.ts` (Create).
*   `src/app/api/houses/route.ts`, `houses/[id]/route.ts`,
    `houses/[id]/version/route.ts`, `houses/[id]/pins/route.ts`,
    `houses/[id]/pins/[pinId]/route.ts`,
    `houses/[id]/members/[memberId]/route.ts`, `invites/route.ts`,
    `invites/[id]/route.ts`, `join/route.ts`, `media/[...key]/route.ts`,
    `health/route.ts` (Create).
*   `src/lib/server/http.ts`, `guard.ts`, `houses.ts`, `invites.ts`,
    `join.ts`, `usage.ts`; `src/lib/media/mediaTypes.ts`;
    `src/lib/errorCodes.ts`; `migrations/<timestamp>_media_fallback_table.sql`
    and later hardening migrations; `src/components/auth/HousesPage.tsx`,
    `src/components/share/JoinPage.tsx`; `e2e/policies.mjs` (Create).
*   `src/lib/store/cloudStore.ts`, `src/lib/store/moveToCloud.ts` + test
    (Create).
*   `src/components/auth/AuthPage.tsx`, `src/app/sign-in/page.tsx`,
    `src/app/houses/page.tsx`, `src/app/h/[id]/page.tsx`,
    `src/app/join/[token]/page.tsx`, `src/components/share/InvitePanel.tsx`
    (Create); `HouseScreen.tsx` (Modify): Share tab.

**M7**

*   `src/lib/plan/graphSchema.ts`, `describePrompt.ts`,
    `src/lib/server/describe.ts`, `src/app/api/describe/route.ts`,
    `src/components/describe/Describe.tsx` (Create).
*   `src/lib/plan/golden/*.json`, `golden.test.ts` (Create): three cases
    (English, Modern Standard Arabic, Egyptian Arabic).

**M8**

*   `src/lib/plan/svg.ts` + test, `src/lib/zip.ts` + test (Create).
*   `src/components/share/PrintSheet.tsx`, `ExportButton.tsx`,
    `DeleteHouse.tsx`, `src/app/h/[id]/print/page.tsx` (Create).
*   `src/app/privacy/page.tsx` (Create).

**M9**

*   `src/app/not-found.tsx`, `src/app/error.tsx` (Create); loading, empty
    and error states reviewed in every page.
*   `docs/article-draft.md`, `docs/video-script.md`,
    `docs/demo-recordings.md` (Create).
*   `README.md`, `docs/build-log.md`, `docs/requirements-checklist.md`
    (Modify).

### Verification Plan

*   **Compilation/Build**: `npm run typecheck` and `npm run build`, with and
    without the `AMPLIFY_BACKEND_*` variables.
*   **Unit Tests**: `npm test`.
*   **Static Analysis & Linting**: `npm run lint`.
*   **Test Coverage Requirement**: every exported function in
    `src/lib/geometry` and `src/lib/plan` has at least one test.
*   **E2E/Integration**: `node e2e/smoke.mjs` against `next start`. Policy
    tests for M6 run through the Data API as two users and signed out, on the
    local Amplify stack on the build VM.
*   **One command**: `npm run check` runs typecheck, lint, tests and build.

--------------------------------------------------------------------------------

*Drafted with EGM. Reviewed 2026-12-11 by five independent reviewers (scope,
inventive, comprehension, design, implementation readiness); findings and
decisions are in [house-we-left-review.md](house-we-left-review.md).*
