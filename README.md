# The House We Left

**A family rebuilds a home that no longer exists: one floor plan, everyone's
version of it, and the voices of the people who lived there, recorded in each
room.**

*   **Live app: https://house-we-left.amplify.app** (try the example house at
    [/demo](https://house-we-left.amplify.app/demo), no sign-up)
*   **Video: [VIDEO URL]** (placeholder, added when the video is published)
*   **Article: [ARTICLE URL]** (placeholder, added when it is published on AWS Builder Center)

Built for the AWS Amplify Your Ideas Competition, category
`#personal-expression`. Runs on AWS Amplify Gen 3 in `eu-north-1`, on the free plan.

![The front page: Teta Aida's house drawn as a floor plan beside the headline "The house is gone. Walk through it."](docs/images/landing.jpg)

## The problem

Houses get sold, pulled down or left behind in another country. Nobody has a
floor plan. The house survives only in memory, and slightly differently in each
person's: one remembers the kitchen on the left, another on the right. Most
tools would ask who is right. This one keeps every version, side by side, and
lets you hear the people who lived there.

The example house (at `/demo`) belongs to Teta (grandma) Aida and her invented
family of five relatives. No real family's data is in this repo.

## Try it in two minutes

1.  Open [/demo](https://house-we-left.amplify.app/demo) and walk from room to
    room. Press play on a voice note.
2.  Open the **Layers** tab: five relatives' outlines over one plan, and the
    rooms where they disagree.
3.  Open [/build](https://house-we-left.amplify.app/build), answer a few
    questions about your own house, then drag the walls. No account needed; it
    is kept in your browser.
4.  Sign in. Your browser houses move to your account by themselves (no
    prompt), and **Invite family** makes a link with a QR code.
5.  Open that link in a second browser. The newcomer types a name (or, if
    signed in, taps "Join as …") and appears on your screen within about 10 s.
    Send each other a chat line and watch the pop-up, the unread badge and
    "Seen by …".

## What you can do

| Part | What it does |
| --- | --- |
| Walk | Step from room to room and read, see and hear what each relative pinned there. |
| Layers | See everyone's version of the plan at once, and where memories differ. |
| Build (`/build`) | Draw a plan by answering a few questions, or describe the house in words and let Amazon Bedrock list the rooms. Then drag the walls until it feels right. Rooms can sit inside rooms and can be duplicated. |
| Share | Make an invite link with a QR code (the first one is made for you), switch a link off, remove a relative. A relative joins with a name and no account. New joiners show up live with a "Sara joined" banner. |
| Chat | One house-wide chat. A **Chat** button with an unread count on every tab, a pop-up for each new line (once, never for your own), instant sending with retry, and read receipts: "Seen by Omar" or "Seen by everyone". |
| Keep | Print one A4 page (plan, rooms, who remembered what, a QR code to an invite link); download everything as a ZIP made in the browser; delete the whole house by typing its title. |

![The Layers tab of the example house: five relatives' outlines over one plan](docs/images/layers.png)

## Principles

*   **Consent first.** A voice note is saved only after the person recording
    ticks that the speaker agreed. The tick is stored with it.
*   **Disagreement is kept.** Differing memories are attributed, not corrected.
*   **The family owns the data.** Download everything or delete it at any time.
*   **Works without an account.** A house can be built and kept in the
    browser; an account is only needed to share it. When you do sign in, you
    are never asked for your name or to confirm a sync again.
*   **Eight languages** (English, Arabic, Spanish, French, Turkish, Persian,
    Urdu, Hindi), right to left and left to right, throughout.
*   Anything a model produces is labelled as a first guess.

## Architecture on AWS

![AWS architecture: users reach Amazon CloudFront and AWS WAF, then AWS Amplify Hosting running Next.js in eu-north-1, which uses Amplify Auth, Amplify Postgres, Amazon S3 and Amazon Bedrock; a developer deploys with the AWS CLI to preview and then production](docs/images/aws-architecture.svg)

The tiles use AWS category colours and service names; the glyphs are drawn for
this repo, not the official AWS Architecture Icons.

Inside the app, in more detail:

![Architecture: the browser reaches CloudFront and the Next.js app on Amplify Gen 3, whose route handlers call Amplify Auth, Postgres with row level security, S3 and Bedrock](docs/images/architecture.svg)

Every screen reads a house through one interface (`HouseStore`) with three
implementations: the bundled example (`demoStore`, read only), a house kept in
this browser (`localStore`: localStorage and IndexedDB) and a house in the
cloud (`cloudStore`, which calls `/api`). Rooms are rectangles on a whole-number
grid, so every plan rule is testable without a browser.

**One path for permissions.** Every route handler calls
`authorise(caller, action, target)` before it touches data. The caller is the
owner (signed in), a member, or a guest (an invite cookie). The database
adds row level security as a second lock, and the chat tables have no client
grant at all: only the server, after `authorise`, can read or write them.

### How a chat line travels

![Sequence: a message shows at once, is stored, appears once as a pop-up for the other person, and their reading becomes "Seen by" for the sender](docs/images/chat-flow.svg)

Chat uses short polling (3 s while the chat is open, 6 s while closed, and only
while the tab is visible) instead of websockets, which keeps it inside the free
plan. Lines carry a client-made id, so a retry never duplicates one.

### How Amplify is used

| Amplify piece | Used for |
| --- | --- |
| Hosting | The Next.js 16 app (server-rendered pages and route handlers), CloudFront and the managed firewall in front, Region `eu-north-1`. |
| Postgres + RLS + migrations | Houses, versions, pins, members, chat lines and read marks. Every table has row level security; every change is a file in `migrations/`, applied by the deploy. |
| Email sign-in | Accounts for people who share a house; invited relatives join as guests. |
| S3 integration | Private storage for photos and recordings when a bucket is attached (otherwise a database table), served only through the app. |
| Bedrock integration + `var set` | "Describe your house" via `amazon.nova-lite-v1:0` (verified for English and Arabic); `DESCRIBE_ENABLED` switches it on. |
| Preview environment | Every schema change was deployed and linted on `preview` before production. |
| The AWS Amplify & Bedrock skills (AWS Agent Toolkit) | Used throughout the build for Amplify Gen 3 and Bedrock Converse decisions; see [docs/agent-toolkit-proof.md](docs/agent-toolkit-proof.md) and [docs/build-log.md](docs/build-log.md). |

### Describe your house

A signed-in person types how the house looked from the front door; Amazon
Bedrock `amazon.nova-lite-v1:0` lists the rooms and how they relate, and our own
code places them, so rooms never overlap. The model never draws; it only names.
The example at `/demo` uses recorded model output for its "How it started" room
list. Configuring `DESCRIBE_ENABLED`:
[docs/deploy.md](docs/deploy.md#describe-your-house-optional).

## Built to be dependable

*   **Optimistic everywhere it matters.** Chat lines and memory deletes show at
    once and are confirmed in the background; a refused change puts things back
    and says so.
*   **Bugs that were found and fixed in the open.** Chat notifications once
    repeated endlessly: the server cut its cursor to milliseconds while
    Postgres keeps microseconds, so a line was "newer than itself". The root
    cause, the fix and the tests are in [docs/build-log.md](docs/build-log.md).
*   **Stable error codes**, translated into all eight languages, instead of
    raw server text.
*   **Limits** on sizes and counts, an origin check on every write, and an
    8-second backend timeout so a slow database never hangs a page.
*   **Health check.** `/api/health` runs one real database query.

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

## Tests

```bash
npm run check           # typecheck, lint, unit tests, production build
npm run smoke           # browser journeys against `next start`, no backend
node e2e/policies.mjs   # row level security, with the local Amplify stack running
```

`npm run check` passes with 438 unit tests (2026-12-21). Unit tests use Node's
built-in test runner and sit beside the code as `*.test.ts`; they cover the plan
geometry, the permission rules, the chat merge, unread and seen logic, error
codes and the ZIP writer.

The policy test (191 checks on the local Amplify stack, last run 2026-12-11)
shows that another family and a signed-out caller read nothing, clients cannot
write, guests are limited to their own pins and version, revoked links lock
guests out, mistyped or XML uploads are refused, and every media answer is
sandboxed. The smoke test (16 checks: 8 journeys at 390x844 and at 1280x800)
last passed on 2026-12-11. The end-to-end scripts are described in
[e2e/README.md](e2e/README.md).

## Repository map

| Path | What is there |
| --- | --- |
| `src/app` | Pages and `/api` route handlers (Next.js App Router) |
| `src/components` | Screens: walk, layers, build, share, chat, account |
| `src/lib/store` | The `HouseStore` interface and its demo, local and cloud stores |
| `src/lib/plan`, `src/lib/geometry` | The plan model, grid rules and colours |
| `src/lib/server` | Server-only code: `authorise`, guards, Postgres access, Bedrock |
| `src/lib/i18n` | Locale registry and translations for all eight languages; every visible word lives here |
| `migrations` | Postgres schema with grants, RLS and policies, applied on deploy |
| `docs` | Design, decisions, build log, deploy steps, submission checklist |
| `e2e` | Browser smoke test and the row level security policy test |

## Backend and deployment

Running the backend locally, deploy settings (`APP_ORIGINS`, bucket
variables), resuming a paused backend and switching on "Describe your house":
[docs/deploy.md](docs/deploy.md). Design and decisions:
[docs/README.md](docs/README.md).

## Licence and credits

MIT. See [LICENSE](LICENSE).

*   Boska by Indian Type Foundry, loaded from Fontshare (its licence does not
    allow redistributing the files).
*   Noto Naskh Arabic, under the SIL Open Font License.
*   Next.js and React.
*   The AWS Amplify skill from the AWS Agent Toolkit.
