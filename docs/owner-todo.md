# Owner to-do

Things only a person can do. The build does not wait for these, but the
submission does. Newest status at the top of each item.

Rows are in the order they must happen. The `#` is a fixed id that other
documents use (for example "owner-todo 2" in [deploy-day.md](deploy-day.md)),
so it is not renumbered. Last reviewed 2026-12-22. Items 2, 6 and 7 are
partly done in practice: the app is live and the repo is public. What
remains open in each row is the account and entrant question in item 1.

## Next five, as of 2026-12-22

1.  **Decide the one entry (#1).** The rules allow one per person or team. If
    another repo of yours is also meant to be entered, pick one.
2.  **Sign in and approve a deploy.** `aws login --profile hwl`, then say
    yes to preview, and to production after checking it. The live site does not
    have the 2026-12-22 improvements.
3.  **Voice notes (#4): not needed.** The example house now uses written
    memories. One clip from a willing relative would still be welcome.
4.  **One real family session (#13)**, by Jan 8. It is the only proof of
    usefulness the entry still lacks.
5.  **Video, article, submit (#8, #9, #15)**, by Jan 12 to 15.

## Open, in order

| # | Action (what, where, how) | Why | Needed by | Status |
|---|---|---|---|---|
| 1 | Confirm who enters this app (the entrant), that they meet the eligibility rules, and which free-tier AWS account it runs on | The rules allow one entry per person or team, and want the app on the entrant's free-tier account and Builder Center profile | **Dec 18** (it picks the account for #2) | Open |
| 2 | Get the Amplify quotas raised, sign in, and deploy to preview. (a) On the build VM: `aws login --profile <name>` (the `hackathon` sign-in has expired). (b) In the Service Quotas console, Region `eu-north-1`, service AWS Amplify Gen 3, request: max backends 2, max branches 10, max build duration 60 minutes, max concurrent deployments 5 (apps → 25 is already requested). (c) When granted, follow [deploy-day.md](deploy-day.md) steps 1 to 15 (step 2 checks the quotas read-only). Free plan only; never upgrade | On `hackathon` (…2543) apps, backends, branches, build duration and concurrent deployments are all 0, so any deploy fails. Alternative: the VM's default profile (account …7786) already allows 1 backend, 1 concurrent deployment and 30 build minutes; usable only if that account is on the free plan, its one backend is free and it belongs to the entrant of #1. Or use the second entrant's own free-plan account | **Dec 18** | Open: apps requested 2026-12-11; four quotas still to request; sign-in expired. The code is ready: the platform build command passes on the VM and a production server passed the sign-in, Origin, upload-size, media-header and Range checks against the local stack |
| 3 | On deploy day, check that Bedrock answers on that account: Bedrock console, Region `eu-north-1`, model access for Amazon Nova Lite. If it answers: `aws amplifygen3 integration connect bedrock --name describe --app <app> --env preview --arn arn:aws:bedrock:eu-north-1::foundation-model/amazon.nova-lite-v1:0`, then `aws amplifygen3 var set DESCRIBE_ENABLED 1`, then tell Claude | An earlier test account got "Operation not allowed" from `Converse` on `amazon.nova-lite-v1:0` in `eu-north-1`. "Describe your house" is built and wired to Converse with a forced tool, but has never run; it stays off (404) until this passes. If it answers, Claude runs Teta Aida's description through the real model once, saves that response as the demo's output, and changes the label from "worked example written by hand" to "recorded model output" | Deploy day | Open. Code ready behind `DESCRIBE_ENABLED`; if Bedrock stays refused nothing else is needed (the article and video already say it is switched off) |
| 11 | On deploy day, test on a real iPhone: record a voice note in a signed-in house on the preview URL, reload, play it; then the header check in [deploy-day.md](deploy-day.md) step 13 | Audio recording and playback differ on iOS; locally `next start` dropped `Content-Length` on media | Deploy day, before the video | Open |
| 12 | Set a free uptime monitor to call `<live URL>/api/health` daily and e-mail you on failure. If it fails: `aws amplifygen3 backend resume` ([deploy-day.md](deploy-day.md) step 14) | Judge traffic to the demo does not touch the backend, so it can pause unnoticed. A pause caused by running out of the monthly compute allowance cannot be resumed until the 1st | Day of the production deploy | Open |
| 7 | Approve the production deploy: say yes to Claude, or run [deploy-day.md](deploy-day.md) step 16 yourself, then put the production URL in the README (`[LIVE URL]`) | Standards: production needs the owner's yes. Steps 1 to 15 of deploy-day first | After the preview checks; before recording the video | Open |
| 5 | Confirm the name, "The House We Left" or "The House We Remember", and tell Claude (one constant in `src/lib/brand.ts`) | The name is said in the video and printed on every page | Before the recordings (Dec 28) | Open |
| 4 | Record the demo voice notes: 6 clips, 10 to 25 seconds, by people who agree in writing to be published, following [demo-recordings.md](demo-recordings.md). Put them in `public/demo/audio/`, run `npm run add-voices` (it checks them and switches them on), then `npm run check` | The walk-through is strongest with voices in the rooms | Optional | Dropped on 2026-12-25: no recordings available. The example house shows written memories instead |
| 14 | Read the demand threads the research could not open (Reddit, ThriftyFun) and tell Claude what they say | Needed before quoting demand in the article | Before the article (Jan 8) | Open |
| 13 | Run one real family session: three relatives rebuild one real house on the live app. Ask for written permission to quote them; send Claude their words and what went wrong | Scoring asks for proof the app helps. Their words fill the article's "[WHAT HAPPENED WHEN A REAL FAMILY USED IT]" | **Jan 8** | Open |
| 6 | Create the public GitHub repo and push the code; send Claude the URL | The build VM has no git credentials. The README, video description and article need `[REPO URL]` | Before the video upload (about Jan 10) | Open |
| 8 | Record and upload the demo video following [video-script.md](video-script.md) and its recording checklist: under 3:00, "AWS Amplify your Ideas competition" said aloud, description starting with `#AWSAmplifyCompetition`, public. Send Claude the URL | Required for submission | **Jan 15** (aim for Jan 12) | Open. Script ready (about 2:47); needs #2, #4 and #7 first |
| 9 | Publish the article on AWS Builder Center from [article-draft.md](article-draft.md), tag `#personal-expression`. First fill its placeholders: live, repo and video URLs, costs from the billing console, the family session, deploy day | At least 500 words; judges read it | **Jan 15** (aim for Jan 13) | Open. Draft ready (about 1,270 words); needs #13 and the URLs |
| 15 | Submit the entry on the competition site as the entrant from #1, with the live URL, repo URL, video URL, article URL and the category `#personal-expression`. Check [requirements-checklist.md](requirements-checklist.md) first | The only deadline that cannot move | **Jan 15, 2027, 11:59 p.m. PT** | Open |
| 10 | Visit the live app (sign in, open a house) every few days through Feb 12 | The free plan pauses a backend unused for 7 days; judging runs Jan 16 to Feb 12 | Judging period | Open |
| 16 | Before the next production deploy: apply migration `migrations/20261221000001_chat_reads.sql` (adds the `chat_reads` table for "Seen by"), then say yes to deploy | Without the table the chat still works; only "Seen by" stays empty | Done 2026-12-21 (deployment 6j63wzzjoc) | Done |

## Done

| # | What | Date |
|---|---|---|
| 2 (part) | Quota increase requested on `hackathon` (…2543): Amplify Gen 3 apps → 25 | 2026-12-11 |
| 2, 6, 7 (in practice) | App deployed and live at https://house-we-left.amplify.app, public repo at https://github.com/ghassanelgendy/house-we-left, live URL in README. Homepage, /demo and /api/health checked 2026-12-15 | 2026-12-15 |
| 3 (part) | Bedrock Nova Lite answered in eu-north-1: recorded Arabic room graph saved as the demo output and golden file, auto toolChoice fallback added. Whether DESCRIBE_ENABLED is on in production still needs confirming on the live account | 2026-12-12 |
| 4 (prerequisite) | `docs/demo-recordings.md` written (the item used to say "once it exists") | 2026-12-11 |
| 8 (prerequisite) | `docs/video-script.md` written (the item used to say "once it exists") | 2026-12-11 |
| 9 (prerequisite) | `docs/article-draft.md` written (the item used to say "once it exists") | 2026-12-11 |
