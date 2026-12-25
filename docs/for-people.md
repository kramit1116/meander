# What only a person can judge

Nothing here has been tried with real people yet.

## Try it

`npm ci && npm start`, open http://localhost:4173 on a phone or laptop, with sound on.

1. Play for ten minutes with one thumb. Did a lean feel like it did something, within a second or two?
2. At the sea, when the valley turns round: **did you know it was yours?** Could you point to a bend you made?
3. Listen to the tune of the whole river. Is it music, or a list of notes? Is it calm?
4. Ask a child where they would like the water to go, and watch whether they find a village that is there because of it.
5. Play a whole river. Where were you bored? Where did you want to stop and look?
6. Read the map. Do the names feel given by people? Would you print it?
7. Does the opening, among the snow and rocks, make you want to begin?

- The opening: before touching anything, what do they think they are looking at? Do they understand that the water is
  them? Do they find out how to lean?
- When the flock lifts, do they notice that it answers their lean?

## Sixty pictures a second

Not measured on real hardware: the build machine has no graphics card. Open the game with `?measure` at the end of
the address (for example http://localhost:4173/?measure&habit=swing&at=25&fast=4), wait ten seconds, and note the
four lines at the top left, the laptop or phone, and the browser. Do the same during the look back.

## Windows

The window is built and started once by the CI run on a Windows server. Nobody has played in it. Open `meander.exe`,
play a minute, close it, open it again: is your river there? Do "Save picture" and "Print" work from the map?

## Screen reader

With TalkBack or NVDA: begin, lean left and right, open the pause menu, open the map and read the list of villages.
Do the sentences come at a comfortable rate?

## Hindi to check

All in `src/shell/strings.ts`. The river is तुम and feminine ("तुम सागर तक पहुँच गईं।"). No line may give a gender
to the person who walks beside you and draws the map. Please read especially:

- the names people give (`NAMES`): फिर देर से, लेती-देती, सोया आईना, उसे मत जगाना, दुबली, बिन बुलाई
- the title of the map: "वह नदी, जिसे लोग कहते थे “…”"
- the three words that name a land (`src/core/seedwords.ts`)
- "तुम धुंध बनकर बर्फ़ की ओर लौट चलीं।"
- "नदी तुम्हारा इंतज़ार कर रही है। आगे बढ़ने के लिए छुओ।", "तुम्हारी और नदियाँ"
- on the first screen: "तुम्हारी नदी, साल 5 में", "तुम्हारी नदी, सागर तक पहुँची"
