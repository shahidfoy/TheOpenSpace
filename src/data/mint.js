import { CARDS, HOLO, RARITY, SCHOOLS, STATS, cardText } from './vending.js';

// THE MYTHICS CARDS AS NFTS. One NFT is one copy of a card, so one star: plain or holographic, twenty-four kinds in all, each an
// item of the game's on Tamamo under the name (sku) it has here. A copy is either in your save or in your wallet, never in both.
// scripts/card-nfts.mjs sets the items up from this file; how they look is in nft/mythics (scripts/card-lab/nft.mjs)
export const sku = (id, holo) => `mythic_${id}${holo ? '_holo' : ''}`;
const KNOWN = Object.fromEntries(CARDS.flatMap((c) => [false, true].map((holo) => [sku(c.id, holo), { id: c.id, holo }])));
export const ofSku = (k) => (Object.hasOwn(KNOWN, k) ? KNOWN[k] : null); // → { id, holo }, or null
export const SKUS = Object.keys(KNOWN);
// What minting costs at first, in GRAM, by rarity; a holographic one twice that. (What it costs NOW is set in Tamamo's dashboard,
// and the game asks it.) It is low enough for a common card to be worth keeping, and high enough at the top that a mythic one is not
// minted without a thought: the price is also what makes the NFTs scarce, for a save is the player's own and can be edited
export const PRICES = [1, 2, 5, 12], SHINY = 2, ROYALTY = 5;
// one of them, as Tamamo is told of it
export function nft(k) {
  const { id, holo } = ofSku(k), i = CARDS.findIndex((c) => c.id === id), c = CARDS[i], rare = RARITY[c.tier].name, school = SCHOOLS[STATS.find((q) => c[q])][0];
  return { externalProductId: k, name: `${holo ? 'Holo ' : ''}${c.name.replace(holo ? /^The / : /^$/, '')}`, priceGram: String(PRICES[c.tier] * (holo ? SHINY : 1)),
    description: `${c.say} ${c.name}, ${c.who}: a Mythics card of ${rare} rarity from The Open Space${holo ? `, holographic and ${HOLO * 100}% stronger` : ''}. Connect the wallet that holds it in the game, and it is in your deck: ${cardText(c, 1, holo)}.`,
    metadata: { nftAttributes: { Rarity: rare, Card: c.name, School: school, Finish: holo ? 'Holographic' : 'First edition', Number: `${i + 1} / ${CARDS.length}` } },
    files: { image: `nft/mythics/${id}${holo ? '_holo' : ''}.jpg`, animation: `nft/mythics/${id}${holo ? '_holo' : ''}.mp4` } };
}
