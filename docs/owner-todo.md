# Owner to-do

Things only a person can do. The build does not wait for these, but the
submission does. Newest status at the top of each item.

| # | Action | Why | Needed by | Status |
|---|---|---|---|---|
| 1 | Decide who enters this app | The rules allow one entry per person or team. Missed Sales is the first entry, so this app needs a different entrant with their own Builder Center profile. Ask the organisers if one person may be on a team for one entry and alone on another | Before submitting | Open |
| 2 | Get Amplify quotas raised on a free-plan account | On `hackathon` (…2543) apps, backends, branches, build duration and concurrent deployments are all 0. Only one increase request is open (2026-12-11, **apps → 25**). Without the other four the deploy still fails. In the Service Quotas console (Region eu-north-1, service AWS Amplify Gen 3) also request: max backends 2, max branches 10, max build duration 60 minutes, max concurrent deployments 5. Or use the second entrant's own free-plan account. Then run `aws login --profile <name>` on the VM | **Dec 18** | Open: apps requested, four still to request |
| 3 | Confirm Bedrock answers on that account | Missed Sales got "Operation not allowed" from `Converse` on `amazon.nova-lite-v1:0` in `eu-north-1`. Check Bedrock model access in the console. If it stays refused, the "describe your house" feature stays hidden. If it answers: `aws amplifygen3 integration connect bedrock --name describe --app <app> --env preview --arn arn:aws:bedrock:eu-north-1::foundation-model/amazon.nova-lite-v1:0`, then `aws amplifygen3 var set DESCRIBE_ENABLED 1`; the code is ready. If it answers, tell Claude: it will run Teta Aida's description through the real model once, save that response as the demo's output, and change the demo label from "worked example written by hand" to "recorded model output" | First deploy day | Open |
| 4 | Record the demo voice notes | The product promise is that every voice is a real recording. We must not use text-to-speech. Record 6 to 8 clips of 10 to 25 seconds, by people who agree to be published, following `docs/demo-recordings.md` once it exists | **Dec 28** | Open |
| 5 | Confirm the name | "The House We Left" or "The House We Remember". One constant in `src/lib/brand.ts` | Before the video | Open |
| 6 | Create the public GitHub repo and push | The remote VM has no git credentials | Before submitting | Open |
| 7 | Approve the production deploy | Standards: production needs the owner's yes | After preview is checked | Open |
| 8 | Record and upload the demo video | Under 3 minutes, says the competition name aloud, description starts with `#AWSAmplifyCompetition`. Script: `docs/video-script.md` once it exists | Jan 15 | Open |
| 9 | Publish the article on AWS Builder Center | At least 500 words. Draft: `docs/article-draft.md` once it exists. Tag `#personal-expression` | Jan 15 | Open |
| 10 | Visit the live app every few days through Feb 12 | The free plan pauses a backend unused for 7 days | Judging period | Open |
| 11 | Test on a real iPhone | Audio recording and playback differ on iOS | Before the video | Open |
| 12 | Set a free uptime monitor to call `/api/health` daily and email you on failure; if it fails, run `aws amplifygen3 backend resume` | Judge traffic to the demo does not touch the backend, so it can pause unnoticed. A pause caused by running out of the monthly compute allowance cannot be resumed until the 1st | Day of production deploy | Open |
| 13 | Run one real family session: three relatives rebuild one real house | Scoring asks for proof the app helps. Their words (with permission) go in the article | **Jan 8** | Open |
| 14 | Read the demand threads the research could not open (Reddit, ThriftyFun) | Needed before quoting demand in the article | Before the article | Open |
