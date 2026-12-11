# 02 — Prior art and demand: "The House We Left"

Researched 11 December 2026. Reddit, ThriftyFun and several news sites blocked my fetches; see the last section for what that leaves unchecked.

## What this means for the build

- **No product found that does the whole thing.** Every part exists somewhere. The combination (lost private home, several relatives, kept disagreements, voice on entry) was not found as a product.
- **Position it as a family memory tool, not a floor planner.** Planners are a crowded field and the AI text-to-plan step is already sold by others. Do not lead with either.
- **Make the hero feature "layers of disagreement".** Nothing I found keeps two relatives' versions of the same room side by side. Forum advice treats mismatched memory as an error to fix. Treat it as the content.
- **Second hero: the real recorded voice that plays when you enter a room.** World Labs' Memory House has proximity voice, but it is AI-generated narration in an invented house.
- **Never clone or synthesise a relative's voice.** Use only recordings people made themselves. Cambridge ethicists call AI recreations of the dead "high risk".
- **Do not generate photorealistic rooms.** Keep the plan visibly hand-drawn and approximate. Comparable projects are criticised when synthetic images could pass as evidence.
- **Demo with an ordinary loss** (grandparents' house sold and demolished). It is the best-evidenced case and carries no political risk. Mention diaspora and disaster as wider uses.
- **Ship a printable plan and a share link.** People already frame floor sketches and house portraits. Remento's printed book with QR codes to voice recordings is the proven pattern.
- **Lower the effort.** One genealogy blogger spent two hours for "a lousy sketch". Drag-rooms plus an AI first draft answers that directly.
- **Do not claim therapy or dementia benefits.** The research is small pilots only.

## 1. Direct competitors and prior art

| Item | What it does | How it differs from this idea |
|---|---|---|
| [Forensic Architecture + Amnesty, Saydnaya (2016)](https://forensic-architecture.org/case/saydnaya/) | Rebuilt a Syrian prison nobody could photograph, from five survivors' memories. Witnesses corrected a 3D model; sound was used to recall space. Output is a navigable online model with testimony. [Method](https://saydnaya.amnesty.org/en/methodology.html) | Expert-led forensic work, not a self-serve tool. A prison, not a home. Aims at one agreed model. |
| [World Labs "Memory House"](https://www.worldlabs.ai/case-studies/memory-house) | Art piece by Wilfred Lee. AI-generated rooms stitched into a walkable world with spatial audio and "adaptive voice cues". | One artist, an imagined house, generated narration. No floor plan, no relatives. Collaboration is listed as future work. Vendor page; no independent coverage found. |
| [Untangled (GitHub)](https://github.com/2008-Untangled/Untangled-FE) | Illustrated house whose rooms hold clickable memories, for dementia recall. | Fixed illustration, single user, 3 stars. Custom rooms, family input and voice are all listed as "future". |
| [Synthetic Memories, Domestic Data Streamers](https://www.creativeapplications.net/project/synthetic-memories-unlocking-the-past-to-enrich-the-present-and-the-future/) | Interview-led AI images of memories that were never photographed, for migrants and elderly people. | Single images, made by facilitators. No layout, no multi-relative versions. |
| [Project Dastaan](https://en.wikipedia.org/wiki/Project_Dastaan) | Films Partition survivors' old homes in 360° and shows them in VR. | Needs the place to still exist and a film crew. |
| [Rebuilt From Memories (Jung von Matt, 2020)](https://www.dandad.org/work/d-ad-awards-archive/rebuilt-from-memories) | Rebuilt three Aleppo sites in VR from pre-war Instagram photos. | Public places, photo-based, agency-made. |
| [REPLACE, University of Essex](https://www.essex.ac.uk/news/2025/10/01/virtual-reality-can-be-a-healing-tool-for-disaster-hit-communities) | VR rebuild of two Italian earthquake towns from resident interviews. | Research project, whole towns, built by academics. |
| [Nehna memory map of Antakya](https://democracyendowment.eu/stories/nehna) | Residents pin recollections on a city map after the 2023 earthquake. | City scale, not inside a home. |
| [Queering the Map](https://www.vice.com/en/article/queering-the-map-google-maps-lgtbq) / [Historypin](https://www.nationalgeographic.com/travel/article/pin-your-place-in-history) | Stories pinned to places on a world map. | Outdoor geography, no rooms. |
| [Remento](https://help.remento.co/en/articles/8365873-what-is-remento-and-how-does-it-work), [Artifcts](https://apps.apple.com/be/app/artifcts/id1580957380), [FamilySearch Memories](https://www.familysearch.org/sl/mobile-apps/memories-app) | Voice stories, object stories, family photos and audio. | Organised by prompt, object or person. No spatial layout. |
| [Maket](https://www.maket.ai/ai-floor-plan-generator), [ChatHouseDiffusion](https://arxiv.org/abs/2410.11908v1) | Floor plans from a text description. | For designing new homes. Shows the AI step alone is not new. Maket's claims are vendor marketing, unverified. |
| [Keyplan 3D](https://apps.apple.com/app/id903019028), [Planit2d](https://apps.apple.com/us/app/id615328054) | Generic planners. | No memories, voice or versions. |
| Memoom, [Roomful Studio](https://apps.apple.com/us/app/roomful-studio/id1114016645), [Devpost "memorooms"](https://devpost.com/software/memorooms) | Generic 3D "memory rooms" with photos on walls. | Not a real remembered house. Seen in search results only. |

Also checked: "The House That Remembers" on [DEV](https://dev.to/luciaw/the-house-that-remembers-2cf) is a horror text adventure, unrelated. I found no AI startup that rebuilds a childhood home from old photos, and no house-layout feature in the genealogy tools I could check.

**Originality estimate: 7 / 10.** The need is old and well known. Each ingredient exists. What I could not find anywhere is a self-serve tool where relatives jointly rebuild a specific lost home and disagreement is kept as layers. Marks are lost because the concept (a walkable memory house with voices) has clear artistic precedent, and because my search could not reach Reddit, app-store search or the competition gallery.

**Single most similar thing:** Forensic Architecture's Saydnaya. Same core move: a building rebuilt from several people's memories, corrected by them, with sound, published as a walk-through. It is the method done by experts for evidence; this idea is the same method handed to a family. For demo feel, the closest is World Labs' Memory House.

## 2. Other entries in the same competition

The [competition page](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas) has a Projects tab, but it showed me no entries. It may need login or JavaScript. Through search I found three public entries, none similar:

- [Inner](https://github.com/CarlosVirues/inner): talk to your past self from your own messages (daily life).
- [AuraNest](https://github.com/pakumar2018/AuraNest): private family journal, calendar, chat (daily life).
- [QuakeReady](https://github.com/bars26/quakeready): earthquake go-bag planner for Türkiye.

This is a tiny sample of a field the page lists at about 1,583 participants. Treat "no similar entry" as unknown.

## 3. Evidence of demand

- [Chief Architect forum, 2016](https://hometalk.chiefarchitect.com/topic/2849-reconstructing-family-home-without-plans/). Grandparents' house sold in 2000, demolished in 2004. "We all collectively miss the house." The poster "petitioned my family for any and all photos". A reply warns "you will likely remember incorrectly". Another says share progress with family "because they could be a lot of help filling in the blanks."
- [Sweet Home 3D forum, 2023](https://www.sweethome3d.com/support/forum/viewthread_thread,12309). "This is my grandparents' old house that I am trying to recreate." The poster is "very new to things" and stuck on the roof.
- [Genea-Musings, Aug 2025](https://www.geneamusings.com/2025/08/saturday-night-genealogy-fun-your_01127783134.html). A weekly genealogy challenge asked readers to draw a family home's floor plan. The host: "I spent two hours figuring that out and all I got was a lousy sketch." Others [joined in](https://nancysfamilyhistoryblog.blogspot.com/2025/08/the-layout-of-my-childhood-home-for-sngf.html).
- [David de Young, Substack, 2023](https://daviddeyoung.substack.com/p/how-floor-plans-trigger-memories). After posting his plan he "received comments, feedback, and corrections from family and friends" and "my mom has already pointed out a room up there I'd forgotten."
- [Family-history blog, 2025](https://whoweareandhowwegotthisway.com/2025/08/23/drawing-family-history-floor-plans-memories-and-the-stories-they-tell/). A mother sketched her Vienna apartment in 1996, decades after the family left in 1938, and labelled it "Out of Porportion". The daughter built two books on it.
- Writing teachers use the same exercise. [Poets & Writers](https://www.pw.org/content/december_22) asks writers to map "your grandparents' home".

**Recurring needs:** no measurements; tools too technical for beginners; relatives fill gaps and correct each other; the goal is the feel, not accuracy ("I want it to 'feel' like the original"); the plan is a trigger for stories. I found no post asking for a walk-through with voices. That part is supply-led, not requested.

## 4. Who the user is

| Persona | Evidence | Risk |
|---|---|---|
| **A. Grandchildren of a sold or demolished family house.** Cousins in their 30s–50s, one or two elders still alive. | Chief Architect and Sweet Home 3D threads; genealogy challenge. | Low. Grief is gentle and shared. |
| **B. Diaspora family.** Parents left a home abroad; children never saw it. | Vienna 1938 sketch; Project Dastaan; Synthetic Memories' migrant pilots. | Medium. Borders and blame. |
| **C. Disaster or war survivors.** Antakya 2023, Aleppo, Amatrice. | Nehna map; REPLACE; Rebuilt From Memories. | High. Recent trauma, politics, property claims. |

**Strongest demo story: Persona A**, ideally the builder's own family with consent. It is true, universal and cannot be read as exploiting a tragedy. Say plainly that B and C can use the same tool.

**Sensitivities and how others handle them:**
- Voices of the dead. A Cambridge paper asks for consent from the person recreated and from those who will hear it, and a way to "retire" such content ([Cambridge](https://www.cam.ac.uk/research/news/call-for-safeguards-to-prevent-unwanted-hauntings-by-ai-chatbots-of-dead-loved-ones)). Use real recordings only, with a per-note delete and a private link.
- False memory. Saydnaya let witnesses correct the model themselves. Synthetic Memories has participants review each image, per press summaries. Label every element with who remembered it.
- Trauma. REPLACE interviewed residents first and reported that young people were guided by elders. Let the elder lead.

## 5. Research hooks

- Place is the scaffold of episodic memory. Brain activity separates remembered events by location ([Robin, Buchsbaum and Moscovitch, 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6595993)).
- People claim each other's memories. Twins spontaneously produced "disputed memories", and these were rated more vivid than undisputed ones ([Sheen, Kemp and Rubin, 2001](https://scholars.duke.edu/individual/pub796619); [NPR, 2024](https://www.npr.org/2024/05/06/1198909948/twins-siblings-psychology-memories)). This supports keeping versions.
- Remembering together can help or hurt, depending on how people talk ([Harris et al., 2018](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2018.02385/full)).
- VR reminiscence for dementia sometimes uses the childhood house, but evidence is small pilots ([feasibility study](https://pmc.ncbi.nlm.nih.gov/articles/PMC7763810); [2025 scoping review](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12671293/)).
- I found no study measuring how accurately people recall a childhood floor plan. Do not claim one.

## 6. What makes people share it

- **Printed keepsake.** House portraits of a childhood home are an established gift ([Minted](https://api.minted.com/home-wall-art)); a UK seller draws a map of "favourite family memories" ([Not On The High Street](https://www.notonthehighstreet.com/placesandspacesartco/product/personalised-family-memories-map-print)).
- **Book plus QR to voice.** Remento prints a QR code per chapter that plays the original recording ([help page](https://help.remento.co/en/articles/8915122-details-about-the-printed-book)). A framed plan with one QR per room is the direct analogue.
- **A post that invites correction.** De Young's floor-plan essay became his most-read piece and drew corrections from family. The share link should ask "what do you remember?", not "look at this".
- **Walk-through link.** Saydnaya and Memory House both publish a navigable web piece. No evidence on which output resonates most; this is my inference.

## Sources

All retrieved unless listed in the next section: forensic-architecture.org/case/saydnaya · saydnaya.amnesty.org/en/methodology.html · worldlabs.ai/case-studies/memory-house · github.com/2008-Untangled/Untangled-FE · dandad.org (Rebuilt From Memories) · hometalk.chiefarchitect.com/topic/2849 · sweethome3d.com forum thread 12309 · geneamusings.com (Aug 2025) · daviddeyoung.substack.com · whoweareandhowwegotthisway.com · builder.aws.com competition page · github.com/CarlosVirues/inner · github.com/pakumar2018/AuraNest · dev.to/luciaw/the-house-that-remembers-2cf.

## Not verified / could not access

- **Reddit**: blocked entirely. No r/floorplan, r/Genealogy, r/nostalgia or r/GriefSupport posts were checked. Likely the richest demand source.
- **ThriftyFun thread**: HTTP 503. Existence confirmed by search listing only; no quotes.
- **Competition Projects gallery**: tab visible, no entries shown. The 1,583 participant figure is from a search summary.
- **Known only from search-result summaries, page not opened**: Synthetic Memories coverage (NPR, Al Jazeera and PetaPixel all failed), Project Dastaan, REPLACE (Essex page failed on a certificate error), Nehna, Queering the Map, Historypin, Remento, Artifcts, Maket, ChatHouseDiffusion, Sheen et al., Robin et al., Harris et al., the dementia VR studies, the Cambridge griefbot paper, Minted, Poets & Writers, QuakeReady, Keyplan 3D, Planit2d.
- **Memoom**: portfolio page returned 404. Roomful Studio and Devpost "memorooms" not opened.
- **EA Sims forum thread** on recreating real homes: HTTP 403.
- **NYT piece by Phoebe Chen** on floor plans and childhood: cited by a Substack; not found.
- **Ancestry and MyHeritage**: no house-layout feature surfaced, but not checked directly.
- **Not searched**: Product Hunt, App Store and Play Store internal search, Hacker News, Quora, Ukraine- and Palestine-specific home-reconstruction tools beyond one web search each (none found).
