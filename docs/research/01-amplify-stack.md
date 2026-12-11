# 01 — Amplify Gen 3 stack: what Missed Sales and the skill tell us

Researched 2026-12-11, read-only, on the VM. Sources: `/mnt/data/work/missed-sales`, the skill at `~/.claude/skills/aws-amplify/` (98 reference files), and read-only AWS CLI calls on both profiles. No models were invoked and nothing was created.

## What this means for The House We Left

- **There is no Storage feature in Gen 3.** Photos and voice notes need our own S3 bucket, created outside Amplify and attached with `aws amplifygen3 integration connect s3`. Access control is ours to write in server routes.
- **Uploads over about 5 MB cannot pass through the app.** The request body cap is 6 MB. Photos and audio should go browser → S3 with a presigned URL from a server route. The bucket then needs a CORS rule we add ourselves.
- **Database, sign-in, RLS and the Data API are all there** and proven by Missed Sales. The demo house, sign-up, and invite links can copy its patterns almost directly.
- **Sharing by family is supported in plain SQL**: a membership table plus a `SECURITY DEFINER` helper in a `private` schema (documented pattern). Invite links are not a feature; we build them with a random code and a service-role server route.
- **No realtime, WebSockets, cron or serverless functions.** Relatives see each other's additions by polling. Server work lives in Next.js route handlers, capped at 60 seconds.
- **Bedrock has a first-party integration** with automatic least-privilege IAM. Transcribe does not: it needs a `custom` integration and `full` role-permissions mode, which the skill treats as a step needing the owner's yes.
- **The `hackathon` account is still blocked**: Gen 3 quotas for apps, backends, branches, build minutes and concurrent deployments are 0. Transcribe is explicitly denied there by a service control policy.
- **The `default` account can deploy** (5 apps, 1 backend) and Transcribe answers, but it is not on the free-plan experience, so usage there may cost real money.
- **Free-plan risk for judging:** a backend unused for 7 days is paused until someone runs `backend resume`.
- **Speech-to-text fallback already exists**: Missed Sales uses the browser's speech recognition (`src/components/counter/useSpeech.ts`), which needs no AWS service.

## 1. Patterns to copy from Missed Sales

| Concern | How it is done | Example file |
|---|---|---|
| Config | `name`, `deploy` (`npm ci`, `npx @aws-amplifygen3/adapter-nextjs`, output `.amplify`), `backend.auth` with `appName` and `emailAndPassword` | `amplify.jsonc` |
| Env vars to the browser | `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` inlined at build | `next.config.ts` |
| Browser client | One `createClient(url, publishableKey)` from `@aws-amplifygen3/backend-client-js`; `anon` until sign-in | `src/lib/backend.ts` |
| Sign-up / sign-in | `backend().auth.signUp.email(...)`, `signIn.email(...)`, `getSession()`; errors matched on `error.code` | `src/components/auth/AuthPage.tsx`, `src/lib/useOwner.ts` |
| Data reads | Supabase-like `.from("shops").select(...).eq(...)`; RLS filters rows | `src/lib/useOwner.ts` |
| Tables + RLS | One migration creates tables, enables RLS, adds one policy per operation using `(select auth.uid())`, then grants. `owner_id text default auth.uid() references auth."user"(id)` | `migrations/20261211100000_create_shops_items_asks.sql` |
| No-sign-up demo | Seeded by migration with fixed UUIDs and `is_demo = true`; policies allow `anon` to read `is_demo` rows | `migrations/20261211100100_demo_cafe_nour.sql` |
| Service-role client | `createClient(url, { awsCredentialsProvider: fromNodeProviderChain() })`, no key, guarded by `import "server-only"`. Bypasses RLS | `src/lib/server/admin.ts` |
| Public write by link | Random `counter_code` in the URL; `POST /api/asks` validates, rate-limits per IP, writes as service role. `anon` has no insert grant | `src/app/api/asks/route.ts` |
| Bedrock | `BedrockRuntimeClient` + `ConverseCommand`, region from `BEDROCK_REGION ?? AWS_REGION`, model from `BEDROCK_MODEL_ID ?? AI_MODEL_ID`, 8 s abort, strict JSON validated before saving, silent fallback | `src/lib/server/ai.ts`, `src/lib/server/group.ts` |

Other facts recorded in `docs/build-log.md`: the Data API path is `/rest/<table>` (not `/rest/v1`). Email verification is off by default. The chosen model was `amazon.nova-lite-v1:0` on demand, because the project rules exclude the cross-Region `eu.` profiles.

## 2. The skill and its reference files

Location: `/home/ubuntu/.claude/skills/aws-amplify/` (`SKILL.md`, version 3, plus `references/`). Nothing relevant was found in `node_modules` docs, `/mnt/data/work/scaffold` (bare Next.js scaffold) or `/mnt/data/work/build-check` (a copy of Missed Sales). `/mnt/data/work/house-we-left` exists with only an empty `docs/research/`.

| Group | Files | Covers |
|---|---|---|
| Start, app, env | `getting-started`, `core-app`, `core-env`, `core-var`, `core-routes`, `core-git` | CLI setup, `amplify.jsonc`, environments, variables and secrets, routes, git |
| Backend basics | `backend-overview`, `-start`, `-available`, `-deploy`, `-add`, `-remove`, `-environments`, `-endpoint`, `-page-with-login`, `-postgres-best-practices` | What exists and what does not, first deploy, branches, pausing |
| Local stack | `backend-local-setup`, `-run`, `-dev-server`, `-commands` | `local init`, `local run`, ports, Mailpit |
| Migrations | `backend-migrations-create`, `-applied`, `-seed-types` | Table template, seeds, types |
| Auth and RLS | `backend-auth-config`, `-signin`, `-signup-email`, `-email-templates`, `-grants-rls`, `-policies`, `-keys`, `-data-api`, `-users` | Sign-in settings, shared rows, Data API |
| SDK | `backend-sdk-client`, `-auth`, `-server`, `-admin` | `createClient`, `createServerAuth`, `createServerAdmin` |
| Database | `backend-database-local`, `-cloud`, `-connect`, `-orm` | `db query`, psql, ORM |
| Integrations | `integration-overview`, `integration-aws`, `integration-custom` | DSQL, S3, Bedrock, everything else |
| Deploy | `deployment-deploy`, `-rollback`, `-ci-cd`, `gradual-deployment`, `pull-request-deployments`, `isr-cache` | Preview and production, promote |
| Web surface | `domains`, `firewall`, `access-control`, `identity-provider`, `networking-vpc` | Custom domains, WAF, gating |
| Debugging | `debugging*` (5), `logs`, `logs-config`, `metrics`, `troubleshooting*` (6), `backend-troubleshooting-*` (6) | Logs, limits, errors |
| Agent help | `agent-workflows`, `command-output`, `cli-json-output`, `what-not-to-do`, `non-technical-users` | Sequencing, output shapes |
| Gen 2 (ignore) | `gen2*.md` (20 files, including `gen2-storage`) | Old generation only |

Key findings by topic:

- **Sharing rows** (`backend-auth-policies.md`): a policy on `members` that reads `members` fails with `42P17` infinite recursion. Use `private.my_house_ids()` as `security definer`, grant execute to `authenticated`, and write policies as `house_id in (select private.my_house_ids())`. Roles come from a table, never from token claims.
- **Who is calling a server route** (`backend-sdk-auth.md`): deployed apps use token mode, so the server sees no session unless the browser client is created with `{ auth: { sessionStore: 'cookie' } }`. Then `createServerAuth({ baseUrl, publishableKey, cookies })` gives `getUser()`. Missed Sales did not need this; we will, for upload and AI routes.
- **Realtime, jobs, functions** (`backend-available.md`, "Not available"): no cron, no edge or serverless functions, no managed realtime, no WebSockets (handshake gets `400`). Offered instead: client polling, or an outside scheduler calling the Data API. `pg_cron` is not on the extension allowlist.
- **Other AWS services and IAM** (`integration-overview.md`, `integration-custom.md`, `what-not-to-do.md`): in the default `scoped` mode each deployment's session policy allows only its `s3`, `dsql`, `bedrock` integrations plus `amplifygen3:Connect`. Any other service is a `custom` integration and requires `env edit --role-permissions-mode full`. The CLI-made role has `PowerUserAccess`; the safer route is to write a least-privilege role first and attach it with `env edit --role-arn`.
- **Bedrock** (`integration-aws.md`): `aws amplifygen3 integration connect bedrock --name <n> --app <app> --env preview`. With `--arn` it pins one model and injects `BEDROCK_MODEL_ID`. Preview URLs are public, so AI routes must check the user or be rate-limited.
- **Variables and secrets**: `aws amplifygen3 var set NAME --secret`; never in `amplify.jsonc`, `NEXT_PUBLIC_*` or committed files. Integration variables are server-side only.
- **Deploy**: `aws amplifygen3 deploy` goes to `preview` (CLI deploys share the `source-upload` database branch). `deploy -e production` needs the owner's explicit yes. Each environment has its own database, users and key. A web rollback does not roll back the database.
- **Domains**: `domain add` and `domain verify --watch --timeout 10m`; HTTPS certificates are managed. Not needed for the hackathon.

Limits found:

| Limit | Value | Source |
|---|---|---|
| Request body | 6 MB | `troubleshooting-runtime.md`, quota L-3EB6D19F |
| Server function timeout | 60 s (middleware 10 s) | `troubleshooting-runtime.md` |
| Function memory / package | 2048 MB / 512 MB | service quotas |
| Data API query timeout | 3 s `anon`, 8 s `authenticated` | `backend-postgres-best-practices.md` |
| Auth emails | 100 per account, Region and day; 1 per address per minute | `backend-auth-signup-email.md` |
| Environments per app | 2 | service quotas |
| Free plan | Backend paused after 7 unused days, or when monthly BCU-hours or storage run out | `backend-environments.md` |

## 3. Storage: no

Evidence: `backend-available.md`, table "Not available": *"File storage (the CLI has no `storage` or bucket commands) → the `s3` integration for an existing bucket."* The only storage docs in the skill are `gen2-storage*.md`, which are Gen 2.

Documented alternative (`integration-aws.md`, "Amazon S3"):

- Create the bucket yourself, then `aws amplifygen3 integration connect s3 --name <n> --id <bucket> --env preview`. It injects `BUCKET_NAME` and `BUCKET_REGION` and grants the server code access to that bucket.
- Use `@aws-sdk/client-s3` in route handlers only.
- Files under about 5 MB may be posted through a route. Larger ones: *"upload from the browser straight to S3 with a presigned URL"*; add bucket CORS for `PUT` with `aws s3api put-bucket-cors`.
- Access control model: none built in. The route must check the user and house membership before signing a URL. Keys should be random, not client file names.

## 4. Account state (eu-north-1)

| Check | `hackathon` (…2543) | `default` (…9658) |
|---|---|---|
| `freetier get-account-plan-state` | FREE, ACTIVE, about 158 USD credits, expires 2027-05-26 | "Missing data for account" (not a free-plan account) |
| Max apps (L-437F4782) | **0** (default 25) | 5 |
| Max backends (L-738850BC) | **0** (default 2) | 1 |
| Max branches (L-20CC3CA3) | **0** (default 10) | 10 |
| Max build duration, minutes (L-7E47F9D1) | **0** (default 60) | 30 |
| Max concurrent deployments (L-57ECCF23) | **0** (default 5) | 1 |
| Environments per app / custom domains / integrations | 2 / 100 / 100 | 2 / 100 / 100 |
| Source upload storage / env var size | 50 / 4 | 50 / 4 |
| Request size / timeout / memory / package | 6 / 60 / 2048 / 512 | same |
| Other fixed quotas (same on both) | auth 200 req/s per env; 1000 request tokens/s per app; 1 access-control rule; 1 identity provider; 50 retained compute versions; ISR 256 / 128 / 10 | same |
| `amplifygen3 app list` | No apps | No apps |
| `transcribe list-transcription-jobs` | **AccessDenied: explicit deny in a service control policy** | Works (empty list) |
| `s3api list-buckets` | Works, 0 buckets | Works, 1 bucket |
| `bedrock list-foundation-models` | Works, 61 models | Identical list |

Bedrock in eu-north-1 (same on both profiles; all ACTIVE unless noted):

| Need | In-Region, on demand | Only through a profile |
|---|---|---|
| Text + image (vision) | `amazon.nova-lite-v1:0`, `moonshotai.kimi-k2.5` | Nova Pro, Nova 2 Lite, all Claude models, Pixtral Large |
| Text only | DeepSeek v3 / v3.2, Qwen3, `openai.gpt-oss-120b-1:0` and `-20b`, GLM 4.7 / 5, MiniMax, Devstral, Nemotron | Nova Micro |
| Speech | `amazon.nova-2-sonic-v1:0` (speech in; speech and text out), `amazon.nova-2-5-sonic` | — |
| Embeddings | `amazon.titan-embed-text-v2:0` | `cohere.embed-v4:0` |

EU cross-Region profiles (ACTIVE): `eu.amazon.nova-micro-v1:0`, `nova-lite`, `nova-pro`, `nova-2-lite`; `eu.anthropic.claude-haiku-4-5`, `haiku-5-5`, `sonnet-4-5`, `4-6`, `5`, `5-5`, `opus-4-5` to `5-5`; `eu.cohere.embed-v4:0`; `eu.mistral.pixtral-large`. Claude Fable and the OpenAI GPT-5/6 models exist only as `global.` profiles. LEGACY: Claude Sonnet 4.5, Opus 4.5, Pegasus 1.2.

Project rules: resources stay in eu-north-1, and the plan stays FREE, never upgraded (`CLAUDE.md`). The earlier decision read the `eu.` profiles as excluded, which leaves **`amazon.nova-lite-v1:0`** as the safe floor-plan model.

## 5. Local loop and the deploy blocker

- **Start**: `aws amplifygen3 local run` in the project folder. Needs Docker. It starts the backend container and Mailpit, applies `migrations/`, then starts `next dev` with both `AMPLIFY_BACKEND_*` variables set.
- **Ports in use now by Missed Sales** (`amplify.local.json`): 3000 frontend, 3001 backend, 5432 Postgres, 54323 console, 8025 Mailpit. Containers `amplify_missed-sales-2d980d` and `..._mailpit` are running. A second app must use other ports or wait.
- **Checks** (`package.json`): `npm test` (`node --test src/lib/*.test.ts`), `npm run typecheck`, `npm run lint`, `npm run build`.
- **Local AI**: export `AWS_REGION=eu-north-1` and `AI_MODEL_ID`; without them the code falls back.
- **Policy tests** must go through the Data API as two users and signed out; `local db query` bypasses RLS.
- **Screenshots**: output folders are in `.taste-skill/` (`inspect-home`, `inspect-demo`, `inspect-counter`, `flow`, `owner-flow`, `page`), which points to the taste skill's browser inspector. The exact command is not written down.
- **Blocker** (`/mnt/data/work/deploy-preview.log`, `docs/build-log.md`): `aws amplifygen3 deploy` created IAM roles, then failed with *"You've reached the maximum number of apps for your account."* Cause: the zero quotas above. Bedrock `Converse` on Nova Lite also returned "Operation not allowed" on that account. Needs a quota increase or AWS Support.

## Open questions / not verified

- Whether Bedrock invocation works on either account today. Only listing was tested. The "Operation not allowed" result is from the build log.
- Whether the competition accepts a deploy from the `default` account, and what it costs there. Its plan state is unknown.
- Whether S3 bucket creation is allowed on the `hackathon` free plan (listing works; creation not tried).
- Whether presigned URLs signed with the deployment's scoped session credentials work, and how long they stay valid.
- Whether Transcribe can be used at all under the rules: it is denied on `hackathon`, and elsewhere needs `full` mode. Nova Sonic for transcription from a 60-second route handler with no WebSockets is untested.
- Free-plan numbers (database storage, BCU-hours, hosting allowances). The skill points to the Amplify pricing page and gives none.
- How to run two local stacks side by side (port flags for `local init` / `local run` not read).
- The exact screenshot command used for Missed Sales.
- Whether a quota-increase request for the `hackathon` account has been filed.
