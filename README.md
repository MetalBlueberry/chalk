# Chalk
Chalk is a game about climbing.

The game is designed for mobile devices with a touch screen.
The goal is to reach a finish block using as little effort as you can, clipped into the auto belay or the rope; boulders need neither. The pencil button edits the wall; the layout is JSON and is saved in your browser. The controls focus on phisics stability and making good movements.

# Screen

It has to be divided in two parts, top displays the character that is climbing and the route, it should display roughly 2.5 the hight of the character and position the caracter in the lower part. 
Then the rest bottom of the screen is for the controls. it has to be divided in 4 places with a +, top is hands and bottomis feet, then right and left refer to respective limbs. Last controls fits in the middle of the screen, where the + crosses. this is the control for the body position. 

## Controls

When you tap one of the limbs, you start the movement of that limb. First you need to drag to the center of the +, then the character will release the limb and allow you to move like if you were moving a joystick. The idea is that every limb movement starts at the middle of the screen, so you always have the same freedom and you don't release by accident. The distance you can move depends on the body position. When you move your limb over a hold, you must show a visual indication that will allow the character to grab on release.
For the body control, it doesn't have to release anything, you can just tap the middle and position your body taking into account you limbs limit where you can move. If you have all 4 holds, when you move way from one (IE, a foot left bellow) it will show a visual indication of that limb being about to release and if you keep pulling, it will just release and the character will try to hold itself with the others.

## Holds

There are several kinds of holds: jugs, slopers, edges that load one way, and foot chips; some are big enough for two limbs.

## More

How every move, hold, fall and rope action should behave is in [RULES.md](RULES.md). `poses.html` checks the benchmark poses against it.

The bot that tries routes for you is in `bot/`. To run it without a browser: `node bot/try.mjs pebbles 15`, or `node bot/try.mjs sampler 15 rope`.

# License

[PolyForm Noncommercial 1.0.0](LICENSE.md). You may play, change and share Chalk for noncommercial purposes. Commercial use, including selling it, is not allowed.
