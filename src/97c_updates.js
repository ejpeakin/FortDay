// =====================================================================
//  Updates tab in the lobby: every change to FortDay, newest first, sorted into four kinds.
//  To add one, put an entry at the TOP of UPDATES:
//    { date: '2026-12-04T18:30Z', kind: 'small' | 'fix' | 'large' | 'season', title: 'Short title', notes: ['What changed, for players', ...] }
//  date is when it went live, in UTC (a date alone counts as noon UTC that day).
//  Every update stays in the list for good, under its own kind, until someone edits or removes it here. Only its
//  announcement (the NEW tag on it and the dot on the tab) goes away on its own: after 1 day for small updates,
//  large updates and bug fixes, after 3 days for a new season (UPDATE_KINDS below).
//  It starts empty on purpose: entries are added from now on.
//  UPDATES_QUIET_UNTIL: every update dated at or before it (except a new season) was announced by hand already and
//  shows no NEW tag; move it forward to quiet the list again.
// =====================================================================
const UPDATES_QUIET_UNTIL = Date.parse('2026-12-06T17:21Z');
const UPDATE_KINDS = [
  // [kind, heading, what it covers, when there are none, how many days it is announced]
  ['large', 'Large update', 'Big new features, modes and places', 'No large updates yet.', 1],
  ['small', 'Small update', 'New items, tweaks and balance changes', 'No small updates yet.', 1],
  ['fix', 'Bug fix', 'Things that were broken and now work', 'No bug fixes yet.', 1],
  ['season', 'New season changes', 'What a new season brings', 'No new season changes yet.', 3],
];
const UPDATES = [
  { date: '2026-12-15T19:10Z', kind: 'small', title: 'Crouch to pick things up', notes: ['Picking up an item with E now crouches you down to grab it off the floor and stand back up (bots do it too).', 'Ammo and materials you run over are still scooped up without stopping.'] },
  { date: '2026-12-15T18:30Z', kind: 'large', title: 'Meet Remy, the new starting skin', notes: ['Remy is the new skin everyone starts in: a detailed body in a grey tank top, khaki shorts and white sneakers. If you were in Rookie Rae, you are in Remy now (Rae is still in your Locker).', 'New animations for everyone: a new idle when standing still, a real jump with your knees tucked up, and a bigger flinch when you get hit.'] },
  { date: '2026-12-15T17:45Z', kind: 'small', title: 'Redline removed', notes: ['The Redline skin is gone from the game, along with his M4, his flying and his fast sprint.', 'If you were wearing him, you are back in the starting skin.'] },
  { date: '2026-12-15T17:10Z', kind: 'large', title: 'New moves: walk, run, landings, sword swings and a dance', notes: ['Characters walk and run with new animations, flinch when they are hit, crawl low when knocked down, and pull a blade out before using it.', 'Katana swings are a big leaping slam now.', 'Dropping from a height plays a falling pose and a crouching landing.', 'You can close your glider at any height with Space. Land with it shut and it is a hard landing: you crumple, lose 20 to 55 health and get up slowly. Big falls land hard too.', 'Emotes are back with one dance: press J (d-pad down on a controller) for Hip Hop.'] },
  { date: '2026-12-15T03:40Z', kind: 'small', title: 'New health and shield bars', notes: ['Health and shield now have slanted bars split into four parts, with icons and big numbers beside them, and a shine running along them.', 'At low health the bar turns red and its icon beats like a heart; a full shield glows.', 'The bars flash when you heal or shield up, and your shield shatters into pieces when it breaks.'] },
  { date: '2026-12-15T15:55Z', kind: 'small', title: 'Head-first skydive and a clearer picture', notes: [
    'Skydiving is now a real dive: you tip head first towards the island with your arms swept back along your sides and your legs straight. Hold forward to dive steeper.',
    'The game looks clearer: edges and fine detail are sharpened, sharp screens get their full detail, the haze starts further away and the screen corners are less dark.',
  ] },
  { date: '2026-12-15T13:46Z', kind: 'small', title: 'Higher skydive and a new Sky Coach bus', notes: [
    'The Sky Coach flies much higher (800 m, up from 450 m), so you drop through the clouds and the skydive lasts longer.',
    'From up high you see the whole island below you: the haze and the view reach further the higher you are, and the sea no longer ends in a hard edge.',
    'The Sky Coach carries a new, detailed coach bus in Sky Coach blue, with windows all round, a white roof, wheels and lights.',
  ] },
  { date: '2026-12-15T03:53Z', kind: 'small', title: 'New camera view', notes: [
    'The camera now sits further behind you and a little higher, so you see your whole character just left of the middle of the screen, with more of the island ahead of you.',
  ] },
  { date: '2026-12-15T03:48Z', kind: 'small', title: 'Closer camera', notes: [
    'The camera sits closer over your shoulder when you walk around, so your character is bigger on screen.',
  ] },
  { date: '2026-12-15T03:34Z', kind: 'small', title: 'Brighter sky and softer light', notes: [
    'A smooth, clear blue sky with a warm glow around the sun and a bright haze along the horizon. The Christmas sky is a crisp winter blue now instead of lavender.',
    'Rounder, softer clouds: bright white on top, a cool blue-grey underneath.',
    'Warmer sunlight, and shade filled with soft blue light from the sky instead of going dark. Faraway hills fade into the sky like haze.',
  ] },
  { date: '2026-12-15T02:25Z', kind: 'small', title: 'New skin: Night Operator', notes: [
    'A masked special-forces soldier in green camouflage, with a helmet, night-vision goggles, gloves, boots and magazine pouches on his vest.',
    'In the Item Shop for 1,500 coins.',
  ] },
  { date: '2026-12-15T02:17Z', kind: 'small', title: 'Green ground again, finer ground', notes: [
    'No more snow on the ground: the island is back to grass, sand, dirt and paths. The roofs keep their snow and snow still falls now and then for Christmas.',
    'The grass ground is a more natural green that matches the new grass clumps, with fine blade and earth detail up close.',
    'Shadows have softer edges (when Shadows are on and Graphics is not Fast).',
  ] },
  { date: '2026-12-15T02:06Z', kind: 'small', title: 'Real grass on the ground', notes: [
    'The ground grass is now made of real-looking grass clumps (green blades with a touch of dry yellow), poking up through the snow and swaying in the wind.',
    'It is drawn as flat cards, so it costs about the same as the old grass.',
  ] },
  { date: '2026-12-15T01:41Z', kind: 'small', title: 'Richer colours and glow', notes: [
    'Graphics on Auto: matches get a colour finish, with a little more colour and contrast, warm light, cool shadows and slightly darker screen corners.',
    'Graphics on Pretty: bright, coloured things like loot, fire, neon, gold and the storm also glow softly.',
    'If a match runs slowly on Auto, the game turns the glow off first, then the colour finish. Fast stays exactly as it was.',
  ] },
  { date: '2026-12-15T01:36Z', kind: 'large', title: 'Big buildings, fewer trees and rocks', notes: [
    'New big buildings: two- and three-storey brick and concrete blocks you can go inside, with window gaps on every floor, a ramp up each floor and a flat roof with a low wall round it.',
    'There is loot on every floor (sometimes on the roof too), and crates inside for cover.',
    'About a third of every town is now big buildings, and six more stand on their own around the island.',
    'Half as many trees and fewer rocks, for more open ground between the towns.',
  ] },
  { date: '2026-12-15T01:31Z', kind: 'small', title: 'Smoother frame rate', notes: [
    'The island now draws far fewer shapes each frame (about a third of before), so matches should run smoother, especially on slower computers.',
    'Faraway cabins are drawn as simple snowy log huts, and cabins behind you are not drawn at all.',
    'Faraway trees and rocks use lighter versions. Up close everything looks the same as before.',
  ] },
  { date: '2026-12-14T20:34Z', kind: 'small', title: 'New loading screen', notes: [
    'Matches now load on a brand new FortDay loading screen.',
    'Loading takes about 15 seconds: the game uses that time to get the island, skins and guns fully ready, so the match runs smoother from the very first second.',
  ] },
  { date: '2026-12-14T05:09Z', kind: 'small', title: 'Redline: relaxed flying, normal skydive', notes: [
    'Redline skydives in the normal pose again (no more head-first hero dive), with his arms and legs swaying in the wind and his gold fire around him.',
    'When he flies, he stays upright and relaxed, like standing idle in the air.',
  ] },
  { date: '2026-12-14T04:19Z', kind: 'small', title: 'Redline can fly', notes: [
    'Press B (change it in Settings) while wearing Redline to take off. He flies head-first in his hero pose, with his gold fire streaming from his hands and feet.',
    'He flies where you look. Hold forward to go, Sprint to go much faster, Jump to rise and Crouch to sink.',
    'Press B again to open your glider and land, or just fly into the ground.',
  ] },
  { date: '2026-12-14T04:06Z', kind: 'small', title: "Redline's M4 has a working scope", notes: [
    "Aiming with Redline's M4 now looks through its scope: a round sight with a medium zoom, closer than an SMG's and wider than a sniper's.",
  ] },
  { date: '2026-12-14T03:52Z', kind: 'small', title: "Redline's M4: faster and never runs out", notes: [
    "Redline's M4 fires faster: 11 shots a second instead of 7.",
    'It never runs out of ammo and never needs reloading. The ammo counter shows ∞.',
  ] },
  { date: '2026-12-14T03:38Z', kind: 'small', title: "Redline's own M4", notes: [
    'Redline has his own gun: an M4 carbine with a grenade launcher slung under the barrel and a scope on top, in black with gold touches.',
    'He starts every match with it, Mythic, with a full magazine and 90 medium ammo. In modes where you come back, he gets it back every time.',
    "It never leaves him: it can't be dropped, swapped for something on the floor, traded to the Barter Bot, or lost when he is eliminated.",
    'Only the player wearing Redline has it.',
  ] },
  { date: '2026-12-14T03:11Z', kind: 'small', title: 'Redline: super speed, a golden skydive and a sharper look', notes: [
    'Redline now sprints three times as fast.',
    'His sprint flame, comet tail, sparks and shockwave are gold instead of green.',
    'He skydives like a hero: arms reaching out ahead of him, legs streaming behind.',
    'Wavy ribbons of gold fire stream from his hands and feet while he falls. Glowing orbs light up his hands and feet, rings spin around his wrists and ankles, and star sparkles twinkle around him. It all fades when his glider opens.',
    'Redline is still cel-shaded, but drawn with more care: softer edges between the bands of light, warm shadows on his skin and cool shadows on his clothes, a glossy sheen on his puffer jacket, glints on his gold chain and glasses, a sheen on his dreads, and a thin rim of light along his edges. Every other skin looks the same as before.',
  ] },
  { date: '2026-12-14T02:28Z', kind: 'small', title: 'Redline blazes when he sprints', notes: ['When Redline breaks into a sprint, a green shockwave bursts out at his feet and he lights up in green flame.', 'While he sprints, flames lick off his whole body, a long ragged green comet tail with a white-hot core streams out behind him, and sparks fly off him. It all dies down when he slows.', 'Your own tail fades out near the camera, so it never blocks your view.'] },
  { date: '2026-12-14T00:33Z', kind: 'fix', title: 'Redline runs smoothly', notes: ['Redline\'s legs were cycling too fast when he sprinted (and a little when he jogged), so his feet slid along the ground like he was running on a treadmill. His steps now match how fast he goes, so each foot stays planted.'] },
  { date: '2026-12-13T22:13Z', kind: 'fix', title: 'Redline: neat pant hems and a calmer skydive', notes: ['Redline\'s pant legs now end in a clean, even hem along the top of his sneakers instead of a ragged edge.', 'While skydiving, his arms and legs now sway slowly in the wind instead of shaking fast.'] },
  { date: '2026-12-13T19:22Z', kind: 'small', title: 'Redline skydives in style', notes: ['While skydiving, Redline\'s arms and legs push back and shake in the rushing air, harder the faster he falls.', 'Glowing white, cyan and purple streaks trail up from his hands, feet and chest as he dives, and fade away when his glider opens.'] },
  { date: '2026-12-13T19:00Z', kind: 'fix', title: 'Running stays on the ground', notes: ['Every skin used to bound high into the air with each stride when running, like a jump on the moon. Now your feet stay near the ground as you walk, jog and sprint, with just a little spring left in the step.', 'Redline runs the same way with his own moves.'] },
  { date: '2026-12-13T17:40Z', kind: 'small', title: 'Redline gets a new fit', notes: [
    'Redline now wears a black puffer jacket (still with the 999 on the back) over a purple tee, with his gold chain and black pants.',
    'He has new white low-top sneakers.',
  ] },
  { date: '2026-12-13T16:44Z', kind: 'small', title: 'Redline: arms, backpack and a black goatee', notes: [
    "Redline's arms hang at his sides instead of behind him, so they no longer swing through his backpack.",
    'His backpack now rides on his own back as he runs, instead of leaning and twisting out of step with him.',
    'The little goatee on his chin is black now.',
  ] },
  { date: '2026-12-13T16:23Z', kind: 'small', title: "Redline's jacket swooshes as he moves", notes: [
    "Redline's red puffer jacket now swings as he moves: the bottom trails out behind him when he runs and the open front flaps out.",
    'It swings out to the side when he strafes or turns, lifts while he falls, and sways back and forth for a moment after he stops.',
  ] },
  { date: '2026-12-12T20:14Z', kind: 'small', title: 'Redline has a whole new look', notes: [
    'Redline, the dev skin, is a new character: black dreads with golden orange tips, dark glasses and a gold chain.',
    'He wears a red puffer jacket with a black 999 in a white circle on the back, over a black tee, with black pants and red sneakers with white soles.',
    'He still moves with all his own animations.',
  ] },
  { date: '2026-12-12T18:47Z', kind: 'small', title: 'Redline fits better', notes: [
    'Redline, the dev skin, is slimmer, and his shirt fits him closer instead of hanging off him.',
    'His dreads are shorter, the bottoms of his shirt and pants are straight and even, and the 999 circle on his back is round.',
    'He wears black socks with his sneakers, and his pants no longer poke out through his shirt.',
  ] },
  { date: '2026-12-12T18:10Z', kind: 'small', title: 'Redline gets dreads and a 999 shirt', notes: [
    'Redline, the dev skin, now has black dreads with golden orange tips and a short fade on the sides.',
    'He wears a white long-sleeve shirt with a black 999 in an orange circle on his back, over his orange cargo pants and black sneakers.',
    'He also has darker, brown skin.',
  ] },
  { date: '2026-12-12T17:47Z', kind: 'small', title: 'Redline has a new look', notes: [
    'Redline, the dev skin, has a new body: no more black suit, just him, shirtless, in his bright orange cargo pants and black sneakers.',
    'He still moves with all his own animations.',
  ] },
  { date: '2026-12-12T16:22Z', kind: 'small', title: 'Redline gets orange cargo pants and sneakers', notes: [
    'Redline, the dev skin, now wears baggy bright orange cargo pants with side pockets over his black suit, and black sneakers with white soles and laces.',
    'Both move with him as he walks, runs, jumps and dives.',
  ] },
  { date: '2026-12-12T01:57Z', kind: 'fix', title: 'Trading with a controller', notes: [
    'With the Barter Bot\'s trades open, the controller\'s stick and D-pad only move the highlight between trades. Your character no longer walks off or turns while you pick one.',
  ] },
  { date: '2026-12-12T01:56Z', kind: 'small', title: 'Dive through cabin windows', notes: [
    'Every cabin\'s windows are open to jump through now: run at one and jump, and you dive through head first with your arms out, then roll back up onto your feet inside. It works the other way too, to get out fast.',
    'The glass shatters as you crash through it, and shooting a window breaks it too. Other players see you dive and the glass break.',
    'Furniture stays clear of the windows, so there is always room to land.',
    'Pulling a gun off your back: your arm now reaches high up over your shoulder, by the back of your head, and lifts the gun up and over.',
  ] },
  { date: '2026-12-12T01:06Z', kind: 'small', title: 'Redline, a new dev skin', notes: [
    'Redline joins the Locker for the people making FortDay: a black skintight suit with red zig-zags, a red lightning bolt, a red visor and red high-tops.',
    'He moves with his own animations: his own stance, walk, jogs in every direction, sprint, jump, landing and fall.',
    'His arms swing with his run while he carries the pickaxe. With a gun or an item in his hands he holds it like everyone else.',
    'It is a dev skin: it is not sold in the Shop and does not come with the ticket or gifts of everything.',
  ] },
  { date: '2026-12-11T23:51Z', kind: 'small', title: 'Snappier jumps, no shooting on the run, yellow PLAY', notes: [
    'Jumps are snappier: same height as before, but less floaty, with a quicker fall. Sprint-jumps go about as far as before, just quicker.',
    'You can no longer shoot while sprinting or swimming. Stop sprinting (or aim) to fire. Melee still swings.',
    'Sprinting with a gun now holds it up in front of your chest instead of beside your shoulder.',
    'The Gauntlets of the Void Whisperer are out of Battle Royale. You can still try them in Playground.',
    'Controllers can buy in the Shop: pick an item with A and the highlight jumps to its Buy button, so A again buys it.',
    'The PLAY button is now yellow.',
  ] },
  { date: '2026-12-11T23:33Z', kind: 'small', title: 'Cleaner reload', notes: [
    'Reloading no longer shows the blue bar under your crosshair: only the white arc beside it fills up. The blue bar still shows for heals and opening chests.',
  ] },
  { date: '2026-12-11T23:28Z', kind: 'small', title: 'Real automatic gunfire', notes: [
    'Fully automatic guns now fire with a recorded rifle shot for every bullet: the Trailblazer AR, Viper Carbine, Ridgeback Heavy Rifle, Warden\'s Stormcaller, every SMG and the Rapidfire Auto Pistol. SMGs sound a little sharper.',
    'Semi-automatic guns, shotguns and snipers keep their sounds.',
  ] },
  { date: '2026-12-11T23:24Z', kind: 'small', title: 'Sprint with your gun up, drop ammo and materials, new gun sounds', notes: [
    'Sprinting with a gun now holds it up in your right hand, muzzle pointing to the sky and elbow bent, while your free arm pumps with the run. Aim, shoot or reload and both hands are back on the gun.',
    'You can now drop ammo and building materials: open the Inventory (Tab or BAG) and press Drop next to them. Each press drops one box of ammo or 30 materials for a teammate to grab.',
    'Controllers can drop what they hold with d-pad down (Y on a keyboard, as before).',
    'The Sidearm now fires with a real revolver crack, and rocket launchers (Thunderclap RPG, Quad Launcher) with a real launch bang and roar. You now hear other players\' rockets launch online too.',
  ] },
  { date: '2026-12-11T23:08Z', kind: 'small', title: 'A smoother gun draw', notes: [
    'Switching to a gun is now a proper draw: the gun hangs slung across your back, your hand reaches up behind your shoulder (elbow high) to grab it, pulls it up and over your shoulder in one smooth swing, and your other hand takes hold as it comes forward.',
    'Your shoulders turn a little into the reach. You can fire as soon as the gun has come off your back.',
  ] },
  { date: '2026-12-11T23:00Z', kind: 'small', title: 'Cars are 10% slower', notes: [
    'Every car and holiday ride is 10% slower: lower top speed (forward, in reverse and in water) and a little less pick-up. Brakes are as strong as before.',
  ] },
  { date: '2026-12-11T22:40Z', kind: 'fix', title: "Santa's waist, El Grinch's frown, and a slower gun draw", notes: [
    'Santa\'s waist no longer bunches up when he runs, crouches or jumps: his belt stays level and his trousers stop ballooning out at the hips.',
    'El Grinch frowns again instead of laughing.',
    'Pulling a gun off your back takes a little longer (half a second), so you can see it come over your shoulder. The gun fires once it is in your hands.',
  ] },
  { date: '2026-12-11T19:59Z', kind: 'small', title: 'Guns come off your back', notes: [
    'Switching to a gun now pulls it off your back: it swings up over your right shoulder and into your hands, and your other hand grabs it at the end.',
    'Pistols come off your back the same way, in one hand. The pickaxe, katana, Gauntlets and heals switch in as before.',
    'A gun can fire as soon as it is in your hands (a split second after switching, about the same as before).',
  ] },
  { date: '2026-12-11T19:54Z', kind: 'small', title: 'El Grinch laughs instead of frowning', notes: [
    'El Grinch\'s frown is now a wide-open evil laugh: a big grin curled up to his cheeks, a row of teeth, a red tongue and laugh lines at the corners.',
  ] },
  { date: '2026-12-11T16:34Z', kind: 'fix', title: 'Online play works on school Wi-Fi', notes: [
    'School networks block the service that links players together, so making a room or joining one failed there. Now, when that happens, the game switches to a backup link by itself and the room works anyway.',
    'Party invites from the Friends list work on school Wi-Fi again too, since they make a room first.',
    'Friends at home and friends at school can play in the same room: each player uses whichever link works for them.',
    'Voice chat still needs a direct link, so it may stay quiet on a school network.',
  ] },
  { date: '2026-12-11T02:29Z', kind: 'small', title: 'Cel-shaded characters in Performance Mode too', notes: [
    'The cel-shaded look (flat bands of light and a dark outline) now stays on when Performance Mode is on, so every player sees characters the same way.',
  ] },
  { date: '2026-12-10T21:54Z', kind: 'large', title: 'Cel-shaded characters, and no more bosses', notes: [
    'Every character now has a cel-shaded look: light falls on them in flat bands, with a dark outline around them, in matches and in the lobby. The island, builds and guns keep their look.',
    'Performance Mode turns the new look off, for slower computers.',
    'The bosses are gone: Maria, The Warden and Vaerius (with their guards and henchmen) no longer appear. Their vaults and Vaerius\'s Sanctum are still there to loot.',
    'Each boss\'s Mythic weapon now lies on the floor where they used to stand: the Stormcaller in The Warden\'s Vault, the Sledge in Maria\'s Forge, and the Gauntlets of the Void Whisperer in Vaerius\'s throne room.',
  ] },
  { date: '2026-12-10T21:28Z', kind: 'small', title: 'Get FortBux in the Shop', notes: [
    'New: a Get FortBux button at the top of the Shop, with four packs: 1,000 FortBux for $0.99, 2,800 for $2.49, 5,000 for $4.99 and 13,500 for $9.99 (best value).',
    'You pay on Stripe\'s secure checkout page while signed in to your FortDay account, and the FortBux land in your account a few seconds later. Ask a parent or guardian before you buy.',
    'Buying is not switched on quite yet: the packs say so until it is.',
  ] },
  { date: '2026-12-10T20:56Z', kind: 'fix', title: "Santa's and Santa's Slave's boots stand flat", notes: [
    "Santa's and Santa's Slave's boots no longer tip up at the toes: they stand flat on the ground, and stay that way while they run.",
  ] },
  { date: '2026-12-10T20:21Z', kind: 'large', title: 'Meet the Barter Bot, a Rookie Boost, and fewer chests', notes: [
    'New: the Barter Bot, a trading robot standing in the exact middle of the island in Battle Royale (Solo, Duos, Trios and Squads). His name floats over his head.',
    'Walk up to him and press E (X on a controller) to trade. Swap ammo for an SMG, a rifle or a pump, heavy ammo and metal for a sniper, rockets and brick for an RPG, wood for Shield Potions or ammo, brick for a Med-Kit, metal to make the weapon you hold one rarity better, or sell him the weapon you hold for ammo and metal.',
    'He never hurts anyone, and the bots leave him alone. But hurt him and his eyes turn red: he has twice a player\'s health and hunts you all over the island with his SMG, which never runs out of ammo, until you are eliminated or he is. Take him down and he drops his stock.',
    'About 20% fewer chests on the island.',
    'New players get a Rookie Boost for their first 20 matches against bots: the other teams\' bots are clumsier and aim worse, hit you 35% softer, and your shots hit them 20% harder. It doesn\'t apply online with other people or in Ranked.',
  ] },
  { date: '2026-12-10T19:17Z', kind: 'small', title: "El Grinch's hair and frown, and a drone that builds your skin", notes: [
    'El Grinch now has his wispy green curl of hair on top of his head. It moves with him.',
    'El Grinch now frowns instead of grinning.',
    "When you pick a skin in the lobby, the drone from eliminations flies over the stage, shines its beam down with three glowing rings, and builds your character up out of little blue blocks from the feet up. Then there's a flash, your new skin stands there, and the drone flies off.",
  ] },
  { date: '2026-12-10T18:57Z', kind: 'small', title: 'No katanas in Battle Royale, a new Gift Bag find, and long jumps online', notes: [
    'The Japanese Katana no longer turns up in chests in Battle Royale (Solo, Duos, Trios and Squads). You can still find it in Storm Rumble and grab it in Playground.',
    "Finding Santa's Gift Bag now plays right over the game, with no background and no pause: a gold flash, a band of light with lightning at the sides, the sack drops in and pops its presents out, and big gold letters say YOU FOUND SANTA'S GIFT BAG. It fades away on its own.",
    'Other players now see your sprinting long jump too, whatever skin you wear (before, they only saw a plain jump).',
  ] },
  { date: '2026-12-10T18:27Z', kind: 'small', title: 'A bigger, brighter Gift Hour, and a new look for the Gift Bag', notes: [
    'Gift Hour coins now stay on the ground for 10 seconds before they disappear (it was 5).',
    'Gift Hour is now only in Battle Royale (Solo, Duos, Trios and Squads).',
    'When Gift Hour starts you get a big Gift Hour splash, a gold glow round the screen and a live bar at the top with the time left and the FortBux you have grabbed. A Santa incoming! alert tells you when the sleigh is about to fly over you.',
    "Santa's Gift Bag is now a red velvet sack with a fluffy white top, presents poking out and a striped cord with pompoms.",
    "Finding one now shows You found Santa's Gift Bag!: the sack drops in, shakes, and the presents pop out with a burst of sparkles.",
  ] },
  { date: '2026-12-10T18:10Z', kind: 'large', title: "Santa's Gift Bag and Santa's Tree Axe", notes: [
    'El Grinch now has an unlock code: type it under Have a code? in the Item Shop.',
    "New: Santa's Gift Bag. 1 in every 1,000 chests you open in Battle Royale (Solo, Duos, Trios or Squads) holds one. Each bag gives you one free skin and one free harvesting tool from the Item Shop: pick them in the Shop with the Take free button.",
    'A big banner tells you about it each time you land in a Battle Royale match, and reminds you if you have a bag waiting.',
    "New in the Item Shop: Santa's Tree Axe, a harvesting tool with a red axe head, a shiny silver blade, a wooden handle, a red-and-white wrapped grip and a gold end. 800 FortBux.",
  ] },
  { date: '2026-12-10T17:39Z', kind: 'small', title: 'New Med-Kit, no more confetti or Music Concert Ticket', notes: [
    'The Med-Kit has a new look: a white hinged case with a red cross on the front and yellow hinges along the top.',
    'Opening a chest no longer sprays confetti. You still hear it pop open.',
    'The Music Concert Ticket no longer turns up in chests. If you already found one this season, you keep it until the season ends.',
  ] },
  { date: '2026-12-10T17:16Z', kind: 'small', title: 'Golden mist around chests', notes: [
    'Chests no longer shine a beam of light up into the sky, and neither does loot lying on the floor.',
    'Instead, unopened chests are wrapped in a soft golden mist that drifts around them, so you can still spot them nearby.',
    'The mist fades away as soon as the chest is opened.',
  ] },
  { date: '2026-12-10T16:39Z', kind: 'small', title: 'New look for the Mini Shield Vial', notes: [
    'The small shield potion is now a little glass jar of light blue shield with a light blue screw lid, in your hand, on the floor and in your inventory.',
    'It is smaller than the big Shield Potion, so the two are easy to tell apart.',
  ] },
  { date: '2026-12-10T16:10Z', kind: 'small', title: 'Snowplow in the Shop, and a new Shield Potion', notes: [
    'The Snowplow Pickup is now a regular car in the Item Shop for 2,000 FortBux, all year round. It no longer comes with El Grinch.',
    'If you already own El Grinch, you keep the Snowplow Pickup for free.',
    'The large Shield Potion has a new look: a glass jar of glowing blue shield with a blue lid, in your hand, on the floor and in your inventory.',
  ] },
  { date: '2026-12-10T15:57Z', kind: 'small', title: 'Fewer chests, and real-looking ammo on the floor', notes: [
    'Every match now has about 15% fewer chests (about 215 instead of 253).',
    'Ammo on the floor is no longer a little box. Light ammo is a few small shiny gold rounds with silver tips, Medium ammo is taller gold rounds with copper tips, Shells are red shotgun shells with gold heads, and Rockets are an RPG rocket. They float standing up and slowly turn. Heavy ammo keeps its box.',
  ] },
  { date: '2026-12-10T15:35Z', kind: 'small', title: 'Emotes taken out of the game', notes: [
    'Emotes are gone: the B key, the controller\'s d-pad down and the Emote tab in the Locker no longer do anything or show up, winners no longer dance, and the tutorial ends without one.',
    'Battle Pass levels 5, 7, 16 and 28 used to give emotes. They still pay their FortBux like every level.',
  ] },
  { date: '2026-12-09T20:59Z', kind: 'small', title: 'Season card taken out of the lobby', notes: [
    'The Season card (season name, days left, your level and XP bar, daily bonus and featured item) is no longer on the Play tab. Your level, XP and daily bonus work as before, and the Pass tab still shows your progress.',
  ] },
  { date: '2026-12-09T20:34Z', kind: 'fix', title: 'Create room and Join room can be clicked again', notes: [
    'Messages in the lobby (the management team\'s note, daily bonuses, friend invites) used to sit on top of the Play With Friends panel, so on many laptops and Chromebooks they covered the Create room button and your name box. They now show at the bottom left, over the stage, and never cover Create room, Join room, the mode or PLAY.',
    'If the online play service doesn\'t answer when you create a room, you now get a message after 15 seconds instead of "Connecting…" forever.',
  ] },
  { date: '2026-12-09T20:34Z', kind: 'small', title: 'No emote when you put on a skin', notes: [
    'Putting on a skin still spins your character with a hop, a ring and a column of light, but no longer plays an emote after.',
  ] },
  { date: '2026-12-09T19:22Z', kind: 'small', title: 'El Grinch, his Snowplow, and the Christmas Sleigh', notes: [
    'New skin: El Grinch, green and furry, with yellow eyes, heavy lids and a wide grin, on his own detailed body. 2,000 FortBux in the Item Shop during the Christmas Takeover.',
    'El Grinch comes with his Snowplow: while you wear him, any car you get into turns into a beat-up red pickup with a snowplow blade and a light bar.',
    'New car: the Christmas Sleigh, with white marble sides, copper runners and red velvet seats. It leaves a glittering trail of magic dust as it goes. 2,500 FortBux in the Item Shop during the Christmas Takeover.',
  ] },
  { date: '2026-12-09T18:50Z', kind: 'small', title: 'Bots hit 10% softer', notes: [
    'Bots now do 10% less damage to players. Bosses are unchanged.',
  ] },
  { date: '2026-12-09T18:25Z', kind: 'small', title: 'Gingerbread Man back bling, and a Christmas-only Shop', notes: [
    'New back bling: the Gingerbread Man, a big iced gingerbread cookie with a bow tie, buttons and his name on his belt, riding on your back. 800 FortBux in the Item Shop during the Christmas Takeover.',
    'The Item Shop now sells only Santa, Santa\'s Slave, BIG CHUNGUS, the Candy Cane Crusher, the Christmas Stocking and the Gingerbread Man. Everything you already own stays yours.',
    'With the Battle Pass, your free skin is picked from the skins in the Shop.',
  ] },
  { date: '2026-12-09T18:25Z', kind: 'fix', title: 'Backpacks sit on Santa\'s back', notes: [
    'Back bling no longer sinks into Santa\'s back: backpacks, the Christmas Stocking and the Gingerbread Man now sit on the outside of his coat.',
  ] },
  { date: '2026-12-09T18:10Z', kind: 'small', title: 'A better sprint-jump', notes: [
    'The sprint-jump is now a real leap: you lean into the take-off with one knee driven up, stretch into a wide stride through the air, spread your arms up and out at the top, then swing your arms and legs forward to land.',
    'You land on both feet, sink into a quick knee-bend and run on, with your feet staying on the ground the whole time.',
    'It works on every skin, Santa and Santa\'s Slave included.',
  ] },
  { date: '2026-12-09T18:10Z', kind: 'fix', title: 'Santa\'s head no longer tips to one side', notes: [
    'Santa (and Santa\'s Slave) no longer tilt their heads and lean to one side. Their back, neck and head now stand as straight as their own model and move like everyone else\'s when they run, aim and look around.',
  ] },
  { date: '2026-12-09T17:21Z', kind: 'fix', title: 'Santa and Santa\'s Slave stand up straight', notes: [
    'Santa and Santa\'s Slave no longer hunch forward with their heads tipped to one side. They stand, run and aim as straight as everyone else.',
    'The backpack now sits on their backs instead of floating behind them, and it is a little smaller on Santa\'s Slave to fit him.',
  ] },
  { date: '2026-12-09T16:45Z', kind: 'small', title: 'A lighter forest with tall pines', notes: [
    'The island has half as many oak trees as before, so there is more open ground and you can see further.',
    'Tall snowy pines now stand among the oaks here and there. Harvest them for wood like any other tree.',
    'All together there are about a third fewer trees than before, and the forest is quicker for your computer to draw.',
  ] },
  { date: '2026-12-09T16:45Z', kind: 'fix', title: 'Calmer bots', notes: [
    'Bots no longer hop every couple of seconds in a fight. They jump now and then, a bit more when they are being hit, and to get over things they are stuck on.',
    'They strafe in longer, smoother runs instead of flicking side to side, and turn and aim smoothly instead of snapping around.',
    'Bots that follow a teammate no longer stutter between walking and standing.',
  ] },
  { date: '2026-12-09T16:30Z', kind: 'large', title: 'Gift Hour: Santa drops FortBux from the sky', notes: [
    'For the first 5 minutes of every hour it is Gift Hour. Santa flies over the island in his sleigh, pulled by four reindeer, and showers FortBux coins down.',
    'Every coin is worth 1 FortBux. Run into one to grab it, even while it is still falling. Once a coin hits the ground it vanishes within 5 seconds, so be quick.',
    'Santa passes over you about once a minute while you are on the ground or gliding. Listen for the sleigh bells. What you have picked up shows at the top of the screen.',
  ] },
  { date: '2026-12-09T16:30Z', kind: 'small', title: 'The Shop sells only the Christmas three', notes: [
    'The Item Shop now sells just BIG CHUNGUS, Santa and Santa\'s Slave. Everything you already own stays in your Locker.',
    'If you have the Battle Pass, you can still pick your free skin in the Shop.',
  ] },
  { date: '2026-12-09T16:30Z', kind: 'fix', title: 'BIG CHUNGUS stays on his feet', notes: [
    'Running sideways, backwards or diagonally (most of all with a gun out) could wind BIG CHUNGUS round until he ran on his back or sideways. He now stays upright and runs like every other character.',
    'His gun stays in his hands and his backpack stays on his back.',
    'Every other skin was checked too. None of them had this problem.',
  ] },
  { date: '2026-12-09T06:10Z', kind: 'small', title: 'Two new Christmas skins: Santa and Santa\'s Slave', notes: [
    'Santa is in the Christmas shop for 2,000 FortBux: the big man in his workshop clothes, with his red plaid shirt, suspenders, boots, hat and big white beard.',
    'Santa\'s Slave is in the Christmas shop for 1,200 FortBux: a little elf in a green jacket, striped stockings, curly-toed boots and a pointy hat.',
    'Both have their own detailed bodies and run, build, fight and dance like every other skin. They are only on sale during the Christmas Takeover.',
  ] },
  { date: '2026-12-09T05:30Z', kind: 'fix', title: 'BIG CHUNGUS plays his own animations', notes: [
    'BIG CHUNGUS no longer copies the normal character\'s pose. Every move he makes now comes from his own animations: standing, running, jumping, gliding, swimming, emotes, swinging the pickaxe and holding guns.',
    'His arms and legs no longer look stretched or stiff, and whatever he holds stays in his own hands.',
  ] },
  { date: '2026-12-09T04:40Z', kind: 'small', title: 'BIG CHUNGUS moves like himself', notes: [
    'BIG CHUNGUS now has his own animations: a big heavy walk and his own crouch.',
    'When he stands still he folds his arms, shakes it off, takes a phone call, stomps, looks confused or nods along.',
    'Leave him alone for 20 seconds and he sits down on the ground. After 40 seconds he falls asleep. Move or look around to wake him up.',
  ] },
  { date: '2026-12-09T04:00Z', kind: 'small', title: 'New skin: BIG CHUNGUS', notes: [
    'BIG CHUNGUS is in the Shop for 2,000 FortBux: a big round white rabbit with long ears and his own detailed body.',
    'He runs, jumps, builds and dances with you like every other skin.',
  ] },
  { date: '2026-12-09T03:20Z', kind: 'small', title: 'A new look for the Candy Cane Crusher', notes: [
    'The Candy Cane Crusher is now a proper striped candy cane with a twisted, glossy look and a green ribbon and red bow at the grip.',
    'If you already own it, it has the new look. It is still 800 FortBux in the Shop.',
  ] },
  { date: '2026-12-09T03:14Z', kind: 'large', title: 'Every house is now a snowy log cabin', notes: [
    'All the houses on the island are now proper log cabins: round log walls, a plank roof with a stovepipe chimney, lanterns by the door, glass windows and a wooden floor inside.',
    'Each cabin has a little snow along the top of its roof.',
    'Cabins are all one storey. Walk in through the door, loot the chest inside, or climb up and fight from the roof.',
    'You can still shoot, blow up and pickaxe them for wood. The log walls don\'t break off one at a time any more: a cabin stands until its health runs out, then the whole thing comes down.',
  ] },
  { date: '2026-12-09T02:52Z', kind: 'small', title: 'Chests are real gift boxes for Christmas', notes: [
    'Every chest on the island is now a proper wrapped gift box: snowflake paper, a ribbon all the way round and a big bow on top. The lid pops open when you loot it.',
    'Normal chests are red and gold, Exotic chests are teal and supply drops are blue, so you can still tell them apart at a glance. They glow and sparkle just like before.',
  ] },
  { date: '2026-12-09T01:59Z', kind: 'small', title: 'The Gift Sack is now a Christmas Stocking', notes: [
    'The Christmas back bling is now a red plaid stocking with a fluffy white cuff and a candy cane sticking out of the top.',
    'It now hangs fully out on your back, bigger, instead of half sunk into your character.',
    'If you already bought the Gift Sack, you have the Christmas Stocking: same item, new look. It costs 800 FortBux in the Shop.',
  ] },
  { date: '2026-12-09T02:10Z', kind: 'small', title: 'A message from the management team', notes: [
    'FortDay is going through a massive update, so a few things may act up for a while. Sorry for any trouble!',
    'Got an idea for the game? The message in the lobby has the email to send it to.',
  ] },
  { date: '2026-12-08T20:30Z', kind: 'fix', title: 'Friends no longer drop out of the host\'s match', notes: [
    'When the host\'s link to the online meeting service blipped mid-match, the other players could stop getting the host\'s updates: hits on them, bots moving and the storm. The room now carries on through these blips.',
  ] },
  { date: '2026-12-08T19:20Z', kind: 'small', title: 'Oak trees everywhere', notes: [
    'Every tree on the island is now a leafy oak, with real-looking leaves, a bark trunk and branches, and a light dusting of snow on its leaves.',
    'The trees sway in the wind, and their shadows on the snow are leaf-shaped.',
  ] },
  { date: '2026-12-08T18:20Z', kind: 'large', title: 'A new snowy forest', notes: [
    'Every tree on the island is new: seven kinds of tree, with their own trunks and branches, soft round clumps of leaves (one kind in autumn orange) and a light cap of snow on top.',
    'The boulders are new too: a big granite boulder and seven mossy rocks, taking turns across the island, each with a light dusting of snow.',
  ] },
  { date: '2026-12-08T17:43Z', kind: 'small', title: 'Cash Cups are coming, and the skins are being remade', notes: [
    'A Cash Cups announcement now shows when you open FortDay: Cash Cups are coming soon.',
    'The Armory and Updates pages and the Nautiq ad are gone from the lobby.',
    'The skins are out of the Shop and the Pass while new ones are made. Any skin you already owned is yours to keep and wear.',
  ] },
  { date: '2026-12-07T15:40Z', kind: 'small', title: 'Gifts from admins', notes: [
    'Admin accounts now have an ADMIN tag by their name.',
    'Admins can gift skins and other cosmetics to any player. A gift lands in your locker the next time you are in the lobby, with a note saying who sent it.',
  ] },
  { date: '2026-12-06T17:30Z', kind: 'small', title: 'Tougher Vaerius, stronger shotguns', notes: [
    'Vaerius now has 2,200 health, double what he had, and his shots and Death Ray are a bit more accurate.',
    'Every shotgun does double damage: Brawler Pump, Rattler Tactical, Twin Fang Double Barrel, Storm Drum, Kinetic Kicker and Maria\'s Sledge.',
  ] },
  { date: '2026-12-06T17:24Z', kind: 'small', title: 'New skin: The Moonwalker', notes: [
    'The Moonwalker is a new character in the Item Shop for 3,500, with his own detailed body and glossy black curly hair down to his jaw.',
    'A black sequined jacket over a silver sequined shirt, one white sequined glove, black trousers, white socks and black loafers. The sequins glitter as he moves.',
  ] },
  { date: '2026-12-06T17:02Z', kind: 'large', title: 'Weapons break trees, rocks and houses', notes: [
    'Every gun can now knock down trees, break rocks and tear off the walls, roofs and props of houses, just like the harvesting tool. Guns give no building materials for it.',
    'Rockets blow down the trees and rocks they hit.',
    'The katana chops through everything too, and gives double the building materials the harvesting tool does.',
  ] },
  { date: '2026-12-06T17:02Z', kind: 'large', title: 'Vaerius steps out of the shadows', notes: [
    'Every 35 seconds Vaerius melts into purple smoke and steps out right behind the closest player.',
    'A dark purple circle opens behind you first, with a warning: "Vaerius is behind you!" A second later he lands, and a burst of shadow hits everyone in the circle for 25 damage.',
    'Move out of the circle in time and the burst misses you. Then turn around: he is right there.',
  ] },
  { date: '2026-12-05T00:17Z', kind: 'large', title: 'Vaerius and his castle', notes: [
    'A new boss: Vaerius, the Black-Hooded Rogue. He waits on his throne inside Vaerius\'s Sanctum, a dark castle on the south of the island, below Old Mill Row.',
    'The castle has round towers with purple roofs, a gatehouse, a courtyard behind the walls and a tall keep with glowing windows. A stair inside the left wall takes you up to the battlements.',
    'Three henchmen dressed all in black guard the courtyard and the keep door. There are chests by the throne and in the courtyard.',
    'The Warden is still in The Warden\'s Vault with his Stormcaller, right where he always was.',
    'Beat him to claim his Mythic weapon, the Gauntlets of the Void Whisperer. No ammo, no reloads, three abilities.',
    'Death Skulls (fire): three purple skulls fly out one by one, a quarter second apart, and home in on the enemy nearest your aim. Each bursts on or next to them for 25 damage. One volley every 2 seconds.',
    'Death Ray (aim): charge for 1.5 seconds, then a 60 m beam that snaps onto an enemy near your crosshair and blasts for 100 damage in a big explosion. 25 second cooldown.',
    'Shadow Shroud (H, or d-pad left): 4 seconds wrapped in shadow, taking half damage. You can\'t attack while it lasts. 20 second cooldown.',
    'Try the gauntlets in the Playground, and look them up in the Armory.',
  ] },
  { date: '2026-12-05T00:17Z', kind: 'small', title: 'Woman body: a natural chest, and long hair on some skins', notes: [
    'The Woman body\'s chest now has a natural, rounded shape that sits higher on the body, instead of a wide, flat one, with narrower shoulders.',
    'The new long hair stays on Rookie Ranger, Circuit Siren, Jingle Elf and Cozy Reindeer. Every other skin is back to its own hairstyle, like Rookie Rae\'s bun.',
  ] },
  { date: '2026-12-04T23:54Z', kind: 'small', title: 'A more feminine Woman body', notes: [
    'Skins worn with the Woman body (pick it under Body in the Locker) now have a more feminine figure: a little smaller, with fuller hips and chest.',
    'They also get fuller, longer hair that frames the face and falls past the shoulders, in the skin\'s own hair colour.',
    'It only changes how you look: your size for hits is the same as everyone else\'s.',
  ] },
  { date: '2026-12-04T23:44Z', kind: 'small', title: 'The Warden has new armour', notes: [
    'The Warden now wears a full suit of knight\'s armour: black, with white steel plates and neon yellow trim.',
    'He keeps the same look all year, Christmas included.',
  ] },
  { date: '2026-12-04T23:28Z', kind: 'large', title: 'The Warden calls down lightning', notes: [
    'Every 50 seconds the Warden marks the ground under the 3 closest players with a glowing yellow circle.',
    'A second and a half later lightning strikes each circle: 40 damage to anyone still inside, and any builds in it are blown apart.',
    'Watch for the circle and step out of it in time, and the lightning misses you.',
  ] },
  { date: '2026-12-04T23:13Z', kind: 'large', title: 'A bigger inventory, dropping items, and a sky drop in the Playground', notes: [
    'Open your inventory (Tab, the View button on a controller, or BAG on a touch screen) to see everything you carry. It covers the left of the screen.',
    'Each weapon shows what it does and its stats: damage, headshots, fire rate, damage per second, magazine, reload, range, accuracy and its ammo. Heals show what they restore.',
    'It also lists all your ammo and your wood, brick and metal.',
    'Drop any item with its Drop button in the inventory, or press Y to drop what you are holding.',
    'In the Playground, the teleporter now drops you from bus height over the middle of the full island, so you can glide anywhere you like.',
  ] },
  { date: '2026-12-04T19:51Z', kind: 'fix', title: 'Building works in the Playground', notes: [
    'Walls, ramps, floors and cones no longer say "Out of range" on the Playground\'s islet. Build as much as you like there.',
  ] },
  { date: '2026-12-04T18:03Z', kind: 'small', title: 'A simpler Updates tab', notes: [
    'No more Announcements card at the top: every update is listed under its own kind.',
    'New updates are marked NEW for a day, and new season changes for 3 days.',
  ] },
  { date: '2026-12-04T17:57Z', kind: 'small', title: 'Juice Earth: Holiday Edition', notes: [
    'A new limited skin in the Christmas Takeover section of the Item Shop: Juice Earth in a long red coat over a grey knit sweater, with black pants and boots.',
    'It is only in the shop until January 6. Once you have it, it stays yours.',
  ] },
  { date: '2026-12-04T17:51Z', kind: 'large', title: 'New mode: Playground', notes: [
    'A free-play mode in the mode picker. You start on a small grassy islet with a build grid and a few trees.',
    'Every weapon in the game is on a stand. Walk up to one to take it, and step on a coloured pad to pick the rarity. Med-Kits and Shield Potions are there too.',
    'Unlimited materials and ammo, so you can practise building as much as you like.',
    'A walled 1v1 arena for you and friends from your room. If you are eliminated you come back in 3 seconds with your loadout, on an arena pad if you were fighting there.',
    'Step on the teleporter to drop onto the full island. "Back to the Playground" in the pause menu brings you back.',
    'No storm, no bus and no bots. The Playground is always unranked and gives no rewards.',
  ] },
  { date: '2026-12-04T16:55Z', kind: 'season', title: 'Christmas Takeover', notes: [
    'From December 1 to January 6 the island is snowed in: snowy ground, frosted trees, snow on roofs, rocks and cars, icy water and a winter sky.',
    'Christmas trees with presents in every town square, wreaths, candy canes, string lights, snowmen and lanterns along the roads.',
    'Gentle falling snow, with the odd light snowstorm that never makes it harder to see.',
    'Every chest is a wrapped present, Exotic chests are shimmering exotic presents and supply drops are big presents. Loot is exactly the same.',
    'Festive finishes on every weapon. Rarity colours stay, and every stat is unchanged.',
    'The Warden and Maria dress up for Christmas: Santa hats, red and white, capes and lights. Same fight as always.',
    'A new limited Christmas Takeover section in the Item Shop: 4 skins, a Gift Sack, a Candy Cane Crusher, the Candy Wing glider and 2 wraps. Once you have them, they stay yours.',
    'A Christmas lobby with a big tree, presents, snow and warm lights. Everything goes back to normal by itself on January 7.',
  ] },
];
const Updates = {
  // when an entry went live (ms), or NaN
  at(u) { const d = String(u.date || ''); return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00Z' : d); },
  kind(k) { return UPDATE_KINDS.find(x => x[0] === k); },
  // every update that is out (not one dated in the future), newest first
  all(now = Date.now()) { return UPDATES.filter(u => { const t = this.at(u); return Number.isFinite(t) && this.kind(u.kind) && t <= now; }).sort((a, b) => this.at(b) - this.at(a)); },
  // still announced: within 1 day of going live (3 days for a new season)
  isNew(u, now = Date.now()) { const k = this.kind(u.kind); if (!k || (u.kind !== 'season' && this.at(u) <= UPDATES_QUIET_UNTIL)) return false; return now - this.at(u) < k[4] * 864e5; },
  news(now = Date.now()) { return this.all(now).filter(u => this.isNew(u, now)); },
  // the dot on the Updates tab while something is announced (called by Lobby.refresh)
  badge() { const d = $('updDot'); if (d) { const on = this.news().length > 0; if (d.hidden === on) d.hidden = !on; } },
  render() {
    const box = $('updList'); if (!box) return;
    const when = u => new Date(this.at(u)).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    const notes = u => u.notes && u.notes.length ? '<ul>' + u.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '';
    const all = this.all();
    box.innerHTML = UPDATE_KINDS.map(([k, name, sub, none]) => {
      const list = all.filter(u => u.kind === k);
      const items = list.length ? list.map(u => '<li class="upd-item"><div class="upd-top"><b>' + esc(u.title || '') + (this.isNew(u) ? ' <span class="upd-new">NEW</span>' : '') + '</b><time>' + when(u) + '</time></div>' + notes(u) + '</li>').join('')
        : '<li class="upd-none">' + none + '</li>';
      return '<section class="upd-cat upd-' + k + '"><h3>' + name + ' <span>' + list.length + '</span></h3><p class="hint">' + sub + '</p><ul class="upd-items">' + items + '</ul></section>';
    }).join('');
    this.badge();
  },
};
