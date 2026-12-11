# 04 — Voice, AI, cost and privacy

All sources accessed 2026-12-11. Numbers in brackets like [S3] point to the Sources list. Prices are USD. "Not verified" items are collected at the end.

## Recommended choices

- **Record with `MediaRecorder`**, picking the first supported type from `audio/mp4` (AAC), then `audio/webm;codecs=opus`. Keep the original file. Add a plain "upload an audio file" button as the fallback.
- **Transcode to M4A (AAC) only if testing shows playback failures.** WebM plays on iOS from 17.4 and Ogg Opus from 18.4; older iPhones need AAC [B2][B3][B4].
- **Transcription is optional for the demo.** The demo moment is playback of a real voice. Ship "type a caption" first.
- **Amazon Transcribe is not on the free plan** (Paid Plan only) [A1]. If you want AI transcripts without upgrading, test Voxtral Small in Stockholm on Egyptian samples; otherwise keep captions typed.
- **Floor-plan model: Claude Haiku 5.5 via `eu.anthropic.claude-haiku-5-5`** (structured outputs, image input, EU-only routing) [M3]. **Fallback: Amazon Nova Lite in-Region** with a forced tool call [M2][M7].
- **Pre-compute every AI result for the public demo house.** Live generation on the demo gets a per-IP and a global daily cap.
- **Expected cost: about $1–15 for the judging period and about $10–50 a month for 100 families.** Check the free plan's 6-month expiry date now [C1].
- **Never synthesise or clone a voice.** Play only real recordings. Label AI layouts and AI transcripts as guesses.
- **Invite links are secrets**: 128-bit random tokens, revocable, with owner / contributor / viewer roles [P12].

## 1. Recording voice in the browser

| Topic | Finding |
|---|---|
| Support | `MediaRecorder`: Chrome 49+, Firefox 29+, Safari 14.1+, iOS 14.5+; 96.9% global [B1]. |
| Formats produced | Chrome: WebM/Opus. Safari: MP4/AAC; WebM/Opus added in 18.4 [B2][B5]. |
| Playback | WebM: iOS 17.4+ [B3]. Ogg Opus: Safari 18.4+ [B2]. AAC: 97.5% global, "partial" in Firefox [B6]. |
| Permissions | HTTPS only. The browser prompts at least once [B7]. Start recording from a button tap. |
| In-app browsers | WKWebView allows capture from iOS 14.3 only if the host app has permission [B5]. Detect failure and show "Open in Safari/Chrome". |
| Chunks | `start(timeslice)` emits chunks; concatenate before upload [B8]. Chrome WebM has no seek cues [B9]. |
| Size | 32 kbps ≈ 0.24 MB/min; 128 kbps ≈ 0.96 MB/min (arithmetic). Set `audioBitsPerSecond` [B10]. |
| Waveform | Live: `AnalyserNode` [B11]. Stored: wavesurfer.js (BSD-3) with precomputed peaks [B12]. |
| File fallback | `capture` is not reliable for audio. iOS treats `accept="audio/*"` as video [B13][B14]. Use a normal file picker. |
| WhatsApp notes | Voice messages are Ogg/Opus [B15]. They play in Chrome and Firefox, and in Safari from 18.4 [B2]. Transcribe accepts Ogg and WebM [T2]. |

Practical limits: cap a note at 5 minutes and 10 MB. Record in one piece and upload once; chunked upload is not needed at this size.

## 2. Speech-to-text for Arabic

| Option | Stockholm? | Free plan? | Arabic | Price |
|---|---|---|---|---|
| Amazon Transcribe batch | Yes, batch only [T3] | **No, Paid Plan** [A1] | `ar-SA` (MSA), `ar-AE` (Gulf). No Egyptian or Levantine [T1] | $0.006/min [C5] |
| Voxtral Small 24B (Bedrock) | Yes, in-Region [M5] | Yes (Bedrock) | Arabic not named by Mistral [M6] | $0.12 / $0.36 per 1M tokens [C4] |
| Nova 2 Sonic / 2.5 Sonic | Yes [M4] | Yes | Live speech-to-speech stream only; wrong tool [M4] | — |
| Whisper (Bedrock Marketplace) | Paid endpoint; blocked by the spend-limit policy [A3][M8] | No | — | — |
| Web Speech API | Browser | Free | Partial in Chrome and Safari, off in Firefox [B16] | $0 |

Transcribe batch accepts AMR, FLAC, M4A, MP3, MP4, Ogg, WebM and WAV, up to 2 GB and 8 hours [T2][T3].

**Dialect accuracy is poor everywhere.** Published word error rates:

| System | Test | WER |
|---|---|---|
| Amazon Transcribe | Jordanian 45.5%, Palestinian 52.4% | [E2] |
| Whisper large-v3 | Egyptian 49–59%, Jordanian 40–48%, Palestinian 50–58% | [E1] |
| Whisper large-v3 | MGB-3 Egyptian 35.7% | [E2] |

Roughly every second or third word is wrong. So treat any transcript as a draft that a relative corrects.

**Recommendation.** Path: audio kept as-is plus a typed caption. Optional: a "draft transcript" button using Voxtral Small, only after it passes a test on real Egyptian audio. Both Voxtral models reach end of life on 2027-03-30, after judging ends [M5]. Fallback if you upgrade to the Paid Plan: Transcribe batch with `ar-SA`.

## 3. Bedrock models for the floor plan

| Model | Reach from Stockholm | Structured output | Image in | Price in / out per 1M |
|---|---|---|---|---|
| Claude Haiku 5.5 | `eu.` profile, EU Regions only [M3] | Yes [M3] | Yes | $0.11 / $0.55 (listed; looks low) [C4] |
| Claude Haiku 4.5 | `eu.` profile [M9] | Yes | Yes | $1.10 / $5.50 [C4] |
| Nova Lite | In-Region [M2] | No; force a tool [M2][M7] | Yes | $0.065 / $0.26 [C4] |
| Nova 2 Lite | `eu.` profile [M1] | No; force a tool [M1] | Yes | $0.363 / $2.992 [C4] |

- **EU profiles** route only between Frankfurt, Stockholm, Milan, Spain, Ireland and Paris [M3]. The free-plan policy exempts `bedrock:InvokeModel` from the Region lock, so this should work [A3]. Test on day one.
- **Converse API**: one request shape for all models. JSON schema goes in `outputConfig.textFormat`. Every object needs `additionalProperties: false`. The first call with a new schema can take up to 90 seconds [M10].
- **Sketch photo → plan**: all four models accept images, so a photographed pencil sketch is feasible. Show the result as an editable guess.
- **Guardrails**: Arabic is supported only in the Standard tier [M11].
- **Quotas**: Nova Lite 200 requests/min in-Region; Haiku 4.5 10,000/min cross-Region [M12]. New accounts may get less.

**Cost per "generate a plan" call** (assumed 1,500 tokens in, 1,500 out):

| Model | Per call | Per 1,000 calls |
|---|---|---|
| Nova Lite | $0.0005 | $0.49 |
| Haiku 5.5 (listed price) | $0.0010 | $0.99 |
| Nova 2 Lite | $0.0050 | $5.03 |
| Haiku 4.5 | $0.0099 | $9.90 |

**Access errors on new accounts** [M13][M14]:

| Symptom | Cause | Fix |
|---|---|---|
| Access denied on a Claude model | Marketplace subscription not finished (up to 15 min), or missing `aws-marketplace:Subscribe` | Wait; add the permission |
| Access denied on Haiku 4.5 | Anthropic use-case form not submitted | Submit it in the console |
| `INVALID_PAYMENT_INSTRUMENT` | No valid payment method | Add a card as default |
| `ThrottlingException` | Quota hit | Back off; request an increase |
| Denied near the spend limit | Spend-limit policy blocks `InvokeModel` [A3] | Raise the limit |

## 4. Storing photos and audio

S3 Standard in Stockholm: $0.023/GB-month, PUT $0.005 per 1,000, GET $0.0004 per 1,000, transfer out $0.09/GB after 100 GB free each month [C2].

- **Pattern**: the server checks the user's role and quota, then issues a short-lived presigned PUT URL with a fixed key and content type. Downloads use presigned GET URLs. The bucket stays private.
- **Photos**: resize in the browser to 2,000 px JPEG (about 0.5 MB). Drawing to a canvas drops EXIF and GPS [B17]. Cap at 10 MB.
- **HEIC**: only Safari displays it [B18]. Use `accept="image/jpeg,image/png"` so iOS converts [B19].
- **Audio**: about 0.25–0.5 MB per minute.

| Case | Assumption | Storage/month | Transfer |
|---|---|---|---|
| Demo house | 20 photos, 8 notes ≈ 15 MB | under $0.01 | $0 |
| 100 families | 50 photos + 30 two-minute notes ≈ 55 MB each = 5.5 GB | $0.13 | $0 (under 100 GB) |

## 5. Running-cost model

| Item | Judging period (4 weeks, demo only) | 100 active families / month |
|---|---|---|
| Hosting (new Amplify) | $0 on Basic [C3] | $0 on Basic, or $20 on Pro [C3] |
| Database (the Postgres that comes with the Amplify Gen 3 backend; see 01) | $0 on the free plan | $0 while inside the free plan's monthly compute and storage allowance; those numbers were not found (see 01, open questions) |
| S3 | under $0.01 | about $0.20 |
| Bedrock | $1–14 (cap 50 live calls/day) | $2–20 (2,000 calls) |
| Transcription | $0 (pre-computed) | $6 (1,000 min on Transcribe, Paid Plan) [C5] |
| Email (SES) | $0 (links shared by WhatsApp) | $0.10 per 1,000 [C7] |
| **Total** | **about $1–15** | **about $10–50** |

**What could cost money or break the demo:**

- **Free plan expiry.** It ends after 6 months or when credits run out. The account then closes [C1]. If that date falls before 2027-02-12, upgrade first.
- **Amplify Basic stops serving** at its monthly limit (100 GB, 1M CDN requests) [C3]. Keep media on S3 presigned URLs.
- **Bedrock abuse** on the public demo. See section 6.
- **Spend limits** exist only on the Paid Plan and pause the whole project [C8]. Budgets alerts are free [C9]. Set one at $10.
- **SES sandbox**: 200 emails a day, verified recipients only [C10]. Avoid depending on email.

## 6. Protecting the public demo

| Control | How |
|---|---|
| Pre-computed results | The demo house ships with stored AI output. Visitors read it; no model call. |
| Per-IP token bucket | One database row per hashed IP: 3 live generations per day. |
| Global daily cap | One counter: 50 calls per day. After that, show the stored example. |
| Signed short-lived token | The page gets an HMAC token (10 min). The AI route rejects calls without it. |
| CAPTCHA | New Amplify Basic includes a managed firewall; custom rules and CAPTCHA need Pro [C3]. Self-attached WAF is probably blocked on this account type [A2]. Cloudflare Turnstile is free and works on non-Cloudflare sites [P13]. |
| Input caps | 2,000 characters of text; 1 image; fixed `maxTokens`. |
| Cache | Hash the input; return the stored result for repeats. |

Prompt injection: put user text in a clearly marked data block, give the model no tools beyond the schema, and validate the JSON before use [P10]. Uploads: allowlist types, check magic bytes, cap size, generate file names, re-encode images [P11]. Without Rekognition, moderation is: private houses by default, a report button, owner removal, and a Bedrock Guardrail on text.

## 7. Privacy, consent and sensitivity

**GDPR.** Families may fall under the household exemption. The operator who provides the service does not [P1]. A voice recording is personal data. It becomes biometric data only if used to identify the speaker [P2]. GDPR does not cover the dead, but member states may add rules [P3]. Memories can reveal religion or health, so ask for explicit consent.

**Egypt, Law 151/2020.** It covers Egyptians anywhere. Biometric, health, religious and all children's data are sensitive. Consent must be explicit. Transfers abroad need a licence. Executive Regulations have been enforced since 2026-11-01 [P4][P5]. A personal-use exclusion exists [P6]. This is a reason to keep the demo invented and the app small.

**Build these in:**

- **Consent to record another person**: "I am recording [name] with their knowledge. They agree that family members with the link can listen." One checkbox per recording.
- **Roles**: owner (manage, delete, export), contributor (add and edit own items), viewer.
- **Links**: 128-bit random token [P12], stored hashed, revocable, 30-day default expiry, no personal data in the URL.
- **Delete my house**: removes database rows, S3 objects, transcripts and cached AI output. Show a 7-day undo, then purge.
- **Export everything**: one ZIP with original photos, original audio, and a JSON file of the plan and memories.
- **Each contributor can delete their own items.** Anyone pictured can ask for removal.
- **No under-16 accounts**; children's material only via an adult.

**Privacy notice outline**: who runs it; what we store; why; where (AWS, EU); which AI services see your text; who can see a house; how long we keep it; how to delete or export; contact.

**Voices of the dead.** Research on "deadbots" calls for consent, transparency and a dignified way to retire the data [P7]. EU AI Act Article 50 requires marking synthetic content and has applied since 2026-08-02 [P8][P9]. Clear lines:

- Never clone, synthesise or "continue" a voice. No chatbot of a relative.
- Play only the original recording, with name and date.
- Label AI layouts "a first guess — please correct it".
- Label AI transcripts "draft, may be wrong".
- Let the owner mark a person as deceased and decide who may still listen.

## 8. Accessibility and language

- Set `<html lang="ar" dir="rtl">`. Use `dir="auto"` on user text and `<bdi>` around names.
- Use CSS logical properties (`margin-inline-start`, `inset-inline-end`). Do not mirror the floor plan itself.
- Fonts, all SIL OFL 1.1 with Arabic: IBM Plex Sans Arabic, Noto Naskh Arabic, Noto Sans Arabic, Readex Pro, Cairo, Tajawal [P14].
- Audio needs a text alternative (WCAG 1.2.1, Level A) [P15]. A typed caption meets this.
- Touch targets: at least 24 px (AA); aim for 44 px or more [P16].

| Contributor sign-in | Friction | Abuse risk | Verdict |
|---|---|---|---|
| Link + type your name | Lowest | Anyone with the link can post or impersonate | **Use this.** Owner can revoke the link and remove items |
| Link + 4-digit house PIN | Low | Lower; PIN travels separately | Good optional extra |
| Email magic link | Medium; many elders lack email; SES sandbox | Low | Owner only |
| Full account | High | Lowest | Not for contributors |

Store a device cookie so a returning relative keeps their name and can edit their own items.

## Sources

**Account and Regions**
- [A1] https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html
- [A2] https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html
- [A3] https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

**Transcribe**
- [T1] https://docs.aws.amazon.com/transcribe/latest/dg/supported-languages.html
- [T2] https://docs.aws.amazon.com/transcribe/latest/dg/how-input.html
- [T3] https://docs.aws.amazon.com/general/latest/gr/transcribe.html

**Bedrock**
- [M1] https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-2-lite.html
- [M2] https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-lite.html
- [M3] https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-haiku-5-5.html
- [M4] https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-amazon-nova-2-sonic.html
- [M5] https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-mistral-ai-voxtral-small-24b-2507.html
- [M6] https://mistral.ai/news/voxtral/
- [M7] https://docs.aws.amazon.com/nova/latest/userguide/prompting-structured-output.html
- [M8] https://docs.aws.amazon.com/bedrock/latest/userguide/bedrock-marketplace-model-reference.html
- [M9] https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-haiku-4-5.html
- [M10] https://docs.aws.amazon.com/bedrock/latest/userguide/structured-output.html
- [M11] https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-supported-languages.html
- [M12] https://docs.aws.amazon.com/general/latest/gr/bedrock.html
- [M13] https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html
- [M14] https://docs.aws.amazon.com/bedrock/latest/userguide/troubleshooting-api-error-codes.html

**Costs**
- [C1] https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html
- [C2] AWS price list, S3 and data transfer: https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/eu-north-1/index.json
- [C3] https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html and https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/
- [C4] AWS price list, Bedrock: https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonBedrock/current/eu-north-1/index.json and https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonBedrockFoundationModels/current/eu-north-1/index.json
- [C5] AWS price list, Transcribe (eu-north-1), and https://aws.amazon.com/transcribe/pricing/
- [C6] AWS price list, DynamoDB: https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonDynamoDB/current/eu-north-1/index.json
- [C7] https://aws.amazon.com/ses/pricing/
- [C8] https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html
- [C9] https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/
- [C10] https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html
- [C11] https://aws.amazon.com/waf/pricing/

**Browser**
- [B1] https://caniuse.com/mediarecorder
- [B2] https://webkit.org/blog/16574/webkit-features-in-safari-18-4/
- [B3] https://caniuse.com/webm
- [B4] https://caniuse.com/opus
- [B5] https://webkit.org/blog/11353/mediarecorder-api/
- [B6] https://caniuse.com/aac
- [B7] https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- [B8] https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/start
- [B9] https://issues.chromium.org/issues/40482588
- [B10] https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/MediaRecorder
- [B11] https://developer.mozilla.org/en-US/docs/Web/API/AnalyserNode
- [B12] https://github.com/katspaugh/wavesurfer.js
- [B13] https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture
- [B14] https://bugs.webkit.org/show_bug.cgi?id=242110
- [B15] https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/audio-messages
- [B16] https://caniuse.com/speech-recognition
- [B17] https://www.w3.org/Bugs/Public/show_bug.cgi?id=23510
- [B18] https://caniuse.com/heif
- [B19] https://bugs.webkit.org/show_bug.cgi?id=267277

**Arabic speech evaluations**
- [E1] Casablanca dataset: https://arxiv.org/html/2410.04527v1
- [E2] ACL 2024: https://aclanthology.org/2024.acl-long.680.pdf
- [E3] Open Universal Arabic ASR Leaderboard: https://arxiv.org/html/2412.13788v1

**Privacy, security, accessibility**
- [P1] GDPR Recital 18: https://gdpr-info.eu/recitals/no-18/
- [P2] EDPB Guidelines 02/2021: https://www.edpb.europa.eu/system/files/2021-07/edpb_guidelines_202102_on_vva_v2.0_adopted_en.pdf
- [P3] GDPR Recital 27: https://gdpr-info.eu/recitals/no-27/
- [P4] Latham & Watkins comparison: https://www.lw.com/en/offices/admin/upload/SiteAttachments/Egypts-Personal-Data-Protection-Regime-vs-the-GDPR-A-Comparison.pdf
- [P5] CMS on the Executive Regulations: https://cms.law/en/are/legal-updates/egypt-s-pdpl-executive-regulations-issued-one-year-compliance-countdown-begins
- [P6] Library of Congress: https://www.loc.gov/item/global-legal-monitor/2020-10-29/egypt-countrys-first-law-on-protection-of-personal-data-enters-into-force/
- [P7] Hollanek & Nowaczyk-Basińska 2024: https://link.springer.com/10.1007/s13347-024-00744-w
- [P8] AI Act Article 50: https://artificialintelligenceact.eu/article/50/
- [P9] https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force
- [P10] OWASP LLM01:2025: https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- [P11] OWASP File Upload Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- [P12] OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- [P13] https://developers.cloudflare.com/turnstile/plans/
- [P14] Google Fonts metadata, e.g. https://raw.githubusercontent.com/google/fonts/main/ofl/readexpro/METADATA.pb
- [P15] https://www.w3.org/TR/WCAG22/
- [P16] https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html

## Not verified

- **Haiku 5.5 price.** The price list shows $0.11 / $0.55, ten times cheaper than Haiku 4.5. Confirm in the console before quoting it in the article.
- **Bedrock pricing page.** The public page did not render Nova or Claude tables; prices come from the AWS price list JSON. One AWS doc page says geo profiles carry "no surcharge", which conflicts with the 10% difference in the price list.
- **Cross-Region profiles on the free plan.** Inferred from the policy page; no explicit statement. Test `eu.` profiles on day one.
- **"Operation not allowed" error.** Not found on a primary source. The table lists the documented causes instead.
- **New-account Bedrock quotas.** Only default quotas are published.
- **Voxtral on Bedrock**: accepted audio formats, tokens per audio minute, and Arabic quality. Voxtral shows only `-mantle-` price entries in Stockholm.
- **Arabic quality of Nova and Claude models.** No evaluation found; test with Egyptian text.
- **Amazon Transcribe on Egyptian Arabic.** No public figure. Language identification for Arabic was not checked.
- **Chrome recording to `audio/mp4`**, Firefox's default container, and the default Opus/AAC bitrates.
- **WhatsApp export file extension** on iPhone, and recording inside the WhatsApp in-app browser.
- **iOS stripping GPS on upload** and HEIC conversion details (bug-tracker snippets only).
- **Self-attached WAF on Amplify** for this account type. WAF pricing changes on 2027-02-01 [C11].
- **Standard-tier Guardrails on the free plan.**
- **Amplify legacy 12-month free tier** on the credit-based plan; S3 always-free amount; Lambda "always free" wording.
- **GDPR Articles 6, 8, 9, 12, 15, 17, 20**: article text not opened this session. Lindqvist and Ryneš summaries, the ICO and CNIL pages, and Italy's rule were seen as snippets only or not at all.
- **S3 presigned URL docs and MDN pages for `dir`, `<bdi>` and logical properties** were not opened; the advice is standard practice.
- **Web Speech API support for `ar-EG`.**
- **All cost totals are estimates** built on the stated assumptions, not measurements.
