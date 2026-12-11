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

Status as of 2026-12-11. A tick means it is done in the repo and can be
checked there. For the video and the article, a tick means the script or
draft covers the item; the recording and publishing are separate open items.
Owner actions, in order and with dates: [owner-todo.md](owner-todo.md).

## Eligibility

- [ ] 18 or older, with a builder.aws.com profile
- [ ] Country of residence is not on the excluded list (see rules)
- [ ] Not an Amazon employee, family member of one, or in their household
- [ ] One entry per person or team; team of five at most

**Status:** all open, all for the owner. Missed Sales is already one entry,
so this app needs its own entrant and profile (owner-todo 1).

## App

- [ ] Original, not published before (true so far: nothing is public yet; the owner confirms at submission)
- [x] Built using the Amplify skill from the AWS Agent Toolkit, with proof ([build-log.md](build-log.md), "Amplify skill usage": 24 dated entries with the reference files read)
- [ ] Front end deployed on AWS Amplify, on the free tier
- [ ] Public URL reachable by judges and the AI scoring system

**Status:** the app is built and passes `npm run check` (371 unit tests),
the smoke test (16 of 16) and the policy test on the local stack (191 of
191). The platform's build command passes on the build VM. Not deployed: the
account's Amplify quotas are 0. Owner raises the quotas and runs
`aws login` (owner-todo 2), then follows [deploy-day.md](deploy-day.md);
production needs the owner's yes (owner-todo 7).

## Repository

- [ ] Public GitHub repo with the app code
- [x] README (`README.md`: who it is for, what you can do, architecture, how Amplify is used, run, tests)
- [x] OSI-approved open source license (MIT, `LICENSE`)

**Status:** the owner creates the public repo and pushes (owner-todo 6); the
build VM has no git credentials.

## Demo video

- [x] Under 3 minutes, showing the app working (script: about 2:47, every shot a real recording)
- [x] Says the competition name aloud (script, shot 2)
- [x] Description **starts** with `#AWSAmplifyCompetition` (script, "YouTube description")
- [ ] Recorded and cut, under 3:00
- [ ] Public on YouTube, Vimeo, Facebook Video or Youku
- [ ] No third-party trademarks, copyrighted music or material without permission (rules in the script; checked on the final cut)

**Status:** script ready in [video-script.md](video-script.md). Recording
waits for the deploy and the real demo voice notes (owner-todo 4, by
Dec 28). The owner records, uploads and checks the final cut (owner-todo 8).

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

**Status:** draft in [article-draft.md](article-draft.md). Open
placeholders: live URL, repo URL, video URL, costs, the real family session,
what happened on deploy day, sign-in and invites confirmed on the live app.
The owner fills them after the deploy and the family session (by Jan 8) and
publishes (owner-todo 9).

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
