# Working standards

How we work on this project. Change a standard here first, then follow the new version.

## 1. Priorities, in order

1. **Eligible.** Every item in [requirements-checklist.md](requirements-checklist.md) is met.
2. **Live.** The public URL works. A broken deploy gets fixed before anything else.
3. **One core story that works well.** Finish it before adding features.
4. **Scored.** Each feature should help at least one criterion: innovation, craft, usefulness, storytelling.

## 2. Workflow

- Decide the idea, then write a short spec (user, problem, core flow, what is out of scope), then build.
- Work in small steps that each leave the app runnable.
- `main` is always deployable. Features go on `feat/<name>` branches, fixes on `fix/<name>`.
- Commit messages: `type: summary` (`feat`, `fix`, `docs`, `chore`, `refactor`, `test`).
- Deploy to `preview` first. Production deploys need the owner's yes.

## 3. AWS and Amplify

- AWS CLI profile `hwl` (it owns the live app; the `hackathon` account has no app), Region `eu-north-1`. Pass `--region eu-north-1` every time: the profile defaults to us-east-1.
- Use the **AWS Amplify skill** for all Amplify work and record it in [build-log.md](build-log.md).
- Amplify Gen 3, staying on the free tier. Never mix Gen 2 and Gen 3 commands.
- Ask before creating anything that can cost money. Record running costs in the build log.

## 4. Code

- TypeScript in strict mode.
- Small files with one job each. Clear names over comments.
- Add a dependency only when writing it ourselves would be clearly worse.
- Formatter and linter pass before a commit.

## 5. Security

- No secrets in code, Git, or browser-visible variables.
- Every database table has grants, row level security and policies in its migration.
- Schema changes are new migration files. Never edit an applied one.
- Validate user input and file uploads on the server.
- Demo data is invented. No real personal data.

## 6. Design and user experience

- Works on a phone (360 px wide) and on a desktop.
- Every screen handles loading, empty and error states.
- Error messages say what happened and what to do next.
- Keyboard usable, labelled controls, readable contrast.
- A visitor can try the app without signing up (demo mode).

## 7. Testing and "done"

A task is done when:

- [ ] It works locally and `npm run build` passes
- [ ] The main logic has tests and they pass
- [ ] It was checked at phone and desktop width
- [ ] Failure cases show a useful message
- [ ] Docs are updated if setup or behaviour changed

## 8. Documentation

- The root `README.md` lets a stranger run the app from a fresh clone.
- Decisions go in the build log with the reason.
- Note "aha" moments and problems the day they happen; the article needs them.
- `docs/reference/` holds source material and is kept out of the public repo.

## 9. Writing and originality

- All code and content is our own or properly licensed.
- Other entries are for awareness only. We don't copy them.
- Claims in the article and video must be true and shown working.
