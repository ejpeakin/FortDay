# FortDay

An original 3D battle royale that runs in the browser (Three.js r128, no framework, no bundler).

**Two people build this game, each with their own Claude sessions, and both push to `main`.**
GitHub Pages serves `index.html` from `main`, so whatever lands on `main` is live for players within about a minute.
Your session may be out of date: the other person can push while you work.

## Working alongside the other person

1. **Start from the latest `main`.** Before changing anything, run `git fetch origin main` and merge it into your branch (`git merge origin/main`). Don't assume the checkout you started with is current.
2. **Never hand-merge `index.html`.** It is generated from `src/` and conflicts on almost every merge. Resolve any conflicts in `src/` first, then run `bash build.sh` and `git add index.html`.
3. **Before pushing to `main`:** fetch and merge `origin/main` again, rebuild with `bash build.sh`, check the game still runs (see below), then push.
4. **Never force-push `main`.** If a push is rejected, the other person pushed first: fetch, merge, rebuild, check, push again.
5. **Keep changes focused** on what you were asked to do, and tell the user which files you changed so they can tell the other person. Two sessions rewriting the same feature at the same time is the main source of real conflicts.
6. **Commit messages** describe the change for players in plain words, with a short title line and a few lines of detail. Match the existing history.

## How the code is put together

- `src/` is the source. `build.sh` joins it into the single page `index.html`: `src/00_head.html` (title, fonts, all CSS), then `src/01_body.html` (all markup), then every `src/*.js` in filename order inside one `<script>`.
- Every JS file shares **one global scope**. A top-level `const` or `function` in one file is visible in all the others, and a duplicate name breaks the whole game. Pick unique names.
- Never edit `index.html` directly. Edit `src/`, then run `bash build.sh`.
- `src/76_carmodel.js`, `src/77_creatures_data.js` and `src/77b_character_data.js` are large embedded 3D models made by the scripts in `tools/`. Search them with grep; don't read them whole.
- `server.js` serves the page locally and relays multiplayer over a WebSocket at `/ws`: `npm install`, `npm start`, then open http://localhost:3000. On GitHub Pages, multiplayer uses PeerJS (WebRTC) instead (`src/87_net.js`).

### Where things live

| What | Files |
|---|---|
| Lobby (Play tab: Friends and Party panel on the right, mode picker + Unranked/Ranked + PLAY under it, party spots by your character; Locker, Shop, Pass) | `src/97_lobby.js`, `src/01_body.html`, `src/00_head.html` |
| Updates tab (the list of every update, by kind) | `src/97c_updates.js` |
| Vaerius (boss of Vaerius's Sanctum: hood, cloak, look) and his Mythic Gauntlets of the Void Whisperer (Death Skulls, Death Ray, Shadow Shroud, their cooldown HUD) and his black-clad henchmen's look; during the Christmas Takeover (to January 6) he, his henchmen, his magic and his castle turn white, silver and icy cyan (`vIce`, `CASTLE_ICE`) and two Exotic Crates stand in his throne room (`castleXmasLoot`) | `src/86c_voidgauntlets.js`, `src/31_castle.js` |
| Vaerius's Sanctum, his castle in the south (where it goes, walls, towers, keep, where he and his henchmen stand) | `src/31_castle.js` |
| Bosses are switched off: no Maria, Warden, Vaerius, guards or henchmen spawn. `spawnVault` in `src/85_match.js` instead leaves each boss's Mythic weapon on the floor of their vault (Vaerius's Gauntlets of the Void Whisperer are out of Battle Royale; only Playground has them) | `src/85_match.js` |
| Cel-shaded characters: three flat bands of light on every character material and a dark outline around big body pieces, also in Performance Mode. Only characters, not the world or held guns; Redline has a finer version of his own (`src/79k_redlinelook.js`) | `src/79z_toon.js`, called from `CharModel.animate` |
| The Warden's armoured body (black, white plates, neon yellow trim; made by `tools/warden_model.py` into `assets/warden.glb`) | `src/79e_wardenmodel.js` |
| Vaerius's Shadow Step (every 35 s he vanishes in purple smoke and steps out behind the closest player, 25 damage in a circle) | `src/86e_vaeriusstep.js` |
| The Warden's Lightning Strike (yellow circles under the 3 closest players, then lightning) | `src/86d_wardenstrike.js` |
| Juice Earth's detailed body and the skins that wear it with other colours (Holiday Edition: `holiday`); The Moonwalker, a character of his own on that body (own colours in `moonwalker`, glossy black curls from `curls` instead of the dreads) | `src/79c_juicemodel.js`; the skins in `COS.outfit` in `src/10_core.js` |
| Redline, the dev skin (only the owner's and admin accounts get it: unlock `'dev'`, `DevSkins.grant`): his own look (the uploaded CC BY model by kylenlanghamrap: brown skin, black dreads with golden orange tips, dark glasses, a gold chain, a purple tee and black pants, coloured corner by corner, white sneakers remade by the tool from the uploaded CC BY sneaker by SimplHD as one plain shape without its textures or logos (`--sneakers`), his pant hems cut cleanly on a plane along each sneaker's top (`HEM_TUCK`), and a black puffer jacket with a black 999 in a white circle on the back as an extra mesh with its own texture, `wear`; its bones matched onto the survivor model's skeleton by `tools/redline_model.py <survivor.glb> <out> --model <model.glb> --skin 5a3825 --sneakers <sneaker.glb>` (needs numpy, Pillow, fast_simplification, scikit-image) into `assets/redline.glb`; the tool's older `--body/--pants/--shoe/--shirt` options built his previous look) moving with his own clips from that file, falling back to the normal body's animations for what it has none of; his jacket swings as he moves (a spring in `swing`, a push on the graphics card and on its own outline in `swayCoat`, how much each corner swings in `swayMarks`); his arms hang a little forward of his clips (`armFwd`, `shFwd`) and the backpack rides on his own chest bone while his clips move him (`packFit`, `packRest`); the tool paints his chin's goatee black; while skydiving he keeps the normal skydive pose (the hero's dive in `skyPose`/`RL_SUPER` is switched off: `J.skyK` stays 0) and his arms and legs sway slowly in the air on top (`flutter`, limbs in `RL_FLUTTER`); he sprints three times as fast as anyone (`RL_SPRINT_K`, `rlFast` in `src/50_physics.js`: only the local player wearing him; his sprint-jump launches at 1.2 times his speed instead of `LONG_JUMP_K`, and movement takes up to 12 short steps a frame so he can't pass through walls), his sprint clip's pace allowed up to 3.6 times in `choose` | `src/79h_redline.js`; the outfit in `COS.outfit` in `src/10_core.js` |
| Redline's M4, his own Mythic rifle (`rlm4` in `WEAPONS`, `personal`): only the local player wearing Redline has it; `RedlineM4.update` (every frame in a match, not the tutorial) puts it in his bag (it never uses ammo or reloads: `inf`, handled in `fireWeapon` and the HUD; aiming looks through its scope at a medium zoom: `acog`, scope kind `'acog'` in `Cam` in `src/90_input.js`) at the start of every match and every life, locked (`it.locked`): `dropItem`, `lootOf`, pickup and Playground swaps (`unlockedSlot`), the Barter Bot (`Trader.can`), `Pickups.spawn` and `Net.okItem` all leave it alone. Its model is the uploaded M4 carbine (with launcher and scope; the rounds in the magazine and the grenade left out, white markings painted over, recoloured black with gold touches, simplified) made by `tools/m4_model.py <parts.json> <out.glb>` (needs numpy, fast_simplification; the parts come from `tools/fbx_parts.html`) into `assets/redline_m4.glb`, in gun space at the rifle's size; `gunModel` uses it once loaded (`gunLook` in the gun caches' keys), the rifle stands in until then | `src/41b_redlinem4.js`; hooks in `src/10_core.js`, `src/41_guns.js`, `src/60_combat.js`, `src/75_items.js`, `src/80b_trader.js`, `src/87_net.js`, `src/88b_playground.js`, `src/90b_inventory.js`, `src/99_main.js` |
| Redline flies: the fly key (`fly`, B) lifts the local player wearing him into the 'sky' state with `a.rlFly` set, so his gold skydive fire shows, while he stays upright and relaxed on his own Idle clip (`fly` in `choose`, no `flutter`, almost no lean from `a.dive`); he flies where the camera looks (`RedlineFly.move`, called from `physicsActor` in `src/50_physics.js`; `RL_FLY_SPEED`, Sprint `RL_FLY_FAST`, Jump/Crouch `RL_FLY_LIFT`), the glider doesn't open by itself and Space rises instead; pressing the key again opens the glider, touching ground or water lands him | `src/79l_redlinefly.js`; hooks in `src/50_physics.js`, `src/90_input.js`, `src/95_hud.js`, `src/10_core.js` (`KEY_ACTIONS`) |
| Redline's sprint aura: while he sprints, gold flame around his body (glowing copies of his pieces on his bones, `auraMat`), a ragged gold comet tail from his chest that fades near the camera (`tail`), sparks, and a shockwave ring when he starts (`ignite`); the tail, sparks and ring hide when he stops being animated (`check`) | `src/79i_redlinesprint.js`, called from `RedlineModel.pose` |
| Redline's skydive fire: gold flame ribbons streaming from his hands and feet along the rushing air, sweeping out to his sides and rippling (`flames`, `RLK_LIMBS`), glowing orbs on his hands and feet (`orbs`), two spinning rings round each wrist and ankle (`rings`), and four-point star sparkles that stay with him (`stars`); grows in when he leaves the coach, fades when the glider opens, then is freed (`off`); hidden when he stops being animated (`check`) | `src/79j_redlinesky.js`, called from `RedlineModel.pose` |
| Redline's finer cel-shaded look (only him; everyone else keeps `Toon`'s plain bands): four smooth-edged bands, warm shadows on skin and cool on clothes, flat sharp highlights per part (glasses, gold chain as metal, dreads, puffer jacket sheen, skin, sneakers, pants; read from his vertex colours and head weights in `marks`, the jacket's fixed in `RedlineModel.attach`), a rim of light on the lit side. Phong materials whose direct light is replaced (`chunk`), added to `Toon.done` so `Toon.mat` leaves them; his outline stays | `src/79k_redlinelook.js`, used by `RedlineModel.attach` |
| Diving through cabin windows: the three windows of the cabin model (`CabinWin.DEF`), their gaps in the cabin's walls, the dive and roll (`tryDive`, `move`, posed in `CharModel.animate`), glass shattering when someone dives or shoots through (`shatter`, one pane per window in `Cabins`) | `src/34k_cabinwindows.js`; hooks in `src/30_world.js` (`buildHouse`), `src/50_physics.js`, `src/79_charmodel.js`, `src/87_net.js` |
| Building (walls, ramps, floors, cones): placing, health, collision | `src/70_build.js` |
| How builds look (cartoony, to match the island): chunky framed shapes, bright wood / brick / metal drawn in code, dark outlines, bold cracks as they lose health | `src/71_buildlook.js` |
| Characters and their size; the Woman and Man body choice (Woman: smaller, fuller hips in `BUILDS.woman`, a rounded chest from `bust` shaped on the shirt, long hair from `womanHair` on the skins in `WOMAN_HAIR`) | `src/40_actors.js`, `src/79_charmodel.js` |
| Weapons and combat; weapons wearing down trees, rocks and house pieces (`wearWorld`, `blastHarv`: no materials from guns, double from the katana) | `src/10_core.js` (weapon stats), `src/41_guns.js`, `src/60_combat.js` |
| Match flow, bus, storm | `src/85_match.js` |
| Big buildings: two- and three-storey brick and concrete blocks you can enter (window gaps, a ramp up each floor stacked at the back, flat roof with a low wall, crates, a chest and floor loot on each floor; bots get a path up), `buildBigBuilding`; `BIG_IN_TOWN` of town plots (`buildPOI`) and `BIG_LONE` on their own (landmark type `block`, `buildBlock`). How many trees and rocks the islands have: `MAP_TREE_K`, `MAP_ROCK_K` in `src/32_nature.js` | `src/32c_bigbuild.js`; hooks in `src/30_world.js`, `src/33_landmarks.js`, `src/32_nature.js` |
| The finishing pass over match frames (Graphics Auto and Pretty; not Fast, Performance Mode or software drawing): the frame is drawn into a picture, then colour graded (contrast, saturation, cool shadows / warm midtones, whites kept white, soft corners); Pretty adds glow from bright, coloured pixels only (so snow doesn't glow), capped; `GFX.watch` drops the glow, then the grading (`noBloom`, `off`) when slow | `src/20b_postfx.js`; called from `step()` in `src/99_main.js` |
| Faraway looks that keep frame rates up: cabins get a detailed, a lighter and a plain-box look by distance and are skipped outside the camera's view, checked every frame (`Cabins.update`, `distLook`; only the near look casts shadows); the forest and rocks are instanced in `NCH`×`NCH` patches, and patches further than `NAT_NEAR` m use lighter shapes made in the browser (`natLodGeo`: a third of the leaf cards, grown; trunks and rocks simplified) that share the patch's instances, so a felled tree vanishes from both | `src/34e_cabins.js`, `src/32_nature.js` (`chunkInst`, `Nature.update`) |
| Loading screen before a match: the picture `assets/loading.webp` covering the screen with the real bar laid over the bar painted in it (`#loading`, `.ld-art`, `.ld-bar` in `src/00_head.html`); it stays up at least `LOAD_MIN_S` (15 s) while `Match.warmUp` compiles the island's materials, finishes loading models and draws a few frames, then `Match.begin` starts the match | `src/85_match.js`, `src/01_body.html`, `src/00_head.html` |
| Inventory panel (left three quarters of the screen: items with stats, ammo, materials) and dropping items | `src/90b_inventory.js`; opened by `Inv` in `src/90_input.js` |
| Controls and camera (crouch, field of view from Settings) | `src/90_input.js`, `src/50_physics.js` |
| HUD | `src/95_hud.js` |
| Multiplayer rooms. On the website, PeerJS links browsers directly; when that's blocked (school Wi-Fi) or fails, a room's messages go through a Supabase Realtime channel `fdroom-<code>` instead (`SBNet`, at most 8 bundles a second per browser to stay inside Supabase's free limits) | `src/87_net.js`, `server.js` |
| Accounts, friends, party invites | `src/89_social.js`, `supabase/` |
| Admin accounts (Darthmayo): the ADMIN tag, the lobby's Admin tab that gifts cosmetics to any player, gifts waiting for players to sign in. Who is an admin is decided by the database (`admins`, `am_admin`, `admin_gift`, `claim_gifts` in `supabase/schema.sql`); `ADMIN_NAMES` only places the tag | `src/89e_admin.js` |

### Things to keep consistent

- Build tiles are 6.14 m wide and 4.61 m tall (`T`, `TH` in `src/70_build.js`, set by `BUILD_SCALE = 1.2`, which the user chose so builds feel bigger). Characters are about 1.9 m tall (`BODY_SCALE = 1.0` in `src/40_actors.js`), so a wall is about 2.4 times a player's height. Change the size with `BUILD_SCALE` only.
- A placed build starts see-through and turns solid over `BUILD_TIME` seconds (`src/70_build.js`).
- FortDay is its own game. Don't copy names, characters, art, music or the look of existing games.
- Every part of the per-frame update in `step()` (`src/99_main.js`) runs inside `Guard`, so an error in one part is reported (once, with its name) and skipped instead of freezing the whole match. Wrap any new per-frame system the same way.
- Running stays on the ground: the walk, jog and sprint clips bound high, so `CharModel.animate` holds the lower foot down by `RUN_HOP_KEEP` of how far it lifts (`src/79_charmodel.js`); Redline's own run does the same with `hopKeep` in `src/79h_redline.js`, and his clips' pace is corrected by `RL_STRIDE` so a planted foot doesn't slide.
- Crouch is held on Alt by default (not Ctrl: Ctrl+W closes the browser tab and a page can't stop it), the right stick click on a controller, and the CROUCH touch button. The pose is bent procedurally in `src/79_charmodel.js` because the character model has no crouch animation.
- The car model's CC BY 4.0 credit must stay visible somewhere; it's at the bottom of Settings.
- The lobby's Updates tab lists every change players can notice. When you push one, add an entry at the top of `UPDATES` in `src/97c_updates.js` (kind `small`, `fix`, `large` or `season`, the time it went live in UTC like `2026-12-04T18:30Z`, a title and a few plain-words notes). Every entry stays in the list for good, under its kind (there is no separate announcements card). Only its announcement (the NEW tag on it and the dot on the tab) goes away on its own: after 1 day for small, large and bug-fix entries, after 3 days for season entries.

## Accounts, friends and party invites (Supabase)

- These stay off until `SOCIAL.url` and `SOCIAL.key` are filled in at the top of `src/89_social.js`. Until then the Friends card is hidden and the account library isn't loaded. Setup steps for the humans: `supabase/SETUP.md`.
- `SOCIAL.key` is the public anon / publishable key. Never put the `service_role` / secret key, the Gmail app password or the database password in this repo: `index.html` is public.
- Editing `supabase/schema.sql` does **not** change the live database. Someone has to run it in Supabase's SQL Editor, so keep it safe to run again (`create … if not exists`, `create or replace`, `drop policy if exists`). Tell the user when it needs re-running.
- Editing `supabase/functions/notify/index.ts` does nothing until it's deployed again in Supabase. Tell the user.
- Emails are switched off for now (`SOCIAL.emails = false`): friend requests and party invites are in-game only, Supabase's "Confirm email" is off, and the Forgot-password link and email checkbox are hidden. Turning emails on is the "Adding emails later" section of `supabase/SETUP.md`.
- Email addresses never reach the page. Only the `notify` function reads them. Players see each other's player names only.
- To test schema changes in a cloud session, start the local Postgres 16 (`pg_ctlcluster 16 main start`) and mimic Supabase: an `auth.users` table, `auth.uid()` reading `current_setting('request.jwt.claim.sub', true)`, the `anon`, `authenticated` and `service_role` roles, and a `supabase_realtime` publication. Then run the schema and call the functions as different players with `set role authenticated` and `set request.jwt.claim.sub`.

## Checking that it runs

Syntax check of the built page:

```bash
python3 -c "import re;h=open('index.html').read();open('/tmp/fd.js','w').write(re.findall(r'<script>(.*?)</script>',h,re.S)[-1])" && node --check /tmp/fd.js
```

A syntax check isn't enough for UI or gameplay changes: load the game in a browser and look at it.
In a cloud session, use the pre-installed Playwright:

- Launch Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist` so WebGL works.
- If the CDNs (cdnjs.cloudflare.com, cdn.jsdelivr.net) are blocked, run `npm install three@0.128.0 peerjs@1.5.4` in a scratch folder. Then serve those files with `page.route` in place of the CDN URLs: `three/build/three.min.js`, `three/examples/js/loaders/GLTFLoader.js`, `three/examples/js/utils/SkeletonUtils.js` and `peerjs/dist/peerjs.min.js`. Don't change the CDN URLs in `build.sh`.
- Game objects such as `Match`, `Lobby`, `Build`, `player`, `Profile` and `Net` can be reached from `page.evaluate`, for example `Match.state === 'play'` once a match has started.
- Check the console for errors before saying it works.
