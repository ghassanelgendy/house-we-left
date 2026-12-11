# Review of the design, 2026-12-11

Five reviewers, each with a fresh context and no knowledge of the drafting
discussion (the Elephant-Goldfish method): scope, inventive alternatives,
comprehension from the document alone, architecture, and implementation
readiness. Their findings were merged; each row says what was decided.

| # | Severity | Finding | Decision |
|---|---|---|---|
| 1 | Blocker | Deploy was the last milestone, although being live is pass/fail | Accepted. Deploy of the demo build moved to Dec 18 (D1), gated on owner-todo 2 |
| 2 | Blocker | No calendar and no cut line | Accepted. Dates, tiers, feature freeze Jan 8, explicit cut order |
| 3 | Blocker | Room identity across versions was undefined | Accepted. Keys minted once per house; versions are always copies; no matching step; tray for pins of absent rooms |
| 4 | Blocker | The backend pauses when idle and the demo never touches it | Accepted. `/api/health`, daily external ping, resume runbook, visible-tab polling with backoff |
| 5 | Blocker | Shared types and interfaces were created inside the milestones that consume them | Accepted. Contracts written in M0 and frozen; exact signatures and component props in the plan |
| 6 | Major | The hero feature (layers) came fifth | Accepted. Layers are M3, straight after the demo walk |
| 7 | Major | A judge on the no-sign-up path saw no AI | Accepted. The demo replays saved model output through the real placer, labelled as a replay |
| 8 | Major | The two hero features never met | Accepted. "Walk it as Teta remembers it": switching person morphs the walls while the recording plays |
| 9 | Major | Disagreement was only displayed | Accepted. Neutral questions generated from the differences, on the join page and in contested rooms |
| 10 | Major | Two media paths | Accepted. One path through the app, 4 MB cap, range-capable read route; database fallback behind the same routes |
| 11 | Major | Row level security too coarse; two authorisation systems | Accepted. All writes through route handlers with one `authorise`; RLS select-only |
| 12 | Major | Guest gaps: no invite link on the member, lost cookies, shared-IP rate limits | Accepted. `invite_id`, join cap per invite, "are you one of these?" rejoin, per-invite counters |
| 13 | Major | Moving a local house to an account was one sentence | Accepted. Client UUIDs, idempotent replay, local copy removed after read-back |
| 14 | Major | Alignment and agreement had no definitions; placer guarantees unstated | Accepted. Both specified with testable rules |
| 15 | Major | Strings written before the dictionary existed | Accepted. Dictionary per area from M0, English and Arabic together |
| 16 | Major | "Done when" conditions were not checkable by a command | Accepted. Each milestone names tests or a smoke script |
| 17 | Major | Test conventions differed from the sibling project | Accepted. Relative `.ts` imports in `src/lib`, no enums, injected browser APIs |
| 18 | Major | Demo recordings and usefulness proof had no dates | Accepted. Owner-todo dates: recordings Dec 28, one family session before Jan 8 |
| 19 | Major | Speculative scope | Mostly accepted. Cut: viewer role, deceased flag, floors, polygons, pan and zoom, speech input for descriptions, seven of ten golden cases, undo for delete. Kept: redo (free with undo), ZIP export (small, last in cut order), one QR code on the print sheet |
| 20 | Nit | Per-room QR codes on the print sheet | Declined for now. A printed code would embed a link that cannot be revoked per sheet |
| 21 | Nit | Server pages should render real content for the automated scorer | Accepted. Stated in non-functional requirements |
| 22 | Nit | Unproven performance numbers | Accepted. Removed |
| 23 | Nit | The model timeout plus retry exceeded the journey's 15 seconds | Accepted. One 14 second deadline |

Not changed: the document keeps its file-level plan, because the builders are
parallel agents who need it.

## Backend (M6) diff review, 2026-12-11

Two fresh reviewers read commit `eb1f2bb` without the implementer's notes:
one for security, one for design fit. Everything they found is being fixed,
and the decisions are written back into the design doc above.

| # | Finding | Severity | Decision |
|---|---|---|---|
| S1 | A `+xml` media type (for example `audio/x+xml`) was accepted and served inline, so an invited relative could run script as the owner | Critical | Exact allow-list plus first-byte check; every media response sends `nosniff` and a `sandbox` CSP |
| S2 | Moving to an account could delete a local memory whose file was missing | Important | Move such memories as text, compare pin ids on read-back, keep the local copy if any is missing |
| S3 | A typed name matching an existing relative took them over | Minor | 409, pick from the list |
| S4–S6 | Join slot, link, house and storage limits checked then acted on separately; owner check after an ignored upsert | Minor | Single atomic SQL statements; re-check the owner |
| S7–S11 | Plan size measured differently from the database; 416 header; one-hour media cache; body size trusted `Content-Length`; delete order | Minor | Fixed as listed in the fix commit |
| D1 | Cloud house had no Share or Edit tab, so CUJ 3 could not be done in the UI | Blocker | Next UI pass: Share tab with the invite panel, Edit tab on any store, error pages per reason, 30 s polling |
| D2 | Origin check and `Secure` flag depended on the host header, which may differ behind CloudFront | Blocker for deploy | `APP_ORIGINS` list; `Secure` in production |
| D3 | No timeouts; a paused backend hangs to the 60 s cap | Major | 8 s server, client timeouts; health reports the media store |
| D4 | Server messages English-only | Major | Stable error codes translated in the UI |
| D5 | Relatives lost their identity when a link was replaced | Major | Join lists every relative who came by link; choosing one moves them to the new link |
| D6 | Cloud and local stores differed on titles, typeless files, missing-house delete, version order, moved pin dates | Major/nit | Store parity pass |
