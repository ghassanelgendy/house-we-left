# Submission checklist

Summary of the competition rules and overview (kept in the team repo, not published here). If they differ, the rules win.

## Dates

| Milestone | Date |
|---|---|
| Submissions open | Dec 7, 2026, 5:00 p.m. PT |
| **Submissions close** | **Jan 15, 2027, 11:59 p.m. PT** |
| Judging (app must stay live) | Jan 16 – Feb 12, 2027 |
| Gate 1: AI + human, top 100 | Week of Jan 18 |
| Gate 2: human, 50 finalists | Week of Jan 25 |
| Finalist revisions (one week) | Week of Feb 1 |
| Gate 3: 10 winners | Week of Feb 8 |
| Winners announced | Week of Feb 22 |

Status as of 2026-12-22. A tick means it is done in the repo and can be
checked there. For the video and the article, a tick means the script or
draft covers the item; the recording and publishing are separate open items.
Owner actions, in order and with dates: [owner-todo.md](owner-todo.md).

## Eligibility

- [ ] 18 or older, with a builder.aws.com profile
- [x] Country of residence is not on the excluded list (Egypt is not on the
  excluded list in the rules updated 2026-12-09)
- [ ] Not an Amazon employee, family member of one, or in their household
- [ ] One entry per person or team; team of five at most

**Status:** entrant still open, for the owner (owner-todo 1).

## App

- [ ] Original, not published before (true so far: nothing is public yet; the owner confirms at submission)
- [x] Built using the Amplify skill from the AWS Agent Toolkit, with proof ([build-log.md](build-log.md), "Amplify skill usage": 24 dated entries with the reference files read)
- [x] Front end deployed on AWS Amplify, on the free tier
- [x] Public URL reachable by judges and the AI scoring system:
  https://house-we-left.amplify.app (homepage, /demo and /api/health
  checked 2026-12-15; health returned ok with db true on recheck)

**Status:** live; the judge-ready version was deployed on 2026-12-23. The 442 unit tests and the smoke test (16 of 16, on the live site) passed; the policy
test passed on 2026-12-23 (240 of 240, local stack). Keep a daily /api/health ping
running through judging so the free-plan backend never pauses unnoticed
(owner-todo 12).

## Repository

- [x] Public GitHub repo with the app code: https://github.com/ghassanelgendy/house-we-left
- [x] README (`README.md`: who it is for, what you can do, architecture, how Amplify is used, run, tests)
- [x] OSI-approved open source license (MIT, `LICENSE`)

**Status:** done. Repo is public, MIT licensed, README links the live app.

## Demo video

- [x] Under 3 minutes, showing the app working (script: about 2:51, every shot a real screen recording)
- [x] Says the competition name aloud (script, shot 2)
- [x] Description **starts** with `#AWSAmplifyCompetition` (script, "YouTube description")
- [ ] Recorded and cut, under 3:00
- [ ] Public on YouTube, Vimeo, Facebook Video or Youku
- [ ] No third-party trademarks, copyrighted music or material without permission (rules in the script; checked on the final cut)

**Status:** script ready in [video-script.md](video-script.md); 11 of its 13
shots are filmed by `scripts/film.mjs`. Shots 11 and 12 and the narration are
left, and a second filming once the voice notes are in (owner-todo 4, by Dec 28). The owner records, uploads and checks the final cut (owner-todo 8).

## Article (published on AWS Builder Center)

- [x] At least 500 words (draft: about 1,270 words of body)
- [x] Overview of the build, why it matters, problem solved
- [x] An "aha" moment (two: no anonymous sign-in in Gen 3; the security review)
- [x] A tip or resource for the community
- [ ] What was learned and what would be done differently (covered, except the real family session: placeholder)
- [ ] Cost of running the app (table ready; numbers come from the billing console after deploy)
- [x] App category
- [ ] Links to the live app, repo and video (placeholders)
- [ ] Published on AWS Builder Center

**Status:** draft in [article-draft.md](article-draft.md), updated
2026-12-15: Bedrock verified for English and Arabic with recorded demo
output, live and repo links filled in. Open placeholders: video URL, costs
from the billing console, and the real family session (by Jan 8). Then
publish (owner-todo 9).

## Category

- [x] Exactly one tag: `#workplace-efficiency`, `#daily-life-enhancement`, `#commercial-potential`, `#social-good` or `#personal-expression` (chosen: `#personal-expression`)

**Status:** chosen and used in the README, article draft and video
description. The owner selects it on the submission form.

## Submission

- [ ] Submitted by Jan 15, 2027, 11:59 p.m. PT, by the eligible entrant (owner-todo 15)

## Scoring (25% each)

| Criterion | What judges look for |
|---|---|
| Technical innovation and originality | Fresh idea, creative use of Amplify and AWS. Also the tie-breaker |
| Craft and execution | Reliable, clean responsive UI, error handling, organised repo, good README |
| Usefulness and impact | A specific user, a clear problem, proof the app helps |
| Creativity and storytelling | Article and video open with the problem, show it working, share an honest "aha" |
