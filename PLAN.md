# Chalk — Demo Planning Document

> The original plan for the first demo, kept for history. The game has moved on: see [RULES.md](RULES.md) for how it works now.

This document combines the original vision in [README.md](README.md) with design decisions from planning discussion to scope a playable mobile-first HTML5 demo.

Movement rules (what is a good or bad move) live in [RULES.md](RULES.md).

---

## 1. Vision & Demo Scope

**Chalk** is a mobile climbing game focused on physics stability, deliberate touch controls, balance, and continuous energy management.

**Demo scope (v1):**
- **Platform:** Plain HTML5/Canvas web app designed for mobile browsers (and playable with mouse inside a phone-shaped portrait frame on desktop).
- **Zero-setup runtime:** Static files (`index.html`, `styles.css`, `game.js`) that run directly in a browser without a bundler or server requirement.
- **Visual style:** Bright, clean **indoor climbing gym** (plywood wall panels, foam crash mat, colorful matte holds, readable gym climber silhouette).
- **Route:** **1 short vertical route** ending at a clearly marked `TOP` hold. All holds behave identically for now (with data shaped for multiple hold types later).
- **Start state:** Character starts **standing on the floor/crash mat** at the base of the wall.

---

## 2. Screen Layout & Camera

The portrait screen is divided vertically into two parts:

- **Top (~55–60% of height):** Climbing wall viewport.
  - Frames roughly **2.5× the character's height** vertically.
  - Positions the climber in the **lower part** of the viewport (~1.5× character heights visible above so the player can read upcoming holds).
  - Smooth vertical camera follow tracks the climber upward and clamps at the floor mat and above the `TOP` hold.
  - Compact HUD overlay: **effort counter** (the score), and route progress. (Individual limb stress/fatigue is shown diegetically on the limbs themselves and mirrored on the control quadrants.)
- **Bottom (~40–45% of height):** Control pad divided into 4 quadrants by a `+`, with a **body control circle** at the center intersection:
  - Top-left: **Left Hand (LH)**
  - Top-right: **Right Hand (RH)**
  - Bottom-left: **Left Foot (LF)**
  - Bottom-right: **Right Foot (RF)**
  - Center: **Body Position Joystick** (no release step required)

```text
+-------------------------------+
| EFFORT 42            TOP ^ |  <- ~2.5x character height
|       O              O        |     (climber in lower part,
|              O                |      room above to read route)
|    O                (O)       |  <- (O) = hold in grab range
|         .         _.'         |
|         |\   (o) /            |  <- limbs colored by stress:
|         | \___|_/             |     green (ok) -> yellow -> red
|        (_)   / \              |  <- (_) = grabbed hold
|             /   O             |
+---------------+---------------+
|    LH  [G]    |    RH  [Y]    |  <- top quadrants: hands
|  (drag to     |     (held)    |     (mirror limb stress color)
|   center)     |               |
|          .----+----.          |
|          |BODY CTRL|          |  <- center of '+': body joystick
+----------+   (o)   +----------+     (no release needed)
|          '----+----'          |
|    LF  [R]    |    RF  [G]    |  <- bottom quadrants: feet
|  (! strain)   |     (held)    |  <- (!) = pull-off or slip risk
|               |               |
+---------------+---------------+
```

---

## 3. Controls & Interaction Flow

All interactions use unified Pointer Events (`pointerdown` / `pointermove` / `pointerup` / `pointercancel`) with `touch-action: none` to prevent browser scrolling and zooming.

### A. Limb Controls (`LH`, `RH`, `LF`, `RF`)

The drag-to-center gate prevents accidental releases. Once in the center, the limb follows the finger immediately: there is no minimum drag distance. This applies to limb moves only, not to body control.

1. **Idle / Anchored:** Limb is gripping a hold (or standing on the floor mat for feet at ground level).
2. **Arming (Drag to Center):** Tapping anywhere in a limb's quadrant selects that limb and shows a guide line/pulse toward the center `+` circle. The limb stays anchored until the pointer crosses into the center circle.
3. **Joystick Mode:** Reaching the center picks the limb up (with subtle visual pop/feedback). It stays on its hold until the finger moves; the first movement releases it and the limb moves visibly right away, steered like a virtual joystick from where the finger entered the center. Lifting without moving keeps the grip.
   - Maximum reach depends on the **current body position** (shoulder/hip anchor + bone lengths).
   - A subtle ring/dot indicates current limb reach around the character.
   - Feet can only be lifted slightly above hip height; the reach ring is cut off there.
   - The hold just left can be re-grabbed on release, but does not pull the limb back while moving.
4. **Hold Hover Indication:** When the moving limb comes within grab radius of a hold, the hold lights up with a crisp grab ring (and optional preview snap indicator) showing it will latch on release.
5. **Release Pointer:**
   - **Over a highlighted hold:** Limb grabs the hold (small chalk puff / snap animation).
   - **Not over a hold:** Limb stays dangling free (increasing gravity sag and effort until re-grabbed; feet near the floor settle back onto the mat).

### B. Body Position Control (Center `+`)

1. Tapping/dragging inside the center circle activates body control directly — **no release step** is needed.
2. Shifts the climber's pelvis/torso smoothly relative to anchored limbs.
3. **Progressive Auto-Release (Strain & Snap):**
   - When moving the body away from an anchored limb (e.g., pulling up and away from a low foot while holding all 4 holds), once that limb approaches full extension, a **progressive warning** builds:
     - Tension gauge / arc around the strained hold and limb
     - Smooth color shift: normal → amber → red
     - Increasing micro-shake / vibration on the limb and hold
   - Stopping or pulling back relieves strain immediately.
   - Continuing past the break threshold **snaps that limb free**, and the climber automatically sags/rebalances on the remaining limbs.
4. **Releasing the body control:** a dangling foot that is very close to a reachable hold (or the mat) grabs it automatically.
   - *(Visual distinction: **hold tension arc** warns of reaching the pull-off snap limit, whereas **limb color green → yellow → red** shows muscular tension & fatigue.)*

```text
1. Select & release a limb       2. Aim & grab           3. Body shift
   Tap quadrant (e.g. LH)           Drag from center        Drag center (o)
   -> drag into center (+)          -> limb reaches out     -> shifts torso
   -> first move releases (no       -> hold highlights (O)  -> pulls on 4th
      accidental drops!)            -> release to grab         limb (!), keep
                                                               pulling = drops
```

---

## 4. 2D Articulated Skeleton & Inverse Kinematics

### Library Decision

| Option | Pros | Cons | Recommendation |
|---|---|---|---|
| **Custom Analytical 2-Bone IK (Law of Cosines)** | ~25–40 lines of JS, exact & jitter-free, explicit knee/elbow bend direction, zero dependencies, instant load on mobile | Fixed to 2-segment limbs | **Use for v1 demo** |
| **`ikts` (npm, FABRIK 2D/3D)** | Handles arbitrary multi-bone chains (e.g., articulated spine/neck) | Needs angle/pole constraints to avoid flipped joints; adds package/build step | Good option if rig expands later |
| **`Matter.js` / Verlet physics** | Full ragdoll falls, pendulums, collisions | Overkill and harder to keep crisp for deliberate climbing pose control | Optional later for fall/swing VFX |

### Rig Design
- **Core body:** Pelvis (anchor / CoM proxy), spine tilt, chest/shoulders, head.
- **Limbs (each 2-bone analytical IK):**
  - Left & Right Arms: `shoulder → elbow → hand` (elbows bend naturally outward).
  - Left & Right Legs: `hip → knee → foot` (knees bend naturally outward/upward).
- **Floor standing:** Before moving onto wall holds, feet stay planted on the crash mat and bend knees naturally as the body moves down/sideways.
- **Physical feel:** Subtle gravity sag downward when holding fewer limbs or releasing a limb, slight hip swing toward remaining holds, and soft torso lean following the arm/leg reach.

---

## 5. Per-Limb Tension, Recovery & Effort System

The game uses a **two-tier energy system**: each limb tracks its own local tension/fatigue (which can **fully restore** in a good position), while limb stress spills over into the **effort counter**.

```text
Pose A: Straight & Centered        Pose B: Bent & Off-Balance
+----------------------------+     +----------------------------+
|       O            O       |     |                            |
|       |            |       |     |        (o)                 |
|   [G]  \    (o)   /  [G]   |     |   O /\  |  /\  O           |
|         '---+---'          |     |  [R]  '-+-'  [R]           |
|             | (CoM)        |     |         | (CoM)            |
|            / \             |     |  O /\  / \                 |
|       [G] |   | [G]        |     | [Y]  '-'  '--[R]--O        |
|           O   O            |     |                            |
+----------------------------+     +----------------------------+
  Straight arms + straight legs      Bent arms + high bent foot +
  stacked under CoM = [G] relaxed    leg far from CoM = [R] stressed
```

### Tier 1 — Per-Limb Tension & Fatigue (Recoverable)
Each frame, instantaneous tension (`0..1`) is calculated for every anchored limb from its geometry relative to the body/CoM and which holds are currently grabbed:

- **Arms (hanging / pulling):**
  - **Straight arm** hanging below its hold (skeleton bears the load) → **low tension (green)**.
  - **Bent arm** pulling body weight up (lock-off) → **high tension (red)**.
  - Load share adjusts tension: feet supporting weight underneath CoM drops arm tension; hanging only by hands spikes it.
- **Legs (supporting / pushing):**
  - **Straight leg** stacked directly underneath the body/CoM → **low tension (green)**.
  - **Bent leg** (deep squat / high step) or **far sideways from CoM** → **high tension (red)**.
- **Limb count:** fewer anchored limbs increases load share on the remaining limbs.

Each limb (`LH`, `RH`, `LF`, `RF`) maintains its own fatigue state:
- **Good position / low tension (green) or free/unloaded:** limb recovers and can **fully restore** to fresh/green.
- **High tension (yellow → red):** limb builds fatigue and shifts toward red.
- **Slip risk at red:** if a limb stays abused at red past its fatigue threshold, it **may slip off its hold** (with shake/warning beforehand). A slip is **not** an instant fall — you can recover if you reposition quickly on the remaining limbs.

### Tier 2 — Effort Counter (the score)
- Effort starts at `0`, is shown in the top HUD, and **only goes up**.
- A full rest costs nothing (nor does standing on the floor mat); every other position on the wall adds effort, faster the more stressed you are.
- Effort never ends the run. It is shown when you reach the top (and after a fall): less is better.

### Conceptual Drain Formula (tunable config)
```text
// Per limb (0..1)
armTension = loadShare * (baseArm + bendPenalty * elbowFlexFactor)
legTension = loadShare * (baseLeg + bendPenalty * kneeFlexFactor + comOffsetPenalty * horizDistFromCoM)

// Limb fatigue update
if limbTension < restThreshold (or limb is free):
    limbFatigue -= recoveryRate * dt     // can fully restore to 0
else:
    limbFatigue += fatigueRate * (limbTension - restThreshold) * dt

// Excess stress adds effort
effortPerSec = sum over limbs of excessStress(limbTension, limbFatigue)
```

### Visual Feedback
- **Direct on climber:** each limb smoothly shifts **green** (relaxed/fresh) → **yellow** (working) → **red** (stressed/near slip).
- **Control pad mirror:** each quadrant (`LH`, `RH`, `LF`, `RF`) subtly reflects that limb's color so the player sees fatigue without losing focus on the wall.
- **High-stress / slip cue:** a limb approaching slip shakes slightly and flashes near red so the player knows to reposition before it lets go.
- **Effort counter:** pulses red when limb stress is running it up quickly.

### Win / Fail / Reset
- **Win:** Reach the `TOP` hold (default: grab with one hand — easy option to require matching both hands).
- **Slip (recoverable):** An abused red limb slips off its hold; remaining limbs catch the body with gravity sag, giving the player a chance to recover.
- **Fail:** Losing both hands (and every foot) off the wall → climber drops onto the crash mat with a quick **Retry** button.
- **Starting over:** Pick the map you are on in the list of maps. There is no restart button.

---

## 6. Visual Style — Indoor Climbing Gym

- **Wall:** Climbing panels with seams and a grid of T-nut bolt holes. You pick the look in the settings: Painted (big areas of colour, the default), Folded, Night or Used.
- **Floor:** Bright blue/teal padded crash mat with soft bevel shading at the bottom of the wall.
- **Holds:** Colorful rounded matte climbing holds (e.g., teal/orange/yellow) with subtle chalk dusting and rim highlight. `TOP` hold gets a distinct taped/marked tag.
- **Climber:** Crisp, readable back-view gym climber (tank/t-shirt, athletic pants, climbing shoes, small chalk bag at lower back). Back-view makes LH/RH/LF/RF mapping match the player's own screen directly.
- **Controls Pad:** Clean matte dark-slate or gym-gray panel beneath the wall so it contrasts clearly with the bright climbing wall, with crisp `+` lines, quadrant labels (`LH`, `RH`, `LF`, `RF`), limb status dots (held / dangling / strained), and a tactile center Body joystick puck.

---

## 7. Demo Route Design

- Single vertical route roughly **4.5×–5× character height** above the floor mat.
- **Opening:** Character starts standing on the mat with comfortable low starter holds directly within arm and foot reach.
- **Middle:** A few simple vertical and slight diagonal sequences that encourage moving feet up to rest/rebalance instead of hanging by hands only.
- **Finish:** Clearly tagged `TOP` hold at the top of the route.
- **Hold data schema** (ready for future hold types):
  ```js
  { id: 'h1', x: 0.35, y: 1.4, size: 1, type: 'standard', isTop: false }
  ```
  Coordinates defined in normalized wall width (`0..1`) and character-height or meter units upward from the floor mat (`y = 0`).

---

## 8. File Structure & Architecture

```text
Chalk/
├── README.md      # Original concept
├── PLAN.md        # This planning document
├── index.html     # Viewport config, desktop phone frame, canvas + minimal HUD
├── styles.css     # Mobile safe-area styling, layout, overlays
└── game.js        # Decoupled subsystems:
                   #   1. Config & route data
                   #   2. Analytical 2-bone IK solver
                   #   3. Per-limb tension, fatigue/recovery, pull-off strain & core energy
                   #   4. Pointer input & '+' control pad state machine
                   #   5. Canvas renderer & camera follow
                   #   6. Game loop & state (ready / playing / won / fallen)
```

---

## 9. Implementation Milestones

1. **Scaffold & Static Scene:** Portrait mobile layout, desktop phone frame, gym wall panels, crash mat, holds, `TOP` marker, ~2.5× camera viewport.
2. **IK Climber & Floor Start:** Analytical 2-bone IK rig standing on the mat, plus working center Body joystick with reach clamping.
3. **Control Pad & Limb Grab:** `+` quadrant hit-testing, drag-to-center release gate, limb joystick aiming, hold hover highlight, grab/dangle release.
4. **Progressive Strain & Auto-Release:** Distance/tension calculation when pulling away from anchored holds, progressive visual warning (color, shake, arc), auto-snap release, gravity sag.
5. **Per-Limb Tension & Effort Loop:** Geometry-based arm/leg tension, green/yellow/red limb & quadrant coloring, full recovery in good positions, red-limb fatigue slip (recoverable), spillover into the effort counter, win/fall/restart flow.
6. **Mobile Polish:** Touch/mouse parity, viewport safe areas, crisp DPR scaling, and playtesting route reachability.

---

## 10. Defaults to Confirm Before Coding

1. **Drag-to-center trigger:** Entering the center picks the limb up; the first movement releases it, with no dead zone.
2. **Release off a hold:** Limb stays dangling free (vs. snapping back to previous hold). *Default: dangling free, increasing drain/sag.*
3. **`TOP` win condition:** Grabbing `TOP` with one hand vs. matching with both hands. *Default: one hand for easier demo playtesting (easily switchable to both hands).*
4. **Multi-touch:** Single active drag at a time for v1 demo. *Default: yes.*
5. **Fatigue slip vs. fall:** A stressed red limb that hits max fatigue may slip off its hold (recoverable if you reposition quickly). Only losing every hand hold with no foot support causes a full fall.
