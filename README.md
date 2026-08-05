# Studiorabbit

Site for Studiorabbit — architecture, interiors, project management and real estate
advisory. Koramangala, Bengaluru. Formerly Interiorabbit, est. 1983.

**Live:** https://shreyasmandem.github.io/studiorabbit/

Static: three files and a video. No build step, no dependencies, no framework.

```
index.html      markup
styles.css      the whole design system
motion.js       spring engine, momentum projection, rubber-banding, press
script.js       film scrub, scroll motion, draggable gallery, menu sheet, form
media/          hero-scrub.mp4 + poster
tools/          build + dev-server scripts (not shipped to the page)
DESIGN.md       why everything is the way it is — read before changing the design
PRODUCT.md      what the business is and what may not be invented
```

## Local development

The dev server exists for one reason: **HTTP Range support.** The hero film is scrubbed by
scroll, which needs byte-range requests to seek. `python -m http.server` does not implement
Range and the scrub stalls on it.

```bash
node tools/serve.mjs 4173
```

Then open http://localhost:4173. Confirm Range is working — this must return `206`:

```bash
curl -s -o /dev/null -D- -H "Range: bytes=0-499" http://localhost:4173/media/hero-scrub.mp4
```

GitHub Pages serves Range correctly, so the scrub works in production.

## The film

`media/hero-scrub.mp4` is a **byte-identical stream copy** of the source render — only the
container was rewritten so the browser can seek from the first byte. Do not re-encode it to
"improve" it; that was tried twice and made it worse. See DESIGN.md.

To prepare a new source:

```bash
pwsh tools/build-hero-scrub.ps1 -Source path/to/render.mp4 -Inspect   # check keyframes
pwsh tools/build-hero-scrub.ps1 -Source path/to/render.mp4            # stream copy
```

## Before this is a real launch

- **The contact form has no backend.** `script.js` simulates a successful send. Anyone who
  submits it is told "Received. We reply within one working day." and nothing is sent
  anywhere. Wire it to a handler or take the form down.
- `hello@studiorabbit.in` is unconfirmed. Phone, postal address and social links are
  placeholders.
- Works and Sectors photography is stock and indicative; two project entries are
  studio-authored placeholders.
- The hero film is AI-generated. The building in it does not exist and must not be
  captioned or implied to be a Studiorabbit project.
