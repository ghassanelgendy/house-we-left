<div align="center">

# The House We Left

**The house is gone. Walk through it.**

A family rebuilds a home that no longer exists: one floor plan, everyone's
version of it, and their memories in the rooms.

[**Walk through the example house**](https://house-we-left.amplify.app/demo) (no sign-up)
&nbsp;·&nbsp; [Live app](https://house-we-left.amplify.app)
&nbsp;·&nbsp; [Architecture](#architecture-on-aws)
&nbsp;·&nbsp; [Run it](#run-it)
<!-- Owner: add the video and article links here before submitting. -->

AWS Amplify your Ideas competition · `#personal-expression` · AWS Amplify Gen 3 · MIT

</div>

![The front page: Teta Aida's house drawn as a floor plan beside the headline "The house is gone. Walk through it."](docs/images/landing.jpg)

## Why

Houses get sold, pulled down, or left behind in another country. Nobody kept a
floor plan, and each person remembers it a little differently: the kitchen was
on the left, no, on the right. Most tools would ask who is correct.

**This one keeps every version.** Each relative draws the house as they remember
it, the app lines the plans up on the front door, and "3 of 5 remember the
kitchen here" becomes the start of a conversation instead of an argument.

It is for the grandchild whose grandparents' home is gone, while someone who
lived there can still describe it.

## Try it in two minutes

1.  **[Walk](https://house-we-left.amplify.app/demo)** from the front door, room
    by room, and read what each relative left there. Then pick Karim: the walls
    move to where he remembers them.
2.  **Layers** puts five versions over one plan. Tap the kitchen to see who
    disagrees, and the pantry that only Teta (grandma) Aida remembers.
3.  **[Draw your own](https://house-we-left.amplify.app/build)**: answer a few
    questions, then drag the walls. No account; it stays in your browser.
4.  **Sign in to share it.** A relative opens your link or QR code, types a name,
    and is in. No account for them either. A link lasts 30 days and lets in 12
    people.

| Walk | Layers | Arabic, right to left |
| :---: | :---: | :---: |
| <img src="docs/images/phone-walk.jpg" width="220" alt="On a phone: standing in the kitchen of the example house, with Teta Aida's memory of cardamom coffee"> | <img src="docs/images/layers.jpg" width="440" alt="Five relatives' outlines over one floor plan. The kitchen is chosen: 3 of 5 remember it here, Karim and Laila remember it somewhere else"> | <img src="docs/images/phone-arabic.jpg" width="220" alt="The same screen in Arabic, laid out right to left while the plan keeps its true orientation"> |

The example family is invented, so its memories are written ones, and your device
can read them aloud. In your own house, relatives record their own voices.

## What it does

| | |
| --- | --- |
| **Walk** | Step through the doors and read, see and hear the notes, photos and recordings each relative pinned there. |
| **Layers** | Every version at once, who agrees on which room, and questions to ask on the next family call. |
| **Build** | Answer questions, or describe the house in words and let Amazon Bedrock list the rooms. Then drag, resize, rename, undo, by touch or keyboard. |
| **Share** | Invite links with a QR code and a 5-digit house code, which can be switched off; relatives join with only a name. A code can be guessed, so it only lets someone new in, never into a relative's place. |
| **Chat** | One family chat with unread counts and "Seen by". |
| **Eight languages** | English, Arabic, Spanish, French, Turkish, Persian, Urdu and Hindi, right to left where needed. |
| **Keep** | Print one A4 page, download everything as a ZIP, or delete the house for good. |

Four rules hold everywhere. A voice note needs a tick that the speaker agreed.
Differing memories are attributed, never corrected. Anything a model produces is
labelled a first guess. Everyone in
the house can download all of it, and the owner can delete it for good.

## Architecture on AWS

![AWS architecture diagram: a family reaches Amazon CloudFront, protected by AWS WAF, then Amplify Hosting in eu-north-1, which uses Amplify Auth, Amplify Postgres with row level security and Amazon Bedrock. Amazon S3 is optional and not attached. A developer deploys with the AWS CLI to preview, then production.](docs/images/aws-architecture.svg)

1.  The browser asks CloudFront, with AWS managed WAF rules in front.
2.  Amplify Hosting serves the front page (in all eight languages), the example house, sign-in and join as prerendered pages; `/api`, private houses and a few small pages run on the server.
3.  Each API route finds out who is asking: the owner (signed in) or a relative (a guest with an invite cookie).
4.  The server loads only the facts it needs to decide (owner, relatives, links). `authorise(caller, action, target)` decides, and only then is anything in the house returned or changed. The server's own database client bypasses row level security, so every house request goes through this check. Row level security guards the other door: anyone who calls the database directly.
5.  For "Describe your house", Nova Lite returns a list of rooms and how they connect. **The model never draws a wall:** plain, tested code places the rooms, so they cannot overlap.

### Inside the app

![Detail: the browser's three stores, the Next.js routes, and the Amplify Auth, Postgres, optional S3 and Bedrock services they call](docs/images/architecture.svg)

Every screen reads a house through one interface (`HouseStore`) with three
implementations: the bundled example (`demoStore`), a house in this browser
(`localStore`) and a house in the cloud (`cloudStore`, which calls `/api`). Rooms
are rectangles on a whole-number grid, so every plan rule is testable without a
browser.

**One path for permissions.** Every route that shows or
changes a house goes through `authorise(caller, action, target)`; joining and
"Describe your house" have their own checks. The caller is the owner (signed in)
or a relative (a guest with an invite cookie). Row level
security covers direct calls to the database, where a signed-in person can read
only their own houses, and the chat tables have no client
grant at all: only the server, after `authorise`, can read or write them.

### From words to rooms

```mermaid
sequenceDiagram
    actor P as Signed-in person
    participant A as /api/describe
    participant D as Amplify Postgres
    participant B as Bedrock Nova Lite
    participant C as Our code
    P->>A: "On your left, the kitchen..."
    A->>D: Count this try (10 a person, 150 in all, per day)
    A->>B: Converse API, one tool: list the rooms
    B-->>A: Rooms and how they connect, no coordinates
    A->>C: Check the list
    C-->>P: Place the rooms on the grid, none overlapping
    P->>P: Correct the first guess by hand
```

### What the database holds

```mermaid
erDiagram
    USER ||--o{ HOUSES : owns
    HOUSES ||--o{ INVITES : "is shared by"
    HOUSES ||--o{ MEMBERS : "is remembered by"
    INVITES |o--o{ MEMBERS : "lets in"
    MEMBERS ||--o| PLAN_VERSIONS : "draws their own"
    MEMBERS ||--o{ PINS : "leaves memories"
    HOUSES ||--o{ MEDIA : "keeps photos and voices"
    MEMBERS ||--o{ ROOM_MESSAGES : writes
    MEMBERS ||--o| CHAT_READS : "has read up to"
```

Each person has a plan row of their own (one per house, enforced by the
database), so versions sit side by side instead of replacing each other. A `usage` table counts daily limits.

### How a chat line travels

![Sequence: a message shows at once, is stored, appears once as a pop-up for the other person, and their reading becomes "Seen by" for the sender](docs/images/chat-flow.svg)

Chat uses short polling (3 s while the chat is open, 6 s while closed, and only
while the tab is visible) instead of websockets, which keeps it inside the free
plan. Lines carry a client-made id, so a retry never duplicates one.

### How Amplify is used

| Amplify piece | Used for |
| --- | --- |
| Hosting | The Next.js 16 app (prerendered pages and server route handlers), CloudFront and the managed firewall in front, Region `eu-north-1`. |
| Postgres + RLS + migrations | Houses, versions, pins, members, chat lines and read marks. Every table has row level security; every change is a file in `migrations/`, applied by the deploy. |
| Email sign-in | Accounts for people who share a house; invited relatives join as guests. |
| Media | Photos and recordings sit in Postgres today, served only through the app. The code also supports a private S3 bucket; none is attached. |
| Bedrock integration + `var set` | "Describe your house" via `amazon.nova-lite-v1:0` (verified for English and Arabic); on in the live app for signed-in people, off in a fresh deploy until `DESCRIBE_ENABLED` is set. |
| Preview environment | Every schema change was deployed and linted on `preview` before production. |
| The AWS Amplify & Bedrock skills (AWS Agent Toolkit) | Used throughout the build for Amplify Gen 3 and Bedrock Converse decisions; see [docs/agent-toolkit-proof.md](docs/agent-toolkit-proof.md) and [docs/build-log.md](docs/build-log.md). |

### Describe your house

A signed-in person types how the house looked from the front door; Amazon
Bedrock `amazon.nova-lite-v1:0` lists the rooms and how they relate, and our own
code places them, so rooms never overlap. The model never draws; it only names.
The example at `/demo` uses recorded model output for its "How it started" room
list. Configuring `DESCRIBE_ENABLED`:
[docs/deploy.md](docs/deploy.md#describe-your-house-optional).

## Quality you can check

| | Result | How to repeat it |
| --- | --- | --- |
| Unit tests | 442 pass (2026-12-23) | `npm test` |
| Browser journeys | 16 of 16, on phone and desktop sizes, on the live site (2026-12-23) | `BASE_URL=https://house-we-left.amplify.app npm run smoke` (needs Chrome) |
| Database access rules | 240 of 240 checks (2026-12-23, local Amplify stack) | `node e2e/policies.mjs` |
| Largest paint, front page | 1.1 s on the live site, median of 5 runs on a slowed-down phone (2026-12-23) | see below |
| Largest paint, example house | 1.1 s on the live site, median of 5 runs on a slowed-down phone (2026-12-23) | see below |
| Layout shift, both pages | 0 | see below |

Speed was measured on 2026-12-23 in headless Chromium against the live site, at
390 px wide with the CPU slowed 4 times and the network held to 150 ms and
200 KB/s (single runs ranged from 1.0 to 1.4 s).

The policy test shows that another family and a signed-out caller read nothing,
browsers never write to the database directly, guests can change (through the
server) only their own memories and version, a revoked link locks them out, and disguised uploads are refused.
Everything at once: `npm run check` (types, lint, unit tests, production build).

## Run it

Frontend only, no AWS account or environment variables needed. Node 22 or
newer.

```bash
npm ci
npm run dev        # then open http://localhost:3000/demo
```

The example house and houses kept in the browser work without a backend.
Sign-in and sharing need the Amplify backend: see
[docs/deploy.md](docs/deploy.md).

## Repository map

| Path | What is there |
| --- | --- |
| `src/app` | Pages and `/api` route handlers (Next.js App Router) |
| `src/components` | Screens: walk, layers, build, share, chat, account |
| `src/lib/store` | The `HouseStore` interface and its demo, local and cloud stores |
| `src/lib/plan`, `src/lib/geometry` | The plan model, grid rules and colours |
| `src/lib/server` | Server-only code: `authorise`, guards, Postgres access, Bedrock |
| `src/lib/i18n` | Locale registry and translations for all eight languages; the interface's words live here |
| `migrations` | Postgres schema with grants, RLS and policies, applied on deploy |
| `docs` | Design, decisions, build log, deploy steps, submission checklist |
| `e2e` | Browser smoke test and the row level security policy test |

## Backend and deployment

Running the backend locally, deploy settings (`APP_ORIGINS`, bucket
variables), resuming a paused backend and switching on "Describe your house":
[docs/deploy.md](docs/deploy.md). Design and decisions:
[docs/README.md](docs/README.md).

## Licence and credits

MIT. See [LICENSE](LICENSE). Cormorant Garamond, PT Sans, Amiri and the Noto
Arabic and Devanagari faces are used under the SIL Open Font License. The architecture
diagram uses the official AWS Architecture Icons. Built with Next.js, React and
the AWS Amplify skill from the AWS Agent Toolkit.
