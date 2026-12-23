# Art direction

Dealt 2026-12-11 with the design-taste-frontend skill (seed 1521578250).
Machine-readable copy: [direction.json](direction.json). Reprint the full sheet
with `node ~/.claude/skills/design-taste-frontend/scripts/draw.mjs --show`
after copying `direction.json` to `.taste-skill/direction.json`.

## The idea

> On this page, **the grandmother's floor plan** becomes **the half of the
> screen that never moves**.

The plan stays fixed on one side for the whole visit. The other side is a
calm reading column. As each section arrives, the plan changes state: it
draws itself, a room lights up and a memory appears, the relatives' versions
fan out as layers. The live thing: tap any room on the plan and read (and
hear) what the family remembers there.

## Direction: the split stage

*   Desktop: two columns, about 50/50. The stage is `position: sticky`,
    full height, green-black, with the plan drawn in bone lines. The reading
    column is bone paper with one narrow measure (max 46ch).
*   Phone: the stage is a sticky panel about 46 to 60svh tall at the top;
    the reading column scrolls beneath it.
*   At least one section breaks the split and runs full width.

## Type

Two typefaces only (changed 2026-12-22). Display: Cormorant Garamond, weight 600.
Everything else, room names on the plan included: PT Sans, 400 and 700. Arabic
script uses the Noto Arabic faces and Hindi uses Noto Sans Devanagari, loaded only
when a page needs them. One exception (2026-12-23, asked for by the owner): Teta
Aida's own Arabic description is set in Amiri (`--font-voice`), after the type of
Cairo's Bulaq press, a size up, so it reads as her words and not as interface. No monospace, no all-caps, no added tracking.
Text: 17 to 19px, leading 1.5. Four size steps:

```css
--step-small: clamp(0.8125rem, 0.79rem + 0.1vw, 0.875rem);
--step-body: clamp(1.0625rem, 1rem + 0.25vw, 1.1875rem);
--step-lead: clamp(1.25rem, 1.1rem + 0.7vw, 1.625rem);
--step-head: clamp(2rem, 1.3rem + 3.2vw, 4rem);
```

## Colour: green-black and bone

```css
--bg: #161c1a;        /* the stage */
--surface: #1f2725;   /* rooms, panels on the stage */
--ink: #e3e2da;       /* bone: lines and type on the stage; paper of the reading column */
--muted: #8e948d;
--accent: #9fc7b8;    /* pale jade: the one action, the visitor's marker */
--accent-ink: #161c1a;
```

The reading column inverts: bone paper, green-black ink. Layer colours for
relatives are flat tints defined in `src/lib/plan/colors.ts`.

## House rules (measured by the skill's inspector)

Headlines two lines or fewer. No eyebrow labels, no monospace, no 01/02/03
numbering, no hairline rules or outlined boxes outside the plan drawing and
form fields, no gradients, no shadows at rest, no glass, no emoji, no icon
cards. One button shape (square corners), flat fill. Body text 16px or more
in full ink. Equal outer margins. Every section has a heading.

## App screens

The demo, build and house screens keep the same split: plan on the stage,
room panel in the paper column. Controls are plain text buttons and one
filled action. The plan is a drawing: walls are bone strokes with slightly
irregular hand-drawn joins, never photorealistic and never 3D.
