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

## Run the backend locally

Sign-in, invite links and cloud houses run on a local Amplify Gen 3 stack.
Needs the AWS CLI v2 (latest, for `aws amplifygen3`), Docker, and Node 22.12
or newer. The ports below leave the defaults (3000, 3001, 5432, 54323, 8025)
free for another project's stack.

```bash
npm ci
aws amplifygen3 local init --type fullstack     # once per checkout; keeps amplify.jsonc
PORT=3100 aws amplifygen3 local run --port 3101 --db-port 5433 --gui-port 54333 --mail-port 8026
```

`local run` starts the backend on http://localhost:3101, applies the files in
`migrations/`, and starts `next dev` on http://localhost:3100 with
`AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` set. Sign-up email
(if any) goes to Mailpit at http://localhost:8026; the local console is at
http://localhost:54333. Stop it with `aws amplifygen3 local stop` (the data
is kept).

Without a bucket, photos and voice notes are stored in the database (`media`
table, in parts of 384 KiB). To use S3 locally instead, set `BUCKET_NAME`,
`BUCKET_REGION` and `AWS_PROFILE` in the shell before `local run`. Each pin
records where its file went, so switching later strands nothing.
`/api/health` reports `db` and `media` (`"s3"` or `"table"`).

State-changing requests must carry an `Origin` that matches the host they
were sent to. Behind a proxy that rewrites `Host` (CloudFront in front of the
deployed app), set `APP_ORIGINS` to the app's public origins, comma-separated
(for example `APP_ORIGINS=https://main.example.amplifyapp.com`), or every
write answers 403. Locally it is not needed. Server code reads
`AMPLIFY_BACKEND_*`, `APP_ORIGINS` and `BUCKET_*` when a request runs, not
at build time.

After a schema change: `aws amplifygen3 local migration create --description
"..."`, write the SQL, then `aws amplifygen3 local migration apply`,
`aws amplifygen3 local gen-types --output-file src/db.types.ts` and
`aws amplifygen3 local db lint --schema public,private`.

### Policy tests

With the stack running:

```bash
node e2e/policies.mjs
```

It signs up two throwaway users, creates a house through the API, and checks
through the Data API (`/rest/<table>`) that the second user and a signed-out
caller read nothing of it, that no client role can insert, update or delete
any table, and through the routes that invite guests can add only their own
pins and are shut out when the link is switched off. It prints PASS or FAIL
per check, exits non-zero on any failure, and deletes its house and users.
`API`, `APP` and `KEY` override the defaults (`http://localhost:3101`,
`http://localhost:3100`, `hpk_v1.local`).

### Deploy settings

Set as environment variables of the deployed app (`aws amplifygen3 var set`):

*   `APP_ORIGINS`: the public origin(s) of the app, comma-separated. Needed
    because CloudFront hands the server another `Host`; without it every
    save, join and upload is refused with 403.
*   `BUCKET_NAME`, `BUCKET_REGION`: only if an S3 bucket is attached.

Guest cookies get `Secure` in production (`NODE_ENV=production`) and on any
https request.

### If the deployed backend is paused

The free plan pauses a backend that has not been used for 7 days (or when
the month's compute allowance runs out). The demo house keeps working.
`/api/health` answers 503 while the database is unreachable. A resume is
refused while the month's free compute is used up; it works again on the 1st.

```bash
aws amplifygen3 app get --app house-we-left   # the backend's status, BCU-hours this month
aws amplifygen3 backend resume                # runs in the background; app get shows READY when done
curl -s https://<your-app-url>/api/health     # {"ok":true} once it is back
```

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

## Describe your house (optional)

A signed-in person can type how the house looked from the front door, in
English or Arabic, and get a first plan to correct. It is off unless the
server has `DESCRIBE_ENABLED=1`, and today it calls no model.

*   `src/lib/describe/prompt.ts` builds the Amazon Bedrock Converse request:
    a firm system prompt (the description is data, never instructions), the
    description between fixed marks and capped at 2,000 characters, and one
    forced tool, `record_rooms`, whose schema is the `RoomGraph` type.
*   `src/lib/describe/parse.ts` reads the tool call, repairs only what the
    schema allows (and notes each repair), then runs `validateRoomGraph`.
*   `POST /api/describe` checks the switch, the Origin, the session, and the
    daily caps (10 per person, 150 for the whole app), then asks Amazon Nova
    Lite in `eu-north-1`. Our own placer draws the rooms in the browser.
*   `src/components/describe/DescribeForm.tsx` is the form. The result is
    always shown as a first guess.

The three files in `src/lib/describe/golden/` were written by hand in the
model's output shape. No model call produced them. They are tests of the
parser and the placer, not evidence of what the model does.

To turn it on: enable Amazon Nova Lite in Bedrock in `eu-north-1`, connect
the Bedrock integration
(`aws amplifygen3 integration connect bedrock --name describe --app <app> --env preview --arn arn:aws:bedrock:eu-north-1::foundation-model/amazon.nova-lite-v1:0`),
then `aws amplifygen3 var set DESCRIBE_ENABLED 1` for that environment.
