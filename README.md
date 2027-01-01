<div align="center">

# Chalk

**A climbing game where you move every hand and foot yourself.**

Climb as hard as you can, with as little effort as you can.

### [▶ Play it in your browser](https://metalblueberry.github.io/chalk/)

Made for phones and touch screens. Free, nothing to install.

<img src="docs/banner.png" alt="A climber reaching for the next purple hold of a boulder, with a partner watching from the mat" />

</div>

## How it plays

The top of the screen is the wall. The bottom is your body: a card for each hand and foot, and a round control for your hips in the middle.

1. **Touch a card and drag**, from anywhere on it: that limb lets go and follows your finger to the next hold. A quick tap just lets go.
2. **Let go on a hold** to grab it.
3. **Drag the middle** to move your body: stand up, or get your weight over a foot. **Turn the wheel** round it to lean to a side.

There are no scripted moves. The game works out how hard each arm and leg has to work to keep you on the wall, and shows it in its colour:

| Colour | What it means |
|---|---|
| 🟢 Green | Resting. It recovers. |
| 🟡 Yellow | Holding steady. |
| 🟠 Orange | Getting tired. |
| 🔴 Red | Tiring as fast as it can. Move, or you will slip! |

So climb like on a real wall: long arms, push with your legs, and rest when you can. Your score is the effort you spent, and less is better.

## What is in it

- 🧗 **17 maps**, from a first easy wall to an 8a, with bouldering, auto belays and lead climbing on rope.
- 🪢 **Real rope work:** tie your figure 8, clip the quickdraws, ask your partner to take, and get lowered from the top.
- 🪨 **Holds that matter:** jugs, slopers, edges that only work one way, and tiny foot chips.
- 🤍 **Chalk and sweat:** hands get sweaty when they work hard. Chalk up, and leave your marks on the holds.
- 🎓 **Seven lessons** with your partner, on the walls of the gym, from your first steps to jumping and rope climbing.
- 👀 **Show me how:** stuck? Your partner climbs the route while you watch.
- ✏️ **A wall editor:** set your own routes, let the bot try them, and share them with a link.

## Pick your wall

<table>
  <tr>
    <td><img src="docs/wall-painted.png" alt="Pale wall with big painted shapes" /></td>
    <td><img src="docs/wall-folded.png" alt="Wooden wall with angled faces" /></td>
    <td><img src="docs/wall-night.png" alt="Dark blue wall" /></td>
    <td><img src="docs/wall-used.png" alt="Birch wall with chalk and shoe marks" /></td>
  </tr>
  <tr>
    <td align="center"><b>Painted</b></td>
    <td align="center"><b>Folded</b></td>
    <td align="center"><b>Night</b></td>
    <td align="center"><b>Used</b></td>
  </tr>
</table>

## For the curious

Chalk is plain JavaScript on a canvas, with no libraries and no build step.

- **Run it yourself:** serve this folder with any web server. On Windows, `start-server.bat` does it, and prints the address to open on your phone.
- **The rules:** [RULES.md](RULES.md) says how every move, hold, fall and rope action should behave. `poses.html` checks the benchmark poses against it.
- **The bot:** it plays the real game. Try it without a browser with `node bot/try.mjs pebbles 15`, or `node bot/try.mjs sampler 15 rope`.

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md). You may play, change and share Chalk for noncommercial purposes. Commercial use, including selling it, is not allowed.
