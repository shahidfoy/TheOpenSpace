# Earth street art direction

Earth uses **real places**: OpenStreetMap buildings, roads, shops, parks and terrain heights. They are drawn in a
**bright anime cel-shaded street style**, the look of modern anime city games. Every change to Earth's
streets should be checked against the reference images and this list.

> **Reference images.** They are screenshots of commercial game art, so they are **not** kept in this
> (public) repository. The maintainer keeps them locally in `game-assets/reference/`, outside the repo:
>
> - `earth-style-anime-street.webp`: a sunny Japanese street from road level, with a zebra crossing, utility
>   poles and shop signs.
> - `earth-style-anime-street-2.webp`: two characters walking away down a shopping street toward a
>   crossing, with hanging wires, billboards, café seating and pedestrians in the distance.
> - `earth-style-toon-plaza.webp`: a brighter toon plaza with shutters, lush trees and brick paving.

## The look, element by element

| Element | Target |
|---|---|
| **Sky** | Saturated clear blue, deeper at the top. A few soft white clouds. Never grey or washed out at midday. |
| **Haze** | Cool, light blue aerial perspective. Mid-distance buildings fade to pale blue-grey; nearby ones stay crisp. |
| **Light** | Strong warm sun with **hard-edged cast shadows** (poles, wires, people, buildings). Shadows are cool blue-grey, never black. Two or three shading bands (toon ramp), no soft gradients. |
| **Asphalt** | Pale, warm grey, lighter than real asphalt. Subtle wear. Crisp **white** zebra crossings and lane lines with slightly worn paint. |
| **Pavements** | Light concrete or paving with a visible kerb. |
| **Buildings** | Pale concrete, cream and grey-blue facades. Clean window frames, crisp edges. Ground floors are busy shopfronts with dark glass, shutters, awnings and seating. |
| **Signs** | Lots of them, colourful and graphic: fascia boards, vertical hanging signs, billboards, round "24h" style roundels, pictorial signs (e.g. a fish over a restaurant). Real shop names from OSM. |
| **Street furniture** | Utility poles and **many** sagging overhead wires crossing the street, plus lamps and small signage. |
| **People** | Stylised anime proportions, clean flat colours (jackets, skirts, sneakers, bags). Plenty in the background: walking, standing, sitting at café tables. |
| **Colour accents** | Mostly neutral, pale city, with punchy accents from signs and clothing: orange, red, teal, yellow. |
| **Camera** | Low, near eye level, looking down the street to a vanishing point. Mild wide-angle. |

## Where we are (Dec 2026)

What's done:

- Real buildings with toon-shaded facades by building type.
- Road markings and zebra crossings at real junctions; kerbs and pavements.
- Utility poles, wires, lamps and trees.
- Real shop signs and awnings.
- Sun shadows and street-level haze.
- Traffic on real roads, driving on the correct side for the country.
- Pedestrians on pavements.

Gaps to iterate on, roughly by impact:

1. **Pedestrians** are now anime-style instanced figures (hair styles, eyes, outfits, outlines, café diners). Next: facial detail, more outfits and poses, crowds at crossings.
2. **Sky**: deep blue with raymarched cumulus at street level (done). Next: check sunset and night colours against references; cloud coverage could follow the satellite map locally, not just the live report.
3. **Signs**: billboards, round pictogram signs and denser vertical signs are in. Next: rooftop billboards, neon at night, signs for upper-floor businesses.
4. **Wires**: cross-street spans and building drops are in. Next: wires across junctions, transformers on more poles.
5. **Shopfronts**: café tables are in; add shutters, vending machines, planters and bikes parked outside.
6. **Outlines**: a thin dark outline pass on buildings and props would push the cel look further.
7. **Distance**: fade mid-distance buildings more strongly toward pale blue.

## How to check

Run `npm run dev`, then open `http://localhost:5173/?drop=tokyo-walk`. In dev builds the `?drop=<activity>`
parameter jumps straight into a drop. Compare the view side by side with the reference images. Also try
`paris-walk`, `nyc-drive`, and a night visit.
