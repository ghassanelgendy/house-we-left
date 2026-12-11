# The House We Left

A family rebuilds a home that no longer exists. One person draws a simple
floor plan. Relatives open a link and add their own version of it, with
notes, photos and voice recordings pinned inside the rooms. Where they
remember the house differently, both versions are kept. Then anyone can walk
through the house room by room and hear the real voices.

Built for the AWS Amplify your Ideas Competition, category
`#personal-expression`.

**Status (2026-12-11):** design reviewed, scaffold and core logic in
progress. Not deployed yet. Live link, video and article will be added here.

## Run it

Needs Node 22 or newer.

```bash
npm ci
npm run dev        # http://localhost:3000
```

No AWS account or environment variables are needed for the demo house or for
building a house stored in your browser. Sign-in and sharing need the Amplify
backend (see `docs/designs/house-we-left.md`, milestone M6).

## Check it

```bash
npm run check      # typecheck, lint, unit tests, production build
```

Tests use Node's built-in test runner and sit beside the code as
`*.test.ts`.

## How it is built

*   Next.js 16 and React 19, TypeScript in strict mode, plain CSS.
*   AWS Amplify Gen 3: hosting, Postgres with row level security, email
    sign-in. Amazon Bedrock turns a spoken or typed description into a list of
    rooms and how they relate; our own code places the rooms, so they can
    never overlap.
*   The floor plan is our own SVG drawing code. Rooms are rectangles on a
    whole-number grid, which keeps every rule testable without a browser.
*   Every screen reads a house through one interface with three
    implementations: the bundled demo, a house saved in this browser, and a
    house saved in the cloud.

More: [docs/README.md](docs/README.md).

## Principles

*   Every voice is a real recording. Nothing is cloned or synthesised.
*   Differing memories are kept and attributed, not corrected.
*   Anything a model produces is labelled as a first guess.
*   The demo house is invented. No real family's data is in this repo.

## Licence

MIT. See [LICENSE](LICENSE).
