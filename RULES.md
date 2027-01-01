# Chalk — Movement Rules

What counts as a good move and a bad move. Change a rule here first, then the code and its benchmark pose.
Each pose in `physics.js` has an id (P1…) and an effort label (Rest, Easy, Tiring, Hard, Very hard); `poses.html` checks them,
and the P poses appear in the game under the **?** button. T poses are test-only.

## Effort

Effort is the score: it only goes up and never ends the climb. A fall happens only when you lose your holds, usually because tired limbs slip.

How hard each limb works comes from the forces that hold you up (`strain.js`), not from a rule per position. The hands and feet
together carry your weight and keep you from turning over, shared the way that costs your muscles least. A limb's strain is the
share of its full strength in use, at its weakest part: elbow or knee, shoulder or hip, or holding on. The strengths are rough
human values, **not fitted to the poses**: if one feels wrong, change the overall `FITNESS`, or how fast limbs tire, before the
balance between the parts. The rules below are what should come out of it. Your weight hangs a little out from the wall, so your
hands always have to pull you in: that is what makes slopers and badly turned edges tire you. Always by the same distance: hips
close to the wall, drop knees and a flagging foot pressing on the wall are not there yet. The H poses show each kind of hold. The ? screen lists these rules for players, with its numbers taken from `strain.js` (`LIMITS`, `tireRate`).

| # | Rule | Checked by (pose) | Tuning |
|---|---|---|---|
| E0 | **Rest** is hips over your feet, legs straight, arms long. A limb using up to 25% of its strength recovers, the less the faster. Up to 35% it holds steady: it neither tires nor recovers. Above that it tires. A limb dangling free recovers. | P1; P2 | `GREEN`, `STEADY`, `LEVELS` |
| E1 | **A long arm is comfortable**, because the pull goes straight along the bones. A slightly bent one costs slightly more: there is no angle where it suddenly changes. | P6, P7, P14 | `elbow`, `shoulder` |
| E2 | More points of contact is easier: another hand or foot never makes a position cost more. | P1, P4, P6, T2 | |
| E3 | With no foot support the arms carry everything: tiring on two, and on one you also swing. | P10, P12 | `grip`, `swing` |
| E4 | A bent-arm lock-off with no feet is hard. | P13 | `elbow` |
| E5 | A foot that cannot push down on its hold carries nothing, and stays green. | T2 | |
| E6 | A high, deeply bent leg is not too bad while the other foot shares the weight. Once you stand up on the bent leg alone, it is hard. | P5, P11 | `knee` |
| E7 | With one foot, the further your hips are from it, the harder. | P8, P15, P16, P17 | |
| E8 | Swinging out past your feet (barn door) moves weight from your legs to your arms. On long arms it is bearable; bent ones soon go red. | P9 | `swing` |
| E9 | Every hand move made with no leg helping costs a burst of effort, so moving fast does not make arms-only climbing cheap. | in game only | `campusMoveCost` |
| E10 | With one hand and one foot, both arm and leg long is best. A bent leg under your weight is what costs most. | P6, P14, P18, P19, P20 | `knee`, `hip` |
| E11 | A foot left well above the hips (they dropped below it) tires very fast and soon comes off, the higher the faster. | | `footMaxAboveHip`, `highFootTireRate`, `highFootTireGain` |
| E12 | With no hand on, feet on holds keep you up only for a while: this stands for your equilibrium, for on a real wall it is hard to stay on with only your feet. Hips over the feet, one leg straight and no strain last several seconds; a usual stance a second or two, and bent, strained or off balance under a second: just enough to let go of the last hand and move to the next hold. One foot is worse than two. Then you fall, or the rope catches you. | in game only | `noHandDrainSlow`, `noHandDrainFast` |
| E13 | The card of a limb that tires says **why** (bent arm, bad angle, slippery hold...) and **what would help**. A hip move is only advised after trying it out: it must clearly ease that limb without making another one the new problem. | | `WORTH`, `TRY` |
| E14 | A bent arm pulls out, away from the body (a gaston), with about two thirds of the strength it pulls in with (a side pull). | H4, H5 | `turnIn`, `turnOut` |
| E15 | **Mistakes cost time, not the climb.** Tiring grows evenly from 35% strain to 69%, and from there on it is as fast as it gets, which still leaves about 6 s. Recovering is slower: about 15 s from spent to fresh in a perfect rest, longer in a merely good one. | P1, P13, P18 | `STEADY`, `FULL`, `TIRE_MOST`, `RECOVER`, `wallRecovery` |
| E16 | Where the angle matters, a thin **arc** shows as long as the limb is on the hold, and a line from the hand or foot to it: the way you load the hold now, in the colour of how well that works. On an edge, green (to 31° off its way) is where it holds much like a jug, and yellow (to 90°) gets poorer until it is like a sloper; outside, where the line turns red, you load it backwards. A foot on a sloper that is no edge has a narrow one that always points down (15° and 40°): pushing sideways, it slips. | H9, H10 | `ANGLES` |
| E17 | The body stays where you put it while your limbs are fresh and at ease. The harder or more tired the worst one is, the more you sag and drift towards the middle of your holds. | P1, P18 | `driftFresh`, `driftSpent`, `gravitySagRate` |
| E18 | A limb has one of four solid **colours**, for what happens to it right now: **green** recovers, **yellow** holds steady, **orange** tires, **red** tires as fast as it can. A limb held in the air is yellow. Whatever else tires it counts too: a foot too high, legs with no hand on. Its **shaking** is how little it has left, starting at about a third spent. The bar on its card is the stamina left. | | `steadyMax`, `fullMin` |
| E19 | **You are heavy.** A bent arm that needs more than all its strength holds for 0.4 s, and then gives way: you sink, the faster the more it is over, until the arm is long. Your finger on the body does not stop it. So with no feet to help you can pull hard and grab, best with the other hand already posed under its hold (C6), but not stay up there. The moment comes back while the arm is long or has less to do. Red alone does not mean it: that starts at 69% of its strength, this at 100%. Overloaded legs do not sink. | in game only | `giveDelay`, `giveSpeed` |

## Technique taught

The lessons (`tutorial.js`, T1) teach it by doing. The **?** screen explains the colours, the holds (tap one to see its other designs), the line on an edge and how to save effort, with the numbers folded away, and keeps still drawings of positions as a quick reference.

## Body limits

| # | Rule | Tuning |
|---|---|---|
| B1 | Elbows and knees don't fold flat or jump from one side to the other. A knee points outwards, or up when the foot is far out to a side or crossed over: it never sags below the leg. | `minElbowDeg`, `minKneeDeg`, `bendHysteresis` |
| B2 | A foot can't be lifted much above the hip while you move it. | `footMaxAboveHip` |

## Controls

| # | Rule |
|---|---|
| C1 | Drag a limb to the center and it follows the finger immediately, with no dead zone. The first movement releases it. Limbs only, not body control. |
| C2 | Releasing the body control grabs: a free foot very close to a reachable hold or the mat plants, and a limb left in the air (C6) takes the hold it is on, even a full one, which swaps it with the limb there (C5): you only pose a limb to grab something. A hand that is only dangling (slipped, snapped, out of the chalk bag) never grabs. Holds about to be grabbed light up while you drag; before that, the hold a posed hand or foot is nearing shows a dashed ring, wide and faint at first, that closes in as it gets there (`holdSightRadius`). A limb left in the air may stretch 8% past its reach to grab, the same as when you let go of the limb itself (`grabStretch`). A ring that stays dashed on the hold means it is out of reach: move closer. |
| C3 | On the mat, dragging the body far sideways walks along the wall, faster the further you drag. |
| C4 | Pulling the body up peels the first foot off easily. The last foot holds and stops you at the top of your reach; it only comes off with a harder, deliberate pull (a pull-up), though pulling straight up it still goes before your hands do (`lastFootStretchRatio`). A foot pulled off is not replanted while you drag out of its reach. The last hand is the same: it takes a harder pull, but it does come off, so you can let go of it for a posed hand to reach a far hold. A long body drag counts for more, so you can pull to any side. When something you pull on lets go, the body does not spring after the finger: it goes on towards it at the pace it had (`catchUpSpeed`). |
| C5 | A hold takes one limb (a big one more, see G5). Grabbing one that is full, with a hand or a foot, releases whatever was there. One exception: a foot never takes the hold of your only hand, neither dragged there nor on a body drag. |
| C6 | A limb let go in the air keeps its position from the shoulder or hip instead of dangling, and moves with the body, so a body drag can carry it further than it could reach. Holding it there is a light job: it costs a little effort, more the further it is from where it would hang, but the limb neither tires nor rests, so it shows yellow. A posed limb shows **STOP POSE** on its button; a tap there lets it hang (C9). Grabbing keeps the tiredness (`poiseEffortDrain`, `poiseMinStrain`). |
| C7 | Breaking the pose of a hand that holds something lets go of it; its button then says **LET GO**. A cord is pulled up (F2a), a quickdraw falls to the mat and is gone after a few seconds (`litterTime`), and the rope end falls, for your partner to pick up again. In lessons the cord always goes back. |
| C9 | A tap on a limb's card makes it let go and hang: of its hold, even the last one, or of its pose and what it carries. A foot on the mat stays there. Only a quick tap counts: holding the finger down for longer, or starting to drag and changing your mind, does nothing. | `tapTime`, `tapSlack` |
| C10 | Dragging the wall looks around, and pinching it (or the mouse wheel) zooms, out far enough to see a whole long route. It never moves you, and the climb goes on meanwhile. The view stays there until you touch the controls or tap the wall, and then goes back to you; that touch never lets go of a hold (C9). In the editor's test mode a tap on the wall still places the climber. Not while watching a climb, nor while walking to a lesson. |
| C8 | One tap presses one button. The yellow buttons count the moment you press, and a button that shows up under your finger takes nothing from that tap. For a moment after a yellow one, no button takes another tap (`doubleTap`). |

## Finish and auto belay

| # | Rule | Tuning |
|---|---|---|
| F1 | On auto belay (on rope, see RP14; on a boulder, BL1), a hand on a finish block shows the time and effort so far. The climb goes on: the route is not done yet. Back on the mat without having clipped, the message goes away and the next go starts fresh. | |
| F2 | Each auto belay cord waits with its clip near the mat. A free hand takes it by resting on the clip for a moment; bringing it to the waist hooks you in, and you climb with it. Until you hook in, that hand keeps the cord and cannot grab a hold. To put it back, take it to where it waited and let go there. | `cordReach`, `cordDwell`, `belayClipY` |
| F2a | Let go of the clip anywhere else (C7) and the cord is pulled up to its device, out of your way. To get it back, tap **GET THE CLIP!** on the mat, or climb up and take it there. It is also down again when you come back from another map, or pick this one in the list. | `cordUpSpeed`, `cordDownSpeed` |
| F3 | The route is done, and time and effort stop, once you touch the finish clipped into the belay above it. Another route's belay does not count. Clipping in after touching it does not count: touch it again. The clock keeps running from the mat. The score shows once you are back on the mat, lowered or climbing down. | |
| F4 | Hooked, nothing lets go by itself. When no hand holds and no foot is on the mat (you let go, or slip), the belay lowers you at once. Before the finish you land still hooked and carry on. Not hooked, your feet hold you as in E12, then you fall, and the screen says YOU DIED. | `lowerSpeed` |
| F5 | Auto belays are placed in the editor (**✎ → Route → Belay**). A saved wall that never had any gets one above each finish. | |
| F6 | Unhooking only works standing on the mat: hold a hand at the waist for a second and it takes the cord, which you then put back (F2). A small steel eye on the wall always shows where the cord waits; while a hand holds the cord, a ring marks it too. The belay ties on above the chalk bag, and we see the climber from behind, so the cord is drawn behind the body. | `harnessRise`, `unhookTime` |

## Falls

| # | Rule | Setting |
|---|---|---|
| D1 | A jump never kills: you do it on purpose. Slipping, or any other fall you did not choose, kills without protection from more than 2.4 m (your highest hand or foot): you are not ready to land. With **Deadly falls** off in the settings (or **It is just a game, disable this** on the YOU DIED screen), no fall kills: you land as in D2. For the recording nothing changes: that go still ends there and cannot be saved. It is on at first, and remembered on this device. | `deadlySlip` |
| D2 | Otherwise you land on the mat and nothing is lost, but your legs get sore, more the further your hips drop, and recover slowly while you stand. A jump only starts to hurt from a drop of 1.3 m and is at its worst at 2.6 m; a slip hurts from 0.2 m, and most from 1.2 m. | `hurtJump`, `hurtSlip`, `soreRecoveryRate` |

## Rope climbing

Standing below a route with bolts and an anchor, ask your partner with **Rope, please!**, and send them off with **No rope, thanks**; the auto belay cords are pulled up while the rope is out. Bolts, anchors and belays are always on the wall, but only the ones you are using work, and only their end says FINISH.

| # | Rule | Setting |
|---|---|---|
| RP1 | The belayer keeps up with you along the mat without shadowing you: they stand anywhere between about 0.75 m from you and the edge of the screen (on your right, or your left where the wall ends), stay put while you climb nearby, take a moment to follow when you move on, and shift a little now and then. Once the rope is clipped through a quickdraw they stay close to the first one instead of following you along the wall — on a long traverse most of all. The same holds in a replay: whoever is belaying stays by the first quickdraw. Whoever stands on the mat (belaying, teaching or watching) faces the wall with the same body as the climber, drawn a little lower because they stand further back. The belayer's rope always runs from the waist to the right hand: the left stays by the waist, the right hangs relaxed. | `belayerSpeed`, `belayerStroll` |
| RP2 | A free hand takes the rope end from the belayer's hand and keeps it (until you tie in they stand by you, holding it out; they walk in from off screen, and walk off when you put the rope away); taking it back and letting go there returns it. Bringing it to your waist asks you to draw a figure 8 in one stroke. | `ropeReach` |
| RP3 | A bad 8 gives no warning from the game: it looks tied, but will not hold. Untie (RP4) to draw it again. Your partner comments on every knot in the same speech bubble, approving or doubting it, and shouts about a bad one once you climb on it. | |
| RP4 | Untying only works standing on the mat: hold a free hand at your waist. | |
| RP5 | Each hand takes a quickdraw from its own side of the waist by holding there. Come back to hang it up again. | `drawTakeTime`, `drawReturnTime` |
| RP6 | A hand with a quickdraw or the rope cannot grab holds. | |
| RP7 | A quickdraw hangs on a free bolt the moment a hand brings it there, by dragging the hand or the body. | `boltSnapRadius` |
| RP8 | Tied, with a quickdraw or anchor nearby, a free hand takes the rope at the waist. Holding it there clips it. Lift the finger and the arm stays posed with the rope, and clips when your body brings it there. Let go at the waist, or tap **LET GO**, to drop it. With no slack (after **TAKE!** or a catch) there is no rope to pull up. | `clipTime` |
| RP9 | With no hand on and no foot on the floor or on a hold (see E12), the last clip catches you. You drop at least a little, plus twice your height above the clip; being off to its side counts as rope out too. However long the drop, if the rope stops you in the air you are fine. Only if you would reach the mat first, or with nothing clipped, you hit the floor (D1). | `catchSlack` |
| RP10 | A badly tied knot gives way as soon as it takes your weight; the fall follows D1. The rope runs out of every quickdraw and you start again from the mat; the quickdraws stay up, to clean as usual. | |
| RP11 | Sitting on the rope you rest fully: no effort, no slips. With nothing held you cannot pull yourself up: your weight stays at the end of the rope and you can only swing. | |
| RP12 | Climbing normally the rope does nothing, and the only shout is **TAKE!**. It holds you if your last clip is above your waist, and drops you if not, even with an earlier one higher up. | |
| RP12a | Held (after **TAKE!** or a catch), the rope stands in for your hands: feet stay on, and with nothing you hang. The belayer takes in what you gain and gives none back, so there is no rope to clip with. Only **SLACK!** takes you back to normal. | |
| RP13 | Hanging, the button is **LOWER ME!**; held but still on the wall, it shows above **SLACK!**; on the way down it is **STOP!**. | `lowerSpeed` |
| RP14 | Clipping the rope into an anchor finishes the route: that is where time and effort stop. On rope the finish hold is a hold like any other, and a route needs none. Only if the rope is still through the anchor from your last go, touching the finish hold ends the climb. Being lowered to the floor after that shows your score. You stay tied in and the quickdraws stay up until you remove them yourself (RP4, RP15). | |
| RP15 | A free hand held still on a quickdraw for a while takes it off and frees the rope from it; hang it back on your waist (RP5). The one you are hanging on stays. | `cleanTime` |

## Sweat and chalk

| # | Rule | Tuning |
|---|---|---|
| H1 | Holding on wears off the chalk, the harder the hand works the faster. While any is left the hand is as good as dry. Only then does it get sweaty, over the same time again. Resting does not dry it. The hand is white with chalk and fades to skin; drops show sweat. | `sweatRate` |
| H2 | A sweaty hand tires faster, up to twice as fast, so it slips sooner. Grabbing is no harder. Feet don't sweat. | `sweatPenalty` |
| H0 | A hold behind your waist, or behind a hanging quickdraw, shares the spot with it: lift the finger to grab the hold, or keep it still and the hand chalks up, takes a quickdraw or rope, or unhooks. Having done that, lifting there leaves the hand posed, not grabbing. | |
| H3 | On the wall or on the mat, drag a free hand to the chalk bag, low at the back of the waist, and it gets chalk for as long as it stays there: first the sweat dries, then the chalk covers the hand. A soaked hand takes about a second to be full, a less used one less, and leaving early keeps what it got. The ring shows how chalked the hand is, and **CHALK!** shows once, when it is full. "Show me how" (M6) follows the same rule. The belay and the rope come off just above it, each with its own circle. | `chalkTime`, `chalkSnapRadius`, `chalkDrop` |
| H4 | Nothing chalks your hands for you: back on the mat, climbing down, lowered or after a fall, they are as sweaty as they were. Only picking a map, also the one you are on, gives you fresh chalked hands. | |

## Holds

A harder hold pushes the limb towards red, which also costs effort, tires it and makes hands sweat. Grabbing is never harder. Shapes within a type only change the look (`holds.js`).

| # | Rule | Tuning |
|---|---|---|
| G1 | **Jug:** easy from any direction. A thick lip rolled over the top, and the rock scooped out under it. | |
| G2 | **Sloper** is not a kind of its own: any jug, edge or foot chip can be one, and is then smooth all over, with no lip. There is nothing to hook, so a hand holds with less than half its strength, whatever the angle; on an edge that comes on top of the angle. Feet stand on it like on any other, but hold only half as much sideways. | `SLOPER`, `SLICK` |
| G3 | **Edge:** loads one way (or both opposite ways), turned to any angle. What counts is the way you really pull or push on it: as good as a jug that way, like a sloper straight across it, and only friction backwards. Fingers stay hooked, and can pull you in to the wall, only while you load it its own way. **Upside down it is easier below your head than above it:** full help below the shoulders, none from the top of the head up. Your body shifts weight to other limbs when it can. | `EDGE`, `HOOK`, `HOOK_LOW`, `PULL_OUT` |
| G4 | **Foot chip:** feet only, drawn tiny. | |
| G5 | **Big** (jug or edge): has two grab points along it, and takes a limb on each; a big two-way edge has two on each side, four in all. All show as you come near, and you get the closest one, whether you drag the limb there or bring it with the body. If a limb is already on that one, it moves over to a free one, on the same side if it can; if all are taken, the one there lets go. Every other hold takes one (C5), a small two-way edge too. | |
| G6 | **The grab point** is where you would really hold on or stand: over the lip of a jug, on the lip of an edge, on top of a chip. Hands turn with the lip of an edge, and stay upright on anything else. A foot on an upside-down edge stands on its plain side, which is then on top. | `spotsOf` |
| G7 | **Turning:** an edge turns to any angle, which changes how it holds. Any other hold only tilts, up to 45° to each side: that changes its looks, and puts one hand higher than the other on a big one. Turning a whole selection in the editor turns its edges along, and the other holds keep how they stand; with one hold selected, that one turns. | `turnOf`, `MOST_TILT` |

## Routes

| # | Rule |
|---|---|
| R1 | The wall is data (`level.js`), edited in the game with **✎**: blocks of any colour, finish blocks, free-placed text labels and the start spot. The board is sized to what is on it, plus a margin. A climb is scored from leaving the floor until its end: the finish block on auto belay (F3), the anchor on rope (RP14), both hands on the finish on a boulder (BL1). A block moves only once selected; editing has zoom and undo. The colour you place shows beside the palette: tapping a hold takes its colour, and tapping it lets you mix one of your own, which also changes the selected hold. The palette itself never changes; after it come the last three colours that are not in it, of holds you picked or mixed by you. Reloading the game while editing or testing brings you back to the same map, page and spot (undo starts afresh). On the **Select** page you take many things at once, to move, copy, paste (also into another map), flip, rotate, recolour or delete them together; edges turn with the block. It has four tools, and a drag anywhere does only what the chosen one says: **Pan** (the first one), **Select** (a box), **Move** and **Rotate** (steps of 5 degrees; its buttons turn 15). With Pan and Select a tap adds something or takes it out. The current colour is always that of what is selected, a rainbow if there are several, and tapping a colour gives it to everything selected. Move and Rotate need something selected. Two fingers always scroll and zoom. With Rotate, a yellow cross shows what it turns and flips round: the centre of mass each time you choose Rotate, until you drag its knob (it sticks to holds; tap the knob to put it back). The editor has these other pages: **Holds**, **Route** (start, finish and gear) and **Map**. The Route page shows whether the map can be climbed as a boulder (a finish with no belay or anchor over it), on auto belay (one over a finish) and on rope (bolts and an anchor), and says what is missing; the icons in the list of maps follow the same rule. Testing uses the gear the map has: the rope if there are bolts and an anchor, else the auto belay. With both, **Use rope** in the test bar chooses, and it does not change what you climb with outside the editor. |
| R1a | The wall ends 1.2 m past the last thing on it, at both ends: you see its edge, painted grey, and the rest of the gym behind. You cannot climb or walk past it, and neither can your partner: they come and go on the open side. The editor does not show it, for there the board grows with what you add. |
| R2 | Every built-in route can be climbed without jumping, with at least one foot on for every hand move. Red is hard because it needs extended arms and legs, never because it leaves you hanging from your hands. |

## Ideas and open questions

- Flag: the free leg now counts in your centre of mass, so it is a counterweight. In real life the foot also presses on the wall, which is not there yet.

Note moves that feel wrong here, with what you did and what you expected.


## Boulders

| # | Rule |
|---|---|
| BL1 | A finish with no anchor or auto belay over it is the top of a boulder: no security. Only both hands on it stop the clock, so it has to be a Big hold: a smaller one has no room for two and cannot be topped. Hooked to a belay it does not count. Roped and auto belay climbs keep their own finish (F3, RP14). |
| BL5 | Tape marks the start of a boulder: one strip for each hand the hold takes. It touches the hold and turns with it, as the FINISH tag does. Once your hands are on the taped holds (one on each, or both on a hold taped for two) and both feet have left the mat, the climb starts: time, effort and slips count from zero and the climber says so. It ends with BL1. One hand on tape is not a start: a boulder needs tape for both, on two holds within 2 m or on one Big hold. |
| BL6 | A boulder topped without that start does not count and is not recorded. With no tape for both hands, or a finish that is not Big, the map does not work as a boulder: the editor says what is missing. |
| BL7 | In the editor you place the holds first and then mark them, on the **Route** page. **Start**: tap a hold for one hand, again for both hands if it is Big (others have no room for two), again for none. **Finish**: tap a hold, and again to take it off. A map can have any number of starts, finishes and anchors, of any colour: you start on taped holds of the map and top any finish of it (BL5, BL6). A foothold can be neither, and a hold cannot be both. A tap that cannot be done says why. |
| BL2 | The route is sent once you are back on the mat alive. A top higher than `jumpHeight` means climbing down first. |
| BL3 | With no rope or belay, **JUMP!** shows when every hand and foot is at or below `jumpHeight`. A jump from low down lands softly; the higher, the more it hurts your legs (D2). |
| BL4 | A boulder that has to be climbed down has a few big holds in another colour (white) beside it. Only the beginner boulder goes straight up. | 

## The light board

A built-in map (`lightboard.js`, `maps/light-board.json`): a boulder wall with a fixed grid of 323 holds and 153 small ones for the feet, each with a light. You can hide it, but not edit or copy it. Everything not said here is as on any boulder (BL1-BL6).

| # | Rule | Tuning |
|---|---|---|
| LB1 | The lights say what a hold is for: cyan for hands (feet can use it too), orange for feet only, green for the start and magenta for the finish. Standing on the mat with both feet, tap a hold to go through them in that order, and then off. The small ones are for feet only: orange or off. At most two starts and two finishes. Once you leave the mat they stay as they are. | `LIGHTS`, `TAPS` |
| LB2 | The clock is that of a boulder (BL5, BL1): both hands on the start, both feet off the mat, and it runs until both hands are on the finish. One start or finish takes both hands, however small it is; with two, it is a hand on each. | `shared` in holds.js |
| LB3 | Only lit holds can be grabbed, and orange ones only by feet. | |
| LB4 | Beside the board, **TODAY** lights the route of the date, the same for everybody and every year, **RANDOM** another one, **ROUTES** opens the menu (LB9), and **ALL OFF** puts the lights out. A route sets its tilt too; you can turn the dial afterwards. There are 366, one for each date, easy, medium and hard, with few holds, far apart: some need harder tricks such as swapping hands or cutting loose. Most starts can be held standing on the mat. A few are higher on purpose: step or jump up to them from a foot. The board opens as you left it, lights and tilt, also on another day; the first time, with the route of the day. | `lightroutes.js` |
| LB5 | Once you have topped it, every hold works, lit or not, to climb down until you can jump (BL2, BL3). | |
| LB6 | The dial beside the board sets how far it leans over you, from 0° to 70° in steps of 5°. Bring a free hand to it and go round with your finger: the hand turns it until you lift. Only from the mat. | `TILT` |
| LB7 | Leaning over, part of your weight pulls you straight out from the wall, and your feet carry less of it. How much a hold minds depends on how well it holds you in: slopers go first, then edges, and jugs last. Only half of the lean counts, for the holds of a board are shaped for it: at 40° both hands rest on jugs, and edges slowly tire you. Standing on the mat it makes no difference, nor with only your feet on (E12). | `lean`, `TILTED`, `PULL_OUT` in strain.js |
| LB8 | Times and recordings belong to these lights at this tilt: change either and it is another route. | `mapHash` |
| LB9 | The menu of routes, also under the yellow **Routes** button on the mat, has all of them, with a small picture and how hard they are, and the ones you saved. Search by name, level or tilt, or show one level. Save your own lights with a name there. Lights you did not save are kept as "Not saved" when another route goes on, until the next time. The label on the mat below the board says which route is on, and its tilt. | `lightmenu.js` |
| LB10 | A route can be sent as a link: it carries the lights, the tilt and the name, never a recording. Opening one puts it on the board and adds it to your routes. | `encode` |
| LB11 | The more the board leans, the longer the shadows under its holds, the darker the board, and the more shadow it throws beside and below it. The lights shine by themselves: no shadow makes them darker. | `shadowOf` |

## Marks on the holds

| # | Rule | Tuning |
|---|---|---|
| MK1 | Every grab leaves a mark, only for the looks: white from a hand, fainter the less chalk is on it and none without, and black specks from a shoe. | `MARKS` in holds.js |
| MK2 | Each place on a hold (each side of a big one, each lip of a two-way edge) keeps its last 15 marks, of hands and feet together, the newest on top. One more takes the oldest away. Each one is faint, so the holds you use most slowly turn white. | `MARKS.most`, `MARKS.chalk`, `MARKS.rubber` |
| MK3 | They stay until you brush them off (MK4), also when the game is closed: the more you play, the more there are. They are kept on this device, never with a map. Climbs you watch leave them too. The editor shows the holds clean. | |
| MK4 | Three brushes hang on the wall, in a place of their own (M12), at first beside the first built-in boulder: two on a long stick, one a bit longer than the other, and a small one (MK7). Drag a free hand over it and lift the finger: the hand holds it at that spot. Do the same with the other hand. A tap on a hand's card lets go (C9), and you can take it again anywhere along the stick. Clips on the wall always show the place of each, and turn green when letting go would hang it up there. Let go with the last hand there and it hangs up again; anywhere else it falls flat on the mat. Crouch (drag the body down) to pick it up. Starting over puts it back in its place. | `brushReach`, `brushLowReach`, `brushStoop`, `brushHomeReach` |
| MK5 | One hand carries the stick as it is. With both, it always lies along your two hands: the one you move takes it along, and the other guides it while it slides through. Push the lower hand up and the brush goes up; move it aside and the brush swings to the other side. Moving or walking takes it all with you. A hand on the stick cannot grab, chalk up or clip, and it is a posed arm like any other (C6): yellow, and it does not tire. | `brushes` |
| MK7 | The small brush is for one hand, always brush up, and leaves the other free: it works on the mat and while you climb. | `brushes` |
| MK8 | On a piece of wall of their own (M12), at first near the left end, hang things to train on: a wooden board, wooden balls, and two columns of bars, thick ones that hold like a jug and thin ones that are as hard as a sloping edge. They hold, tire you and take chalk like any hold, but belong to no map: there is nothing to win and no clock. (`boards.js`) | |
| MK9 | A climbing rope hangs in a place of its own too, at first at the left end. Hands and feet take it almost anywhere, and knobs let your feet stand on it. With nothing else under you it swings with you: move your body to a side to push it that way. Higher up it is a shorter, quicker swing. Let go and you fly on the way it was going. Falls are as on any hold (D1, D2). | `swingPush`, `swingMost`, `swingCalm` |
| MK6 | Each time the brush comes over a hold it takes off one mark, the newest. Come back over it for the next one. | `brushSize` |

## Maps

| # | Rule |
|---|---|
| M1 | The wall is every loaded map side by side, in list order, close enough that standing at one you see the first holds of the next, unless the one you are on is wide. A climb that uses holds of the map next door is not recorded. The first map gives the start; the arrows travel between them, and picking a map in the list goes to the start of it you are on (M13). |
| M13 | Nobody teleports around the gym: with the arrows, from the list of maps or to a lesson, you walk along the mat at a normal pace, with your partner if they hold your rope. When it is more than 6 m away the way is cut, as in a film: you walk off, the view goes dark with the name of the place on it, and you walk the last 2 m. From up on the wall it goes dark at once. Tapping an arrow again on the way goes one map further, and you jog, twice as fast, for as long as you keep tapping; when what is left is more than 12 m, the view goes dark at once and you are there. You only appear somewhere when the game opens, where you last stood, and when the wall itself changes. |
| M2 | Built-in maps (`maps/*.json`, one route each) are read-only and update with the game. They load before you can play. If that takes more than 2 seconds you start with the ones from last time, and the new ones show the next time you open the game: the wall never changes while you climb. Each file carries its own best recordings, on rope and without, so a map is one piece. To edit one you are asked to make your own copy; the built-in stays. They can be hidden from the wall and put in any order, but not deleted. In the list they are blue, yours are not. The list says which maps you have climbed: only climbs recorded on this device count, not the ones that came with the game or with a shared map. Icons say how a map is climbed: rope if it has bolts and an anchor (RP14), auto belay if a finish has a belay over it (F3), boulder if a finish has neither, is Big, and there is a start for both hands (BL1, BL5). A map can have several; one that is not finished yet shows as a boulder. A map needs no finish; it just cannot be completed. |
| M12 | The climbing rope, the hangboards and the brushes have rows in the list of maps: drag them to any place between the maps, hide them, or tap one to go there. They cannot be edited, copied or shared: there, and at the light board, the button to edit the wall is off. With everything hidden there is a short bare wall to walk on, and the list brings things back. (`GEAR` in maps.js) |
| M3 | Your maps are saved in the browser. Add one blank, as a copy, from text, from a link to its JSON, or from a share link. A link opened during a lesson or while editing waits until you are done. While editing one, tap its name to rename it; recordings are kept. |
| M4 | Every map carries both its auto belays and its bolts and anchors; rope or belay is your setting for what you see. On a map without both bolts and an anchor your partner walks off, taking down any gear left behind, and comes back when you return to a route. If you are tied in they stay until you untie. |
| M11 | The settings button holds the sounds, whether falls can be deadly (D1) and the look of the wall: Painted, Folded, Night or Used. The look is yours, for the whole game and remembered on this device, not part of a map. It never changes how you climb. (`walls.js`) |
| M10 | You can ask the bot to try a route: **Bot** in the editor's test mode, or **Ask the bot** under each route of "Show me how". It plays the real game out of sight, on a wall with just that map, six attempts at a time. Its screen lists every attempt, the ones that topped and the ones that did not, and you can watch any of them and come back to the list. The best is the one that looks most like a person's, and each shows how much (M10a). **Try 6 more** adds six other attempts. It never says a route is impossible, because it does not know every trick (it cannot jump). Its screen shows how it is going to climb, **On rope** or **On auto belay**, and you can change it there; each has its own attempts. It starts with the way you climb yourself. Rope needs bolts and an anchor over the finish, and the auto belay a belay over it; if only one is there it uses that and says why, and a boulder it climbs without either. On rope it starts under the first quickdraw and follows them in order to the anchor, however the route winds; on an auto belay it goes straight up to the finish, and on a boulder from its start to its finish. It may go past a quickdraw, but never the first, and only if the one before would still catch it after a short fall (3.2 m at most); if there is no safe way on, the attempt ends there and says so. Attempts are forgotten when the game is closed, unless you save them. Only ones that topped can be saved. A saved one is marked **by the bot**: it does not count as climbed by you, but it does show that the route can be done, and goes along with the map if no person has climbed it. (`bot.js`, `bot/`) |
| M10a | The bot climbs like a person as long as it can: feet on, hips still when the next hold is in reach, high steps only with two good hands, no lines that tire it out, and a rest or an arm shaken out before what is hard. Only when it sees no way on does it let a foot hang, swap hands or hang from its arms, and then goes back to climbing like a person. How real a climb looks is worked out from its recording alone, 0 to 100: cutting loose, hips that swing out and back, limbs that wave about or go back down, feet crowded on one hold, crossed limbs, arms at their limit and slips all take some off. (`bot/real.js`) |
| M9 | On the mat with quickdraws up or the rope clipped, a CLEAN IT! button has your partner take them all down. |
| M8 | The game opens where you last stood. |
| M5 | A climb is one go: from the mat, up, and back to the mat. The clock, the score and the recording all belong to that go, so the time and effort saved are the ones you see. The clock runs from when both feet leave the mat (BL5 on a boulder) until the finish; the recording also keeps tying or clipping in before it, and the way down after it. If the go reached a finish, the score that shows back on the mat has **Save attempt** and **Discard**, and either one closes it and leaves you there, still tied in on rope. There is nothing to save if you died on the way down (or would have, with deadly falls off) or picked a map in the list before getting back to the mat. One go proves one finish, the first. More than 10 minutes of movement is too long to record, and you are told so. Quickdraws or clipped rope left up from an earlier go mean it is not recorded: your partner says so when you reach for the first hold, and CLEAN IT! (M9) fixes it. It counts only for the exact map it was made on: any change to a hold, bolt, anchor or auto belay ends it, even one it never touched. Names, labels, pictures and the start spot do not count. Before you edit a map, the game warns if that can end climbs of yours that no other map has. They are deleted when you finish editing a changed map; undoing the change first saves them. The game's own climbs are never deleted, only hidden. Sharing or loading a map with unclimbed routes warns but does not forbid. A shared map carries the climb of each route that took least effort on rope, and the one without; sharing from "Show me how" carries only the chosen one. Built-in maps come with those climbs; any others are yours and stay on your device. |
| M7 | Topped and clipped to the auto belay, a JUMP! button lets go, and the belay lowers you. |
| M6 | "Show me how", the yellow button at the bottom right while you stand on the mat, plays a saved climb of the map you stand on: your partner climbs, and on rope you hold it. Your quickdraws and clipped rope come down first, as with CLEAN IT! (M9), so you come back to a clean wall, still tied in or on the auto belay if you were. Nobody teleports: they walk in from off screen (on rope, from beside you) while you step back and aside, climb once, and walk away while you go back to your place. The climb looks as when you do it: the holds light up, the arcs, colours, shaking, sweat, limb cards, height and effort all show, and the effort ends at the one it was saved with. How tired each limb is is worked out again from the movement; standing still is not recorded, so it can look more tired than the climber was, but it never slips. They start with fresh chalked hands. **Back to my climb** brings them down early; a second tap skips the walk. Test mode records nothing. |

## Editor

| # | Rule |
|---|---|
| ED1 | With a block, bolt, anchor or belay selected, a drag anywhere moves it. Tap empty wall to let go, then a drag scrolls. Two fingers always zoom and scroll. |
| ED2 | A selected hold turns only when dragged by its handle. **Sloper**, beside **Big**, is a switch for any kind of hold. |

## Grabbing

| # | Rule | Tuning |
|---|---|---|
| GR1 | Dragging a hand or foot, a nearby hold shows a dashed blue ring round its grab point, closing in as you get nearer. Once it is solid green, lifting the finger grabs it: always the closest one, from 20 cm, the same as when you let go of the body (C2), because a thumb rolls as it lifts. That goes for a full hold too, which then swaps (C5), and for the one the limb just left. Only from 10 cm does the hold pull the limb in. A foot closer to the mat than to the hold goes on the mat. | `holdSnapRadius`, `holdGrabRadius`, `holdSightRadius` |

## Lessons

| # | Rule |
|---|---|
| T1 | Your partner teaches one action at a time, on the walls of the gym (T2), and lights up what to use. Every control still works, so you can try things, and **JUMP!** works as anywhere else. Seven lessons: **1** basics on a belay and **7** rope climbing, on First Steps; **2** balance, the kinds of hold, straight arms and resting an arm, on the Playground; **3** a valid start and finish, on Pebbles; **4** swapping hands and feet, on The Cave; **5** posing, and moving the body until the feet let go, on Pendulum; **6** jumping, on Leap: one foot pushes you up with no hands on, and never leaves the wall before a hand has the next hold. In lesson 2 your partner climbs next to you, on a section with the same holds, and shows each step over and over; each step waits for **Next**. They move like a climber, one hand or foot at a time and never without a hand on, and the same rules as yours give their colours, arcs and lines. For your free climb at the end they jump down and wait on the mat. The camera keeps both of you in view. In every lesson the top bar shows only the effort and the height: its buttons, the map's name and the arrows are off. The climbing is the same as in the game: you sag, tire, slip and fall. You are meant to try, fail and come back. The only difference is that no fall is deadly, so nothing stops you from going again. Nothing is saved or recorded. Lesson 1 is offered on the first visit only: skipping it or leaving it halfway marks it as done. In lessons 4 to 6 your partner goes first: they climb it once while you watch from the mat, a real climb filmed in the game (`lessondemos.js`), and **My turn** skips it. Whenever you stand on the mat, **Show me** repeats it. After finishing one, the **?** button calls for attention until pressed; the **?** screen replays them or resets them. No lesson starts while a map is open in the editor. |
| T2 | A lesson's map comes back to the wall if you had hidden it. You and your partner walk there together (M13). Lesson 7 puts the rope out; in the others the auto belay cords are down, also if you climb on rope. Nobody puts you back either: come off and you climb up again from the first hold, each step passing as soon as you have done it. If you landed too far from the start, your partner first asks you to walk back. Unclip or untie on the mat and you first tie in again; only a wrong knot is undone for you. Walking more than 1 m past the map ends the lesson, as the button does, and you stay where you are. Topping before you are told goes straight on to the way down. |
|