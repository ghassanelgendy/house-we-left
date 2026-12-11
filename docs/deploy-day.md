# Deploy day runbook

From "the quotas are granted" to "the preview URL works". Every Amplify
command here comes from the AWS Amplify skill (`aws amplifygen3`, Gen 3).
Background and settings: [deploy.md](deploy.md). Production is the last step
and needs the owner's yes.

**[OWNER]** marks a step only the owner may run or approve: it signs in,
creates AWS resources, costs money, or touches production. The other steps
may be run by the owner, or by Claude once the owner has said yes to step 4.

Run everything from the app folder (the one holding `amplify.jsonc`), on the
build VM: `/mnt/data/work/house-we-left-m6`. Docker runs there, which
`db lint` and `backend gen-types` need.

## What was proven before deploy day (2026-12-11)

Without a deploy, on the VM, in a copy of the app folder:

*   `npm ci` from the lock file, then the platform's own build command,
    `npx @aws-amplifygen3/adapter-nextjs`, built `.amplify/` (static files,
    a `default` compute and a `middleware` compute for `src/proxy.ts`,
    `deployment-manifest.json` with runtime `NodeJs-24.x`). `"type":
    "module"` in `package.json` builds and runs: the adapter writes its own
    ESM entry that loads the CommonJS server.
*   The built compute bundle started on its own and answered `/api/health`
    200, `/demo` 200, a POST without `Origin` 403.
*   `next start` (production mode) against the local stack: sign-in cookie,
    `GET /api/houses` 200 with it and 401 without, POST without `Origin` 403,
    a foreign `Origin` 403, the app's own origin 201, an `APP_ORIGINS` origin
    and an `AMPLIFY_APP_URL` origin accepted, `/api/health` 200 JSON, a 3.9 MB
    voice note saved and a 4.2 MB one refused with 413, media answers with
    `content-security-policy: default-src 'none'; sandbox`, `nosniff`,
    `accept-ranges: bytes`, and `Range: bytes=0-99` answered 206 with
    `content-range`.

Not provable without a deploy: everything below from step 6 on. One thing to
watch: `next start` answered media with `Transfer-Encoding: chunked` and no
`Content-Length` (the route sets one; Next.js drops it). Step 13 checks what
the deployed app sends and whether the iPhone plays it.

## Steps

### 1. Sign in **[OWNER]**

```bash
aws login --profile <name>
export AWS_PROFILE=<name> AWS_REGION=eu-north-1
cd /mnt/data/work/house-we-left-m6
aws amplifygen3 app list
```

`app list` checks the credentials (exit 253 means none). Use the account
that will enter this app (owner-todo 1), on the free plan. Never upgrade the
plan.

### 2. Confirm the quotas (read-only)

Not a skill command, but read-only:

```bash
aws service-quotas list-service-quotas --service-code amplifygen3 --region eu-north-1 \
  --query "Quotas[?contains(['L-437F4782','L-738850BC','L-20CC3CA3','L-7E47F9D1','L-57ECCF23','L-591DCE19'], QuotaCode)].[QuotaName,Value]" --output table
```

Needed at least: apps 1, backends 1, branches 2 (preview's `source-upload`
and `production`), build duration 15 minutes (the build takes about 40 s),
concurrent deployments 1, environments 2. Any 0 here: stop, the deploy will
fail.

### 3. Check the app name and the code

```bash
aws amplifygen3 app get --app house-we-left    # expect: App 'house-we-left' not found
export npm_config_cache=/mnt/data/work/.npm-cache
npm ci
npm run check                                  # typecheck, lint, tests, next build
npx @aws-amplifygen3/adapter-nextjs            # optional: the build the platform runs; writes .amplify/
aws amplifygen3 local migration list           # every file "applied" on the local stack
```

If `app get` shows an app this project did not create, stop and choose
another `name` in `amplify.jsonc`: a deploy would replace its site and run
migrations on its database.

The upload is the folder minus `.gitignore` paths (`.secrets/`, `.env*`,
`amplify.local.json`, `.next/`, `.amplify/`, `.claude/` are left out).
`node_modules` and the output directory are never uploaded.

### 4. Create the app and its backend **[OWNER]**

Creates the app, its IAM roles and its backend from `amplify.jsonc` (the
`backend` block). Free plan only.

```bash
aws amplifygen3 create
aws amplifygen3 app get --app house-we-left --output json --query Backend.Status   # "READY"
```

### 5. Media store: keep the database fallback (decision)

Without a bucket, photos and voice notes are stored in the `media` table in
384 KiB parts. Recommended for the competition: nothing to create, nothing
billed outside Amplify, and `/api/health` reports `"media":"table"`.

Trade-off: the files count against the database's storage, and a free-plan
backend whose database reaches its storage limit is paused (read the limit
on the Amplify pricing page). Reading a file also costs database compute.
The app caps each file at 4 MB and each house at 200 MB.

Only if a bucket is wanted **[OWNER]**: create it outside Amplify (the skill:
Amplify does not create it), check it encrypts at rest
(`aws s3api get-bucket-encryption --bucket <bucket>`) and denies plain HTTP,
then connect it to preview. The name gives the default variables
`BUCKET_NAME` and `BUCKET_REGION`, which the code reads; do not pass
`--prefix`:

```bash
aws amplifygen3 integration connect s3 --name media --id <bucket> --env preview
aws amplifygen3 integration get --name media
```

It takes effect at the next deploy. Earlier files stay in the table (each pin
records its store).

### 6. First deploy, to preview

```bash
aws amplifygen3 deploy --logs
```

`deploy` targets `preview` by default. Never add `-e production` here. The
first deploy with a backend can wait `Queued` while its database is created
(up to an hour). Expect `Migrations applied` (3 files), then
`Deployment succeeded!`, then `<url> answers 200`. Keep both lines it prints:
`Visit:` (the preview URL) and `Monitor:`.

On a failure: `aws amplifygen3 deployment get --id <id>` and
`aws amplifygen3 logs get --log-type build -d <id>`. `INTERNAL_SERVICE_ERROR`:
retry once, then stop.

### 7. Environment variables, then deploy again

The platform sets `AMPLIFY_BACKEND_URL`, `AMPLIFY_BACKEND_PUBLISHABLE_KEY`
and the other `AMPLIFY_*` names itself: never `var set` them (the deploy
fails with `BINDING_RESOLUTION_FAILED`). A preview deployment gets no
`AMPLIFY_APP_URL`, so the Origin check needs `APP_ORIGINS` with the preview
URL from step 6 (origin only, no path):

```bash
aws amplifygen3 var set APP_ORIGINS https://<preview-host-from-Visit> -e preview
aws amplifygen3 var list --all -e preview      # APP_ORIGINS; no DESCRIBE_ENABLED (Describe stays off)
aws amplifygen3 deploy --logs                  # a variable takes effect at the next deployment
```

Leave `DESCRIBE_ENABLED` unset: it stays off until owner-todo 3 says Bedrock
answers. Writes work on the environment URL; a deployment's own URL
(`<id>--...`) is a different origin and answers 403 to saves.

### 8. Backend checks

```bash
curl -s https://<preview-host>/api/health      # {"ok":true,"db":true,"media":"table"}
aws amplifygen3 migration list --env preview   # all three "applied", none pending
aws amplifygen3 db lint --env preview --schema public,private
aws amplifygen3 backend gen-types --env preview --output-file /tmp/db.types.preview.ts
diff src/db.types.ts /tmp/db.types.preview.ts && echo "types match"
```

`db lint` should report only `no_api_grant` on `usage` and `media` (server
only by design), as locally. `gen-types` connects as the environment's
database role, so a difference in objects that role cannot read is not a
fault; a difference in `public` tables is.

### 9. Policy tests against preview

Signs up two throwaway users in preview, checks the access rules through the
Data API and the routes, and deletes its house and users (the user delete is
signed with your AWS credentials, so keep `AWS_REGION=eu-north-1`).

```bash
export API=$(aws amplifygen3 backend info -e preview --query BackendUrl --output text)
export KEY=$(aws amplifygen3 backend info -e preview --query PublishableKey --output text)
export APP=https://<preview-host>
node e2e/policies.mjs
```

Every line PASS. If it prints `note: could not delete test user <email>`:
`aws amplifygen3 backend user delete --env preview --email <email>`.

### 10. Smoke test against preview

Needs Google Chrome, so run it on the Mac (or set `CHROME_PATH`):

```bash
BASE_URL=https://<preview-host> node e2e/smoke.mjs
```

Every line PASS, both viewports. In the first minute after a new URL, an
intermittent error is the URL reaching every edge location: run it again a
minute later.

### 11. Read the logs

```bash
aws amplifygen3 logs get -e preview --since 30m --filter "ERROR"
aws amplifygen3 logs get --log-type access -e preview --filter '{ $.surface = "web" && $.status_code >= 500 }'
```

### 12. By hand in a browser

Sign up on the preview URL, build a house, add a written memory, create an
invite link, open it in a private window and join as a relative, add a pin.
Open `/demo`, `/privacy`, `/houses`, and the join page.

### 13. The checks from owner-todo **[OWNER]** (11)

*   **iPhone audio (Range):** on a real iPhone, record a voice note in a
    signed-in house, reload, play it. Then check the headers the deployed
    app sends (cookie from the browser's dev tools, key from the pin):

    ```bash
    curl -s -D - -o /dev/null -H 'range: bytes=0-99' -H 'cookie: <session cookie>' \
      https://<preview-host>/api/media/<houseId>/<uuid>
    ```

    Expect `206`, `content-range: bytes 0-99/<size>`, `accept-ranges: bytes`,
    the sandbox CSP and `nosniff`. Note whether `content-length` is there
    (locally `next start` dropped it). If the iPhone does not play it, record
    this in the build log and tell Claude.
*   **4 MB upload:** add a photo or voice note just under 4 MB: saved. Just
    over 4 MB: the app says it is larger than 4 MB (a 413 from the route, not
    a CloudFront 400 or 403). Request bodies over 6 MB never reach the app.

### 14. Backend pause and resume

No command pauses the backend: the free plan pauses it after 7 days unused,
or when the month's compute is used up (then a resume is refused until the
1st, UTC).

```bash
aws amplifygen3 app get --app house-we-left    # Backend status, "BCU-hours this month", "Last used"
aws amplifygen3 backend resume                 # only when it shows PAUSED; runs in the background
aws amplifygen3 app get --app house-we-left    # READY again
curl -s https://<preview-host>/api/health      # {"ok":true,...}
```

Point the free uptime monitor of owner-todo 12 at `/api/health`.

### 15. Record it

Write the preview URL, the deployment ids, the policy and smoke results and
the iPhone result in `docs/build-log.md`, and tick owner-todo 2.

### 16. Production: only with the owner's yes **[OWNER]** (owner-todo 7)

Production has its own empty database and users: nothing is copied from
preview. Its deployments get `AMPLIFY_APP_URL`, which the Origin check
accepts, so `APP_ORIGINS` is needed there only for a custom domain.

```bash
aws amplifygen3 deploy -e production --logs
aws amplifygen3 migration list --env production
BASE_URL=https://<production-host> node e2e/smoke.mjs
```

Then put the production URL in the README (`[LIVE URL]`) and start the
uptime monitor on it.
