# Mythics cards as NFTs

A player can turn a copy of a Mythics card into an NFT in their own TON wallet, have it in their deck on any computer by
connecting that wallet, and sell it on [Tamamogram](https://tamamogram.com/nfts). Payments, minting and the market are
Tamamo's; the game says which card, and counts what the wallet holds.

## How it works

- **One NFT is one copy of a card, so one star.** There are 24 kinds: 12 cards, each plain and holographic
  (`src/data/mint.js`). Each has its rarity, school and finish as traits, and its own video (`nft/mythics`).
- **A copy is in the save or in the wallet, never in both.** Minting takes it out of the save once the payment is
  confirmed (`src/data/vault.js`). If the local card is holographic, that copy is minted first.
- **The stars of a card are both together**, three at most. Sell the NFT, or put it up for sale, and its star goes.
- **The server makes the payment** (`functions/packages/cards/mint`), with the secret key. The items are marked "Only my
  game's server can sell it", so nobody can buy a card on Tamamogram without going through the game. Reselling is free of that.
- **Off by default.** Without the two keys nothing about NFTs is shown in the game.

## Prices

| Rarity | Plain | Holographic |
| --- | --- | --- |
| Common | 1 GRAM | 2 GRAM |
| Rare | 2 GRAM | 4 GRAM |
| Epic | 5 GRAM | 10 GRAM |
| Mythic | 12 GRAM | 24 GRAM |

These are where to start. Change them on the items in Tamamo's dashboard, and the game shows the new price within minutes.

## Setting it up

1. Deploy Tamamo 4.41.0 or later: it brings video NFTs, traits and server-only items.
2. In Tamamo's dashboard for The Open Space, set the receiving wallet, then create and deploy the **NFT collection** with a
   royalty of 5%. The royalty is fixed once it is deployed.
3. Set the items up. In the browser where you are signed in to Tamamogram, open the developer tools, Application, Local storage,
   and copy the `token` in `tamamo.telegram.session.v1` into `.env.local` as `TAMAMO_SESSION`. Then:

   ```bash
   node scripts/card-nfts.mjs        # says what it would do
   node scripts/card-nfts.mjs --go   # does it
   ```

   Take the line out of `.env.local` afterwards: whoever has that token is signed in as you.
4. Create a secret key and a publishable key, and set them on the `api` component of the App Platform app, encrypted, as
   `TAMAMO_SECRET_KEY` and `TAMAMO_PUBLISHABLE_KEY`, for run and build time.
5. Only then add them to the `cards` package in `functions/project.yml`, as `CLOUDFLARE_RADAR_TOKEN` is for `threats`, and
   deploy. In the other order the build fails.

Try it with test keys and a testnet wallet first, in `.env.local` with `npm run dev`. It needs a test collection too. The
public market lists one network only, so a test NFT may not be found there, and its star then goes out after an hour.

## What it cannot do

- **It cannot prove that a card was found.** Saves live in the player's browser and can be edited. Somebody who does that
  can mint a card they never drew, at its full price. The price is what makes the NFTs scarce.
- **No minting inside Telegram**, where digital goods must be paid in Stars. A wallet can be connected there.
- **A card sold somewhere else** than Tamamogram can stay in the seller's deck for about ten minutes.
- Tamamo's NFT contracts have not been audited by a third party.

## The pictures

`node scripts/card-lab/nft.mjs`, with the dev server up, draws all 24 again from the cards as the game shows them. Then
`node scripts/card-nfts.mjs --art --go` sends them. They are not part of the site's build.
