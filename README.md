# Meander · नदी हूँ

**You are not in the boat. You are the river.**

A slow game of about forty minutes, from a trickle in the snow to the sea. You lean left or right, rest or rush.
The water cuts and drops silt, bends grow and are cut off, people come to your banks and give you names. At the
end the valley turns round, the lamps are lit from the snow to the shore, and you see what you made.

It is for somebody tired in the evening, with one thumb free, and for the child beside them who asks where water
goes. There is no score and nothing to fail. In English and Hindi.

**Play it: <https://meander-green.vercel.app>**

![Evening at the sea: the whole river as one bright line, lamps in every village along it](docs/pictures/the-sea.jpg)

## Run it

    npm ci && npm start

Then open http://localhost:4173. Node 22.18 or newer. After one visit it works with no network, and a phone can add
it to the home screen. It asks for no account and sends nothing anywhere; your river is kept on your own device.

On Windows, CI builds `meander.exe` (`src-windows/`, uses the system's WebView2).

## How to play

| | Touch or mouse | Keys |
|---|---|---|
| Lean | hold the left or right of the screen | ← → or A D |
| Rest: spread, slow, drop silt | hold the bottom | ↓ or S |
| Rush: gather, cut, hurry | hold the top | ↑ or W |
| Look back | the button at the top | L |
| Pause, map, sound, language, tap instead of hold | the button at the bottom | Esc |

Doing nothing is a way of playing: the river finds the sea by itself. Left alone for six minutes it waits, in case
somebody has fallen asleep, and a touch wakes it.

A land has a name of three words, such as *slow goat noon*. Pause, copy the link, and somebody else gets the same
land. Their river will be another.

## The map

At any time, and at the end, the river is drawn as a map: every bed you lay in, dyed by its years, twenty
villages with the name each has for you and why it came, and the rest as dots with their year. Print it on one A4 sheet, or save it as a PNG or SVG.

<img src="docs/pictures/the-map.jpg" alt="The map: a river running down the page with coloured old beds, three mouths, and village names in both margins" width="420">

![By day, looking back over the valley](docs/pictures/by-day.jpg)

## How it works

- `src/core/` is the game without a screen. Water and silt are counted: what comes in is in the bed, over the banks,
  in lakes, in the air, in the ground or in the sea. Bends grow by a simplified form of Howard and Knutson (1984).
  The same seed and the same moves give the same river.
- A village's name is a rule about what really happened (`src/core/names.ts`): *The One Who Took the Bridge* is said
  only where you have left a bridge standing over dry ground.
- `src/shell/` draws it with three.js, makes every sound with Web Audio, and draws the map as SVG.

## Measured

Each figure comes from a command; the raw output is in `results/`.

| What | Command | Result file |
|---|---|---|
| 200 lands, six habits of the hand: all reach the sea, water and silt add up | `node tools/bots.mjs` | `rivers.json` |
| What one lean is worth | `node tools/lean.mjs 40` | `lean.json` |
| 200 rivers: every name is given at least once; the wall is both lived with and broken | `node tools/names.mjs` | `names.json` |
| Something new along the way | `node tools/news.mjs` | `news.json` |
| By day the river is the lightest thing, at evening the lamps the warmest | `npm run pictures` | `pictures.json` |
| Loudness and peak of the ending's tune | `npm run loudness` | `loudness.json` |
| The map is one A4 sheet with no words on top of each other | `npm run build && node tools/print.mjs` | `map.json` |
| Plays offline and asks nothing of other addresses | `npm run build && node tools/offline.mjs` | `offline.json` |

The pictures, sound and map tools use a Chromium that Playwright can find. `npm run check` runs lint, types, tests
(a few minutes) and the build.

## Limits

- Nobody has played it with their own hands yet.
- Sixty pictures a second has not been measured on real hardware; add `?measure` to the address to see yours.
- The valley is invented and its physics is simple: it shows how rivers bend, silt and flood, and is no model of any
  real one.
- The Hindi has not been checked by a second reader.
- A river is kept once it has lived a year. Each land keeps its own, eight lands at most; past that the one played
  least goes. A friend's link never writes over yours.

MIT licence. See `CREDITS.md`.
