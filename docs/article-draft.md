# Article draft: The House We Left

For AWS Builder Center. Draft written 2026-12-11. Everything in square
brackets is a placeholder the owner must fill or confirm before publishing.
Delete this header block and two of the three titles before publishing.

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
photos and real voice notes sit inside the rooms. Then anyone can walk
through the house from the front door and hear the people who lived there.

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
memory in it are invented for the example.** No real family's data is in the app or the repo.

**Walk.** Start at the front door and tap "Next room". A marker moves through
the doors. Each room shows written memories, photos and voice notes with
captions. The voice plays from your tap, so it works on phones.

**Walk as someone else.** Mid-walk, switch to Karim's version. The walls
glide to where he remembers them.

**Layers.** All versions are lined up on the front door as coloured outlines.
For each room the app takes the median rectangle across versions; a version
agrees when its room covers at least half of it. The result reads "3 of 5
remember the kitchen here". A pantry only Teta Aida drew is kept and marked
"Only Teta Aida remembers this room". Nobody is corrected.

**Questions.** The biggest disagreements become neutral questions, such as
"Karim and Mona remember the kitchen on different sides of the entrance
hall. Where was it for you?"

**How it started.** The grandmother's description, in Egyptian Arabic, is
drawn into rooms in your browser from a saved, clearly labelled room graph.

**Build your own.** A wizard asks one question at a time: the first room from
the front door, what is next to it, to the left or further in. An editor
then lets you drag, resize, rename and undo, by touch or keyboard. A voice
note needs a tick confirming the speaker agreed. The house stays in your
browser, with no account.

**Share.** To bring relatives in, you sign in and send an invite link. A
relative types their name, with no account, and starts their version as a
copy of yours. Links expire and can be switched off. [STATUS OF SIGN-IN AND
INVITES ON THE LIVE APP]

Two rules hold everywhere. Every voice is a real recording by a person who
agreed to it; nothing is synthesised or cloned, including in the demo. And
anything a model draws is labelled as a first guess.

## How it is built

Next.js 16 and React 19 in strict TypeScript, hosted on AWS Amplify Gen 3 on
the free plan. The plan is my own SVG code: rectangles on a whole-number
grid, testable without a browser.

Every screen reads a house through one interface: the bundled demo, a house
in this browser, or a house in the cloud. The demo makes no backend call,
because the free plan pauses an unused backend after seven days.

The cloud part uses the Postgres database in the Amplify backend with row
level security. Signed-in users may only read, and only houses they belong
to, through a `security definer` helper, `private.my_house_ids()`. A policy
on the members table that reads the members table would recurse. No client
role can insert, update or delete. Every write goes through a route handler
that resolves the caller, asks one `authorise(caller, action, target)`
function, and validates the whole plan with the editor's validator. A test
script signs up two users and checks neither can read or change the other's
house. Media goes through the app into an S3 bucket. [CONFIRM: S3 BUCKET, OR
THE DATABASE FALLBACK IF THE FREE PLAN COULD NOT ATTACH ONE]

To describe a house in words, Amazon Bedrock with Nova Lite returns a room
graph: rooms, and how they relate. My code places the rooms. The model never
draws a wall. The placer is tested on 300 random graphs: no overlaps, every
room reachable, same input same output. [STATUS OF THE LIVE DESCRIBE FEATURE
ON THE FREE PLAN]

There is no speech-to-text: Amazon Transcribe is not on the free plan, so
families type captions.

## How I used the AWS Amplify skill

I read the Amplify skill from the AWS Agent Toolkit before designing. Its
reference files told me Gen 3 has no storage feature (so my own S3 bucket),
no realtime (so polling), a 6 MB request cap, and the RLS helper pattern
above. For the backend I used it again: a second local stack on other ports,
migration rules, cookie sessions read with `createServerAuth`, S3 and Bedrock
integration commands, and how to resume a paused backend. [ADD: SKILL USE
DURING DEPLOY, WITH THE COMMANDS USED]

## The "aha" moment

My first sketch had relatives sign in anonymously, so row level security
would cover them. The skill showed that Gen 3 has no anonymous sign-in, and
that `auth.uid()` returns text, not a UUID. Relatives became guests with a
per-house secret in an HttpOnly cookie, checked in the route handlers, and
every user id column became text. Learning that from the docs took minutes.
Learning it from a failing build would have cost a day.

## A tip for the community

If a model has to make anything spatial, let it return a graph and keep the
geometry in plain code. Models are weak at coordinates. A small deterministic
placer cannot overlap rooms and can be tested, and the wizard feeds the same
code path.

## What I learned, and what I would do differently

A reliable demo created a new risk. Since the demo never touches the
backend, visitors do not keep the free-plan backend awake. The fix is a
health route that runs one real query, pinged daily from outside.

Green tests are not a correct plan. A reviewer who had not seen the code
found that a room "behind" the hall could land on the front door. Every test
passed, because none asserted the entrance stays clear. Now it does.

Next time I would check the AWS account's service quotas on day one, and put
a real family in front of the app sooner. [WHAT HAPPENED WHEN A REAL FAMILY
USED IT]

## What it costs to run

Everything runs on the AWS free plan.

| Part | What it uses | Cost |
|---|---|---|
| Hosting and routes | Amplify Gen 3 hosting | [FROM BILLING CONSOLE] |
| Database | Postgres in the Amplify backend | [FROM BILLING CONSOLE] |
| Media | S3, 4 MB per file, 200 MB per house | [FROM BILLING CONSOLE] |
| Describe a house | Nova Lite, capped at 150 calls a day | [FROM BILLING CONSOLE] |
| Demo house | Bundled, no backend or model call | 0 |

Total for [PERIOD]: [MONTHLY COST FROM BILLING CONSOLE].

## Links

*   Live app: [LIVE URL]
*   Code (MIT licence): [REPO URL]
*   Demo video: [VIDEO URL]
