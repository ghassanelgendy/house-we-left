# Video script: The House We Left

Draft written 2026-12-11, updated 2026-12-15: the app is live, Bedrock
Nova Lite output for the demo is recorded and verified for Arabic, and
388 unit tests pass. The policy test passed 191 of 191 checks on the local
stack on 2026-12-11; say the real count from the run you record.
Target length 2:45. Hard limit: under 3:00.

Record after the deploy (shots 11 and 13 need the live app). The owner
decided on 2026-12-15 to ship with the demo voice notes still marked
"to be added" and with disclosed synthetic narration carrying the
memories; shot 4 therefore shows the memory caption, not a recording.

## Rules for this video

*   **Narration is synthetic and disclosed.** The owner chose a warm, calm
    text-to-speech narrator on 2026-12-15 instead of recording a voice-over.
    The video description must say so plainly. This applies to narration
    only: voices recorded inside a house, including the demo, are never
    synthesised.
*   **Demo voice notes stay "to be added" for this submission.** They will
    only ever be the real recordings described in
    [demo-recordings.md](demo-recordings.md). Until real clips exist, the
    demo shows "Recording to be added" and the narration carries the
    memories. Never fill them with synthetic voices.
*   **Say that the demo family is invented** (shot 3 does this).
*   **No music**, unless it is royalty-free, its licence allows this use, and
    it is credited in the description. Silence under the voice is fine.
*   **No third-party trademarks on screen**: no browser bookmarks bar, no
    extension icons, no other tabs, no desktop or dock, no brand names in the
    terminal prompt or window title. Record the browser in full-screen or
    kiosk mode.
*   **Only show what works.** Every shot is a real screen recording of the
    running app or a real terminal run. Placeholders in square brackets must
    be settled before recording.

## Script

Spoken words are at about 140 words per minute. "(pause)" means the voice
stops and the app's own sound, if any, plays.

| # | Time | On screen | Spoken (synthetic narration, disclosed) |
|---|---|---|---|
| 1 | 0:00 to 0:12 | Home page, desktop. The dark stage with the plan of Teta Aida's house drawing itself. Headline: "The house is gone. Walk through it." | A family home is sold, or pulled down, or left behind. Nobody kept a floor plan. One cousin says the kitchen was on the left. Another says, no, the right. |
| 2 | 0:12 to 0:25 | Slow scroll to the line "the kitchen was on the left ... This one keeps both." | This is The House We Left, my entry for the AWS Amplify your Ideas competition. It rebuilds a lost home from everyone's memories, and it keeps every version. |
| 3 | 0:25 to 0:37 | Back at the top. Tap the kitchen on the stage plan; the memory card for the kitchen appears. Tap "Next" once. | Tap any room on the home page to read what the family remembers there. This family is invented. Their recordings are still to be added, never synthesised. |
| 4 | 0:37 to 0:54 | Tap "Walk through Teta Aida's house". Tap "Start the walk". The marker moves from the front door into the entrance hall, then "Next room" into the kitchen. Teta Aida's kitchen memory caption is visible; the recording is marked to be added. | You start at the front door and walk room by room. Every memory keeps its caption, and a recording is only ever a real voice. |
| 5 | 0:54 to 1:04 | Still in the walk, kitchen open, recording still playing if it is long enough. Use the person switch to pick Karim. The walls glide: the kitchen and the salon trade sides of the hall. | Now switch to Karim's memory. The walls move. In his version, the kitchen is on the other side of the hall. |
| 6 | 1:04 to 1:18 | Open the Layers tab. Five coloured outlines over the plan. Tap the kitchen: "3 of 5 remember the kitchen here", with the names under "Here" and "Somewhere else". Tap the pantry: "Only Teta Aida remembers this room". | Layers lines up all five versions on the front door. Three of five remember the kitchen here. Teta's pantry is in nobody else's plan, and it stays. Nobody is corrected. |
| 7 | 1:18 to 1:24 | Scroll to "What the family still disagrees on". Hold on the kitchen question. Tap "Show it on the plan". | The differences turn into questions, for the next family phone call. |
| 8 | 1:24 to 1:38 | Switch the page to Arabic: text flips right to left, the plan does not mirror. Open "How it started". Teta Aida's description in Arabic. Tap the draw button; the rooms appear one by one. Hold on the label that says this is recorded Amazon Nova Lite output and no model is called on this page. | Teta described her house from the front door, in Egyptian Arabic. Amazon Nova Lite turned it into a list of rooms. Our code places them, so a model never draws a wall. |
| 9 | 1:38 to 1:52 | Back to English. Home page, "Rebuild your own house". Name the house, answer the wizard for four rooms ("What is the first room when you come in from the front door?", "To the left"). The plan draws with each answer. Then in the editor, drag one wall and rename a room. | To build your own, answer a few questions. The plan draws as you go. Then drag the walls until it feels right. It stays in your browser. No account needed. |
| 10 | 1:52 to 2:02 | Open a room, "Add a memory", choose voice, record a short clip (a real voice, a real memory or a neutral sentence), type a caption, tick the consent box, save. The pin appears in the room. | Any room can hold a memory. A voice note needs this tick: the person speaking agreed. Nothing recorded in a house is ever synthesised. |
| 11 | 2:02 to 2:22 | On the live app, signed in with the test account, in a house saved to the account. (a) Share tab: tap "Make an invite link"; the link and its QR code appear; copy it. (b) Keep tab: paste the link into the print field, tap "Open the page to print": the A4 page with the plan, the rooms, who remembered what, and the QR code. (c) Back, tap "Download everything"; the "Ready" line appears. | To share it, sign in and make an invite link. A relative types their name, nothing else. Print one page for the wall, with a code that brings the family in. Or download everything. The house belongs to the family. |
| 12 | 2:22 to 2:38 | Three quick terminal cuts, large font, neutral prompt: (a) the Amplify skill being used in the coding agent [REAL SESSION FROM THE BUILD]; (b) the migration file scrolled to `enable row level security` and `private.my_house_ids()`; (c) `node e2e/policies.mjs` scrolling its PASS lines and ending on "191 passed, 0 failed" [REAL RUN, NOT EDITED]. Crop or blur the throwaway test e-mail addresses it prints. If a later run prints a different count, say that number. | It runs on AWS Amplify Gen 3, built with the Amplify skill. Row-level security lets each family read only its own houses. This test makes 191 checks, from a stranger to a relative whose link was switched off. All pass. |
| 13 | 2:38 to 2:47 | Home page, closing section: "Start at the front door." End card: app name and house-we-left.amplify.app. | It is for families who can't visit the house any more, but can still walk through it together. |

Spoken words: about 350. At 140 words per minute that is about 2:30 of
speech; speak a little faster in shots 11 and 12, which carry the most words. With a beat of
action in each shot, the cut runs about 2:47. If it runs long, shorten shot 9
first (two wizard answers instead of four), then shot 3; never go past 2:55.

## YouTube description

```text
#AWSAmplifyCompetition
The House We Left lets a family rebuild a home that no longer exists, with each relative's version of the floor plan kept as a layer and the voices of the people who lived there, recorded in each room. The example family in this video is invented, and its demo recordings are still to be added. The narration is synthetic, and the room scenes are generated. Any voice note recorded inside a house is a real recording by a person who agreed to it; those are never synthesised.

Live app: https://house-we-left.amplify.app
Code (MIT licence): https://github.com/ghassanelgendy/house-we-left
Article: [ARTICLE URL]

Category: #personal-expression
[MUSIC CREDIT, ONLY IF MUSIC IS USED]
```

## Recording checklist

*   [x] Demo audio decision, 2026-12-15: ship with the six demo recordings
    still marked "to be added". No synthetic demo voices. Real clips from
    `docs/demo-recordings.md` can be wired in later with each speaker's
    written yes kept.
*   [ ] Screen: browser window at 1280 by 800 (or 1440 by 900), page zoom
    100%, recorded at 1080p or higher. Full-screen or kiosk mode, so no
    browser chrome, bookmarks or extension icons show.
*   [ ] Clean profile: no other tabs, notifications off, no personal names or
    emails anywhere on screen. Use a test account for the sign-in shots.
*   [ ] Reduce motion is **off** in the operating system, so the marker
    glides and the walls morph in shot 5. (With it on, they jump.)
*   [ ] Arabic segment (shot 8): switch the language with the app's own
    switch; check the text runs right to left and the plan does not mirror.
*   [ ] Sound: lay the disclosed synthetic narration over the screen
    recording. No music unless royalty-free and credited.
*   [ ] Build-your-own shots (9 and 10) start from a cleared browser storage,
    so the "Houses saved in this browser" list is empty.
*   [ ] Shot 10: the microphone is allowed for the site before recording.
*   [ ] Shot 11: a house saved to the test account on the live app, with at
    least two rooms and one memory; the invite link made in (a) is pasted in
    (b). Switch the link off after recording.
*   [ ] Terminal shots (12): large font, plain prompt with no user or machine
    name, no AWS account ids, keys, test e-mail addresses or URLs with tokens
    on screen.
*   [ ] Final cut is under 3:00, says "AWS Amplify your Ideas competition"
    aloud (shot 2), and is uploaded as public. The description starts with
    `#AWSAmplifyCompetition` on the first line.
