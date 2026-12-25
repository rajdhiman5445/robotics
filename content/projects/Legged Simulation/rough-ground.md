---
title: "Stage 7: Rough Ground"
description: Walking where the floor isn't flat - feet that feel for the ground with their switches, a body that follows the terrain, IMU leveling with a complementary filter - tested on a slope, a field of blocks and steps, and why feeling alone isn't enough.
order: 7
tags:
  - mujoco
  - robotics
  - legged
---

![The pentapod crossing a field of low brown blocks on the checkered floor: one foot rests on top of a block, the others on the floor or on other blocks, and the body stays level.](./rough-ground-render.png)

## 1. Blind walking

The gait so far is **blind**: every foot comes down to the same height below the body, as if the floor were flat. On a slope, the body tilts with the ground. On a block, a foot arrives early, the leg pushes the body up on that side, and another foot dangles in the air. Legs are supposed to be good at rough ground, but only if they use it.

Two senses help:

- **Touch.** Each foot has a switch. A foot can come down until it feels the ground, wherever that is.
- **Balance.** The IMU knows which way gravity points, so the robot can tell whether its body is level.

## 2. Terrain

`build_model.py` already has two kinds of rough ground:

- `build(slope=10)` tilts the floor 10°, uphill toward +x;
- `build(blocks=40)` scatters 40 random blocks, 1 to 3 cm high and 6 to 16 cm across, over the 2 m ahead of the robot.

## 3. Feet that feel for the ground

`AdaptiveGait` extends Stage 5's gait with three rules:

1. **A swinging foot stops going down as soon as its switch closes**, in the second half of the swing: it has found the ground, higher than expected.
2. **A foot that reaches the end of its swing without touching anything keeps reaching down**, at 25 cm/s, for up to 5 cm: the ground is lower than expected.
3. **The body follows the terrain.** Each stance foot stays at the height where it landed, and the body moves up or down to keep the average stance foot 9 cm below it.

For this to work, the base gait keeps each stance foot at its landing height instead of forcing it to the nominal 9 cm (Stage 5's `gait.py` already does).

## 4. A level body

To level the body, first measure its tilt. This is the **complementary filter** from the rover's [self-balancing robot](/projects/Rover%20Simulation/self-balancing-robot/), now for two angles. Standing still, the accelerometer measures gravity's reaction in the body frame, from which

$$
\phi_{\text{acc}} = \operatorname{atan2}(a_y, a_z), \qquad \theta_{\text{acc}} = \operatorname{atan2}\!\left(-a_x, \sqrt{a_y^2 + a_z^2}\right)
$$

give roll and pitch. Noisy, and disturbed whenever the body accelerates; the gyro is smooth but drifts. The filter integrates the gyro and pulls gently toward the accelerometer:

$$
\hat\phi_k = \alpha\,(\hat\phi_{k-1} + \dot\phi_{\text{gyro}}\,\Delta t) + (1 - \alpha)\,\phi_{\text{acc}},
$$

with $\alpha = 0.98$, and the same for pitch.

Then **turn the body against the tilt**: an integral controller adjusts a commanded roll and pitch, $\mathbf c \leftarrow \mathbf c - K\,\hat{\boldsymbol\phi}\,\Delta t$, and the gait's foot targets are turned by that rotation before IK, exactly like `body_ik` in Stage 4. On the 10° slope, the commanded pitch settles at 9.9°, the slope's angle in the opposite direction: the legs on the downhill side stretch, the uphill ones fold, and the body is level.

Create `terrain.py`:

```python
"""Walking on uneven ground: feet that feel for the floor, and a body that stays level."""
import numpy as np

from gait import Gait
from kinematics import rotation
from pentapod import CONTROL_DT


class AdaptiveGait(Gait):
    """A gait that uses the foot switches.

    A swinging foot stops going down as soon as its switch closes. A foot that reaches the end of
    its swing without touching anything keeps reaching down, up to `search_depth`. The body's
    height follows the ground: it keeps the average foot `height` below it.
    """

    def __init__(self, *args, search_depth=0.05, search_speed=0.25, height_gain=2.0, **kw):
        super().__init__(*args, **kw)
        self.search_depth = search_depth
        self.search_speed = search_speed
        self.height_gain = height_gain
        self.landed = np.ones(len(self.feet), dtype=bool)

    def update(self, dt, v=(0.0, 0.0), omega=0.0, touch=None):
        before = self.feet[:, 2].copy()
        feet = super().update(dt, v, omega)
        phases = self.leg_phases()
        for i in range(len(feet)):
            swinging = phases[i] >= self.duty
            if swinging:
                u = (phases[i] - self.duty) / (1 - self.duty)
                if u < 0.5:
                    self.landed[i] = False           # lifted off: look for ground again
                elif touch[i] or self.landed[i]:
                    self.landed[i] = True             # touched down early: stop going down
                    feet[i, 2] = before[i]
            elif not self.landed[i]:
                if touch[i]:
                    self.landed[i] = True
                    feet[i, 2] = before[i]
                else:                                 # no ground yet: keep reaching down
                    feet[i, 2] = max(before[i] - self.search_speed * dt,
                                     -self.height - self.search_depth)
        # Keep the body at its height above the feet on the ground: move all feet together
        stance = phases < self.duty
        error = feet[stance, 2].mean() + self.height
        feet[:, 2] -= self.height_gain * error * dt
        self.feet = feet
        return feet.copy()


class Leveler:
    """Estimate the body's tilt from the IMU and turn the body to cancel it.

    The tilt estimate is the complementary filter from the rover's balancing robot: integrate
    the gyro, and pull gently toward the angle gravity shows on the accelerometer.
    """

    def __init__(self, gyro_bias, alpha=0.98, gain=3.0):
        self.bias = gyro_bias
        self.alpha = alpha
        self.gain = gain
        self.tilt = np.zeros(2)          # estimated roll, pitch
        self.command = np.zeros(2)       # the roll, pitch we ask the body to take

    def update(self, robot):
        gyro, accel = robot.read_imu()
        gyro = gyro - self.bias
        from_gravity = np.array([np.arctan2(accel[1], accel[2]),
                                 np.arctan2(-accel[0], np.hypot(accel[1], accel[2]))])
        self.tilt = (self.alpha * (self.tilt + gyro[:2] * CONTROL_DT)
                     + (1 - self.alpha) * from_gravity)
        self.command -= self.gain * self.tilt * CONTROL_DT       # integral: cancel the tilt
        self.command = np.clip(self.command, -0.3, 0.3)
        return self.command

    def apply(self, feet):
        """Foot targets planned for a level body, given to a body turned by the command."""
        return feet @ rotation(self.command[0], self.command[1], 0.0)
```

## 5. Three ways across

`rough_ground.py` walks the slope and the blocks three ways: blind, with feet that feel, and with feet that feel plus IMU leveling. It records the body's tilt (the larger of roll and pitch):

```python
"""Walk across a slope and a field of blocks: a blind gait against one that feels and levels."""
import matplotlib.pyplot as plt
import numpy as np

from build_model import build
from gait import Gait
from kinematics import Unreachable, angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod
from steering import calibrate_gyro
from terrain import AdaptiveGait, Leveler

SPEED = 0.08
SECONDS = 25.0


def walk(model, feel, level):
    robot = Pentapod(model, start_angles=angles_from_feet(neutral_feet()))
    bias = calibrate_gyro(robot)
    start = robot.true_position()
    gait = AdaptiveGait("wave", period=1.0) if feel else Gait("wave", period=1.0)
    leveler = Leveler(bias)
    tilts, note = [], ""
    try:
        for _ in range(round(SECONDS / CONTROL_DT)):
            if feel:
                feet = gait.update(CONTROL_DT, (SPEED, 0), 0, robot.read_feet())
            else:
                feet = gait.update(CONTROL_DT, (SPEED, 0), 0)
            if level:
                feet = leveler.apply(feet)
                leveler.update(robot)
            robot.set_targets(angles_from_feet(feet))
            robot.step()
            tilts.append(np.degrees(np.abs(robot.true_rpy()[:2])).max())
            if tilts[-1] > 45:
                note = "flipped over"
                break
    except Unreachable:
        note = "a foot target went out of reach"
    return robot.true_position() - start, np.array(tilts), note


VERSIONS = [("blind", False, False), ("feet feel for the ground", True, False),
            ("feel + IMU leveling", True, True)]
fig, axes = plt.subplots(1, 2, figsize=(13, 4.8))
for ax, (title, model) in zip(axes, [("10 degree slope, uphill", build(slope=10).compile()),
                                     ("40 random blocks, 1 to 3 cm", build(blocks=40).compile())]):
    for label, feel, level in VERSIONS:
        moved, tilts, note = walk(model, feel, level)
        t = np.arange(len(tilts)) * CONTROL_DT
        after = tilts[t > 5]                           # once the leveler has settled
        print(f"{title:28s} {label:25s}: moved {moved[0]:.2f} m; body tilt after 5 s:"
              f" mean {after.mean():4.1f} deg, worst {after.max():4.1f} deg {note}")
        ax.plot(t, tilts, label=label, lw=1.2)
    ax.set(title=title, xlabel="time (s)", ylabel="body tilt (deg)")
    ax.legend(fontsize=9)
plt.tight_layout()
plt.show()
```

```text
10 degree slope, uphill      blind                    : moved 1.85 m; body tilt after 5 s: mean 10.1 deg, worst 11.0 deg 
10 degree slope, uphill      feet feel for the ground : moved 1.81 m; body tilt after 5 s: mean 10.1 deg, worst 11.1 deg 
10 degree slope, uphill      feel + IMU leveling      : moved 1.87 m; body tilt after 5 s: mean  0.6 deg, worst  1.5 deg 
40 random blocks, 1 to 3 cm  blind                    : moved 1.74 m; body tilt after 5 s: mean  1.8 deg, worst  8.6 deg 
40 random blocks, 1 to 3 cm  feet feel for the ground : moved 1.22 m; body tilt after 5 s: mean  6.2 deg, worst 15.2 deg 
40 random blocks, 1 to 3 cm  feel + IMU leveling      : moved 1.86 m; body tilt after 5 s: mean  1.0 deg, worst  5.3 deg
```

![Two plots of body tilt against time. Left, the 10 degree slope: blind and feeling both stay at about 10 degrees; with leveling the tilt falls to under 1 degree within 3 s. Right, the blocks: blind walking shows spikes up to 8 degrees; feeling alone drifts up to 15 degrees between 8 and 16 s and slowly comes back; feeling plus leveling stays mostly under 3 degrees.](./rough-ground.png)

**On the slope**, feeling alone changes nothing: the feet find the ground, but they keep the body parallel to it, at 10°. Only the IMU knows which way is level. With it, the tilt is gone within 3 s.

**On the blocks**, the surprise is that **feeling alone is worse than blind**. Each foot locks in its height at touchdown, measured in the body's frame. If the body happens to be tilted when a foot lands, that tilt gets locked in with it, and the next foot lands relative to the tilted body. Small errors add up with nothing to pull them back: the tilt wanders to 15°. The blind gait, for all its faults, at least returns every foot to the same height.

**Feeling plus leveling** gets the best of both: the switches place the feet on the actual ground, and the IMU keeps deciding what "level" means. The worst tilt drops from 8.6° to 5.3°, and the average from 1.8° to 1.0°.

The lesson is general: **feedback needs a reference.** Contact sensing is relative to the body, so it can't correct the body; the gravity vector is absolute.

## 6. A bug worth knowing

When this stage was first written, IMU leveling on a flat floor tilted the body by 3°. The tilt estimate was off: while walking, the accelerometer read a constant 0.5 m/s² too little in x, and 10.1 m/s² in z, more than gravity.

The cause was the same as the gyro's in Stage 6. The servo targets jump every 20 ms, which shakes the body at 50 Hz, and a single accelerometer reading taken at the same moment of every cycle always catches the same part of the shake: a constant bias. Averaging over each 20 ms step, as `read_imu` now does, removes it. On a real robot: read the IMU fast and average, or set its low-pass filter, and never sample in step with your own control loop.

## 7. Exercises

**1.** Climb a step: a box across the path, 2, 4 and 6 cm high. Which versions get up? What could help with the higher ones?

<details>
<summary>Solution</summary>

```python
"""Climb a step: a box across the path, with each version of the gait."""
import mujoco
import numpy as np

from build_model import build
from gait import Gait
from kinematics import Unreachable, angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod
from steering import calibrate_gyro
from terrain import AdaptiveGait, Leveler


def step_model(height):
    spec = build()
    spec.worldbody.add_geom(type=mujoco.mjtGeom.mjGEOM_BOX, pos=[0.9, 0, height / 2],
                            size=[0.5, 1.0, height / 2], rgba=[0.55, 0.5, 0.42, 1])
    return spec.compile()                     # the step's edge is at x = 0.4 m


VERSIONS = [("blind", False, 0.035), ("feel + level", True, 0.035),
            ("feel + level, high step", True, 0.07)]
for height in (0.02, 0.04, 0.06):
    model = step_model(height)
    for name, feel, lift in VERSIONS:
        robot = Pentapod(model, start_angles=angles_from_feet(neutral_feet()))
        leveler = Leveler(calibrate_gyro(robot))
        gait = (AdaptiveGait if feel else Gait)("wave", step_height=lift)
        worst, note = 0.0, ""
        try:
            for _ in range(round(15 / CONTROL_DT)):
                if feel:
                    feet = leveler.apply(gait.update(CONTROL_DT, (0.08, 0), 0, robot.read_feet()))
                    leveler.update(robot)
                else:
                    feet = gait.update(CONTROL_DT, (0.08, 0), 0)
                robot.set_targets(angles_from_feet(feet))
                robot.step()
                worst = max(worst, np.degrees(np.abs(robot.true_rpy()[:2])).max())
        except Unreachable:
            note = "(a foot target went out of reach)"
        x, _, z = robot.true_position()
        on_top = "on top" if x > 0.6 and z > height + 0.07 else "not up"
        print(f"{height * 100:.0f} cm step, {name:24s}: x = {x:.2f} m, {on_top},"
              f" worst tilt {worst:4.1f} deg {note}")
```

```text
2 cm step, blind                   : x = 1.22 m, on top, worst tilt  5.4 deg 
2 cm step, feel + level            : x = 1.26 m, on top, worst tilt  3.9 deg 
2 cm step, feel + level, high step : x = 1.26 m, on top, worst tilt  4.5 deg 
4 cm step, blind                   : x = 0.22 m, not up, worst tilt  3.7 deg 
4 cm step, feel + level            : x = 0.21 m, not up, worst tilt  4.0 deg 
4 cm step, feel + level, high step : x = 1.22 m, on top, worst tilt  7.5 deg 
6 cm step, blind                   : x = 0.20 m, not up, worst tilt  4.7 deg 
6 cm step, feel + level            : x = 0.20 m, not up, worst tilt 11.0 deg 
6 cm step, feel + level, high step : x = 1.13 m, on top, worst tilt 11.5 deg
```

Everything climbs 2 cm. At 4 cm, both normal versions stop dead with the front foot against the step: the swing moves the foot forward and down at the same time, so near the end of the swing, still travelling forward, it's only about 2.5 cm up and hits the face. Lifting the feet 7 cm instead of 3.5 clears it: with feeling and leveling, the robot gets onto both the 4 and the 6 cm step. A better fix is a swing that lifts first, moves, and then lowers, like a person stepping over something.

</details>

**2.** How steep a slope can it level on? Try 10, 15, 20 and 25°.

<details>
<summary>Solution</summary>

```python
"""How steep a slope can the leveling gait walk up?"""
import numpy as np

from build_model import build
from kinematics import Unreachable, angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod
from steering import calibrate_gyro
from terrain import AdaptiveGait, Leveler

for slope in (10, 15, 20, 25):
    robot = Pentapod(build(slope=slope).compile(), start_angles=angles_from_feet(neutral_feet()))
    leveler, gait = Leveler(calibrate_gyro(robot)), AdaptiveGait("wave")
    start, tilts, note = robot.true_position(), [], ""
    try:
        for _ in range(round(15 / CONTROL_DT)):
            feet = leveler.apply(gait.update(CONTROL_DT, (0.08, 0), 0, robot.read_feet()))
            leveler.update(robot)
            robot.set_targets(angles_from_feet(feet))
            robot.step()
            tilts.append(np.degrees(np.abs(robot.true_rpy()[:2])).max())
    except Unreachable as e:
        note = f"stopped at {robot.time:.1f} s: {e}"
    climbed = robot.true_position() - start
    print(f"{slope} deg: climbed {climbed[2] * 100:.0f} cm in {robot.time:.0f} s,"
          f" tilt after 5 s {np.mean(tilts[250:]) if len(tilts) > 250 else float('nan'):.1f} deg"
          f" {note}")
```

```text
10 deg: climbed 20 cm in 17 s, tilt after 5 s 0.6 deg 
15 deg: climbed 28 cm in 17 s, tilt after 5 s 0.5 deg 
20 deg: climbed 33 cm in 17 s, tilt after 5 s 3.0 deg 
25 deg: climbed 35 cm in 17 s, tilt after 5 s 7.6 deg
```

It levels fully up to 15°. Beyond that the downhill legs can't stretch far enough (and the uphill ones can't fold enough) to cancel the whole slope, so some tilt remains: 3° at 20°, 7.6° at 25°. It still climbs, but slips more, and gains less height for its distance. A wider stance, or leaning the body uphill to keep the centre of mass over the feet, are the next things to try.

</details>

## 8. Common bugs

| Symptom | Cause |
| --- | --- |
| Feet stop in mid-air | The switch closed early: the threshold is too low, or touches during lift-off aren't ignored |
| The body sinks lower and lower | No height control: the stance feet's average must be held at the nominal height |
| The body slowly tilts on rough ground | Feeling without an absolute reference: add IMU leveling |
| Leveling tilts the body on flat ground | A biased tilt estimate: sample the IMU properly, and check its signs |
| Leveling oscillates | Integral gain too high for the filter's lag |
| Feet catch on edges | Step too low, or the swing moves forward too early |

## 9. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Tilt from gravity | $\phi = \operatorname{atan2}(a_y, a_z)$, $\theta = \operatorname{atan2}(-a_x, \sqrt{a_y^2 + a_z^2})$ |
| Complementary filter | $\hat\phi = \alpha(\hat\phi + \dot\phi\,\Delta t) + (1-\alpha)\phi_{\text{acc}}$ |
| Leveling | $\mathbf c \leftarrow \mathbf c - K\hat{\boldsymbol\phi}\,\Delta t$; turn the foot targets by $\mathbf c$ |
| Feel for the ground | Stop at the switch; search down if it hasn't closed |
| Terrain | `build(slope=10)`, `build(blocks=40)` |
| Together | `feet = leveler.apply(gait.update(dt, v, w, robot.read_feet()))`, then `leveler.update(robot)` |

**Next:** [Stage 8: Learning to walk](/projects/Legged%20Simulation/learning-to-walk/).
