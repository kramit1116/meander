# Design: Meander

Hindi name **नदी हूँ** ("I am the river").

## Who it is for

**Somebody tired, in the evening**, one thumb free, who does not want to win anything. They may fall asleep half way, and tomorrow the river is where they left it.

**And a child who asks where water goes**, beside them, who will say "go left!" and later find that there is a village because of it.

So: nothing to read before the first drop runs, nothing that can fail, nothing that must be quick, and an answer to the child's question that is true.

## The moment

You have reached the sea. The view turns round, slowly, by itself. It is evening. Behind you stands the snow where you began, very small, and from there to here runs one bright line, and it is you. Then the lamps are lit, from the snow down to the shore, village after village, in the order in which they came to you. Under it plays a
tune you have never heard and somehow know: your own bends, played from the spring to the sea.

![The end: evening, one bright line in great bends from the snow to the sea, lamps on both banks](pictures/the-sea.jpg)

That picture is not a drawing. A bot that liked to lean right made that valley. Another hand on the same land makes
another one.

![The same kind of valley by day](pictures/by-day.jpg)

## Three ideas that carry everything

**1. The land keeps every bed you have lain in.** When you move away, the bed you leave behind is dyed with the colour of those years: silt, ochre, madder, indigo, leaf. In the valley they show as soft bands of different grass and crops; on the map they are the picture. This is the look of the game, and it comes from the river alone.
Geologists do draw old river beds as coloured bands; we take the truth of that, and no particular map.

**2. A year is a minute, and it passes like a day.** Snow melt is the pale morning. The dry months are a hot white noon, and you are thin. The monsoon is the dark afternoon, and you are enormous. Then the air is washed, it is evening, and once a year, for about eight seconds, every village sets its lamps by the water. Then a short night. So you see the lamps
some forty times before the end, more of them each year, and the end is the first time you see all of them at once.

**3. Someone grows old beside you.** In the first village, about year six, a child of eight begins to walk along your bank. You see a small figure with a bundle, now and then, and one lamp a little apart from the others. They are the one who draws the map. When you reach the sea they are past forty, and it is their hand, their words, and a small drawn sandal in the corner.
No name, no speech, and no Hindi line may give them a gender. (In Hindi the river is तुम and feminine, as नदी is.)

## How it plays

**One hand.** Lean left, lean right, rest, rush.

| | Thumb or mouse | Keys |
|---|---|---|
| lean | hold the left or right part of the screen | ← → or A D |
| rest: you spread, slow down, drop silt | hold the lower strip | ↓ or S |
| rush: you gather, cut and hurry | hold the upper strip | ↑ or W |
| look back | a button; you go on meanwhile | L |
| pause, sound, language, map so far | one corner button | Esc |

A setting turns holding into tapping (tap: lean; tap again: stop), for hands that cannot hold. Doing nothing is a way of playing: the river finds the sea by itself in every seed we tried.

- **You lead only the front.** What lies behind you lives by itself: bends grow, meet and are cut off. Resting and rushing are felt along the whole length.
- **The land answers back.** You are water: you cannot climb. In the mountains a lean only chooses the side of a rock; in the plain it chooses a country. Caught in a hollow, you become a lake, rise, and find the way over. That is a rest and not a mistake.
- **Life comes in this order:** moss and grass on wet ground, trees on silt, fish as a glitter, birds, one hut, more huts, fields in the dyed bands, a bridge, boats. Each kind is a dab of colour and one sound.
- **Flood.** Every monsoon you rise. Low fields go under and come back richer. If you also rush, you take houses. Lamps go out, and people build again a little higher. Nothing tells you that it was wrong.
- **The dam**, once, between years 22 and 28, behind you at a narrow place with a big village below it. Your water thins. You can live with it: the lake behind it feeds many, some villages further down go dark, and after some years they learn to open a gate. Or rush in the rains and take it away. Both are remembered in your names.
- **The delta.** In the last flat land each lean splits you: up to three arms.

**Five countries**, without titles or breaks, 6 to 11 minutes each: **the snow** (a trickle, alone, wind), **the gorge** (falls, echo), **the hills** (forest, the first people), **the plain** (the great bends, the dam, most of the lamps), **the mouth** (salt, boats, wide light).

**The end.** The look back, for as long as you like. Then, only if you press, you rise as mist and drift back up the whole valley, over all of it, slowly, to the snow; and there the map is lying open. "Another valley" begins with the same cloud raining somewhere else. That is where water goes.

### Names

People name you for what you did, in plain words in the player's own language: never an invented word, never a real river's name.

> **Grandmother** · **Late Again** · **The One Who Took the Bridge** · **Turns Before the Hill** · **Don't Wake Her** · **Two Loaves**

About forty, each with a rule in the simulation ("no flood here for eight years", "moved more than 60 paces in a year", "took a house in the last three years"). A village keeps its first name for you until something larger happens. On the map each village has the name it uses, and in small letters why it is there: *came in year 12, when you rested here.*
That small line is how "because you turned left" becomes something one can read. It may only say what the simulation really knows.

People float lamps, and leave you the first handful of a harvest. That is all we show of prayer: no gods, priests, temples or signs of any faith.

## What the prototype showed

A prototype (since removed): the simulation, a rough picture of it, and bots with six habits. No person has tried it.

| Six lands, middle values | nothing | leans left | leans right | swings | rests | rushes |
|---|---|---|---|---|---|---|
| reached the sea | 6 of 6 | 6 of 6 | 6 of 6 | 6 of 6 | 6 of 6 | 6 of 6 |
| minutes | 38 | 79 | 80 | 80 | 71 | 39 |
| length of the river / length of the valley | 2.0 | 1.4 | 1.6 | 1.6 | 1.7 | 1.9 |
| lakes left / villages | 2 / 26 | 1 / 29 | 1 / 33 | 4 / 37 | 4 / 33 | 2 / 28 |
| mean distance from the course of "nothing", paces | – | 156 | 247 | 132 | 111 | 128 |

- **It works.** Real bends, cut-off lakes and wide dyed plains come out of a few rules, and the look back is moving even with cones for houses. Water in and water out agree to 4 parts in 100,000,000,000. A second of play costs about 1 ms of simulation here.
- **The weak point is the hand, not the river.** `lean.mjs` plays the same land twice, with one single lean to the left or to the right, and compares the villages at the end:

  | one lean in year 8 | heads apart within 3 minutes | villages that only one of the two has |
  |---|---|---|
  | half a second (a mere touch) | 0 paces | 28% |
  | 8 seconds | 18 paces | 41% |
  | 25 seconds | 55 paces | 57% |

  So a lean counts twice as much as chance, early on. In year 20 there is hardly a difference (13% and 21%), because the bends go on wandering and wash the choice out. Two things already helped: villages must choose from **places that belong to the land** and not roll dice, and the lean must be strong. More is needed, and it is milestone 1:
  - **Real forks.** The hills in the plain must be long spurs, 300 to 500 paces, five or six of them, so that left and right are two different countries, seen from far off as you come to them.
  - **A bank with a village holds.** People plant and pile stones; bends there move at a third of the pace. It keeps what was chosen, and it is true.
  - **Hands that lean without end** need 80 minutes. A lean must cost less way: aim for 35 to 50 minutes for every habit.
- **How bends grow:** Howard and Knutson (1984), "Sufficient conditions for river meandering": each bank feels the bends upstream of it, fading with distance ([DOI](https://doi.org/10.1029/WR020i011p01659)). The distance is delicate. At 4.5 widths only bends some 450 paces long would grow; at 2 widths they are right.
  Smooth the push along the bank, or the line turns into a saw.
- **Water finds lower land beside it.** Without that rule the river walked about on a shelf high over the valley.
- **The front must feel the land as it was before the river**, or its own bed pulls it back and it runs in circles.
- **Every slope must be made for the end.** The first valley was one long ramp, and there were no bends at all. It is now steep above and nearly flat for the second half, so it also reads as one picture from the sea.
- Known faults to mend: a river that crosses an old lake must take its water in (now they are drawn over each other); the tail of the river at the shore curls; old cliffs show the steps of the 4-pace grid.

![The finished map: dyed beds, three mouths, every village with its name](pictures/the-map.jpg)

## What milestone 1 changed

The figures are in `results/` (`node tools/bots.mjs`, `node tools/lean.mjs 40`). No person has tried it.

- **The long hills stand in the middle of the valley**, five of them, ragged, now to one side of the axis and now to the other. The old trough leads the front to the upper end of each, so both sides are open when it arrives.
- **A deliberate lean chooses the side.** Held for three seconds on the way in, it settles which side and the water remembers it; a touch does not. Without this, a slow front drifted back after the lean ended.
- **A village's place depends on the land**, not on how fast the water happened to run there. Before, a half-second touch changed a third of the villages by chaos alone, which hid the choice.
- **A lean held past seven seconds slowly loses force**, so that a hand that never lets go still reaches the sea in about the same time.

## Look

A **tinted relief, painted by somebody who walked there.** Matt colours, no gloss, no outlines, faint contour lines that lie on the land like a pencil's. Things are dabs: a tree is one round stroke, a house one warm corner. No cute faces.

One rule for every picture: **by day the river is the lightest thing, by night the lamps are the warmest.** Nothing else may be either.

| Role | Colour |
|---|---|
| Water by day / at evening | `#cfe5e3` / `#edcca8` |
| Snow, rock, dry hill, green | `#eef0ea` `#868d87` `#bba97c` `#7c9460` |
| Dyes, seven years each, then again | `#d9bd90` new silt, `#cf9b45` `#b8694f` `#5f7f93` `#7f9a55` `#e0c48c` `#8f5a4a` `#46696f` |
| Lamp | `#ffb45c` |
| Map paper / ink | `#efe6cf` / `#2b3b42` |

- **For colour-blind eyes** the dyes differ in lightness between neighbours, and on the map each also has its own fine hatching. A village drowned or dark is told by its shape (roofs gone), not by colour.
- **Camera:** low and close to the front, a little behind, never in a hurry. It rises as you grow. **Reduced motion:** a high still view that moves by slow fades, and the year's light changes half as much.
- **Type:** *Yatra One* is too loud for this. Use **Gotu** (OFL, Devanagari and Latin) for names on the map and the few words; both are on `@fontsource`, and **Martel** is the way out if Gotu fails. The names are lettered along the river's own line on the map.
- Words on the screen while you play: none, except the first two hints and a new name, which stands beside its village for four seconds.

**The map** is an SVG and a PNG, an A4 sheet standing upright (it scales to A3), the valley running down the page with the names in both margins: dyed beds, hill strokes that run downhill, lakes, villages, names, reasons, the sandal, and the seed as a short line of words at the edge. Print it from the browser, or save it. It must look good in grey too: people print in grey.

## Sound

All made in code, in the page. **The river's line is the tune.** Where you are across the valley is the note, on five tones; a bend is a phrase; a straight reach is silence. A soft blown voice (breath noise through two narrow filters, and a sine under it) plays it as you go, never more than one note in two seconds.
- Width adds voices below: nothing at first, a low string from the hills on, a second in the plain. Rest thins the sound, rush brings it closer together.
- Water: noise in three bands from slope, depth and width. The trickle is single drops with a pitch.
- Each village adds one plucked note of its own, always the same. Lamp evening is all of them, in the order of the river. **The end is the whole line from source to sea in 60 to 75 seconds, each village plucked as its lamp is lit.** That is the reward for a child's odd little detour: one can hear it.
- Limits, measured on the rendered sound: near −24 LUFS, peak under −6 dBFS, nothing sudden. The dam breaking is low and slow.

## How it is built

- TypeScript, Vite, three.js. An installable page that works offline. `src/core/` has no screen: land, water, bends, people, names, tune; the same seed and the same leans give the same river (fixed step of 0.1 s, own random numbers, no `Date`, no `Math.random`). Saving is **the seed and the list of leans** and also a snapshot, every 20 seconds and whenever the page is hidden.
- **The seed** is three plain words in the player's language ("slow goat morning"), in the link `#…` and on the map. The link gives the same *land*, not the same river: "This is the land. Yours will be another river."
- **The ledgers.** Water: in = in the bed + over the banks + in lakes + to the air + into dry ground + to the sea, error at most 1 in 1,000,000. Silt: the same, including what the banks and the front give, which the prototype leaves out; at most 1 in 1,000. Both to `results/`.
- **For 60 pictures a second:** the ground is repainted a strip at a time, water, houses and trees in their turn; trees and houses are instanced; pixel ratio falls by itself if pictures come late. The simulation is cheap enough to stay on the main thread. No shadow map: hills shade by their slope.
- **Windows:** the small Rust `tao` and `wry` window that other-laws uses, with the page inside. Look there before writing it again.
- Hindi and English in one strings file. A test lists every possible name for the river and compares it with a list of real rivers (Natural Earth's rivers, public domain, through npm or GitHub).

## Choices not taken

- **Real shallow water on the graphics card**: prettier splashes, but bends would never grow by themselves, the ledger would leak, and the hand would be vague.
- **Playing as a god who digs**: then you are not the river.
- **Points, tasks, a counter of people saved or drowned.** The brief says it: what you shaped is the score.
- **Invented syllables as names.** Too easily somebody's real river, and nobody remembers them.
- **Godot**: a much larger download for a page, and only its headless side is proven here.
- **A quicker year.** Twenty seconds would give a hundred and thirty years, and a flickering sky.

## Risks

| Risk | What we do |
|---|---|
| Leaning feels like nothing | milestone 1 is only this, with numbers. And show it: the front visibly swings within one second of a lean, water piles up on that bank, and the sound shifts to that side |
| 40 minutes with one hand is dull | something new comes about every two minutes, and it comes *because of* the river; list these moments with their times from bot runs. If the hills are thin, shorten them; never add tasks |
| Too beautiful at the end, too plain on the way | look at the picture at every tenth minute, not only at the last |
| 60 frames cannot be measured here (no graphics card) | measure the processor's share and the number of triangles here; put a `?measure` page in the game and its steps in `for-people.md`. Do not write "60 fps" anywhere until a person has run it |
| Small phones | the end picture must also land at 390 px: stand higher and nearer, as the prototype does |
| Flicker | the year's light never changes faster than a third of its range in five seconds |

## Milestones

1. **The hand and the river.** The core with land, water, bends, silt, forks, held banks; a plain view; all controls. *Check:* 200 lands × six habits all reach the sea, each habit's middle time 35 to 50 minutes; both ledgers; the same leans give the same river; **one 25-second lean before a fork: heads at least 120 paces apart within three minutes, and at least
   twice as many differing villages as a half-second touch, in years 8, 14 and 20.**
2. **The look back.** Real look, day and evening, water, trees, houses, lamps lit in order, the tune of the line. *Check:* pictures at 390, 820 and 1440 px for eight different rivers; the river is the lightest thing by day (measured in the picture), lamps the warmest at night; the tune rendered and measured; two people-sized questions for `for-people.md`: did you know it was yours?
3. **A year like a day, and people.** Seasons, flood, villages with reasons, fields, bridges, the yearly lamps, the walker. *Check:* the reason written for a village is tested against the run; light never jumps; a list of what is new and when, from ten bot runs, with no gap over three minutes.
4. **Names, dam, delta, map.** *Check:* all forty names appear over 200 runs, none is a real river; both ways with the dam are reached by bots; the map prints on one A4 sheet, and is readable in grey and for three kinds of colour blindness.
5. **The way home and finishing.** Mist, new valley, save and return, tap instead of hold, reduced motion, screen reader (the page says in words what happens: "You turn left. A village lights its lamps."), Windows, offline, `?measure`. Then "Done means" in RULES.md. Remove `prototype/`, and move the two bot scripts to `tools/`.

If time is short, cut in this order: fish and boats, the second and third arm of the delta, the mist's flight (fade to the map instead). Never the look back, the tune or the reasons.

## What polish changed (2026-12-25)

- The first minute: melt water runs down out of the snow and meets where you begin; the river has wet banks, shallows
  and a darker outer bend; how to play is said in the valley once the water runs, not on the first screen.
- A lean that settles the side of a long hill is answered by a flock and three rising notes. The first three villages
  say why they came, on the screen.
- Each country has its own ground and air. Every third year, at the hour of the lamps, the one who walks beside you
  comes up to the front with a lamp.
- The map names twenty villages, each name once before any twice; the rest are dots with a year, and the list for a
  screen reader still has them all.
- At the sea no button shows until the last lamp is lit. After six minutes untouched the light sinks and the river waits.
