# The House We Left

A family rebuilds a home that no longer exists: one floor plan, everyone's
version of it, and the voices of the people who lived there, recorded in each
room.

*   **Live app: [LIVE URL]** (placeholder, added when the app is deployed)
*   **Video: [VIDEO URL]** (placeholder, added when the video is published)

Built for the AWS Amplify your Ideas Competition, category
`#personal-expression`.

![The front page: Teta Aida's house drawn as a floor plan beside the headline "The house is gone. Walk through it."](docs/images/landing.jpg)

## Who it is for

Families whose house was sold, pulled down or left behind in another country.
Nobody has a floor plan; the house lives only in memory, slightly differently
for each person. Most tools would ask who is right. This one keeps every
version, side by side.

The example house (at `/demo`) belongs to Teta (grandma) Aida and her
invented family of five relatives. No real family's data is in this repo.

## What you can do

| Part | What it does |
| --- | --- |
| Walk | Step from room to room and read, see and hear what each relative pinned there. |
| Layers | See everyone's version of the plan at once, and where memories differ. |
| Build (`/build`) | Draw a plan by answering a few questions, then drag the walls until it feels right. |
| Share | Signed in: make an invite link with a QR code, switch a link off, remove a relative. A relative types their name (no account) and taps "Start my version". The house refreshes every 30 s while it is on screen. |
| Keep | Print one A4 page (plan, rooms, who remembered what, a QR code to an invite link); download everything as a ZIP made in the browser; delete the whole house by typing its title. The example house offers print and download only. |

![The Layers tab of the example house: five relatives' outlines over one plan](docs/images/layers.png)

## Principles

*   **Real voices only.** Every recording is the speaker's own voice, saved
    with their consent. Nothing is cloned or synthesised, not even in the
    example house, whose recordings are marked "to be added" until real ones
    exist.
*   **Disagreement is kept.** Differing memories are attributed, not corrected.
*   **The family owns the data.** Download everything or delete it at any time.
*   **Works without an account.** A house can be built and kept in the
    browser; an account is only needed to share it.
*   **Arabic and English**, right to left and left to right, throughout.
*   Anything a model produces is labelled as a first guess.

## Architecture

```text
browser (React 19, plain CSS, SVG floor plans)
   |
   v
Next.js 16 on Amplify Hosting
   |
   v
route handlers (/api/*): origin check, session or guest cookie, caps
   |
   +--> Amplify Gen 3 Postgres, row level security on every table
   +--> Amazon S3 (photos, recordings) or the database's media table
   +--> Amazon Bedrock, Amazon Nova Lite amazon.nova-lite-v1:0 (describe; verified for EN & AR)
```

Every screen reads a house through one interface with three
implementations: the bundled example, a house saved in this browser, and a
house saved in the cloud. Rooms are rectangles on a whole-number grid, so
every plan rule is testable without a browser.

### How Amplify is used

| Amplify piece | Used for |
| --- | --- |
| Hosting | The Next.js app (server-rendered pages and route handlers), Region `eu-north-1`. |
| Postgres + RLS + migrations | Houses, versions, pins and members; every table has row level security, changes go through `migrations/`. |
| Email sign-in | Accounts for people who share a house; invited relatives join as guests. |
| S3 integration | Private storage for photos and recordings when a bucket is attached (otherwise a database table), served only through the app. |
| Bedrock integration + `var set` | "Describe your house" via `amazon.nova-lite-v1:0` (verified for EN & AR); `DESCRIBE_ENABLED` switches it on. |
| The AWS Amplify & Bedrock skills (AWS Agent Toolkit) | Used throughout the build for Amplify Gen 3 & Bedrock Converse decisions; see [docs/agent-toolkit-proof.md](docs/agent-toolkit-proof.md) and [docs/build-log.md](docs/build-log.md). |

### Describe your house

A signed-in person types how the house looked from the front door; Amazon
Bedrock `amazon.nova-lite-v1:0` (verified for English and Arabic) lists the
rooms and how they relate, and our own code places them, so rooms never
overlap. The example at `/demo` uses recorded model output for its "How it
started" room list. How to configure `DESCRIBE_ENABLED`:
[docs/deploy.md](docs/deploy.md#describe-your-house-optional).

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
npm run check      # typecheck, lint, unit tests, production build
npm run smoke      # browser journeys against `next start`, no backend
node e2e/policies.mjs   # row level security, with the local Amplify stack running
```

Last run 2026-12-11: `npm run check` passes with 371 unit tests; the smoke
test passes 16 of 16 checks (8 journeys at 390x844 and at 1280x800); the
policy test passes 191 of 191 checks on the local Amplify stack (another
family and a signed-out caller read nothing, no client writes, guests limited
to their own pins and version, revoked links lock guests out, mistyped or
XML uploads refused, every media answer sandboxed).

Unit tests use Node's built-in test runner and sit beside the code as
`*.test.ts`. The end-to-end scripts are described in
[e2e/README.md](e2e/README.md).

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
