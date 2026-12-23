# AWS Agent Toolkit Proof — The House We Left

This document records how the **AWS Agent Toolkit** (`aws-amplify` and `amazon-bedrock` skills) guided the architecture, implementation, and verification of **The House We Left** on **AWS Amplify Gen 3** (`eu-north-1`).

## 1. Skills Used

| Skill | Scope in This Repository | Key Files |
| --- | --- | --- |
| `aws-amplify` (AWS Agent Toolkit) | Amplify Gen 3 Hosting, managed Postgres + RLS migrations, Auth, S3 storage integration, environment variables (`var set`), and policy verification | `migrations/`, `src/lib/server/admin.ts`, `src/lib/server/caller.ts`, `src/lib/server/authorise.ts`, `src/lib/server/media.ts`, `e2e/policies.mjs`, `docs/deploy.md` |
| `amazon-bedrock` (AWS Agent Toolkit) | Amazon Bedrock Converse API integration (`amazon.nova-lite-v1:0`), structured `ToolUse` room extraction, and Arabic `ToolUse` sequence fallback | `src/lib/server/bedrock.ts`, `src/lib/server/bedrockFallback.ts`, `src/lib/server/bedrock.test.ts`, `src/lib/describe/parse.ts`, `src/lib/describe/golden/teta-aida-ar.json` |

## 2. Amplify Gen 3 Architecture

```text
Browser (React 19, SVG floor plans, Boska + Amiri / Noto Naskh Arabic)
   |
   v
Next.js 16 on AWS Amplify Hosting (eu-north-1)
   |
   v
Route Handlers (/api/*): origin check, Auth session or guest cookie, caps
   |
   +--> Amplify Gen 3 Managed Postgres + RLS (@aws-amplifygen3/db-js, @aws-amplifygen3/postgrest-js)
   +--> Amazon S3 Private Bucket (@aws-sdk/client-s3) or Postgres `media` fallback table
   +--> Amazon Bedrock Converse (@aws-sdk/client-bedrock-runtime, amazon.nova-lite-v1:0)
```

### Managed Postgres with Row-Level Security (RLS)
- All persistent tables (`houses`, `versions`, `pins`, `members`, `invites`, `media`) are defined in SQL migrations under `migrations/`:
  - `20261211181857_create_core_tables.sql`
  - `20261211181859_media_fallback_table.sql`
  - `20261211190031_atomic_limits_join_and_media_store.sql`
- Every table enforces Row-Level Security (RLS), verified by `node e2e/policies.mjs` (237/237 checks: cross-family isolation, signed-out denial, guest scoping to own version/pins, revoked invite lockout, and media sandboxing).

### S3 Media Storage & Presigned / App-Sandboxed Access
- `src/lib/server/media.ts` uses `@aws-sdk/client-s3` (`PutObjectCommand`, `GetObjectCommand`, `DeleteObjectsCommand`, `HeadObjectCommand`, `ListObjectsV2Command`) when `BUCKET_NAME` and `BUCKET_REGION` are configured, storing photos and voice recordings under `media/<houseId>/<uuid>`.
- When no bucket is attached, media falls back seamlessly to the chunked Postgres `media` table (`pins.media_store`), so local and free-tier environments work without stranded objects.
- Media reads are gated by `/api/*` route handlers that verify either an Amplify Auth session or a valid guest invite cookie and enforce byte-range, MIME-type, and per-house 200 MB (`MAX_HOUSE_MEDIA_BYTES`) atomic quota limits.

### Auth + No-Account Guest Invite Links
- House creators sign in with Amplify Gen 3 email authentication (`@aws-amplifygen3/auth-js` in `src/lib/server/caller.ts` and `src/lib/server/authorise.ts`).
- Invited relatives do **not** need an AWS or app account: `src/lib/server/invites.ts` and `src/lib/server/join.ts` issue revocable invite links (with QR codes) that set a scoped guest cookie, letting relatives add their own floor-plan version and voice/photo pins while owners can revoke links or remove members at any time.

## 3. Amazon Bedrock Converse (`amazon.nova-lite-v1:0`) & Arabic ToolUse Fallback

- `src/lib/server/bedrock.ts` calls the Bedrock Converse API (`@aws-sdk/client-bedrock-runtime`) using `amazon.nova-lite-v1:0` (controlled by `DESCRIBE_ENABLED`) with a structured `record_rooms` tool schema to turn a user's written description of their home into a room graph.
- **Arabic ToolUse Fallback (`src/lib/server/bedrockFallback.ts`)**: When given Arabic descriptions, `amazon.nova-lite-v1:0` can emit `<thinking>` blocks before `toolUse`, causing Bedrock to reject a forced `toolChoice: { tool: { name: "record_rooms" } }` call with `ModelErrorException` / `ValidationException` (`Model produced invalid sequence as part of ToolUse`).
- `withAutoToolFallback` detects this via `isToolUseSequenceError` and automatically retries with `toolChoice: { auto: {} }`, allowing `src/lib/describe/parse.ts` to extract the `record_rooms` `toolUse` block cleanly. This behavior is unit-tested in `src/lib/server/bedrock.test.ts` and captured in `src/lib/describe/golden/teta-aida-ar.json`.

## 4. $0/mo Free-Tier Architecture

The system is engineered to run at **$0/mo** on AWS Free Tier and in zero-backend mode:
- **Local-First & `/demo`**: The bundled example house and browser-saved houses run with zero AWS calls.
- **Serverless Pay-Per-Use**: Amplify Gen 3 Hosting, Postgres, Auth, and S3 incur no idle cluster charges when unused, and the `media` table fallback eliminates even S3 requirements in minimal setups.
- **Hard Cost Guardrails**:
  - `DESCRIBE_ENABLED` gates Bedrock calls; `/demo` replays recorded model output (`src/demo/description.ts`) with zero runtime inference cost.
  - Atomic SQL counters enforce a strict 200 MB media cap per house (`20261211190031_atomic_limits_join_and_media_store.sql`).
  - Floor plans are lightweight inline SVGs rather than heavy raster assets.
