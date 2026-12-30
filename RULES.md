# Chalk — Movement Rules

What counts as a good move and a bad move. Change a rule here first, then the code and its benchmark pose.
Each pose in `physics.js` has an id (P1…) and an effort label (Rest, Easy, Tiring, Hard, Very hard); `poses.html` checks them,
and the P poses appear in the game under the **?** button. T poses are test-only.

## Effort

Effort is the score: it only goes up and never ends the climb. A fall happens only when you lose your holds, usually because tired limbs slip.

| # | Rule | Checked by (pose) | Tuning |
|---|---|---|---|
| E0 | **A true rest** needs both hands and both feet on, hips between the feet, and either long arms with knees open to at least a right angle, or straight legs (then the arms may be bent). Bending both arms and knees is what costs. Wide legs are fine. Every other position on the wall is Easy at best. Outside a true rest a limb still recovers if it is fairly long (elbow or knee), on a good hold (no sloper for a hand, no badly loaded edge) and in the green. A hand that does not recover shows a little yellow, and nothing tires from that alone. A limb dangling free still recovers. | P1, P2; P3–P7 | `restKneeDeg`, `restFootMargin`, `workDrain`, `healElbowDeg`, `healKneeDeg`, `holdingTension`, `steadyMax` |
| E1 | **A long arm is comfortable**, but only when a leg is taking weight. Bending it is harder. | P6, P7, P14 | `straightJointDeg`, `bentJointDeg`, `straightMaxTension`, `footSupportForRest` |
| E2 | More points of contact is easier: four holds, then three, then one hand and one foot. | P1, P4, P6 | foot support in `evaluatePose` |
| E3 | With no foot support, effort runs up: tiring on two arms, very quickly on one. **Climbing on your arms alone is expensive and tires them until they slip.** | P10, P12 | `twoArmHangDrain`, `oneArmHangDrain` |
| E4 | A bent-arm lock-off with no feet is very hard. | P13 | `minElbowDeg` |
| E5 | Adding a foot never makes the stance worse; a foot with no weight on it stays green. How far your hips may lean past your feet is the same with one foot or two. | T2 | |
| E6 | A high, deeply bent leg is not tiring while the other foot is on a hold below. Once you stand up on the bent leg alone, it is hard. | P5, P11 | |
| E7 | With one foot, the further your hips are from it, the harder. A straight leg costs less than a bent one. | P8, P15, P16, P17 | |
| E8 | Swinging out past your feet (barn door) strains the opposite arm, soon into the red, and the leg carrying you. A straight arm does not save you from it. | P9 | `swingFull`, `swingArm`, `swingLeg` |
| E9 | Every hand move made with no leg helping costs a burst of effort, so moving fast does not make arms-only climbing cheap. | in game only | `campusMoveCost` |
| E10 | With one hand and one foot, what counts is how long your body is. Both arm and leg long is the best (Easy), either one bent is Tiring, both bent is Hard: the hand and foot are close and muscle has to hold you. | P6, P14, P19, P20 | `foldedElbowDeg`, `foldedKneeDeg`, `oneLimbFoldDrain`, `bothFoldedDrain` |
| E11 | A foot left well above the hips (they dropped below it) tires very fast and soon comes off, the higher the faster. | | `footMaxAboveHip`, `highFootTireRate`, `highFootTireGain` |
| E12 | With no hand on, feet on holds keep you up only for a while. Straight legs, hips over the feet and no strain last several seconds; strained or bent legs give about half a second. One foot is worse than two. Then you fall, or the rope catches you. | in game only | `noHandDrainSlow`, `noHandDrainFast` |

## Technique taught

The lessons (`tutorial.js`, T1) teach it by doing. The **?** screen keeps the hold types and still drawings of positions as a quick reference.

## Body limits

| # | Rule | Tuning |
|---|---|---|
| B1 | Elbows and knees don't fold flat or jump from one side to the other. | `minElbowDeg`, `minKneeDeg`, `bendHysteresis` |
| B2 | A foot can't be lifted much above the hip while you move it. | `footMaxAboveHip` |

## Controls

| # | Rule |
|---|---|
| C1 | Drag a limb to the center and it follows the finger immediately, with no dead zone. The first movement releases it. Limbs only, not body control. |
| C2 | Releasing the body control grabs: a free foot very close to a reachable hold or the mat plants, and a limb left in the air (C6) takes the hold it is on, even a full one, which swaps it with the limb there (C5): you only pose a limb to grab something. A hand that is only dangling (slipped, snapped, out of the chalk bag) never grabs. Holds about to be grabbed light up while you drag. |
| C3 | On the mat, dragging the body far sideways walks along the wall, faster the further you drag. |
| C4 | Pulling the body up peels the first foot off easily. The last foot holds and stops you at the top of your reach; it only comes off with a much harder, deliberate pull (a pull-up). A foot pulled off is not replanted while you drag out of its reach. The last hand is the same: it takes a harder pull, but it does come off, so you can let go of it for a posed hand to reach a far hold. A long body drag counts for more, so you can pull to any side. |
| C5 | A hold takes one limb (a big one two, see G5). Grabbing one that is full, with a hand or a foot, releases whatever was there. One exception: a foot never takes the hold of your only hand, neither dragged there nor on a body drag. |
| C6 | A limb let go in the air keeps its position from the shoulder or hip instead of dangling, and moves with the body, so a body drag can carry it further than it could reach. Holding it there is a light job: it costs a little effort and slowly tires the limb, more the further it is from where it would hang, until it drops. A posed limb shows **STOP POSE** on its button; a tap there lets it hang. Grabbing keeps the tiredness (`poiseTireRate`, `poiseEffortDrain`, `poiseMinStrain`). |

## Finish and auto belay

| # | Rule | Tuning |
|---|---|---|
| F1 | A hand on a finish block shows the time and effort so far. The climb goes on: the route is not done yet. | |
| F2 | Each auto belay cord waits with its clip near the mat. A free hand takes it by resting on the clip for a moment; bringing it to the waist hooks you in, and you climb with it. Until you hook in, that hand keeps the cord and cannot grab a hold. To put it back, take it to where it waited and let go there. | `cordReach`, `cordDwell`, `belayClipY` |
| F3 | The route is done, and time and effort stop, once you touch the finish clipped in. Clipping in after touching it does not count: it starts a new climb. The score shows once you are back on the mat, lowered or climbing down. | |
| F4 | Hooked, nothing lets go by itself. When no hand holds and no foot is on the mat (you let go, or slip), the belay lowers you at once. Before the finish you land still hooked and carry on. Not hooked, your feet hold you as in E12, then you fall, and the screen says YOU DIED. | `lowerSpeed` |
| F5 | Auto belays are placed in the editor (**✎ → Belay**). A saved wall that never had any gets one above each finish. | |
| F6 | Unhooking only works standing on the mat: hold a hand at the waist for a second and it takes the cord, which you then put back (F2). While a hand holds the cord, a ring marks where it goes back. The belay ties on above the chalk bag, and we see the climber from behind, so the cord is drawn behind the body. | `harnessRise`, `unhookTime` |

## Falls

| # | Rule | Setting |
|---|---|---|
| D1 | A fall without protection kills only from more than 4 m (your highest hand or foot). | `deadlyHeight` |
| D2 | From lower you land on the mat: nothing is lost, but your legs are sore and recover slowly while you stand. | `soreRecoveryRate` |

## Rope climbing

Turned on with the rope button in the top bar (or in the editor); it replaces the auto belays with bolts and anchors.

| # | Rule | Setting |
|---|---|---|
| RP1 | The belayer keeps up with you along the mat, three quarters of the way across the screen (one quarter at the right edge of the wall). | `belayerSpeed` |
| RP2 | A free hand takes the rope end from the belayer's hand and keeps it (until you tie in they stand by you, holding it out; they walk in from off screen, and walk off when you put the rope away); taking it back and letting go there returns it. Bringing it to your waist asks you to draw a figure 8 in one stroke. | `ropeReach` |
| RP3 | A bad 8 gives no warning from the game: it looks tied, but will not hold. Untie (RP4) to draw it again. Your partner comments on every knot in the same speech bubble, approving or doubting it, and shouts about a bad one once you climb on it. | |
| RP4 | Untying only works standing on the mat: hold a free hand at your waist. | |
| RP5 | Each hand takes a quickdraw from its own side of the waist by holding there. Come back to hang it up again. | `drawTakeTime`, `drawReturnTime` |
| RP6 | A hand with a quickdraw or the rope cannot grab holds. | |
| RP7 | A quickdraw hangs on a free bolt the moment a hand brings it there, by dragging the hand or the body. | `boltSnapRadius` |
| RP8 | Tied, with a quickdraw or anchor nearby, a free hand takes the rope at the waist. Holding it there clips it. Lift the finger and the arm stays posed with the rope, and clips when your body brings it there. Let go at the waist, or tap **STOP POSE**, to drop it; an arm too tired to hold the pose drops it too. With no slack (after **TAKE!** or a catch) there is no rope to pull up. | `clipTime` |
| RP9 | With no hand on and no foot on the floor or on a hold (see E12), the highest clip catches you. You drop at least a little, plus twice your height above the clip. With nothing clipped, or too much rope out, you hit the floor (D1). | `catchSlack` |
| RP10 | A badly tied knot gives way as soon as it takes your weight; the fall follows D1. The rope runs out of every quickdraw and you start again from the mat; the quickdraws stay up, to clean as usual. | |
| RP11 | Sitting on the rope you rest fully: no effort, no slips. With nothing held you cannot pull yourself up: your weight stays at the end of the rope and you can only swing. | |
| RP12 | Climbing normally the rope does nothing, and the only shout is **TAKE!**. It holds you if a clip is above your waist, and drops you if not. | |
| RP12a | Held (after **TAKE!** or a catch), the rope stands in for your hands: feet stay on, and with nothing you hang. The belayer takes in what you gain and gives none back, so there is no rope to clip with. Only **SLACK!** takes you back to normal. | |
| RP13 | Hanging, the button is **LOWER ME!**; held but still on the wall, it shows above **SLACK!**; on the way down it is **STOP!**. | `lowerSpeed` |
| RP14 | Clipping the rope into an anchor finishes the route. Being lowered to the floor after that shows your score. You stay tied in and the quickdraws stay up until you remove them yourself (RP4, RP15). | |
| RP15 | A free hand held still on a quickdraw for a while takes it off and frees the rope from it; hang it back on your waist (RP5). The one you are hanging on stays. | `cleanTime` |

## Sweat and chalk

| # | Rule | Tuning |
|---|---|---|
| H1 | A hand holding on in the red gets sweaty. Resting does not dry it. | `sweatRate`, `yellowMax` |
| H2 | A sweaty hand tires faster, up to twice as fast, so it slips sooner. Grabbing is no harder. Feet don't sweat. | `sweatPenalty` |
| H0 | A hold behind your waist, or behind a hanging quickdraw, shares the spot with it: lift the finger to grab the hold, or keep it still and the hand chalks up, takes a quickdraw or rope, or unhooks. Having done that, lifting there leaves the hand posed, not grabbing. | |
| H3 | On the wall, drag a free hand to the chalk bag, low at the back of the waist, and keep it there for about a second to dry it. There is no chalking on the mat (H4). | `chalkTime`, `chalkSnapRadius`, `chalkDrop` |
| H4 | Standing on the mat dries both hands. | |

## Holds

A harder hold pushes the limb towards red, which also costs effort, tires it and makes hands sweat. Grabbing is never harder. Shapes within a type only change the look (`holds.js`).

| # | Rule | Tuning |
|---|---|---|
| G1 | **Jug:** easy from any direction. | |
| G2 | **Sloper:** a hand works harder from any angle. Feet stand on it like a jug. | `sloperGrip`, `sloperExtra` |
| G3 | **Edge:** loads one way (or both opposite ways), turned to any angle. The force goes along the forearm or shin: a hand pulls from the hold towards its elbow, a foot pushes from its knee into it. Inside the good angle it is a jug; further off, redder. Feet get a wider angle. A foot carrying no weight doesn't care. | `edgeHandCone`, `edgeFootCone`, `edgeFalloff`, `edgePenalty` |
| G4 | **Foot chip:** feet only, drawn tiny. | |
| G5 | **Big** (jug, sloper or edge): takes two limbs. Every other hold takes one (C5). | |

## Routes

| # | Rule |
|---|---|
| R1 | The wall is data (`level.js`), edited in the game with **✎**: blocks of any colour, finish blocks, free-placed text labels and the start spot. The board is sized to what is on it, plus a margin. A climb is scored from leaving the floor until you have touched a finish block and clipped into the auto belay (F3). A block moves only once selected; editing has zoom and undo. |
| R2 | Every built-in route can be climbed without jumping, with at least one foot on for every hand move. Red is hard because it needs extended arms and legs, never because it leaves you hanging from your hands. |

## Ideas and open questions

- Flag: the free leg should work as a counterweight. Today only the hips count as the centre of mass, so P18 is rated like any long arm over a bent leg (Tiring), though it was first proposed as Easy.

Note moves that feel wrong here, with what you did and what you expected.


## Boulders

| # | Rule |
|---|---|
| BL1 | A finish with no anchor or auto belay over it is the top of a boulder: no security. Touching it stops the clock. |
| BL2 | The route is sent once you are back on the mat alive. A top higher than `deadlyHeight` means climbing down first. |
| BL3 | With no rope or belay, **JUMP!** shows when every hand and foot is at or below `deadlyHeight`. A jump from low down lands softly; from higher it hurts your legs (D1). |
| BL4 | A boulder that has to be climbed down has a few big holds in another colour (white) beside it. Only the beginner boulder goes straight up. | 

## Maps

| # | Rule |
|---|---|
| M1 | The wall is every loaded map side by side, in list order. The first one gives the start; the arrows travel between them, and restart goes to the start of the map you are on. |
| M2 | Built-in maps (`maps/*.json`, by grade: 5, 6, 7, 8 and boulders) are read-only and update with the game. To edit one you are asked to make your own copy; the built-in stays. |
| M3 | Your maps are saved in the browser. Add one blank, as a copy, from text, from a link to its JSON, or from a share link. |
| M4 | Every map carries both its auto belays and its bolts and anchors; rope or belay is your setting for what you see. |
| M9 | On the mat with quickdraws up or the rope clipped, a CLEAN IT! button has your partner take them all down. |
| M8 | The game opens where you last stood. |
| M5 | A climb is recorded from grabbing the cord, rope or first hold until you are back on the mat; if it reached a finish it can be saved, unless you died on the way down. It must start with no quickdraws or clipped rope on the wall (restart, or remove them first). It counts for a map while the holds it used are unchanged. Sharing or loading a map with unclimbed routes warns but does not forbid. A shared map carries the climb of each route that took least effort on rope, and the one without; sharing from "Show me how" carries only the chosen one. Built-in maps come with those climbs; any others are yours and stay on your device. |
| M7 | Topped and clipped to the auto belay, a JUMP! button lets go, and the belay lowers you. |
| M6 | "Show me how" plays a saved climb of the map you stand on: your partner climbs, and on rope you hold it. Test mode records nothing. |

## Editor

| # | Rule |
|---|---|
| ED1 | With a block, bolt, anchor or belay selected, a drag anywhere moves it. Tap empty wall to let go, then a drag scrolls. Two fingers always zoom and scroll. |
| ED2 | A selected edge turns only when dragged by its handle. |

## Grabbing

| # | Rule | Tuning |
|---|---|---|
| GR1 | Dragging a hand or foot, a nearby hold shows a dashed ring. It pulls the limb in, and lifting grabs it, only from close by. | `holdSnapRadius`, `holdGrabRadius` |

## Lessons

| # | Rule |
|---|---|
| T1 | Your partner teaches on a practice wall, one action at a time, and lights up what to use. Every control still works, so you can try things. Lesson 2 never moves you into place: each step waits for **Next**, so you can experiment as long as you like. Only a wrong knot starts the step again, and **Retry step** does it by hand. You cannot fall or tire out, except in lesson 2: there you slip and fall as usual, though a fall only hurts your legs. Nothing is saved or recorded. Lesson 1 (belay) is offered on the first visit, lesson 2 good and bad positions and the kinds of hold, ending in free practice on a crowded wall, lesson 3 swapping, posing and body moves, lesson 4 the rope; after finishing one, the **?** button calls for attention until pressed; the **?** screen replays it or resets it. |
|