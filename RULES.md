# Chalk — Movement Rules

What counts as a good move and a bad move. Change a rule here first, then the code and its benchmark pose.
Each pose in `physics.js` has an effort label (Rest, Easy, Tiring, Hard, Very hard); `poses.html` checks them,
and the ones with a `guide` entry appear in the game under the **?** button.

## Effort

| # | Rule | Checked by (pose in `physics.js`) | Tuning |
|---|---|---|---|
| E1 | **A fully extended limb is comfortable**, but a straight arm only when a leg is taking weight. Pulling up with a leg and a long arm is easy. | Straight arm over one leg; Side pull on straight right arm; Rest stance (straight) | `straightJointDeg`, `bentJointDeg`, `straightMaxTension`, `footSupportForRest` |
| E2 | Feet under the body carry the weight, so the hands stay light. | Rest stance; Starter 4-hold crouch; 3-hold stance | foot support in `evaluatePose` |
| E3 | With no foot support, stamina drains: tiring on two arms, very quickly on one. **You can't climb by hanging from straight arms.** | Straight-arm dead hang; One straight arm, no feet | `twoArmHangDrain`, `oneArmHangDrain` |
| E9 | Every hand move made with no leg helping costs a burst of core, so moving fast does not make arms-only climbing work. | in game only | `campusMoveCost` |
| E4 | A bent-arm lock-off with no feet is very hard (red). | Bent-arm lock-off | `minElbowDeg` |
| E5 | Adding a foot never makes the stance worse; a foot with no weight on it stays green. | Adding unloaded RF | |
| E6 | A high, deeply bent leg is not tiring while the other foot is on a hold below. Once that lower foot comes off and you stand up on the bent leg alone, it is hard. | High step, lower foot on; High-step loaded | |
| E7 | A wide split with weight on both feet takes some effort. | Wide split | |
| E8 | Swinging out past your feet (barn door) strains the opposite arm. Limited by E1 while that arm is extended. | Off-balance barn door | |

## Body limits

| # | Rule | Tuning |
|---|---|---|
| B1 | Elbows and knees don't fold flat or jump from one side to the other. | `minElbowDeg`, `minKneeDeg`, `bendHysteresis` |
| B2 | A foot can't be lifted much above the hip while you move it. | `footMaxAboveHip` |

## Controls

| # | Rule |
|---|---|
| C1 | Drag a limb to the center and it follows the finger immediately, with no dead zone. The first movement releases it. Limbs only, not body control. |
| C2 | Releasing the body control plants a dangling foot that is very close to a reachable hold or the mat. |
| C3 | On the mat, dragging the body far sideways walks along the wall. |
| C4 | Pulling the body up peels the first foot off easily. The last foot holds and stops you at the top of your reach; it only comes off with a much harder, deliberate pull (a pull-up). |

## Routes

| # | Rule |
|---|---|
| R1 | One hold colour per climb, graded: yellow easy (many holds), blue medium (fewer), red hard (risky moves). |

## Ideas and open questions

Note moves that feel wrong here, with what you did and what you expected.

