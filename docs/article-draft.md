# Article draft: The House We Left

For AWS Builder Center. Draft written 2026-12-11, updated 2026-12-22 to match the live app:
Bedrock verified and live in production, 8 languages with LTR/RTL, family chat with read receipts, live and repo links filled in. Everything in square brackets is a
placeholder the owner must fill or confirm before publishing. Delete this
header block and two of the three titles before publishing.

Rules for editing: plain words, no marketing words, no emoji. Never claim
anything that has not been checked. The example family is invented.

## Title options

1.  The House We Left: rebuilding a lost family home from five different memories
2.  "No, the kitchen was on the right": a family floor plan that keeps every version
3.  A house that exists only in memory, rebuilt on AWS Amplify

--------------------------------------------------------------------------------

## The argument at the table

Many families have had this conversation. Someone says "the kitchen was on
the left as you came in". Someone else says "no, the right". Nobody can
check. The house was sold, or pulled down, or left behind when the family
emigrated, or lost in a war. There is no floor plan. The house now exists
only in a few heads, slightly different in each one.

The House We Left is a web app for that moment. A family draws the home
together. Each relative keeps their own version of the plan. Memories,
photos and voice notes sit inside the rooms. Then anyone can walk
through the house from the front door and hear the people who lived there. A
model can turn a spoken-style description into a list of rooms, but it never
draws a wall: plain code does that.

[WHY YOU BUILT THIS: ONE OR TWO TRUE SENTENCES FROM THE OWNER]

I built it for the AWS Amplify your Ideas competition, category
#personal-expression.

## Who it is for

A grandchild in their thirties or forties whose grandparents' house was sold
and demolished. One or two elders are still alive, and the cousins live in
different cities.

The need is old. A genealogy blog ran a challenge to draw a family home's
floor plan, and the host wrote: "I spent two hours figuring that out and all
I got was a lousy sketch." Floor planners are made for one person designing a
future room. Family-story apps keep stories but give them no place. Most
advice treats a disagreeing memory as an error. This app treats it as the
content.

## How it works

The site opens on an example: Teta (grandma) Aida's house, a flat in
Alexandria, as five relatives remember it. **The family, the house and every
memory in it are invented for the example.**

**Walk.** Start at the front door and tap "Next room". A marker moves through
the doors. Each room shows written memories and drawings that stand in for
photos. Your device can read the memories aloud, clearly labelled as its own
voice and not the relative's; in a real house, relatives record theirs. Mid-walk, switch to Karim's version: the walls glide to where he
remembers them.

**Layers.** All versions are lined up on the front door as coloured outlines.
For each room the app finds the middle position across everyone's versions; if
your room covers at least half of that, you agree. The result reads "3 of 5
remember the kitchen here". A pantry only Teta Aida drew is kept and marked
"Only Teta Aida remembers this room". Nobody is corrected. The biggest
differences become neutral questions for the next family call.

**Build your own.** A wizard asks one question at a time: the first room from
the front door, what is next to it. An editor then lets you drag, resize,
rename and undo, by touch or keyboard. The house stays in your browser, with
no account.

**Share & chat.** To bring relatives in, you sign in and open the Share tab: an
invite link with a QR code, a switch to turn a link off, and a way to remove
a relative. A relative types their name, with no account, and taps "Start my
version". Relatives can also adopt a room (and its furniture) from another
person's version and talk inside a house-wide chat with unread badges and
"Seen by" read receipts. The app speaks eight languages (English, Arabic,
Spanish, French, Turkish, Persian, Urdu, and Hindi), with automatic browser
language detection and full right-to-left support. The live app is at
https://house-we-left.amplify.app and the example house needs no account.

**Keep.** Print gives one A4 page: the plan, the rooms, who remembered what,
and, if the owner pastes one in, a QR code to an invite link. "Download everything" builds a ZIP in the
browser. Deleting a house needs its title typed out.

Two rules hold everywhere. Any room list a model suggests is labelled as a
first guess. A voice note is saved only after the person recording ticks that the
speaker agreed.

## How it is built

Next.js 16 and React 19 in strict TypeScript, for AWS Amplify Gen 3 on the
free plan. Every screen reads a house through one interface: the bundled
demo, a house in this browser, or a house in the cloud.

The cloud part uses the Postgres database in the Amplify backend with row
level security. Signed-in users may only read, and only houses they belong
to, through a `security definer` helper, `private.my_house_ids()`. No client
role can insert, update or delete. Every write goes through a route handler
that asks one `authorise(caller, action, target)` function and validates the
whole plan.

A policy test runs 240 checks against a local copy of the Amplify stack; all
passed on 23 December. Another family and a signed-out caller read nothing,
the family chat included. A guest can
change only their own pins and version, and a revoked link locks them out.
An upload typed as XML, or whose first bytes do not match its type, is
refused. Photos and voice notes, at most 4 MB each, go through the app into
a database table, because Gen 3 has no built-in
storage feature; an S3 bucket can be attached later.

To describe a house in words, the app asks Amazon Bedrock, Nova Lite
(amazon.nova-lite-v1:0), through Converse, for a room graph: rooms, and how
they relate. My code places the rooms, so the model never draws a wall.
This is verified for English and Arabic. Arabic needed a fallback: when forcing the model to answer through a tool gave
a malformed answer, the app asks again and lets the model choose. The example
house replays a recorded Nova Lite response for Teta Aida's Arabic
description, so the demo makes no model call and costs nothing to run.

Also: 442 unit tests, including full translation key and placeholder parity
across all eight languages, and a browser test of 16 journeys at phone and
desktop sizes. Both passed on 23 December.

On Amplify, on a simulated slow phone, the front page paints its largest element
in 1.1 seconds and so does the example house (medians of five runs on the live
site, 23 December), with no layout shift. The version before took 2.4 and 4.4.

## How I used the AWS Amplify skill

I read the Amplify skill from the AWS Agent Toolkit before designing. Its
reference files told me Gen 3 has no storage feature, no realtime (so
polling), a 6 MB request cap, and the RLS helper pattern above. For the
backend I used it again: migrations, cookie sessions with
`createServerAuth`, the Bedrock integration commands, and resuming a paused
backend. Before deploying,
I ran the platform's own build, `npx @aws-amplifygen3/adapter-nextjs`, and
checked the production server against the local stack. The app is now live
on Amplify at https://house-we-left.amplify.app, with a health route that
checks the database so a paused free-plan backend is noticed quickly.

## The "aha" moment

My first sketch had relatives sign in anonymously, so row level security
would cover them. The skill showed that Gen 3 has no anonymous sign-in, and
that `auth.uid()` returns text, not a UUID. Relatives became guests with a
per-house secret in an HttpOnly cookie, and every user id column became
text. Learning that from the docs took minutes.
Learning it from a failing build would have cost far longer.

The second came from a review. Five separate reviewers, each starting fresh,
read the code. The security reviewer found that my media check accepted any
type starting with "audio/". An invited relative could upload a file typed
`audio/x+xml` that the browser would run as a page, with script, as the
owner. It was fixed before anything went live: an exact list of types, a
check of each file's first bytes, and a sandbox on every media answer.
Other reviews found a way to lose memories when moving a house into an
account, an open redirect, and three ways autosave could overwrite newer
work. All were fixed.

The third was a page that turned around. In Arabic, the front page loaded left
to right, then flipped. One effect was setting the default direction on its
first run, before the real language arrived. Skipping that one run took the
layout shift score from 0.597 to 0.004.

## A tip for the community

If a model has to make anything spatial, let it return a graph and keep the
geometry in plain code. Models are weak at coordinates. A small deterministic
placer cannot overlap rooms and can be tested on hundreds of random graphs.

## What I learned, and what I would do differently

A reliable demo created a new risk. The demo never touches the backend, so
visitors do not keep it awake, and the free plan pauses an unused backend
after seven days. The fix is a
health route that runs one real query, pinged daily from outside.

Green tests are not a correct plan. A reviewer who had not seen the code
found that a room "behind" the hall could land on the front door. Every test
passed, because none asserted the entrance stays clear. Now it does.

A passing test only covers what it knew about. My access test still passed after
I added the family chat and 5-digit house codes, because nobody had told it
about them. When I extended it, the chat was private, but codes could be guessed
without limit: 400 tries out of 400 went through. Now the whole app allows 300
tries a day, counted in Postgres, and the test checks
that guessing stops. A later review found one more thing: a lucky guess could take
over a relative's place. A code now only lets someone new in; coming back takes the
link. When the tries run out, links and QR codes still work.

Next time I would check the AWS account's service quotas on day one, and put
a real family in front of the app sooner. [WHAT HAPPENED WHEN A REAL FAMILY
USED IT]

## What it costs to run

Everything runs on the AWS free plan.

| Part | What it uses | Cost |
|---|---|---|
| Hosting and routes | Amplify Gen 3 hosting | [FROM BILLING CONSOLE] |
| Database | Postgres in the Amplify backend | [FROM BILLING CONSOLE] |
| Media | The same database, 4 MB per file, 200 MB per house | [FROM BILLING CONSOLE] |
| Describe a house | Nova Lite, capped at 10 descriptions per person and 150 a day (each may take up to 4 model calls); demo replays recorded output | [FROM BILLING CONSOLE] |
| Demo house | Bundled, no backend or model call | 0 |

Total for [PERIOD]: [MONTHLY COST FROM BILLING CONSOLE].

## Links

*   Live app: https://house-we-left.amplify.app
*   Code (MIT licence): https://github.com/ghassanelgendy/house-we-left
*   Demo video: [VIDEO URL]
