# Research overview: The House We Left

Compiled 2026-12-11 from four research files. Nothing is built yet and there is no spec. Where the files disagreed, this page says which reading we follow and why.

| File | Covers |
|---|---|
| [01-amplify-stack.md](01-amplify-stack.md) | What Amplify Gen 3 gives us, patterns to copy from Missed Sales, state of both AWS accounts |
| [02-prior-art-and-demand.md](02-prior-art-and-demand.md) | Who already does something similar, who the user is, evidence people want this |
| [03-floor-plan-and-ai-layout.md](03-floor-plan-and-ai-layout.md) | Editor, data model, description-to-plan, walk-through, export, tests |
| [04-voice-ai-cost-privacy.md](04-voice-ai-cost-privacy.md) | Voice recording, transcription, models and prices, running cost, privacy rules |

## The idea in one line

A family rebuilds a lost home from everyone's memories: one floor plan, each relative's version kept as a layer, and real voice notes that play as you walk through the rooms.

- **User for the demo:** grandchildren of a grandparents' house that was sold or demolished. Best evidenced, lowest risk. Diaspora and disaster families are mentioned as wider uses, not demoed.
- **Category:** personal expression.
- **Originality:** about 7/10. No product found that combines the parts. Closest: Forensic Architecture's Saydnaya (method) and World Labs' Memory House (feel).
- **What makes it different:** disagreeing memories are kept and attributed, not corrected. The voice is always a real recording.

## Blockers to clear before building

1. **Who enters it.** One entry per person or team. This app needs a different entrant from Missed Sales.
2. **An AWS account that can deploy on the free plan.** The `hackathon` account (…2543) is on the free plan but its Amplify quotas are 0 and a Bedrock call was refused. The `default` account (…9658) can deploy but is not a free-plan account, and the rules require the free tier. The second entrant most likely needs their own free-plan account with working quotas, or AWS Support must fix the first.
3. **Bedrock must actually answer.** Only listing models was tested. Make one real call on day one.
4. **Local ports.** Missed Sales holds 3000, 3001, 5432, 54323 and 8025 on the VM. A second local stack needs other ports, or the two take turns. How to set ports was not found.

## What we need to build

| Part | Decision | Why |
|---|---|---|
| App shell | Next.js 16, React 19, TypeScript strict, same layout and checks as Missed Sales | Proven on this stack |
| Sign-in | Email and password for the owner. Relatives join by invite link and type their name | Elders will not make accounts |
| Database | Amplify Gen 3 Postgres with migrations and row level security. Tables: houses, members, plan versions, pins, invites | Membership checks need a helper function in a `private` schema, or policies recurse |
| Demo house | Seeded by a migration, readable signed out, with stored AI results | Judges try it with no sign-up and no model call |
| Photos and audio | Our own S3 bucket attached as an integration. Browser uploads straight to S3 with a presigned URL from a server route | Gen 3 has no file storage. Requests through the app are capped at 6 MB |
| Updates between relatives | Polling | No realtime or WebSockets |
| Floor-plan editor | Our own SVG editor. Rooms are rectangles on a whole-number grid. Works by touch and keyboard | No library gives snapping rooms. tldraw's licence is not open source |
| Geometry | One pure TypeScript module used by the editor, the layout, the comparison and the walk | Testable without a browser |
| Description to plan | The model lists rooms and how they relate. Our code places them. A question-by-question wizard feeds the same placer and is built first | Models are weak at coordinates. The app still works with AI off |
| Layers | One full plan per person. Line them up on the front door. Show an overlay and "3 of 5 remember the kitchen here" | This is the hero feature |
| Walk-through | A dot moves room to room in 2D, one tap per room | A tap lets the voice note play on every phone. 3D is a stretch goal |
| Voice | Record in the browser, keep the original file, typed caption | Amazon Transcribe is not on the free plan and is denied on our account. Arabic dialect transcripts are wrong for about every second word anyway |
| Sharing | Printable plan and a share link that asks "what do you remember?" | Matches what people already do with such plans |
| Privacy | Consent tick per recording, invite links that can be revoked, delete and export for the whole house, no cloned voices, AI output labelled as a guess | See file 04, section 7 |
| Languages | English and Arabic. Text flips direction; the plan itself never mirrors | Mirroring the plan would be a bug |

## Where the research files disagreed

| Question | Decision |
|---|---|
| **Which model?** File 03 and 04 prefer a Claude Haiku model through an EU profile (it supports strict JSON output). File 01 notes the project chose Nova Lite inside Stockholm because the rules were read as excluding cross-Region profiles. | Start with **Nova Lite in Stockholm**, using a forced tool call plus our own validation and one retry. Our design does not need a strong model, because code does the layout. Try Haiku through the EU profile on day one; switch only if it works on the free plan and reads Egyptian Arabic directions better. |
| **Which test tools?** File 03 suggests Vitest and fast-check. Missed Sales uses Node's built-in test runner with no extra packages. | Use the **built-in runner** like Missed Sales. Add fast-check as a dev-only package only if random-layout tests prove worth it. |
| **Database cost.** File 04 first priced DynamoDB. | Corrected: the database is the Postgres inside the Amplify backend. Free-plan allowances were not found. |

## Risks

| Risk | What we do |
|---|---|
| The free plan pauses a backend that is unused for 7 days | Visit the app at least every few days through judging (to 2027-02-12) |
| A public demo that calls a paid model | Stored results for the demo house; a small daily cap per visitor and overall for live tries |
| Egyptian Arabic "شمال" means left, but north in formal Arabic | Glossary in the prompt, a one-tap flip button, our own test descriptions |
| The custom editor takes too long | Decide at the end of week 1; fall back to react-konva |
| iPhone audio and image export behave differently | Test on a real iPhone early |
| Haiku 5.5 price looked ten times too low in the price list | Confirm in the console before quoting any cost in the article |
| Thin demand evidence: Reddit and one forum could not be read | Read them by hand before writing the article |

## Suggested order (due 2027-01-15)

| When | Work |
|---|---|
| Before starting | Clear the four blockers. Write the spec |
| Week 1 (to Dec 18) | Geometry module with tests, room placer, the wizard, a read-only plan view. First deploy to preview |
| Week 2 (to Dec 25) | Editor by touch and keyboard, demo house seeded, sign-up, invite links |
| Week 3 (to Jan 1) | Pins, photo and voice upload to S3, walk-through with audio |
| Week 4 (to Jan 8) | Layers and comparison, description-to-plan with the model, Arabic |
| Week 5 (to Jan 15) | Print and share, privacy features, real-phone testing, README, video, article |

## Not yet known

- Free-plan numbers for the Amplify backend (database size, monthly compute hours).
- Whether a free-plan account may create an S3 bucket, and whether presigned URLs work with the deployment's credentials.
- Whether EU inference profiles work on the free plan.
- How well any model handles Egyptian Arabic descriptions of a house.
- Whether similar entries exist in the competition; the gallery could not be read.

Each research file ends with its own "not verified" list. Check those before relying on a detail.
