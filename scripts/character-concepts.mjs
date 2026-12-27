// Concept art for the leads and the classes (docs/CHARACTERS_AND_CLASSES.md), drawn with OpenAI's image API.
//
//   node scripts/character-concepts.mjs                 the two leads' hero pictures: start here
//   node scripts/character-concepts.mjs leads           everything for Toma and Sena
//   node scripts/character-concepts.mjs options         other directions for the two of them, to choose between
//   node scripts/character-concepts.mjs blends          the second round, from options A and B
//   node scripts/character-concepts.mjs third           the third round: Toma in black and orange, Sena in a fox hoodie
//   node scripts/character-concepts.mjs fourth          the fourth: Toma started over, and more of Sena as the Street Fox
//   node scripts/character-concepts.mjs symbols         ideas for the symbol both leads wear on their backs
//   node scripts/character-concepts.mjs pair            the chosen two, the Stray Wolf and the Shrine Fox: heroes, model sheets, details, together
//   node scripts/character-concepts.mjs moves           their stances, attacks and skills (draw poses first)
//   node scripts/character-concepts.mjs poses           T-pose and A-pose, to model from
//   node scripts/character-concepts.mjs masks           both leads with the mask off and on
//   node scripts/character-concepts.mjs vroid           how they look as VRoid models, in parts and in the game
//   node scripts/character-concepts.mjs all             every sheet
//   node scripts/character-concepts.mjs toma-action ... just these
//   node scripts/character-concepts.mjs toma-action --fix "what to change"     correct a picture, leaving the rest of it alone
//            ... --like toma-wolf-turnaround    with --fix: a second picture that shows how the changed part must look
//   --dry    print the prompts, call nothing            --redo   draw again (the old picture is kept as <name>.N.png)
//
// Reads OPENAI_API_KEY from the environment or the untracked .env.local (never printed). A sheet that already exists is
// skipped. Pictures land outside the repo, like the other source art: <assets>/concepts/characters/<name>.png
// (<assets> is ../../game-assets, or TOS_ASSETS). A character's later sheets are drawn from their turnaround, so they stay
// the same person, and the turnaround is drawn from the hero picture: approve that first.

import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(path.resolve(process.env.TOS_ASSETS || path.join(process.cwd(), '..', '..', 'game-assets')), 'concepts', 'characters');
const API = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const MODEL = process.env.TOS_IMAGE_MODEL || 'gpt-image-2';

const STYLE = 'Polished modern Japanese ANIME character art, the quality of a top anime action game\'s key illustration. Unmistakably anime: large, bright, detailed expressive eyes, small nose '
  + 'and mouth, smooth clean skin, glossy stylised hair in bold sharp locks, slim attractive adult proportions about seven heads tall, long legs, confident attitude. Crisp clean line art, '
  + 'clean cel shading with two or three tones, clear bright colours and strong contrast. NOT realistic, NOT western comic art, NOT gritty, no dirt texture, no muddy browns, no rags. '
  + 'Fashion: a cool street drifter of a rich future city: stylish oversized thrifted streetwear, neatly hand-patched and mended, with a few well-chosen salvaged future parts. The outfit '
  + 'has clear big shapes and a simple colour scheme, with a handful of story details that are easy to read. ENERGY: the hot-blooded spirit of 2000s super-robot anime: bold angular shapes, thick black outlines that swell and taper, '
  + 'solid black graphic shadows, big wild spiky hair shapes, blazing saturated colours, extreme low camera angle and foreshortening, larger-than-life heroic poses, fierce grins and burning eyes, a scrappy underdog attitude. Take only that energy: do not copy any existing character, costume, emblem or hairstyle; no pointed sunglasses, no flame emblems, no drills, no red cape. Clothes are smooth, simple shapes with clean hems, so that it can be built as a VRoid '
  + 'Studio 3D model. Original design. No real brands, no logos, no captions, no labels, no watermark.';

const WHO = {
  toma: 'TOMA, a handsome, lean 24-year-old man, a sword and pistol fighter. Wild, spiky, glossy black hair with one tall upright stray lock on top and one bright copper strand in the fringe, sharp bright blue '
    + 'eyes, light skin, a white sticking plaster across the bridge of his nose, a tiny black ink heart on his left cheek, a cocky half-smile. Oversized cream-white hoodie with a vivid orange hood lining, a '
    + 'hem dipped in black, one neat blue patch pocket, and "H-07" in big cyan brush strokes across the back. His LEFT sleeve is black with glossy hexagonal heat tiles bound by orange cord; his right sleeve is '
    + 'plain cream. Slim black trousers with one navy star-map patch on the right knee, chunky sneakers, one cream and one black. A small white enamel cup clipped to his right hip. Colours: cream, black, orange, cyan '
    + '#39d8ff light.',
  sena: 'SENA, a beautiful, cool-headed 25-year-old woman, a sniper. Very long glossy straight black hair with a heavy side fringe, its lower ends vivid pink, luminous green eyes, light skin, a beauty mark under '
    + 'the left eye, a calm, knowing look. A round pink targeting lens on a slim leather strap worn on her head. Long open plum-purple coat with a pink lining, its hem one clean diagonal, long on her right and short on her '
    + 'left, neat pink cross-stitch mending along the seams, a darker shield shape on the left chest where a badge was removed, and rows of pink tally stitches on the lower back. Fitted black high-neck top, short black and grey plaid '
    + 'skirt over opaque black leggings, black laced ankle boots with one pink lace, black fingerless gloves, one round kneepad on the right knee, half of a snapped white pass card on a cord round the neck. '
    + 'Colours: plum, black, pink #ff6fd0 light.',
  oksana: 'OKSANA, a broad, powerful 41-year-old woman, 188 cm, a dockmaster. Silver-blonde undercut, fair weathered skin, a calm half-smile, strong bare '
    + 'arms. Ivory loader suit with the sleeves torn off, a powered mechanical brace down the spine, thick work gloves, heavy boots, a faded door icon on '
    + 'the back. Accent colour ivory #f4efe2 against dark ink-blue. Square, solid silhouette.',
  emeka: 'EMEKA, a gentle 33-year-old man, 183 cm, a botanist. Dark brown skin, long locs tied back with garden twine, round glasses, short beard. Long '
    + 'green greenhouse coat with sleeves rolled to the elbow, cream shirt, a bandolier of glowing green seed vials across the chest, dark trousers, '
    + 'muddy boots, a leaf icon on the back. Accent colour green #5fe08a. Tall flowing silhouette.',
  ishaan: 'ISHAAN, a slight 22-year-old man, 170 cm, a cable engineer. Brown skin, messy curly black hair with a blue wire wound through it, tired bright '
    + 'eyes. Navy boiler suit with the top tied round his waist, cream T-shirt, big insulated gloves, tool belt, a bolt icon on the back. A head-sized '
    + 'round drone with a simple screen face floats at his shoulder. Accent colour blue #4a6bff. Small body, busy silhouette.',
  juno: 'JUNO, an energetic 20-year-old woman, 163 cm, a parcel courier, clearly an adult. Light skin, bleached bob with dark roots under a visor cap, a plaster '
    + 'on the nose. Cropped lavender windbreaker over a black sports top, dark cycling leggings to the knee, small courier pack with a wing icon, and very '
    + 'large chunky magnetic boots. Accent colour lavender #c9a2ff. Light body, huge boots.',
};

const ARMS = {
  toma: ['a long, slim, single-edged sword with a squared chisel tip, dark steel with a bright glowing cyan edge and an orange cord-wrapped handle', 'a compact chunky pistol, cream and dark steel, with a glowing cyan cell'],
  sena: ['a long spear unfolded from her sniper rifle, dark steel with a slim pink-lit blade', 'a very long, elegant sniper rifle, taller than her shoulder, dark steel and plum with a large scope, a glowing pink rail along the barrel and a strip of pink cloth tied round the stock'],
  oksana: ['a real airlock door carried as a tower shield, with a round porthole and hazard-worn edges', 'the same airlock door with a short, wide rivet cannon firing through its porthole'],
  emeka: ['a pair of curved pruning sickles with green lit edges', 'the two sickles joined into a stubby seed launcher loaded with glowing green pods'],
  ishaan: ['an oversized two-handed cable wrench with blue coils in its head', 'the same wrench with its jaws open as an arc gun, blue lightning between them'],
  juno: ['her huge magnetic boots, lavender light in the soles, in a high kick', 'a pair of compact machine pistols with lavender light'],
};
// how each stands in the hero picture
const POSE = {
  toma: `Seen from a very low angle, lunging at the viewer with one boot slammed down in front, shouting with a huge fierce grin. In his right hand, swept up behind his head, ${ARMS.toma[0]}; the blade is completely STRAIGHT and as long as his arm and a half. In his left hand, held low at his side, ${ARMS.toma[1]}, of realistic small size. Nothing is written on the front of his clothes.`,
  sena: `Seen from a very low angle, standing like a tower, feet planted wide, one boot up on a chunk of broken concrete. She rests ${ARMS.sena[1]} on her shoulder with one hand, its barrel rising diagonally far above her head, and points straight at the viewer with the other, chin up, one eyebrow raised, a dangerous small smile. Her whole face is clear of the rifle. Long coat and hair blown wide like a banner. She stays modestly dressed: high-neck top, coat, opaque leggings.`,
  ...Object.fromEntries(['oksana', 'emeka', 'ishaan', 'juno'].map((i) => [i, `Ready to fight, using ${ARMS[i][0]}.`])),
};
const LEADS = ['toma', 'sena'];
// the VRoid model a lead grows from: four views of it, <name>.png beside the sheets
// (<name>-look.png: the first picture of them that worked, which later ones hold to)
const BASE = { toma: ['toma-look', 'base-kuro'], sena: ['sena-look', 'base-rachael'] };

// name -> { prompt, refs: pictures it is drawn from }
const SHEETS = {};
for (const id of Object.keys(WHO)) {
  const from = [`${id}-turnaround`], same = 'Keep exactly the same person, face, hair, outfit, asymmetry and colours as the reference picture.';
  SHEETS[`${id}-hero`] = { size: '1024x1536', refs: BASE[id] || [], prompt: `${BASE[id] ? 'The first reference picture is this character: keep the same person, outfit and colours, but draw a completely new pose, with '
    + 'bolder, sharper, wilder line and shape. The second is only the plain 3D model they grow from; copy no clothes or writing from it. ' : ''}Full-body hero illustration of one character, head to toe, large in the frame, in a dynamic, stylish pose that shows at a glance how they fight. ${POSE[id]} `
    + `The face is clear and appealing. Simple pale background with one bold flat graphic shape in the accent colour. ${WHO[id]}` };
  SHEETS[`${id}-turnaround`] = { refs: [`${id}-hero`], prompt: `${same} Character turnaround sheet: the same character four times side by side at the same scale, full body, head to toe: front, left `
    + `side, back, and three-quarter front. Relaxed A-pose, arms slightly away from the body, empty hands, feet on one line. In the back view the character\'s left arm is on the left of the picture. Plain very light grey background. ${WHO[id]}` };
  SHEETS[`${id}-action`] = { refs: from, prompt: `Two dynamic full-body action poses of one character on one sheet. Left: attacking at close range with ${ARMS[id][0]}. Right: attacking at `
    + `long range with ${ARMS[id][1]}. Strong foreshortening, flat graphic burst shapes and speed lines in the accent colour behind each pose, pale background. ${same} ${WHO[id]}` };
  SHEETS[`${id}-weapon`] = { refs: from, prompt: `Weapon design sheet, no people. One tool in its two states, side views, drawn large: first ${ARMS[id][0]}; then ${ARMS[id][1]}. Between them, two small `
    + 'steps showing how the parts move from one state to the other. Clean orthographic views, plain very light grey background. Match the materials and accent colour of the '
    + 'character in the reference picture, but do not draw the character.' };
}
for (const id of LEADS) {
  SHEETS[`${id}-faces`] = { refs: [`${id}-turnaround`], prompt: 'Expression sheet: six head-and-shoulders portraits of one character in a 3 by 2 grid: calm, laughing, determined, shouting in a fight, '
    + `hurt, and quietly guilty. Pale background. Keep exactly the same person, hair and outfit as the reference picture. ${WHO[id]}` };
}
SHEETS['leads-duo'] = { refs: LEADS.map((i) => `${i}-turnaround`), prompt: 'Key art of two characters together on a sunny Tokyo side street with a zebra crossing, overhead wires and shop signs with '
  + `abstract shapes, a thin space elevator line rising into the blue sky far behind. The man is in front, low and ready to run, holding ${ARMS.toma[0]}. The woman stands `
  + `behind him, upright and still, with ${ARMS.sena[1]} resting on her shoulder. Keep both people exactly as in the reference pictures. ${WHO.toma} ${WHO.sena}` };
SHEETS['squad-lineup'] = { refs: Object.keys(WHO).map((i) => `${i}-turnaround`), prompt: 'Line-up of six characters standing side by side on one ground line, full body, true relative heights, each with their '
  + 'melee weapon: from left to right the parcel courier (163 cm), the cable engineer (170), the marksman (172), the salvage diver (178), the botanist (183), the dockmaster (188). '
  + `Below them, the same six again, smaller, as solid black silhouettes. Pale background. Keep every person exactly as in the reference pictures. ${Object.keys(WHO).map((i) => `${WHO[i]} Weapon: ${ARMS[i][0]}.`).join(' ')}` };

// OTHER DIRECTIONS for the two leads, to choose between (option A is the hero picture)
const OPTIONS = {
  'toma-b-showman': ['toma', 'THE SHOWMAN: a loud, big-hearted troublemaker who has nothing and acts like a king. Tall, wild, spiky black hair swept back with a broad copper streak, blue eyes, plaster on the nose, small ink heart on the left cheek, '
    + 'huge laughing grin. A short, wide, open festival-style jacket cut from bright orange and cream parachute panels, a big cyan "H-07" brushed across its back, over a fitted black sleeveless top. Black hexagonal heat tiles in a band on '
    + 'his left forearm, white bandage on the right. Very wide cream trousers patched with navy star map, gathered into black boots, a thick cord belt with a white enamel cup. Colours: orange, cream, black. '
    + 'Pose: chest out, sword resting across his shoulders, pistol spinning on one finger.'],
  'toma-c-wanderer': ['toma', 'THE WANDERER: a quiet, lonely swordsman who walks from wreck to wreck. Longer black hair tied in a short, rough high tail with loose locks over one blue eye and one copper strand, plaster on the nose, small ink heart on the left '
    + 'cheek, a calm, sharp look and the hint of a smile. A long charcoal thrift-shop coat with a high collar, worn off the left shoulder to show a black sleeve of hexagonal heat tiles, "H-07" in faded cyan paint down the back panel, orange '
    + 'lining, neat cream patches. Cream knitted top, slim dark trousers, tall worn boots, a rolled orange blanket on a strap, a white enamel cup. Colours: charcoal, orange, cyan. '
    + 'Pose: walking toward the viewer in the wind, sword held low and trailing sparks, pistol raised beside his face.'],
  'toma-d-mechanic': ['toma', 'THE WRECK KID: a cheerful, restless salvage mechanic. Fluffy, messy black hair held up by a folded orange bandana, one upright stray lock, copper strand, bright blue eyes, plaster on the nose, small ink heart on the left cheek, one '
    + 'fang showing in his smile. Faded cobalt-blue work overalls with the top half tied round his waist by the sleeves, "H-07" painted in cyan down one trouser leg, a loose cream T-shirt with one orange patch, a towel round the neck. Black '
    + 'gauntlet of hexagonal heat tiles on the left arm, one star-map patch on the right knee, big mismatched sneakers, one cream and one black, a white enamel cup on his hip. Colours: cobalt, cream, orange. '
    + 'Pose: mid-jump, twisting, sword slashing across the picture, pistol firing the other way.'],
  'sena-b-ghost': ['sena', 'THE ROOFTOP GHOST: silent, mysterious, watching from above. Long black hair in two low loose tails over her chest, with vivid pink ends, green eyes glowing under the shadow of a hood, a beauty mark under the left eye, no smile. A wide, '
    + 'pale grey-white hooded half-cape with the hood up, a pink lining and rows of pink tally stitches along its hem, one round pink lens on the hood\'s edge. Under it a fitted plum top with a high neck, dark shorts over opaque black leggings, a knee pad '
    + 'on the right knee, tall soft boots, black fingerless gloves, half of a snapped white pass card on a cord. Colours: pale grey, plum, pink. '
    + 'Pose: kneeling on a concrete ledge, right knee down, aiming the rifle across the picture, eye clear above the scope, cape flying.'],
  'sena-c-streetshot': ['sena', 'THE STREET SHOT: a cocky, sporty sharpshooter who bets on her own aim. Long black hair in a very high swinging ponytail with vivid pink ends and a heavy side fringe, green eyes, one winking, a beauty mark under the left eye, a lollipop stick in a '
    + 'smirk. Big pink ear defenders round her neck. An oversized plum and black bomber jacket, slipping off one shoulder over a black high-neck top, with pink tally stitches down the left sleeve and a dark shield shape where a badge was removed. Plaid shorts '
    + 'over opaque black leggings, a patched knee, chunky black and pink high-top sneakers, fingerless gloves, half of a snapped white pass card on a cord. Colours: plum, black, hot pink. '
    + 'Pose: strolling forward with the rifle across her shoulders behind her neck, one hand hooked over it, the other blowing smoke off a fingertip.'],
  'sena-d-officer': ['sena', 'THE FALLEN OFFICER: elegant, cold, dangerous; still wearing what is left of her uniform. Glossy black hair in a sharp chin-length bob, longer at the front, vivid pink inside, green eyes, a beauty mark under the left eye, a disdainful look. A fitted, '
    + 'double-breasted ivory uniform jacket with plum lapels, a torn-off badge shown as a darker shield shape, one sleeve replaced with a black one sewn on in pink cross-stitch. A long, high-waisted plum skirt, open at the front over opaque black leggings and tall laced black '
    + 'boots, pink tally stitches along the skirt\'s hem. A round pink monocle lens over her right eye, black gloves, half of a snapped white pass card on a chain. Colours: ivory, plum, black, pink. '
    + 'Pose: standing side-on and perfectly straight, one arm holding the rifle level at the viewer\'s side of the picture, the other behind her back, skirt sweeping in the wind.'],
};
for (const [n, [id, look]] of Object.entries(OPTIONS)) {
  SHEETS[n] = { size: '1024x1536', refs: ['base-' + { toma: 'kuro', sena: 'rachael' }[id]], prompt: 'The reference picture is the plain 3D model this character grows from: keep the general likeness of the face, the hair colour and the eye colour. Give a completely new hairstyle and completely new '
    + `clothes, and copy no writing from it. Full-body hero illustration of one ${id === 'toma' ? '24-year-old man, lean and handsome, a sword and pistol fighter' : '25-year-old woman, tall and beautiful, a sniper'}, head to toe, large in the frame, face clear, the whole weapon inside the picture. `
    + `Simple pale background with one bold flat graphic shape. Weapons: ${id === 'toma' ? `${ARMS.toma[0]}, the blade completely straight; and ${ARMS.toma[1]}, of realistic small size` : ARMS.sena[1]}. ${look}` };
}

// SECOND ROUND: options A and B of each, blended. Drawn from both pictures, with a back view (what the player sees most)
const BLENDS = {
  'toma-e-stormhood': ['toma', 'He wears the cream hoodie of the first picture with its big orange-lined hood, and over it a short open sleeveless vest cut from the orange and cream parachute panels of the second. Left sleeve black with glossy hexagonal heat tiles, right sleeve cream with a '
    + 'white bandaged wrist. The wide cream trousers of the second picture with navy star-map patches, gathered into black boots, an orange rope belt, a white enamel cup. Hair wild and spiky, swept up, one tall stray lock, a broad copper streak. Mood: a grinning brawler. '
    + 'Pose: sword planted point down in front of him, leaning on it, pistol resting on his shoulder. Back view: hood down showing orange, large cyan "H-07" across the back of the vest.'],
  'toma-f-nightrunner': ['toma', 'A darker, sharper version for night streets. A cropped jacket of black and bright orange parachute panels with a big orange-lined hood, wide short sleeves, over a fitted cream long-sleeved top. Black hexagonal heat tiles cover his left forearm like a gauntlet. Slim black trousers with a '
    + 'navy star-map patch on the right knee and an orange rope belt with a white enamel cup, chunky sneakers, one cream and one black. Hair messy and spiky with a copper streak. Mood: cocky and fast. '
    + 'Pose: low sprint toward the viewer, sword trailing behind, pistol aimed ahead. Back view: large cyan "H-07" on the black panel between the shoulders.'],
  'toma-g-kingofscrap': ['toma', 'The boldest version. A long, open, sleeveless coat to the knee, sewn from cream, orange and navy star-map parachute panels, its high collar standing up, clean straight hem. Under it a fitted black high-neck top; the whole left arm in a black sleeve of glossy hexagonal heat tiles, the right '
    + 'forearm bandaged white. Wide black trousers with cream and orange patches gathered into cream boots, a thick orange rope belt, a white enamel cup. Hair very tall, wild and spiky with a broad copper streak. Mood: owns nothing, stands like a king. '
    + 'Pose: standing on scrap, sword pointed at the sky in his right hand, pistol low in his left, roaring with laughter. Back view: huge cyan "H-07" down the back of the coat.'],
  'sena-e-hoodedwatch': ['sena', 'The long plum coat with the pink lining, diagonal hem and pink cross-stitch of the first picture, now with a large pale grey-white hood and short shoulder cape sewn onto it, the hood UP, a round pink lens on its edge. Very long black hair with vivid pink ends spills out of the hood in front. '
    + 'Black high-neck top, black and grey plaid skirt over opaque black leggings, black laced boots, one pink lace, knee pad on the right knee, fingerless gloves, half of a snapped white pass card on a cord. Mood: calm and dangerous. '
    + 'Pose: standing tall, rifle upright beside her like a staff, one hand touching the lens. Back view: pale shoulder cape above, plum coat below with rows of pink tally stitches.'],
  'sena-f-palecoat': ['sena', 'The long diagonal coat of the first picture turned pale: grey-white outside, vivid pink lining, plum patches and pink cross-stitch, with a hood, worn DOWN. Hair in two long low tails with vivid pink ends and a heavy side fringe, the round pink lens on a slim strap on her head. '
    + 'Fitted plum high-neck top that covers her waist, dark plaid skirt over opaque black leggings, tall soft plum boots, knee pad on the right knee, fingerless gloves, half of a snapped white pass card. Mood: quiet confidence, a small knowing smile. '
    + 'Pose: walking away along a rooftop edge and looking back over her shoulder, rifle resting on it. Back view: rows of large pink tally stitches down the pale back, one row only needle holes.'],
  'sena-g-nightghost': ['sena', 'A short hooded cape, hip length, deep plum outside and vivid pink inside, hood UP with a round pink lens on its edge, open at the front and resting on the shoulders only so that both arms are free. A fitted pale grey high-neck top with long sleeves that covers her waist, plaid shorts over '
    + 'opaque black leggings, tall laced black boots, knee pad on the right knee, black fingerless gloves, a slim belt with rifle rounds, half of a snapped white pass card. Very long straight black hair with vivid pink ends flowing out from under the cape at the back. Mood: a hunter in the dark, eyes glowing green. '
    + 'Pose: kneeling, right knee down, aiming the rifle past the viewer, face clear above it. Back view: rows of pink tally stitches round the hem of the cape, the hair below it.'],
};
// THIRD ROUND: Toma dark with orange highlights, Sena in a fox hoodie. [who, look, the two pictures it grows from]
const DARK = 'COLOURS: the whole outfit is mostly black and dark charcoal, about 80%, with vivid orange highlights that catch the eye (lining, piping, stitching, cord, laces) and a little cyan paint; no cream or white clothes. ';
const FOX = 'THE KEY PIECE is a FOX HOODIE: an oversized hoodie whose hood is a fox\'s head: two tall pointed fox ears standing up from it, pink inside, and a simple fox face on the hood above her forehead made of a round glowing pink lens as one eye and a stitched-shut pink cross as the other. Ears smooth and solid, '
  + 'like thick felt. She has human ears and no animal features of her own. ';
const THIRD = {
  'toma-h-blackking': ['toma', DARK + 'A long, open, sleeveless black coat to the knee with a high standing collar, vivid orange lining, orange seams and one navy star-map panel, clean straight hem. Fitted black high-neck top; the left arm in a black sleeve of glossy hexagonal heat tiles edged in orange, the right arm in a plain '
    + 'charcoal sleeve with a dark bandage at the wrist, the same in both figures. Wide black trousers with charcoal and orange patches gathered into black boots with orange laces, an orange rope belt, a white enamel cup. Tall wild spiky black hair with a broad copper-orange streak. '
    + 'Pose: standing on scrap, sword over his shoulder, pistol aimed at the viewer, fierce grin. Back view: huge "H-07" in brushed orange paint down the back of the coat.', ['toma-g-kingofscrap', 'toma-f-nightrunner']],
  'toma-i-emberhood': ['toma', DARK + 'An oversized black pullover hoodie with the hood UP over wild spiky black hair, the inside of the hood blazing orange so that it frames his face, a hem that fades in hard-edged steps from black to orange like embers, orange cross-stitch mending. Left sleeve of glossy black hexagonal heat tiles with orange '
    + 'light in the gaps, right sleeve plain black with a rolled cuff. Slim charcoal trousers with a navy star-map patch on the right knee, orange rope belt, a white enamel cup, black high-top sneakers with orange soles. '
    + 'Pose: crouched low, sword drawn back behind him, pistol raised beside his face, blue eyes burning under the hood. Back view: hood down showing orange, large brushed cyan "H-07" on the back.', ['toma-hero', 'toma-f-nightrunner']],
  'toma-j-roadburner': ['toma', DARK + 'A cropped black jacket with a big orange-lined hood and wide short sleeves with orange cuffs, over a fitted long-sleeved charcoal top. Left forearm in a black gauntlet of hexagonal heat tiles edged in orange. Very wide black trousers with one navy star-map patch and orange seams, gathered into heavy black boots with orange '
    + 'laces, a thick orange rope belt with its end hanging, a white enamel cup. Tall wild spiky black hair with a broad copper-orange streak. '
    + 'Pose: leaping, sword raised overhead for a cut, pistol low, shouting. Back view: large brushed orange "H-07" across the jacket.', ['toma-f-nightrunner', 'toma-b-showman']],
  'sena-h-whitefox': ['sena', FOX + 'The hoodie is pale grey-white, thigh length, with a pink lining, plum patches, pink cross-stitch and plum tips on the ears: a white fox. The hood is UP. Hair in two long low tails with vivid pink ends falling forward out of the hood. Fitted plum high-neck top under it, dark plaid shorts over opaque black leggings, tall soft plum boots, '
    + 'knee pad on the right knee, black fingerless gloves, half of a snapped white pass card on a cord. Mood: calm, sly, knowing. '
    + 'Pose: standing, rifle resting across her shoulders, looking down at the viewer with a small smile. Back view: hood up, both ears clear, rows of pink tally stitches across the lower back.', ['sena-f-palecoat', 'sena-b-ghost']],
  'sena-i-nightfox': ['sena', FOX + 'The hoodie is deep plum with pale grey-white inner ears, muzzle patch on the hood and cuffs, and a pink lining; worn under her long open plum-black coat with the diagonal hem and vivid pink lining, the fox hood pulled out over the collar and UP. Very long straight black hair with vivid pink ends flowing out of the hood. '
    + 'Black and grey plaid skirt over opaque black leggings, black laced boots, one pink lace, knee pad on the right knee, fingerless gloves, half of a snapped white pass card. Mood: a beautiful hunter. '
    + 'Pose: standing tall in the wind, rifle upright beside her like a staff, one hand holding the edge of the hood. Back view: hood up, both ears clear, coat with rows of pink tally stitches.', ['sena-e-hoodedwatch', 'sena-hero']],
  'sena-j-streetfox': ['sena', FOX + 'The hoodie is black with a plum body panel, vivid pink inner ears and lining and pale grey-white ear tips; big and boxy, hip length, the hood UP. A thick, smooth, plush fox tail in black with a pink tip hangs from the back of her belt, plainly an accessory on a clip. Very long black hair with vivid pink ends flowing out at one side. '
    + 'Plaid shorts over opaque black leggings, chunky black and pink boots, knee pad on the right knee, black fingerless gloves, a slim belt of rifle rounds, half of a snapped white pass card. Mood: playful and deadly, one eyebrow raised. '
    + 'Pose: kneeling with her RIGHT knee on the ground, aiming the rifle past the viewer, face clear above it. Back view: hood up, both ears clear, rows of pink tally stitches on the back, the tail below.', ['sena-g-nightghost', 'sena-hero']],
};
for (const [n, [id, look, from]] of Object.entries({ ...BLENDS, ...THIRD })) {
  const p = from || (id === 'toma' ? ['toma-hero', 'toma-b-showman'] : ['sena-hero', 'sena-b-ghost']);
  SHEETS[n] = { refs: p, prompt: `Both reference pictures show the same person in two outfits. Keep exactly this face, eyes, hair colour, age and drawing style, and design a NEW outfit for ${id === 'toma' ? 'him' : 'her'} that grows out of both. `
    + `Two figures on one wide sheet: on the left, large, a full-body heroic picture, head to toe, the whole weapon inside the frame; on the right, about two thirds as tall, the same character standing relaxed and seen straight from BEHIND, head to toe, empty hands. Pale background, one bold flat graphic shape behind the large figure. `
    + `Weapons: ${id === 'toma' ? `${ARMS.toma[0]}, the blade completely straight; and ${ARMS.toma[1]}, of realistic small size, with a proper grip and trigger` : ARMS.sena[1]}. ${id === 'toma' ? 'A white plaster on the nose, a tiny black ink heart on the left cheek. A grown man of 24.' : 'A beauty mark under the left eye. A grown woman of 25.'} ${look}` };
}

// FOURTH ROUND: Toma started over, to stand beside the Street Fox; and three more of her
const SHEET4 = 'Two figures on one wide sheet: on the left, large, a full-body heroic picture, head to toe, the whole weapon inside the frame; on the right, about two thirds as tall, the same character standing relaxed and seen straight from BEHIND, head to toe, empty hands, every detail on the same side of the body as in the '
  + 'large picture. Pale background, one bold flat graphic shape behind the large figure. ';
const NEWMAN = 'The reference picture shows his PARTNER, only for the drawing style and the world they share: do not draw her, and do not give him her clothes, fox or pink. Design a NEW man, 24 years old, tall and athletic, broad shoulders, handsome, with blue eyes. His outfit is black and charcoal with vivid orange highlights. He fights with sword and pistol: '
  + 'in his RIGHT hand a long, completely straight, single-edged black sword with a squared chisel tip, a thin glowing edge and an orange cord-wrapped grip; in his LEFT hand a compact black and orange pistol with a proper grip and trigger. The number "H-07" is painted by hand somewhere on his back. ';
const FOURTH = {
  'toma-k-crow': ['toma', 'THE CROW: sly, elegant, dangerous. Medium-length glossy black hair, swept to one side over one eye, shaved at the other side, orange inside. A black crow half-mask with an orange beak pushed up on the side of his head. A short, high-collared black cape-jacket cut in three big clean feather-shaped points at the '
    + 'back, orange inside, over a fitted charcoal top with an orange chest strap; slim black trousers, tall pointed boots with orange soles, black gloves. Expression: a cool, narrow-eyed smile. Pose: dropping from above, jacket spread like wings, sword reversed behind him, pistol aimed down.'],
  'toma-l-tiger': ['toma', 'THE TIGER: big, warm, reckless, a street brawler. Short, thick, choppy black hair with orange tips, strong eyebrows, a scar through one eyebrow, a toothy grin. An oversized black satin souvenir bomber jacket with bold orange tiger stripes on the sleeves and a roaring tiger painted across the back above the number, open over a fitted '
    + 'black tank top; hands and wrists wrapped in orange tape; loose black track trousers with an orange side stripe, one knee patched, heavy high-top sneakers. Pose: wide, planted stance, sword resting on his shoulder, pistol pushed toward the viewer, beckoning.'],
  'toma-m-wolf': ['toma', 'THE STRAY WOLF: quiet, loyal, a loner; a true counterpart to a fox. Long shaggy ash-black hair to the collar with pale grey ends, falling round a sharp face, tired blue eyes, a black cloth mask pulled down under his chin. A big charcoal hoodie whose hood is a wolf\'s head with two upright pointed ears, orange inside, a wolf face on the '
    + 'hood with one orange lens eye and one stitched-shut orange cross; a thick black scarf; a long sleeveless black over-vest, mended with orange thread; cargo trousers with a patched knee, worn black boots. Human ears, no animal features of his own. Pose: walking out of shadow, hood up, sword low and dragging sparks, pistol at his side, looking up from under the hood.'],
  'toma-n-ronin': ['toma', 'THE ROAD RONIN: calm, proud, older than his years. Long straight black hair tied in a high tail, two loose strands at the front, an orange cord in it; a thin scar on one cheek; a serious, steady look. A fitted black leather-look biker jacket with orange stitching and one large rounded black shoulder plate on the left shoulder; '
    + 'very wide pleated black trousers in the shape of a hakama with an orange inner pleat and an orange sash whose ends are short and neat; heavy boots; the scabbard on his left hip. Pose: drawing the sword in one sweeping cut toward the viewer, the pistol held back low behind him, hair and pleats flying.'],
  'sena-k-foxprime': ['sena', 'VERSION ONE, the same idea made stronger: the black fox hoodie bigger and boxier, the ears taller and sharper with pale grey tips, the fox face on the hood larger and clearer (round pink lens eye, stitched-shut pink cross, small pale muzzle), plum side panels, pink zip, big front pocket. Charcoal plaid shorts over opaque black leggings, a '
    + 'big fluffy black fox tail with a pink tip clipped to the back of her belt, chunky black and pink boots. Hair very long with pink ends, falling forward out of the hood on both sides. A sly grin with one small fang. Pose: strolling toward the viewer, rifle across her shoulders behind her neck, both wrists hung over it.'],
  'sena-l-shrinefox': ['sena', 'VERSION TWO, festival fox: the black fox hoodie with very wide straight sleeves lined in vivid pink, a plum cord knot at the chest, and pink tally stitches round the sleeve hems. A white fox half-mask with pink markings worn on the side of the hood. Hair in one long thick loose braid with a pink end over her shoulder. Plaid shorts over opaque black leggings, two slim '
    + 'black fox tails with pink tips clipped to her belt, tall black boots with pink cord. Mood: mysterious, amused. Pose: sitting on a broken shrine-like stone block, one boot up, rifle upright against her shoulder, two fingers raised in a fox sign.'],
  'sena-m-scrapfox': ['sena', 'VERSION THREE, the street drifter: the black fox hoodie visibly home-made from found clothes: one sleeve plum, one ear black and the other pale grey, a plaid patch on the hood, neat pink cross-stitch joining every piece, a big pocket cut from an old plum uniform with a darker shield shape where a badge was. Hood UP, hair in two low messy bunches with pink ends. '
    + 'Fluffy black fox tail with a pink tip clipped to her belt, plaid shorts over opaque black leggings with a stitched patch, one black boot and one plum boot, fingerless gloves, a small rolled blanket on a strap. Mood: cheeky, scrappy, proud. Pose: jumping between rooftops, firing the rifle from the hip, tail and hair streaming.'],
};
for (const [n, [id, look]] of Object.entries(FOURTH)) SHEETS[n] = { refs: ['sena-j-streetfox'], prompt: SHEET4 + (id === 'toma' ? NEWMAN : `The reference picture is the character. Keep the same woman, 25 years old: her face, bright green eyes, beauty mark under the left eye, black hair with vivid pink ends, black, plum and pink colours, and the drawing style. Develop her outfit further. `
  + `She has human ears and no animal features of her own: ears and tail are part of the costume. A knee pad on the RIGHT knee, half of a snapped white pass card on a cord round her neck, rows of pink tally stitches on her back. Her waist is covered. Weapon: ${ARMS.sena[1]}. `) + look };

// THE SHARED SYMBOL both leads wear on their backs. One flat colour, so it can be orange on him and pink on her.
const MARK = 'Design ONE original emblem, centred, large, on a plain white square. A single flat solid black shape with white gaps: a bold, simple, cool street-crew mark that could be sprayed with one stencil and still be recognised very small. Thick strokes, sharp confident angles, perfectly clean edges, balanced and roughly circular. '
  + 'No shading, no gradient, no outline round it, no texture, no letters, no numbers, no words, nothing else in the picture. It must not resemble any existing logo, team badge, clan crest or anime emblem. THE IDEA: ';
const SYMBOLS = {
  'leads-symbol-a': 'a wolf\'s head and a fox\'s head in profile, chasing each other round to make one circle, each head\'s neck sweeping into the other\'s ear; the wolf broader with a blunt muzzle, the fox slimmer with a longer ear and a fine muzzle; a small four-pointed star in the empty middle.',
  'leads-symbol-b': 'one animal mask seen from the front, split down the middle by a thin lightning-shaped gap: its left half is a wolf (broad, short ear, jagged cheek fur), its right half is a fox (slim, tall ear, smooth pointed cheek). The wolf half\'s eye is a stitched X, the fox half\'s eye is a round ring.',
  'leads-symbol-c': 'a broken ring, like an orbit with one piece missing, made of two sweeping tails, one thick and jagged (a wolf\'s), one slim and smooth with a pointed tip (a fox\'s); in the middle a four-pointed star cut across by one diagonal claw-like slash.',
};
for (const [n, idea] of Object.entries(SYMBOLS)) SHEETS[n] = { refs: [], plain: true, size: '1024x1024', prompt: MARK + idea };

// THE CHOSEN PAIR: the Stray Wolf, hood down, and the Shrine Fox, backs left plain for now.
// Set BACKS to 'symbol' to paint the shared symbol (leads-symbol-a) on them again, then --redo the sheets.
const BACKS = 'plain';
const SYM = BACKS === 'symbol' ? ['leads-symbol-a'] : [];const EMBLEM = (color) => (BACKS === 'plain' ? 'The back of the outer garment is PLAIN cloth: no emblem, picture, numbers, letters or tally marks anywhere on the clothes. ' : `The black and white emblem reference (a wolf's head and a fox's head circling a four-pointed star) is painted once, large and centred on the upper back of the outer garment, as one flat ${color} shape. Copy its drawing EXACTLY: the wolf's head at the top facing right, the fox's head at the bottom facing left, the star between them; `
  + 'do not mirror, simplify or redesign it. There are NO other numbers, letters or tally marks on the clothes. ');
// Cyborg parts keep the shape of a normal limb, so on a VRoid body they are paint, not new geometry.
const TECH = 'CYBORG PARTS are salvaged and hand-repaired, never sleek: black and gunmetal plates with visible joints, cables, bolts and one or two mismatched panels. They keep exactly the size and outline of a normal limb. ';
// Worn by both: a belt bag with key chains.
const PACK_T = 'He wears a FANNY PACK as a sling bag on his UPPER BACK, just below the lowered hood, on the diagonal strap that runs from his LEFT shoulder to his right ribs: a small rounded black canvas bag with a zip and orange cross-stitching, and KEY CHAINS hanging from it: a ring of old keys, a brass bolt and a flat orange wolf-head charm. From the front only the strap is seen, and there is no bag at his waist. ';
const PACK_S = 'She wears a FANNY PACK in the middle of her LOWER BACK, over the hoodie, above the three tails: a small rounded plum belt bag with vivid pink trim, and KEY CHAINS hanging from it: a small silver bell, a flat pink fox-head charm and a key. From the front no bag is seen. ';
const WOLF = PACK_T + 'TOMA, the STRAY WOLF, a 24-year-old man, tall and athletic, handsome, quiet and loyal: MEDIUM-length, wild, spiky, layered ash-black hair with volume, covering the top half of the ears and reaching halfway down the back of the neck, clear of the scarf, an uneven spiky fringe down to the eyebrows, pale grey at the tips, bright blue eyes. His head and face are bare. BELTS are a key part of his outfit, black leather with plain steel buckles and a few orange ones: two wide belts crossed over his hips and worn OUTSIDE the coat, so that they show from the front and from behind; one diagonal strap across the chest and back, from the LEFT shoulder to the right ribs; a third belt hanging loose at the front; two straps round EACH thigh; two buckled straps round the right upper arm and two round the right forearm; a buckled collar strap at the neck of the coat; three buckled straps up each boot. '
  + TECH + 'His whole LEFT ARM, from the shoulder to the fingertips, is a cyborg arm, bare of any sleeve and glove: black and gunmetal plates, glowing orange seams at the shoulder, elbow, wrist and knuckles, one plate painted white by hand, one cable wrapped in orange cord. His RIGHT arm is human, with its sleeve and glove. '
  + 'A slim metal port with a small orange light sits behind his left ear, and one fine metal seam runs down the left side of his neck. Belts lie flat and close to the body, with short tucked ends. At his RIGHT hip a white wolf mask is hooked close against the outer belt: a smooth, hard, painted lacquer festival mask in exactly the simple style of the fox mask his friend wears, with orange brush markings, but plainly a WOLF: broad heavy square muzzle, wide cheeks with two jagged points on each side, short thick ears, frowning eye slits and two small painted fangs. It is only as big as his open hand, NOT a realistic animal head, with no fur and no open jaws. He wears a charcoal hoodie with a wolf-head hood (two upright pointed ears with orange inside, one round orange lens eye, one stitched-shut '
  + 'orange cross). THE HOOD IS ALWAYS DOWN, lying behind his neck like a collar, its two ears hanging there, so his whole head and hair are free and uncovered. No mask and no animal ears on his head. A short black scarf, wound close, with no long tails; a long sleeveless black vest-coat to the knee with a clean straight hem and orange lining, neatly mended with orange cross-stitch; '
  + 'NO arm band on either arm; black fingerless gloves; charcoal cargo trousers with a stitched patch on the RIGHT knee; black boots with orange laces. Weapons: a long, completely straight, single-edged black sword with a squared chisel tip, orange cord-wrapped grip and a thin CYAN glowing edge, in his RIGHT hand; a compact black and orange pistol in his LEFT hand. ';
const FOXG = PACK_S + 'SENA, the SHRINE FOX, a 25-year-old woman, a sniper, sly and calm: bright green eyes, beauty mark under her LEFT eye, black hair with a fringe and TWO long thick matching braids with vivid pink ends, one forward over her LEFT shoulder and one forward over her RIGHT shoulder. A black fox hoodie with the hood UP: two tall pointed ears, pink inside, one round glowing pink lens eye and one stitched-shut pink cross on the hood; a white fox half-mask with pink markings '
  + 'worn on the LEFT side of the hood; very wide straight sleeves lined in vivid pink with one row of pink cross-stitch at the hem; a pink cord knot at the chest; a fitted plum high-neck top that covers her waist; half of a snapped white pass card on a cord. Charcoal plaid shorts over opaque black leggings, THREE slim black fox tails with pink tips '
  + 'clipped side by side to the back of her belt, always all three, fanned out left, middle and right. BELTS are a key part of her outfit, black leather with plain steel buckles and a few pink ones: a wide corset-like belt with three buckles over the plum top, a second belt slung loosely over her hips, one diagonal strap of rifle rounds across the chest and back, worn outside the hoodie, three straps round the LEFT thigh, two buckled straps round each upper sleeve and one at each wrist, a buckled strap round the hood at the neck, '
  + 'four buckled straps up the LEFT boot. Belts lie flat and close to the body, with short tucked ends. She wears tall black boots with pink laces and cuffs, black fingerless gloves. ' + TECH + 'Her whole RIGHT LEG, from the middle of the thigh to the toes, is a cyborg leg, with no legging, boot or knee pad on it: black and gunmetal plates in the outline of her leg and boot, a round knee joint with a glowing pink ring, glowing pink seams at the ankle, one plum plate and one white plate from other machines. Her LEFT leg is human, '
  + 'with its legging and boot. Her RIGHT eye is a cyborg targeting eye: a glowing pink iris with fine ring marks; her LEFT eye is natural green. One fine metal seam curves from her right temple to her cheekbone. She has human ears and no animal features of her own. Weapon: a long black sniper rifle with a scope, a glowing pink rail along the barrel and a pink ribbon tied to it. ';
const PAIR = {
  'toma-wolf-hero': { refs: ['toma-wolf-base', 'sena-fox-base', ...SYM], prompt: SHEET4 + 'The first reference picture is the character; keep his face, hair, clothes, colours and drawing style, and add the belts and the mask. The second reference is his friend, only to show the style of her fox mask: do not draw her. ' + WOLF + EMBLEM('vivid orange') + 'This is a NEW pose, not the one in the reference. Pose of the large figure: a wide, low, braced stance turned three-quarters, hair and coat streaming. His cyborg LEFT arm is the star of the picture: raised and bent in front of him on the side nearest the viewer, the whole arm from shoulder to fingertips unhidden, large and well lit, its orange seams glowing, the pistol held upright beside his jaw. His human RIGHT hand holds the sword low and out behind him, trailing cyan light. Both eyes visible, burning. All the belts, the collar strap, the straps on both thighs and the mask at his right hip are clearly seen.' },
  'sena-fox-hero': { refs: ['sena-fox-base', ...SYM], prompt: SHEET4 + 'The first reference picture is the character; keep her face, hair, clothes, colours and drawing style, and add the belts. ' + FOXG + EMBLEM('vivid pink') + 'Pose of the large figure: crouched on the edge of a rooftop ledge, rifle braced and aimed past the viewer, one wide sleeve and both tails streaming in the wind, her face clear above the rifle, a small smile.' },
};
for (const [id, look, col, two] of [['toma-wolf', WOLF, 'vivid orange', 'He carries no weapons, so that the outfit is fully visible.'], ['sena-fox', FOXG, 'vivid pink', 'She carries no rifle, so that the outfit is fully visible.']]) {
  const refs = [`${id}-hero`, ...SYM];
  PAIR[`${id}-turnaround`] = { refs, prompt: 'A character model sheet for 3D modelling. The first reference picture is the character: the same person, the same clothes. FOUR full-body views in one row, evenly spaced, all the same height and head to toe, feet on one line: front, three-quarter front, exact side, exact back. Relaxed A-pose, arms held a little '
    + 'away from the body, empty open hands, neutral face, normal eye-level camera with no foreshortening. Plain pale grey background, nothing else. Every detail stays on the same side of the body in every view. ' + look + two + ' ' + EMBLEM(col) };
  PAIR[`${id}-details`] = { refs, prompt: 'A character detail sheet, neatly arranged on a plain pale background with no text at all. The first reference picture is the character: the same person. Top row: four head-and-shoulders expressions (calm, amused, angry shout in battle, quiet sadness). Bottom row: '
    + (id === 'toma-wolf' ? 'the wolf hood seen laid open from the front, so its face and ears are clear; the white wolf half-mask; the back of the coat; the sword, whole, seen from the side; the pistol, seen from the side. ' : 'the fox hood seen from the front; the white fox half-mask; the back of the hoodie; the three clip-on tails; the rifle, whole, seen from the side. ') + look + EMBLEM(col) };
}
PAIR['leads-pair'] = { refs: ['toma-wolf-hero', 'sena-fox-hero', ...SYM], prompt: 'Key art of the two leads together. The first reference picture is him, the second is her: the same people, the same clothes. They stand on a rooftop at night above a rain-wet neon city street with a huge ringed space station faint in the sky, seen from BEHIND at a low angle, side by side and slightly turned apart, '
  + 'each looking back over a shoulder at the viewer. Both full backs are clearly lit. ' + WOLF + FOXG + EMBLEM('orange on him and pink on her') + 'No lettering anywhere in the scene.' };
Object.assign(SHEETS, PAIR);

// BLUEPRINTS (docs/CHARACTER_BLUEPRINTS.md): how the two move, and how they look as VRoid models.
const SIX = 'A pose sheet for a game animator. The first reference picture is the character\'s model sheet, the second shows the character with weapons: the same person, the same clothes, in every pose. SIX full-body poses in two rows of three, evenly spaced, none overlapping, all at the same scale, the whole body and the whole weapon inside the picture. '
  + 'Clear readable silhouettes, normal eye-level camera, plain pale grey background, a soft shadow under each figure, light effects kept small. No text, no numbers, no arrows. The six poses, left to right, top row then bottom row: ';
const SPEAR = 'In CLOSE form the same rifle becomes a SPEAR about as long as she is tall plus a hand: the barrel shroud slides forward and a slim straight blade with a pink glowing edge folds out past the muzzle; stock, scope and ribbon stay on it. ';
const MOVES = {
  'toma-wolf-stances': 'standing at ease, the sword resting point down, weight on one leg; running flat out, leaning forward, sword trailing low behind; jumping, knees drawn up, coat spread; battle stance, low and turned side on, sword held back, pistol forward; knocked back by a hit, boots skidding, mechanical arm thrown out; resting after a fight, crouched, one forearm on a knee, holding the wolf mask in his hand and looking at it.',
  'sena-fox-stances': 'standing at ease, rifle resting on her shoulder; running, low and light, rifle in both hands, tails streaming; landing softly from a height, one hand on the ground; battle stance, side on, rifle at the hip; knocked back by a hit, one sleeve across her face; resting, sitting on a low wall with one knee up, rifle against her shoulder, lifting the fox mask off the hood.',
};
for (const [n, poses] of Object.entries(MOVES)) {
  const [who, id] = n.split('-');
  MOVES[n] = { refs: [`${who}-${id}-turnaround`, `${who}-${id}-hero`], prompt: SIX + poses + ' ' + (who === 'toma' ? WOLF + EMBLEM('vivid orange') : FOXG + EMBLEM('vivid pink')) };
}

// Reference poses for modelling: what is loaded behind the model in VRoid Studio or Blender.
const ORTHO = 'A technical reference sheet for a 3D modeller. The first reference picture is the character\'s model sheet: the same person, the same clothes, exactly. Strictly flat orthographic views: no perspective, no foreshortening, camera level at the middle of the body, all figures the same scale with the feet on one line and the tops of the heads on one line. '
  + 'Body perfectly upright and symmetrical, head straight, neutral face, mouth closed, legs straight and slightly apart, feet pointing forward, fingers straight and a little apart. Clothes hang straight down with no wind. Clean, even outlines, flat light with very little shadow, plain light grey background. No weapons, no text, no lines, nothing else. Every detail stays on the same side of the body in every view. ';
const POSES = {};
for (const [n, look, col] of [['toma-wolf', WOLF, 'vivid orange'], ['sena-fox', FOXG, 'vivid pink']]) {
  const tail = n === 'sena-fox' ? 'The wide sleeves hang straight down from the arms. From behind all three tails are separate and fully visible. ' : 'The coat hangs clear of the legs. From behind the crossed belts, the chest strap and the mask at his right hip are visible. ';
  POSES[`${n}-apose`] = { refs: [`${n}-turnaround`], prompt: ORTHO + 'THREE views in one row, well apart: exact front, exact left side (the character faces the left edge of the picture), exact back. A-POSE: arms straight, held out and down at 45 degrees from the body, palms facing the thighs. In the side view the arms are straight down. ' + tail + look + EMBLEM(col) };
  POSES[`${n}-tpose`] = { refs: [`${n}-apose`, `${n}-turnaround`], prompt: ORTHO + 'TWO views side by side: exact front on the left, exact back on the right, not touching. T-POSE: both arms perfectly straight and horizontal at shoulder height, palms facing down, making a T, the full arm span inside the picture. ' + tail + look + EMBLEM(col) };
}

// Attacks and skills, three large figures to a sheet.
const ACT = 'An action sheet from the art book of a top anime action game. The first reference picture is the character\'s model sheet, the second shows the character with weapons: the same person, the same clothes, every time. THREE LARGE full-body figures side by side in one row, each filling almost the full height of the picture, separate, each a different moment. '
  + 'Every figure is the PEAK FRAME of its move: one strong curved line of action from foot to weapon tip, the hips and shoulders twisted against each other, weight clearly on the right foot for the move, deep bends, hair, coat and sleeves whipping against the motion, a fierce or focused face. Dynamic low or tilted camera with some foreshortening, but the whole body and the whole weapon inside the picture. '
  + 'Bold, clean, hand-drawn anime effects: thick tapering slash arcs, speed lines, sparks, chips of ground. Correct anatomy, two arms and two legs each, hands properly gripping. Plain pale grey background. No text, no numbers. The three moments, left to right: ';
const TW = 'In every figure the SWORD is in his human RIGHT hand and the PISTOL, if shown, in his mechanical LEFT hand. The sword always has the same length, about from his hip to the ground. ';
const SW = 'Only her RIGHT leg is mechanical; her left leg always has the black legging and the boot. ';
const ACTS = {
  'toma-wolf-sword-1': 'the first three cuts of his chain. 1: bursting forward off the back foot, a fast level cut across the body, a wide cyan arc sweeping round in front of him. 2: the backhand, rising from low to high, torso wound back, arc curling up over his head. 3: a full spin on one foot, seen from behind over the shoulder, coat flared into a disc, a ring of cyan round him.',
  'toma-wolf-sword-2': 'the end of his chain and his launcher. 1: a very long low lunging thrust straight toward the viewer\'s left, sword arm fully out, mechanical arm thrown back for balance, a needle of cyan light past the tip. 2: the heavy finisher, both hands on the grip, whole body folding over a cut that has just hit the ground, the street cracking and cyan light bursting up. 3: the launcher, leaping straight up with a rising cut, body arched like a bow, a tall crescent of cyan from the ground to above his head.',
  'toma-wolf-skills-1': 'his dash, back-dash and guard. 1: BREAK-UP: skimming the ground in a sprint so low that his mechanical fingers scrape sparks, sword trailing, two fading cyan after-images behind him. 2: HOT RIVETS: thrown backward through the air, body nearly level, mechanical arm straight out firing a fan of five short glowing bolts. 3: HEAT TILE: braced against a huge blow, boots ploughing backward, mechanical forearm up across his chest as a shield with a round burst of sparks on it, his eyes glaring over it, sword held low behind.',
  'toma-wolf-skills-2': 'his power moments. 1: OVERBURN: feet planted wide, back arched, roaring, mechanical arm clenched at his side with every seam blazing orange, heat haze and embers rising, coat lifted by the heat. 2: RE-ENTRY, his ultimate: falling head first from the sky, sword first, wrapped in a long comet of cyan and orange flame that fills the space above him. 3: AFTERIMAGE: walking calmly toward the viewer, sword on his shoulder, while behind him a clear, bright, transparent cyan copy of himself finishes a huge cut.',
  'sena-fox-spear-1': 'three spear attacks. 1: a long straight thrust from the back foot, both hands on the shaft, body one line from heel to blade, a needle of pink light past the tip. 2: a second thrust from a deep, low lunge, her mechanical knee bent far forward and glowing, blade rising. 3: a wide sweep at full reach, spinning on her left boot, one hand at the very end of the shaft, sleeves and all three tails flung out, a great flat pink arc.',
  'sena-fox-spear-2': 'spear defence and air moves. 1: GUARD: the spear whirling in front of her outstretched hands so fast that it is a round pink disc of light facing the viewer, sparks flying off it, she leans into it. 2: VAULT: the butt of the spear planted on the ground, she is upside down above it holding the shaft with both hands, legs scissored, all three tails streaming, looking down. 3: LAUNCHER: hanging from the planted spear by both hands, a huge rising kick with the mechanical right leg toward the sky, a pink crescent following her foot, left boot tucked.',
  'sena-fox-skills-1': 'rifle attacks. 1: RAIL SHOT: standing side on, stock in the shoulder, right eye blazing pink behind the scope, recoil pushing her back, a thin straight pink beam and a ring of light leaving the muzzle. 2: CHARGED SHOT: kneeling on her LEFT knee, elbow resting on the raised mechanical right knee, rail blazing white-pink, rings of light gathering at the muzzle, dust and all three tails lifted by the charge. 3: DROP LINE: thrown backward and upward through the air by her own shot, body curled round the rifle, firing down and forward, a pink pin of light striking the ground.',
  'sena-fox-skills-2': 'her power moments. 1: HOLD BREATH: lying flat, propped on her elbows behind the rifle, utterly still and calm, a fine pink ring and small cross marks of light round her, drops of rain hanging motionless in the air. 2: CLEAR THE LINE, her ultimate: standing with her back arched, one arm thrust to the sky with two fingers extended, rifle in the other hand, wide columns of pink light crashing down from orbit behind her, coat and tails blown up. 3: OVERWATCH: perched like a fox on the corner of a ledge, rifle across her knees, one hand beckoning the next fighter in, sly smile, pink eye glowing.',
};
for (const [n, what] of Object.entries(ACTS)) {
  const id = n.startsWith('toma') ? 'toma-wolf' : 'sena-fox';
  MOVES[n] = { refs: [`${id}-turnaround`, `${id}-hero`], prompt: ACT + what + ' ' + (id === 'toma-wolf' ? TW + WOLF + EMBLEM('vivid orange') : SW + (/spear/.test(n) ? SPEAR : '') + FOXG + EMBLEM('vivid pink')) };
}
// Toma's hair changes with the mask.
const GREY = 'While he wears it, ALL his hair is GREY: a pale ash silver-grey from root to tip, the same length, no black left, and it is PULLED BACK off the face: swept straight back from the forehead over the crown in spiky locks, held by the mask strap, no fringe and nothing hanging over the mask. With the mask off his hair is ash-black. ';
// What it can really look like: the second reference is a render of a VRoid model that is in the game, for its style only.
const VRM = 'This must look like a real-time 3D model, NOT a drawing: a VRM avatar made in VRoid Studio with the MToon toon shader, seen in a game engine. Large simple smooth surfaces, flat two-tone shading, a thin even dark outline, about 30,000 triangles, 2048 pixel painted textures. Hair is made of a few dozen broad smooth ribbons. The face is the smooth standard VRoid anime face with '
  + 'large flat eyes. Stitches, patches, belts, straps, panel lines of the mechanical limb and folds are PAINTED ON the surface as flat texture, with almost no relief. Garments are smooth closed tubes of cloth with straight clean hems. Only these are separate solid pieces: ';
const PIECE = { toma: 'the wolf mask at the hip, the two hip belts with their buckles, the shoulder and elbow plates of the mechanical arm. ', sena: 'the two hood ears, the fox mask, the three tails, the waist belt buckles, the knee joint of the mechanical leg. ' };
const VROID = {};
for (const [n, who, base, look] of [['toma-wolf', 'toma', 'base-actor5', WOLF], ['sena-fox', 'sena', 'base-remi', FOXG]]) {
  const him = who === 'toma';
  const four = 'Four renders side by side of ONE 3D character model: front, left side, back, three-quarter front. Arms held down and away from the body, fingers open, legs straight, exactly like the pose, camera and plain light grey background of the second reference picture. '
    + 'The second reference is a real render of a VRoid model by someone else: copy ONLY its rendering, smooth shapes, simple shading and level of detail, NOT its face, hair, clothes or colours. The first reference is the design to be built: same face, hair, clothes and colours, simplified to what such a model can hold. ';
  VROID[`${n}-vroid`] = { plain: true, refs: [`${n}-turnaround`, base], prompt: four + VRM + PIECE[who] + look + 'No weapons. ' + EMBLEM('') + 'No text.' };
  VROID[`${n}-vroid-mask`] = { plain: true, refs: [`${n}-vroid`, `${n}-mask`], prompt: 'The first reference picture is four renders of one 3D character model. Draw the same four renders of the same model, same views, same rendering, with ONE change: the mask is now WORN ON THE FACE in all four views, and its usual place is empty, so there is only one mask per figure. The second reference shows the mask worn. '
    + (him ? GREY + 'His hood stays down. In this picture he wears the mask, so the hair is grey and pulled back in all four views. ' : 'The hood stays up, the ears above the mask, and through the eye holes her right eye glows pink and her left eye is green. All three tails are there. ') + VRM + PIECE[who] + 'No weapons, no text.' };
  VROID[`${n}-vroid-layers`] = { plain: true, refs: [`${n}-vroid`, base], prompt: 'The dressing order of one 3D game character: FOUR full-body front renders of the SAME model side by side, same size, same pose, arms held down and away from the body, plain light grey background, each figure wearing more than the one before. The first reference is the finished model; the second only shows how such a model is rendered. '
    + (him ? '1: the base body with face and black spiky hair, a plain dark close-fitting sleeveless undershirt and dark shorts, bare feet, and the whole LEFT arm painted as a black and gunmetal mechanical arm with orange joints. 2: the same plus the charcoal top with its RIGHT sleeve only, the cargo trousers with the knee patch and the black boots with orange laces. 3: the same plus the long sleeveless black coat with orange lining and stitches, its hood lowered, and the black scarf. 4: the finished model: the same plus the crossed belts, chest strap, arm and thigh straps, the plates on the mechanical arm and the wolf mask on the belt at his RIGHT hip. '
      : '1: the base body with face, black fringe and two long braids with pink ends, one over each shoulder, a plain dark close-fitting high-necked sleeveless top and dark shorts, and the whole RIGHT leg painted as a black and gunmetal mechanical leg with pink seams, left foot bare. 2: the same plus the plum high-necked top, the plaid shorts, and on the LEFT leg only the black legging and tall black boot. 3: the same plus the long black hoodie with wide pink-lined sleeves and its hood UP, still without ears. 4: the finished model: the same plus the two hood ears, belts, strap of rifle rounds, knee ring, the fox mask clipped to the side of the hood and THREE clip-on tails. ')
    + VRM + PIECE[who] + 'Modest and fully covered in every figure. No weapons, no text, no numbers.' };
  VROID[`${n}-parts`] = { plain: true, refs: [`${n}-vroid`, `${n}-vroid-mask`], prompt: 'An exploded parts sheet of one 3D game character model, every part floating separately with clear space round it on a plain light grey background, tidy like a model kit, no text and no numbers. The reference pictures show the finished model without and with the mask on. ' + VRM + PIECE[who] + 'The parts: '
    + (him ? 'the bald base body in a plain dark undersuit, with the whole left arm painted as a mechanical arm; TWO separate hair pieces side by side, like wigs: the medium spiky BLACK hair with a fringe, and the pale GREY hair swept back with no fringe; the charcoal top with its right sleeve only; the long sleeveless coat with its lowered hood; the scarf as a ring; the trousers; the pair of boots; the two hip belts as rings; the fanny pack with its key chains; the chest strap; the plates of the mechanical arm; the white wolf mask. '
      : 'the bald base body in a plain dark undersuit, with the whole right leg painted as a mechanical leg; the hair with its fringe and two long braids as one piece; the long black hoodie with its raised hood and wide sleeves; the two hood ears; the plum top; the plaid shorts; one boot for the left foot; the waist belt as a ring; the fanny pack with its key chains; the strap of rifle rounds; the knee ring; the white fox mask; the three tails. ') + 'No weapons. Colours and design exactly as in the reference pictures. ' };
}
VROID['leads-vroid-game'] = { plain: true, refs: ['toma-wolf-turnaround', 'sena-fox-turnaround', 'base-kuro'], prompt: 'A screenshot from a third-person anime action game. The camera is behind and slightly above HIM (first reference), who stands in the lower middle, seen from behind, sword in hand, about half the height of the picture; SHE (second reference) kneels on a low ledge ahead to the right, aiming. A wide, clean, cel-shaded city street crossing at dusk with blank coloured signs. No interface, no text. '
  + VRM + PIECE.toma + PIECE.sena + 'The third reference shows how simple such a model is. ' + EMBLEM('') };
// The masks, worn and not worn. Each mask exists once: on the face, its usual place is empty.
const MASKS = {};
for (const [id, look, col, mask, home, empty, worn] of [
  ['toma-wolf', WOLF, 'vivid orange', 'white wolf mask with orange markings', 'hanging from the belt at his RIGHT hip', 'the belt at his right hip shows only an empty metal hook', 'It covers his whole face from forehead to chin, held by a black strap round the back of the head, no fringe over it; only his glowing blue eyes show through the eye holes. ' + GREY + 'His hood stays DOWN on his shoulders.'],
  ['sena-fox', FOXG, 'vivid pink', 'white fox mask with pink markings', 'clipped to the side of her hood', 'the side of the hood shows only a small empty metal clip and no second mask', 'It covers her whole face from forehead to chin, set inside the opening of the raised hood, the hood ears above it, fringe and both braids still visible at its edges; through the eye holes her right eye glows pink and her left eye is green.'],
]) {
  const base = 'The first reference picture is the character\'s model sheet: the same person, the same clothes, exactly. Clean hand-drawn anime art, bold outlines, crisp cel shading, plain light grey background, no text, no frames, no weapons. There is only ONE mask per figure. ';
  const off = `MASK OFF: the face is bare and the ${mask} is ${home}. `, on = `MASK ON: the same ${mask} is worn on the face and ${empty}. ${worn} `;
  MASKS[`${id}-mask`] = { refs: [`${id}-turnaround`, `${id}-details`], prompt: base + 'TWO large full-body figures side by side, the same size, from the front, standing in the same relaxed, confident pose so that they can be compared. LEFT figure, ' + off + 'RIGHT figure, ' + on + look + EMBLEM(col) };
  MASKS[`${id}-mask-close`] = { refs: [`${id}-turnaround`, `${id}-details`], prompt: base + 'FOUR large head-and-shoulders portraits in a two by two grid, well apart, no weapons, hips not in view. TOP LEFT: MASK OFF, bare face, three-quarter view, calm. TOP RIGHT: PUTTING IT ON: one hand holds the ' + mask + ' half over the face, one eye and part of the mouth still visible beside it. BOTTOM LEFT: ' + on + 'Exact front view. BOTTOM RIGHT: MASK ON, exact side view, showing how far the muzzle stands out, how the edge meets the cheek and how the strap runs. ' + look + EMBLEM(col) };
}
// POSTERS: film posters of the two leads in places from the game (README.md describes each place).
const POSTER = {};
const SCENES = {
  eden: ['EDEN, a huge ringed mothership in orbit in 2087. A great curved white hall with vaulted ceilings, pools, a waterfall and hanging gardens; an enormous sakura tree in full bloom fills the middle, petals drifting. Behind it a window as tall as the hall shows the blue curve of the Earth and the sunrise breaking over it',
    'They stand back to back on a stone path in shallow water under the tree, he on the left with his sword resting point down, she on the right with her rifle upright, both looking at the viewer, calm before a fight. Soft white and rose light, deep blue space', 'quiet, vast and hopeful'],
  shibuya: ['SHIBUYA, Tokyo, at night in 2087, in the rain. The great scramble crossing seen from low on the wet road, its white stripes running into the distance, towers of blank glowing screens in blue and pink, an elevated railway, umbrellas and blurred silhouettes of a crowd parting far behind',
    'He charges toward the viewer low and fast, sword trailing a cyan arc through the rain, pistol forward; she is above and behind him in mid-leap from a rooftop, rifle aimed past the viewer, sleeves and all three tails streaming', 'loud, fast and electric'],
  singapore: ['SINGAPORE at a burning golden sunset in 2087. The waterfront skyline with gardens growing up the towers and tall steel supertrees; from the sea beyond it a hair-thin SPACE ELEVATOR rises straight up out of the picture, small lit cabins climbing it, and a pale orbital ring arcs across the whole sky',
    'They are seen from BEHIND at a low angle on the edge of a high roof garden, coats and tails blowing, looking up at the elevator: he stands with the sword on his shoulder, she crouches beside him with one hand on the rifle, glancing back over her shoulder. His sling bag on the upper back and her belt bag on the lower back are clearly seen, each with its key chains', 'warm, epic and full of longing'],
};
for (const [n, [place, action, mood]] of Object.entries(SCENES)) {
  POSTER[`poster-${n}`] = { size: '1024x1536', refs: ['toma-wolf-turnaround', 'sena-fox-turnaround', 'toma-wolf-hero', 'sena-fox-hero'], prompt: 'A theatrical FILM POSTER for an anime feature film, tall format, painted like the finest key visuals: one strong composition, dramatic light, great depth from foreground to far background, rich detail in the scenery. '
    + `The first and third reference pictures are him, the second and fourth are her: the same people, faces, hair and clothes. PLACE: ${place}. ACTION: ${action}. The mood is ${mood}. The two are large, equal leads. The lower fifth of the poster is calm and darker, and there stands the film's title in large, clean, wide capital letters: THE OPEN SPACE. That is the only lettering: no other words, names, credits, dates, logos or signs anywhere. `
    + WOLF + FOXG };
}
Object.assign(SHEETS, MOVES, VROID, POSES, MASKS, POSTER);

const file = (n) => path.join(OUT, `${n}.png`);

function key() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY.trim();
  const m = fs.existsSync('.env.local') && fs.readFileSync('.env.local', 'utf8').match(/^OPENAI_API_KEY=(.+)$/m);
  if (!m) { console.error('OPENAI_API_KEY is not set. Add a line OPENAI_API_KEY=... to .env.local (git ignores that file).'); process.exit(1); }
  return m[1].trim().replace(/^(['"])(.*)\1$/, '$2');
}

const text = (n) => (SHEETS[n].plain ? SHEETS[n].prompt : `${STYLE}\n\n${SHEETS[n].prompt}`);

async function draw(name, k) {
  const refs = fix ? [name, ...(like && like !== name ? [like] : [])] : SHEETS[name].refs;
  const o = { model: MODEL, prompt: fix ? `${refs.length > 1 ? 'Edit the first picture. The second picture only shows how the changed part must look. ' : ''}Change only this in the picture, and keep everything else exactly as it is: ${fix}` : text(name), size: SHEETS[name].size || '1536x1024', quality: 'high', n: 1 };
  let init;
  if (refs.length) {
    const f = new FormData();
    for (const [a, v] of Object.entries(o)) f.append(a, String(v));
    for (const r of refs) f.append('image[]', new Blob([fs.readFileSync(file(r))], { type: 'image/png' }), `${r}.png`);
    init = { body: f, headers: { Authorization: `Bearer ${k}` } };
  } else init = { body: JSON.stringify(o), headers: { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' } };
  const r = await fetch(`${API}/images/${refs.length ? 'edits' : 'generations'}`, { method: 'POST', signal: AbortSignal.timeout(600000), ...init });
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 400)}`);
  const png = Buffer.from((await r.json()).data[0].b64_json, 'base64');
  if (fs.existsSync(file(name))) { let i = 1; while (fs.existsSync(file(`${name}.${i}`))) i++; fs.renameSync(file(name), file(`${name}.${i}`)); }
  fs.writeFileSync(file(name), png);
}

const args = process.argv.slice(2), fixAt = args.indexOf('--fix'), fix = fixAt < 0 ? '' : args.splice(fixAt, 2)[1];
const likeAt = args.indexOf('--like'), like = likeAt < 0 ? '' : args.splice(likeAt, 2)[1];
if (likeAt >= 0 && (!fix || !like || !fs.existsSync(file(like)))) { console.error('--like needs --fix, and a sheet that is already drawn'); process.exit(1); }
const flags = args.filter((a) => a.startsWith('--')), picks = args.filter((a) => !a.startsWith('--'));
const ROUNDS = { options: OPTIONS, blends: BLENDS, third: THIRD, fourth: FOURTH, symbols: SYMBOLS, pair: PAIR, moves: MOVES, vroid: VROID, poses: POSES, masks: MASKS, posters: POSTER };
const inRound = (n) => Object.values(ROUNDS).some((r) => r[n]);
const all = Object.keys(SHEETS), dry = flags.includes('--dry'), redo = flags.includes('--redo');
const bad = [...picks.filter((p) => p !== 'all' && p !== 'leads' && !ROUNDS[p] && !SHEETS[p]), ...flags.filter((f) => f !== '--dry' && f !== '--redo')];
if (bad.length) { console.error(`Unknown: ${bad.join(', ')}\nSheets: leads, ${Object.keys(ROUNDS).join(', ')}, all, ${all.join(', ')}`); process.exit(1); }
if (fixAt >= 0 && (!fix || picks.length !== 1 || !fs.existsSync(file(picks[0])))) { console.error('--fix needs one sheet that is already drawn, and what to change'); process.exit(1); }
const want = new Set((picks.length ? picks : LEADS.map((i) => `${i}-hero`))
  .flatMap((p) => (ROUNDS[p] ? Object.keys(ROUNDS[p]) : p === 'all' ? all.filter((n) => !inRound(n)) : p === 'leads' ? all.filter((n) => /^(toma|sena|leads)-/.test(n) && !inRound(n)) : [p])));
const todo = [...want];

if (dry) for (const n of todo) console.log(`== ${n}${SHEETS[n].refs.length ? ` (from ${SHEETS[n].refs.join(', ')})` : ''}\n${text(n)}\n`);
else {
  const k = key();
  fs.mkdirSync(OUT, { recursive: true });
  let stop = false;
  const one = async (n) => {
    if (stop) return;
    if (fs.existsSync(file(n)) && !redo && !fix) { console.log(`${n}: already drawn`); return; }
    const miss = SHEETS[n].refs.filter((r) => !fs.existsSync(file(r)));
    if (miss.length) { console.error(`${n}: skipped, draw ${miss.join(', ')} first`); process.exitCode = 1; return; }
    try { await draw(n, k); console.log(`${n}: ${file(n)}`); } catch (e) { console.error(`${n}: ${e.message}`); process.exitCode = 1; if (/ 40[13]:/.test(e.message)) stop = true; }
  };
  // four at a time; heroes, then turnarounds, then what is drawn from those
  for (const group of [todo.filter((n) => /-hero$/.test(n) || OPTIONS[n]), todo.filter((n) => /-turnaround$/.test(n)), todo.filter((n) => !/-(hero|turnaround|vroid-mask|vroid-layers|parts)$/.test(n) && !OPTIONS[n]),
    todo.filter((n) => /-vroid-(mask|layers)$/.test(n)), todo.filter((n) => /-parts$/.test(n))]) {
    const q = [...group];
    await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await one(q.shift()); }));
  }
}
