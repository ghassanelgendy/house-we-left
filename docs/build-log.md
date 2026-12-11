# Build log

Newest first. Record decisions with their reason, Amplify skill usage, costs
and "aha" moments on the day they happen; the article needs them.

## Amplify skill usage

| Date | What the skill was used for | Evidence |
|---|---|---|
| 2026-12-11 | Read the skill's reference files to learn what Gen 3 offers (no storage feature, no realtime, 6 MB request cap, RLS helper pattern) before designing | `docs/research/01-amplify-stack.md` |
| 2026-12-11 | Read the skill again for the backend milestone: second local stack ports, migration rules, cookie sessions with `createServerAuth`, service-role client, `private.my_house_ids()`, S3 and Bedrock integration syntax, pause and resume. Checked quotas and plan state read-only | Design doc sections "Who is calling", "Keeping the backend awake", M6 runbook |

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
