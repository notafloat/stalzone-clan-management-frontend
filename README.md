This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Clan history tracker

The Stalzone API only reports the clan's current state, so a scheduled job records changes in Postgres: joins, departures, rank changes, renames and days with a login. The site works without it, but records no history.

1. Create a database: `createdb -U postgres stalzone_clan`
2. Generate a secret: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
3. Add both to `.env.local`:
   ```
   DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/stalzone_clan
   CRON_SECRET=the-generated-secret
   ```
4. Create the tables: `npm run db:migrate`
5. With the app running, start the job in a second terminal: `npm run tracker`
6. Open any page while signed in. Loading the roster needs a member's token, so pages read it in the background at most every 5 minutes, and this is how new members get added.

Pages read members from this database, so they load quickly but can be up to one run behind. If the data is more than an hour old, pages go back to the much slower live API, and saving anything always checks the player's rank live.

Locally, nothing is recorded while the app or `npm run tracker` is stopped. To host everything on one free server, see [DEPLOY.md](DEPLOY.md). On other hosting, replace `npm run tracker` with a scheduler that sends `POST /api/cron/track` with the header `Authorization: Bearer <CRON_SECRET>` every 5 minutes.

After changing `src/lib/db/schema.ts`, run `npm run db:generate` and then `npm run db:migrate`.

## Gear

Members' armour, weapons, melee weapons, containers and artefacts are on `/members?view=gear` and in their profiles. They come from three places:

- **Operations.** The tracker asks for each member's operations once a day and adds the armour and weapons they took. The API shows no other equipment, melee weapons included. Such items stay "не подтверждено" until a person confirms them, because they may have been sold or rebuilt since. Later operations don't undo that.
- **Screenshots.** The browser reads item titles, upgrade levels and the owner's nickname, and from a container's card its artefacts and what they add up to («Итоговые характеристики»). It downloads about 20 MB of text recognition data on first use, and the images never leave the computer. A screenshot confirms and adds items and raises levels, but never removes or lowers any. Several screenshots of one container add up, unless they contradict what is known: then the newest one counts.
- **By hand.** Members can change their own gear, and those with access to gear anyone's.

Those who form the squads also see it on `/squads`.

Item names, icons and characteristics come from [EXBO's item database](https://github.com/EXBO-Studio/stalzone-database) (Apache 2.0). The tracker reads the list once a day, and the site fetches an item's characteristics at its upgrade level when somebody opens it, so the server needs access to `raw.githubusercontent.com`. What a container's artefacts add up to isn't there: artefacts have random properties that only the game knows.

## Auction

`/auction` finds any item of the game and shows, by day in Moscow time, the median and lowest price for one, the number of sales, the lots on sale now, and the item's characteristics from EXBO's item database, at any upgrade level for armour, weapons and artefacts (an artefact's are ranges: each one's are random). Artefacts can be filtered by grade; their lots have a filter of their own, by grade and upgrade level. The whole clan sees it. Each member has their own favourites (the star on an item's page) and sees the items they opened last. Below them is every item, filtered by class, rank, sales a day and price for one, and sorted by turnover, sales, price, rank or name.

The API answers auction requests in several seconds and gives at most 200 sales at a time, so the site stores sales:

- When a member opens an item, the page shows what is stored at once, then asks for the newest sales (up to 600) and the lots (the 200 cheapest, or 1,000 for artefacts, whose upgraded ones are the dearest), and redraws.
- Every member's favourites, and the 40 items with the most money changing hands, are tracked whether anyone opens them or not. Once a week the site measures every item from one page of its newest sales: sales a day, the median price for one, and turnover as sales by their median price, so that one absurd price doesn't count. Items with fewer than one sale a day are left out. Measuring all of them takes about a day after the first start.
- After each tracker run, for up to four minutes and four requests at a time, the site keeps the newest sales of those items and of items opened in the last 7 days current, and fills in their older sales until 90 days are covered. Every item gets its newest sales first, then they take turns, so one long history doesn't hold up the rest. Other items are never asked for.
- Sales older than a year are deleted.

The API's `/auction/{item}/history` and `/lots` are cached by Cloudflare for hours whatever the query, so the site asks for them with a trailing slash, which isn't cached.

## Item directory

`/items` lists every item of the game by class, filtered by rank and sorted by rank, class or name, with its characteristics and description from EXBO's item database. Looking at items there asks the game's API for nothing, unlike opening them in the auction.

`/items/compare?ids=…` puts up to four items of a kind side by side, each at its own upgrade level and grade, and paints the best value in each row green, the worst red and those between yellow. Which side is better comes from the game's own colours (a green plus: the more the better), and for characteristics without a colour from the lists in `src/lib/gear/compare.ts`; those in neither aren't painted.

Firearms also have a chart of damage by distance, on their own page and in the comparison. The database gives the damage near and far, where it starts and stops falling and the maximum distance; that it falls evenly in between is an assumption. The effective distance is the one with full damage.

An item's auction page shows similar items with their prices and gathers a comparison: the list is kept in the browser, holds up to four items of one kind, and adding one of another kind starts it again.

`/items/combat` calculates a fight between one weapon and one target: damage, DPS and time to kill by body zone, effective health, and healing in and out of a fight. The target has armour, a plate, a container (put together from artefacts with their quality, level and additional properties, by hand or from the member's own gear) and consumables, of which one for each purpose works. Containers and sets of consumables can be saved, up to eight of each, and the saved containers are compared on the same target; like the list of compared items, they stay in the browser. The formulas are in `src/lib/gear/combat.ts`. Regeneration, periodic healing and the rule for consumables come from [EXBO's article](https://vk.ru/@stalcraft_official-harakteristiki-personazha-i-chto-na-nih-vliyaet-aksl-8482720); damage, penetration and plates are [the players' formulas](https://stalcraftmeta.com/guides/ttk-calculator-guide); the page lists the assumptions and what is left out, such as attachments and bleeding. Besides fights with every shot in one zone, 2,000 fights are simulated with shots landing at random by the given shares of head, body, limbs and misses; the random numbers are the same every time. Stopping power follows [another article of EXBO's](https://vk.ru/@stalzone-ostanavlivauschee-deistvie), and its examples come out the same.

The database only has artefacts of the white grade, 85–100% of a property's nominal value. The other grades are calculated in `src/lib/gear/artefact-quality.ts` by the rules [players worked out](https://stalcraftmeta.com/guides/artifact-optimizer-guide): good properties grow by 15% of the nominal value with each grade, up to 175%, and harmful ones keep the white grade's range. For an exact percentage a good property is that share of the nominal value; a harmful one is assumed to rise evenly from 85% to 100% within each grade, and is marked with ≈.

An artefact gets one additional property at +5, +10 and +15. Each has its own set of three, and only their order is up to chance; the Rubik picks from 24. The database doesn't have them, so their nominal values in `src/lib/gear/artefact-bonuses.ts` were copied in December 2026 from [the players' wiki](https://stalcraftmeta.com/wiki/artefact), and artefacts added to the game later have to be added there.

## 3D map

`/maps/3d` shows a map of the game in 3D: from above, in free flight, and on foot (keys 1, 2 and 3). It is an alpha. The map has 7,681 of the game's objects (cars, sandbags, doors, trees, furniture) where the game has them. About 2,000 more, mostly small ones, could not be identified and are missing, and so may be some trees along the streets. The page says so.

The map isn't in git, because it belongs to the game and this repository is public. To make its files from a `.glb` exported from the game (about 3 minutes, and 3 GB of memory):

```bash
npm run map3d -- path/to/map.glb
```

The structures that players put up are models of the game too. Their `.glb` has a node for each, named as in `scripts/build-map3d-structures.mjs`. Without it the map shows plain boxes:

```bash
npm run map3d:structures -- path/to/structures.glb
```

Both go to `map3d/`, or wherever `MAP3D_DIR` says, and only members of the clan and guests who were let in can load them. On a server they are uploaded separately, see [DEPLOY.md](DEPLOY.md). The script joins the thousands of parts of the export into about 120 tiles with one array of textures, each in a full and a light version. The objects are a few hundred models put up thousands of times: they are simplified by about two centimetres and go into tiles of their own. The browser loads the light one of the whole map first (about 15 MB) and then the full ones near the player, and keeps them for good, as their names come from their content.

- **Movement** follows the game's own settings file, `moving.txt`: 0.95 of a walking speed of 4.317 m/s, 1.95 times that at a run, 0.4 crouching and 0.2 lying down. That 4.317 is Minecraft's, which the game grew out of, and is an assumption. Everyone can add the bonuses of their build, in percent and with the names from the game. The bonus to running adds to the one to moving, which is an assumption too.
- **Parkour** (`parkour.ts`) follows [the game's article about movement](https://vk.ru/@stalcraft_official-sistema-peredvizheniya): Space takes hold of an edge, climbs it, or lets go of it by a jump back, and holds on to the seven ladders in `src/lib/map3d/ladders.ts`. Lying down while going back, or looking up and round, puts the player on their back. The times and distances were measured on its clips, except for how fast one goes along an edge. `soldier.ts` moves the figures of the players, and H shows one's own from outside.
- **View distance** has the game's four steps by name. The game doesn't say how many metres they are, so `src/lib/map3d/settings.ts` has a guess that everyone can correct for themselves.
- **Structures and grenades** are in `src/lib/map3d/field.ts`. The radius and time of grenades are from EXBO's item database, and the limits of gabions and barricades from [a patch note](https://vk.ru/@stalcraft_official-patchnout-01102025-hah245561) and [a players' guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3463310394). The sizes of structures are those of the models. The ropes and pegs of the tent stop nobody. From how far one can build on foot (4 m) is a guess. The limits only give a warning: up to 1,000 things can stand at once.
- **Throws and effects:** the numbers in `src/components/map3d/grenades.ts` were measured frame by frame on the clips of [the game's guide to grenades](https://vk.ru/@stalcraft_official-rukovodstvo-po-granatam-fgfk39): 25 m/s ahead and 6 m/s up, 20 m/s² down, from the right hand. All six kinds go off at the first touch, as the item database says, so none of them bounces. The effects look as they have since [the patch of 3 June 2026](https://store.steampowered.com/news/app/1818450/view/708899744197378148), with other pictures for allies than for enemies. Smoke and the light at an edge need to know how far away things are, so while there is any, `effect-pass.ts` draws the scene into a picture that keeps its depth. No clip shows «Гром» from the outside, so its look is a guess.
- **Hands:** on foot a grenade is taken out (4), its pin pulled, and it flies when the button is let go, with the times of the same clips (`hands.ts`). G pressed for a moment throws the last one at once. There is no stamina. The rifle (5) and the sights (T) in `src/lib/map3d/weapons.ts` have the numbers of [the item database](https://github.com/EXBO-Studio/stalzone-database). The launcher (6) takes the same rounds as in the game: radius, fuse and arming time are from there, but the speed of a round and the time to load it aren't, nor anything about the special rounds. These are guesses, and the speed can be corrected in the settings. Hits only show a marker: nobody dies.
- **Enemies** (B) are dummies to practise against, not something of the game. For the rest of the code they are structures, so rooms, plans and recordings have them too: up to 20, standing, crouched or prone. `enemies.ts` makes them shoot at whoever they see from their head, up to the view distance and within their angle: 110° at most, like the camera of the players. `enemy-views.ts` draws the map from the head of each of them as distances, and the shader of the map then paints all that they see: red where it is in direct sight, yellow where only the head of someone standing there would be. The button «Обзор врагов» or I hides that. The sight (O) on an enemy shows the same in more detail. Walls, barricades and «Завеса» hide a player, and «Искра» blinds them. How fast and how well they shoot is made up. Nobody dies, the screen only turns red. Every browser works the shots out for itself, so in a room everyone sees others.
- **Ropes** are in `src/lib/map3d/ropes.ts`: five between buildings and five upright ones. On foot, F takes hold of the one in reach. It goes to the other end by itself, or, from the middle, the way the player looks. F or Space lets go. The game doesn't say how fast that is, so the speed is a guess that everyone can correct in the settings.
- **Together:** those who join the clan's room or a squad's see each other, and what anyone puts up, throws or points at. A small service keeps the rooms in memory: `npm run live` in another terminal (Node.js 22.18 or newer). The site gives each browser a pass for it, signed with `SESSION_SECRET`. A room is cleared 12 hours after the last player leaves, and when the service restarts. Alone, what a player puts up stays in their browser.
- **Actions:** the right button held on a structure, an enemy or a grenade opens a wheel with what can be done with it: put it elsewhere, turn it, change its stance, throw it again, take it away. In a room only the one who put it there may, and those with access to maps.
- **Lobbies** let people without an account onto the map. Any member makes up to five with the button «Лобби» on the map, sends the link and decides who comes in. The leader and colonels see and manage all of them, also on `/admin?tab=guests`. Whoever opens `/guest/…` gives a name and waits. They are let in for some time or for good, or refused, and the map can be closed to them later. Closing a lobby stops everyone who came by its link, and deleting it forgets them. The lobbies of a member who leaves the clan close by themselves. Guests get the map's files and one room, that of the lobby, where members can join them: no plans, squads or clan room. Their browser keeps a key in a cookie, and the tables `map3d_links` and `map3d_guests` have its hash. A guest's connection to the room ends after ten minutes at most, and the site is asked again. What their browser has loaded of the map can't be taken back.
- **Leading:** one player in a room can lead, and the others see through their camera, with their ruler and sight, until they take their own camera back. In the clan's room that needs access to maps, in a squad's anyone can.
- **Ruler and sight** ask the map's own geometry. The ruler checks each pair of stances (standing, crouching, lying) with several rays to the body. The sight paints what can be seen from a place: green where the ground is visible, yellow where only the head of someone standing there would be. Glass, grates, leaves and whatever is missing on the map don't block either of them. A closed door does, though players walk through it, as the map can't open it.
- **Plans and recordings** are in the table `map3d_saves`, up to 200 of them. The whole clan can open them, and those with access to maps save and delete them. A plan is the structures. A recording is where everyone in the room went, four times a second for up to 15 minutes, with what they put up and threw. Only the one who opened a recording sees it play.

## Access

Everyone in the clan can look at the site, notes about players excepted. The leader and colonels can also change everything, and only they decide what the others may change: on `/admin?tab=access` they open functions to a player one by one (squads, clan wars, maps, tags, notes, other players' gear, settings). The list of functions is in `src/lib/members/access.ts`. A player who leaves the clan loses what was opened to them, also if they join again.

## Tags

Those with access to tags can put up to three short tags next to a member's nickname: a preset («Бой», «Ралик», «Био», in `src/lib/members/tags.ts`) or their own text. The whole clan sees them, unlike notes.

## Design

The site follows Material Design 3, dark first. The colour roles, type and shape scales are tokens in `src/app/globals.css`, and the shared controls are in `src/components/ui/`.

- **Colour:** name the role and not the colour (`bg-surface-container-low`, `text-on-surface-variant`). Panels are told apart by their surface and not by shadows, and text on a `*-container` is the matching `on-*-container`. What is selected has `secondary-container`.
- **Colour scheme:** each member can choose another source colour («Цвета сайта» in the account menu), and `src/lib/color-scheme.ts` makes the roles from it with Google's Material Color Utilities. It is kept in the browser together with the theme. Colours with a meaning (ranks, statuses, charts) stay the same, so a new role that should follow the source colour has to be added there as well.
- **Type:** the M3 names (`text-title-medium`, `text-body-small`). Numbers, dates and counts are in `font-mono`.
- **Windows:** `medium:` from 600 px, `expanded:` from 840 px and `large:` from 1200 px. Navigation is a bar at the bottom below 600 px, with a section's pages as tabs under the top app bar, and a rail above it, with every page in it and lines between the sections. Both are in `src/components/layout/destinations.ts`.
- **Interaction:** `state-layer` gives hover, focus and pressed states, so no `hover:bg-*`.
- **Icons:** Material Symbols, as paths in `ui/icons.ts`.

The columns of the roster show by the width of the table, as a player's sheet takes a part of a large window. In a smaller one the sheet is modal: at the side, or from the bottom of a phone. The open player is in the address (`?player=`), and so are the filters and the sorting, so the way back from a profile finds the roster as it was.

## Deploying

1. Set the variables from `.env.example` on the server, with new secrets and a real database password. The server won't start if a required one is missing.
2. Set `APP_URL` to the `https://` address, and register `APP_URL/api/auth/callback` in `@stalzone_api_bot` (/myapps).
3. Run `npm run db:migrate` against the production database, on every deploy that adds a migration.
4. Run `npm run build` and `npm start`.
5. Schedule the tracker (see above). On a server of your own, `node scripts/tracker.mjs` works too, with `APP_URL` and `CRON_SECRET` in its environment.
6. Back up the database regularly: the recorded history can't be rebuilt from the API.

Behind a reverse proxy, forward the original `Host` and `X-Forwarded-*` headers, or saving notes and lineups will be rejected. On serverless hosting, use the database's connection pooler address and set `DATABASE_POOL_SIZE=1`.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
