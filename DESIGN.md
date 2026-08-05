# DESIGN.md — Studiorabbit

Rebuilt against two references the client pinned: **linear.app** (structure, restraint,
token discipline) and **wedeesign.com** (the panel-over-visual move, the single electric
accent, the badge CTA). Neither is copied — Linear's register is carried on Studiorabbit's
gold, and the card pattern that both references lean on was tried, rejected as generic, and
replaced with something that has no edges at all.

## The governing constraint

**Nothing sits behind the type.** No cards, no panels, no shadow pools, no bands, no hero
scrim. Every background on the page is transparent and the film shows through all of it.
Four approaches were tried and rejected in order — bordered glass cards, radial shadow
pools, solid content bands, a hero dissolve — each read as murk sitting behind the words.

Legibility is carried entirely by a **tight glyph shadow**:

```css
--ts: 0 0 1px rgba(0,0,0,.95), 0 1px 2px rgba(0,0,0,.95), 0 2px 7px rgba(0,0,0,.65);
```

Three tight stops that define the letterform. No wide halo — a large soft radius is what
reads as a smudge, and that is the thing being avoided.

**This trades measured contrast for the look that was asked for.** With no surface behind
it, white text over a daylight frame does not clear WCAG AA at the brightest pixels; the
shadow helps perception but does not count toward a contrast ratio. That is a deliberate,
instructed trade-off, recorded here rather than hidden. If accessibility is ever raised as a
requirement, the honest fix is a surface behind the text, and that is exactly what was
removed.

## Ground

| Token | Value | Role |
|---|---|---|
| `--bg` | `#08090A` | Page ground (Linear's `--color-bg-primary`) |
| `--ink` | `#FFFFFF` | Primary text |
| `--ink-2` | `#E3E7EC` | Body over film |
| `--ink-3` | `#AFB6BF` | Meta, captions |
| `--gold` | `#F0B429` | The one accent |
| `--line` / `--line-2` | `0.14` / `0.28` white | Hairline rules, control borders |
| `--ts` | `0 1px 2px / 0 3px 22px` | Type shadow — depth, not drop-shadow |

There are no surface tokens. Nothing on this page has a fill: the only backgrounds are the
film, the pools, and the two controls that must read as controls (the gold button and the
form fields). Text colours run brighter than a conventional dark theme because they sit on
moving footage rather than a fixed ground.

## Type

| Face | Role |
|---|---|
| **Archivo** | Identity, display, sub-heads — weight 700–800 |
| **Schibsted Grotesk** | Body and interface |
| **Azeret Mono** | Only what is literally measured: coordinates, years, the clock |

Three families, three jobs, no overlap. Two earlier faces were rejected for cause:
**Inter** is the default of nearly every AI-generated interface and losing that look was
the whole brief; **Instrument Serif** looked right but ships a single 400 weight, so it
could not go bold when asked, and the detector flags it as overused besides.

**Archivo carries the voice, split by role.** Display and sub-heads run **600** — 800 was
tried and read as shouting. The **wordmark alone stays 800**: identity can be louder than
running text, and one heavy element in the frame is what gives the lighter display
something to sit against.

Display runs `-0.045em` tracking at `0.92` line-height, capped at 5.6rem. The wordmark is
uppercase 800 at `0.02em`. 600 still holds an edge on a scrimless page where a hairline
serif could not — that was the reason for leaving Instrument Serif, and it survives the
drop from 800.

**Tracking is a function of size, and it is a token, not a literal.** One letter-spacing
value across a scale that runs from 10px caps to 5.6rem display is necessarily wrong at
one end: large type already has all the air it needs and wants pulling in, small type
wants a little more to stay legible. Six tokens carry it — `--track-display -0.045em`
through `--track-body -0.006em` to `--track-ui +0.004em` and `--track-micro 0.16em` — and
leading runs inverse to size alongside them (1.0 on headings, 1.6 on body).

**Nothing sets a px font-size.** `body` is `1rem` and every step above and below it is in
rem, so a reader who has set their browser text larger gets a larger layout rather than a
broken one. Verified at a 24px root: the bar grows to 108px, buttons to 60px, nothing
collides.

Mono is never a costume. It appears on the Bengaluru clock, the coordinates, project
years and tags — data, not decoration.

## Geometry

**Nothing is rounded. Every `border-radius` in the stylesheet is `0`.** Buttons, badges,
form fields, image plates, the burger, the focus ring. A pill button reads soft and
generic; a right angle reads drawn, which is the correct association for a practice that
sells drawings. Squaring one element and leaving the rest curved would read as a mistake,
so the rule is absolute.

## The mark

A **registration mark** — the target a surveyor aligns an instrument to and a printer
aligns a plate to. Circle, four ticks breaking the frame, one quadrant filled gold. Drawn
as SVG at every size including the favicon; never a glyph, never a font character. It
rotates 90° once on hover, because aligning is what a registration mark does.

It replaced a generic square-and-crosshair that read as a placeholder icon.

**The mark is bound to page progress.** `transform: rotate(calc(var(--film-p) * 360deg))`
turns it one full revolution across the document — 0°, 90° at a quarter, 180° at the fold,
back to 0° at the end. The thing you align by is itself tracking how far you have come, and
it shares the exact variable that drives the film, so the two can never disagree.

**The wordmark is split:** `STUDIO` solid, `RABBIT` cut out in gold via
`-webkit-text-stroke` on a transparent fill, filling solid on hover. An outline is how a
drawing shows a thing that is planned rather than built — the right register for a studio,
and it stops the wordmark reading as merely set type.

## Nav

The bar was wordmark-left, links-right, coloured pill — the SaaS default, and it was
called out as generic. What replaced the filler is real information: **the studio keeps
one office, in one city, and the bar states the hour there** (`Asia/Kolkata`, fixed to
studio time rather than the visitor's — that is the entire point of showing it).

**The bar is a material, not a strip.** A `backdrop-filter` layer that the page runs
underneath, masked so both the blur and the tint feather out towards the bottom. A 1px
rule under floating chrome is a hard divider announcing a region that does not exist; a
fading edge says only that content is passing under something. The material appears only
once the page has left the top — before that there is nothing overlapping, so there is
nothing to separate. Over it, link text takes weight 500 and positive tracking rather
than flat grey: vibrancy is what holds a word together against a background that is
moving.

**One rule travels; five do not blink.** A single gold indicator springs between the
links on the section the reader is actually in — the answer to *where am I*, changing
rather than being replaced. X and width run on **separate springs**, because one spring
over a two-dimensional distance desyncs the moment the components disagree.

Nav order follows document order (Studio, Works, Services, Sectors, Real estate). A menu
that disagrees with the page it describes is a menu you have to read twice.

**While the sheet is open the bar has exactly one live control: the one that closes it.**
The burger becomes an X in place, and the mark, links, clock and CTA go `inert`.

## Composition

- **Hero.** Display line, lede and two actions sitting directly on the film at lower left;
  a mono status line above; a three-cell meta row along the bottom. No container.
- **Sections.** Asymmetric head — headline left, note right, mono chapter mark above —
  each in a wide pool, then content below.
- **Statement rows.** Number in the margin, heading and body beside it, alternating
  left/right down the column. Replaced the three-up card grid.
- **Services.** Hairline-divided rows only. Row hover nudges the whole row right and kicks
  the arrow.
- **Sectors.** Eight square plates, image at 72% under a bottom-weighted gradient, lifting
  on hover. Deep drop shadows instead of borders.
- **Contact.** Details left, form right. Fields stay underlines rather than boxes, but
  they are the one place on the page that becomes a **light material** — blurred and
  faintly lifted off the film. Everywhere else the film is allowed through unimpeded; a
  control that disappears over a bright frame is not restraint, it is a broken form.

## Motion

- Transitions are `.14s` on `cubic-bezier(.25,.46,.45,.94)` — Linear's `ease-out-quad`.
  Interface motion is quick and unshowy; only reveals and image scales run long. These
  survive on hover, focus and one-shot reveals only — anything a reader can manipulate is
  a spring instead (see **Touch**).
- Sections settle on entry with an index stagger capped at 350ms.
- **Entry and exit, not a reveal.** `[data-drift]` blocks are bound to their distance from
  the viewport centre for as long as they are on screen: `--d` runs -1 → 0 → 1 and offsets
  by 26px. `[data-slide]` adds travel (64px, 76px for display) and opacity from `--o`, so
  type slides up into place on the way in and keeps going on the way out. Display roles
  also take a blur that resolves as they centre — depth of field, and cheap because only
  two selectors carry it.

  `--o` is held **flat at 1 through 58% of the run** and eased to a floor of **0.12** only
  at the extremes. Nothing fades while it is being read, and nothing reaches zero — type
  that vanishes early reads as a bug rather than as motion. Verified across a scroll:
  0.95 → 1.00 → 0.95 → 0.12.

  All of it comes from one rAF-coalesced scroll listener, not an observer per element.
- **The Works gallery converts vertical scroll into horizontal travel.** The section is made
  taller than the viewport by exactly the track's overflow; its inner sticks for that
  distance while the track slides left, so one downward scroll carries the gallery across
  and then releases. Height is set from JS because it depends on measured track width.
  Touch keeps the native horizontal scroller — hijacking vertical scroll on a phone fights
  the OS.

  **`body` must use `overflow-x: clip`, never `hidden`.** `hidden` makes body a scroll
  container, and a sticky descendant then positions against that instead of the viewport,
  which silently killed this gallery — it rendered as bare film with no cards at all. The
  same rule is why locking the page for the menu sheet is done on `<html>`.

## Touch

Everything above is motion the page performs. This is motion the reader performs, and it
obeys a different rule: **it must start from the value on screen, inherit the velocity of
the gesture before it, and be reversible on any frame.** A fixed-duration transition can
do none of those, so nothing a reader can take hold of uses one.

`motion.js` is the whole apparatus, ~200 lines and no dependencies:

- **Springs, parameterised as damping ratio + response**, not mass/stiffness/damping.
  Damping `1.0` is the house default; bounce is spent only where the gesture itself
  carried momentum. Integrated **analytically** rather than by Euler steps, so the motion
  is identical at 60Hz and 120Hz — the per-frame lerp this build used to run
  (`v += (target − v) * 0.12`) moved twice as fast on a fast display, which is a bug you
  can feel. One shared rAF clock drives every spring on the page.
- **Momentum projection** — `(v/1000)·d/(1−d)`, the exponential-decay form, not the
  textbook `v²/2a`, which lands somewhere else entirely.
- **Rubber-banding**, progressive resistance rather than a hard stop.
- **A velocity tracker** over a ~90ms window, so a finger held still before release
  correctly reads as no momentum.

What it buys:

- **The Works strip is an object.** Because the section's spare height *is* the track's
  overflow, the mapping is exactly 1:1 — so the strip can simply be dragged, and the page
  scroll follows the finger pixel for pixel (measured: 188px of drag, 188px of scroll).
  Release and it projects where the throw was going, snaps to the plate nearest *that*,
  and is handed the release velocity so there is no seam between dragging and animating.
  Past either end it rubber-bands and springs back exactly to the boundary.

  **Momentum yields the page instantly to anyone else who asks for it.** Every scroll
  position the section writes is remembered; a position it did not write means a nav
  link, the keyboard or the scrollbar is steering, and the fling stops. Without this,
  flicking the strip and then clicking a nav link drags the reader back.
- **The menu is a sheet**, not a screen. It scales out of the button that opened it,
  thickens as glass while it arrives (blur radius and scale on the same value), and can
  be thrown downward at any point including mid-arrival. Dismissal is decided by the
  **sign of the release velocity**, not by distance, with a position fallback for a slow
  drag. The scrim thins as the panel travels, so the page comes back as it leaves.
- **Press answers on pointer-down**, measured at 0ms, never on click. Ten pixels of slop;
  dragging away cancels and dragging back re-arms. (Anchors need `dragstart` prevented for
  this — otherwise the browser's own link-drag fires `pointercancel` and tears the gesture
  down halfway.)
- **Haptics only on commit**: form sent, form rejected, sheet dismissed. Feedback
  everywhere is feedback nowhere.

## Preferences

Three independent signals, three different answers — and none of them is "turn the
interface off".

- **`prefers-reduced-motion`** removes what is vestibular: drift, slide, parallax, scale,
  depth-of-field, and the pinned gallery. It does **not** blanket-zero every transition,
  which is what this build used to do. Reveals become a 0.25s cross-fade in place, and a
  press still answers instantly — it lifts in tone instead of shrinking, because the
  element only ever learns `[data-pressed]` and CSS decides what that looks like.
- **`prefers-reduced-transparency`** turns every material frosty: opacity up, blur off.
- **`prefers-contrast: more`** goes near-solid with defined borders, drops the glyph
  strokes and text shadows, and pushes the film back to 12%.

## The film

Source is a 10s AI-generated walkthrough (bedroom → wardrobe → kitchen → exterior), 1280×720.

**It is shipped untouched.** `tools/build-hero-scrub.ps1` stream-copies the video bitstream
and rewrites only the container with `+faststart`. The output is byte-identical to the
source — verified by hashing the stream on both sides:

```bash
ffmpeg -v error -i SOURCE -map 0:v:0 -c copy -f md5 -
ffmpeg -v error -i media/hero-scrub.mp4 -map 0:v:0 -c copy -f md5 -
```

This replaced two failed attempts. First a 720p re-encode at CRF 26 with GOP 6, which spent
bitrate on seek-ability and came out soft. Then a lanczos upscale to 1080p with unsharp,
which was worse — upscaling adds no detail the source never had, and the sharpening rings
edges. **The source already carries a keyframe every 12 frames**, dense enough to scrub, so
there was never a reason to re-encode. Measured seek latency on the passthrough file: 15–34ms.

Re-encoding is now opt-in (`-Reencode`) and only warranted if a future source has sparse
keyframes; check first with `-Inspect`. It is a quality loss that buys seek speed, nothing else.

**720p is the ceiling and no encoding setting changes that.** Displayed full-bleed on a large
display it will look soft, because it is a 720p image on a 1440px-plus canvas. The only real
fix is a higher-resolution source — regenerate at 1080p or above, or run it through a genuine
AI upscaler. Local tooling cannot invent detail.

**No WebM.** Producing one requires re-encoding, and H.264 is carried by every current
browser, so it would cost quality to gain nothing.

- **Bound to total document scroll**, not a section. `position: fixed` for the life of the page.
- **Folded.** Page 0% is the first frame, **page 50% is the last**, page 100% back to the
  first. Verified: 0%→0.00s, 25%→4.99s, 50%→9.99s, 75%→5.01s, 100%→0.01s. Flip `PING_PONG`
  in `script.js` for a straight run.
- **Chased, not snapped.** `currentTime` is eased toward the scroll target; assignment during
  an in-flight seek is skipped unless drift exceeds 0.3s, because queued seeks the decoder
  cannot clear read as lag.
- **It never plays itself. There is no autoplay path at all.** An earlier build fell back to
  an autoplaying loop whenever scrubbing was gated off — and Windows with animation effects
  disabled reports `prefers-reduced-motion`, so that branch swallowed ordinary desktop users.
  Every gate is gone. Scroll is the only thing that moves this.
- **Must be served with HTTP Range.** `python -m http.server` has none, which stalls the
  scrub; `tools/serve.mjs` implements it and is what `.claude/launch.json` runs.

The footage carries a visible Gemini watermark (bottom-right, ~55px) and an invisible
SynthID. Both left intact.

## Traps this build hit (do not reintroduce)

- **`display` on a `[hidden]` element wins over the UA sheet.** `.drawer { display: grid }`
  shipped the mobile drawer open across the hero on every load. `[hidden]` needs restating.
- **A per-frame lerp is not frame-rate independent.** `v += (target − v) * 0.12` runs
  twice as fast on a 120Hz panel. Use a time constant (`1 − e^(−dt/τ)`) or integrate the
  spring analytically.
- **Dragging off an `<a>` fires `pointercancel`.** The browser starts its own link-drag
  and the gesture dies halfway, so cancel-and-return never re-arms. `dragstart` must be
  prevented on anything with press feedback.
- **Momentum that writes `scrollY` will fight every other scroll** — anchor links, the
  keyboard, find-in-page. Remember what you wrote and stand down when the position does
  not match.
- **A custom property cannot be transitioned unless it is registered.** `@property` with
  a `syntax` and `initial-value` is what lets hover and press share one `transform`
  without either clobbering the other.
- **A modal needs the controls behind it made `inert`,** not just visually dimmed.
  `aria-modal` alone still leaves them clickable with a mouse.
- **A `<source>` that fails raises no event on the `<video>`** — it only leaves
  `networkState` at `NO_SOURCE`. Without a timer the film layer never reveals and the hero
  is a black box.
- **Never clip an observed element to zero area.** `clip-path: inset(0 0 100% 0)` on a
  `[data-reveal]` target reports zero intersection, so the observer can never fire.
- **Scroll-snap eats container padding** — `scroll-padding-inline` is required alongside.
- **Anchor targets need `scroll-margin-top`** or the fixed bar covers the heading.

## Not yet real

The film and its poster are **AI-generated, not photographs of built work**. The building
does not exist. Fine as atmosphere; must never be captioned or implied to be a Studiorabbit
project.

The enquiry form has **no backend** — `script.js` simulates the response and must be wired
to a handler. Works and Sectors photography is stock and indicative, labelled as such on
the surface; "Lobby, MG Road" and "Indiranagar Store" are placeholder entries. Phone,
postal address, social links and `hello@studiorabbit.in` remain placeholders (see
PRODUCT.md).
