---
title: "Stage 5: Walking with the Wave Gait"
description: How legged robots walk - gait cycles, duty factor, phase offsets and leg order - foot trajectories for stance and swing, the wave gait in code, and what the foot switches and stability margin show while it walks.
order: 5
tags:
  - mujoco
  - robotics
  - legged
---

## 1. What a gait is

Walking repeats a **cycle**. In each cycle, every leg spends part of the time on the ground, pushing the body along (**stance**), and the rest in the air, moving forward to its next foothold (**swing**). A **gait** says when each leg does which:

- The **period** $T$ is the length of one cycle.
- The **duty factor** $\beta$ is the fraction of the cycle each leg spends in stance.
- Each leg has a **phase offset**: where in the cycle its own stance begins.

The **wave gait** is the slowest and safest: legs lift one at a time, in turn. With five legs, each one swings for a fifth of the cycle, so $\beta = 4/5$, and four feet are always down.

The order matters a little even here: lifting every second leg around the body (0, 2, 4, 1, 3) means two neighbours never lift one straight after the other. In Stage 6's faster gait, where swings overlap, it matters a lot.

## 2. Where the feet go

**In stance**, a foot stays put on the ground while the body moves over it. In the body's frame, the foot moves backward: if the body moves at velocity $\mathbf v$ and turns at rate $\omega$, a foot at $\mathbf p$ moves at

$$
\dot{\mathbf p} = -\mathbf v - \omega \times \mathbf p.
$$

So each step, the gait shifts each stance foot by $-\mathbf v\,\Delta t$ and turns it by $-\omega\,\Delta t$ about the body's centre.

**In swing**, the foot travels from where it lifted off to its next foothold. The foothold is chosen half a stride ahead of the foot's home position, so the foot passes home in the middle of its next stance and stays centred in its workspace:

$$
\mathbf p_{\text{land}} = \mathbf p_{\text{home}} + (\mathbf v + \omega \times \mathbf p_{\text{home}})\,\frac{\beta T}{2}.
$$

On the way, it moves along a **smoothstep** curve, $s(u) = 3u^2 - 2u^3$, which starts and stops with zero speed (no jerk at lift-off and touchdown), while it rises and falls along an arc, $h\sin(\pi u)$, $u$ going from 0 to 1 through the swing.

Because the stance feet are moved by whatever $\mathbf v$ and $\omega$ are now, the commands can change at any moment, even mid-stride, and the feet follow smoothly. Stage 6 uses this to steer.

Create `gait.py`:

```python
"""Gaits: which legs are in the air when, and where each foot goes.

A gait is a cycle. Each leg spends a fraction `duty` of it on the ground (stance), pushing the
body along, and the rest in the air (swing), moving forward to its next foothold. The legs'
cycles are offset from each other, so a stable set of legs is always on the ground.
"""
import numpy as np

from build_model import N_LEGS
from kinematics import neutral_feet

# The order in which legs lift: every second leg around the body, so two legs next to each
# other are never lifted one straight after the other.
ORDER = [0, 2, 4, 1, 3]


def offsets_for(order):
    offsets = np.zeros(N_LEGS)
    for position, leg in enumerate(order):
        offsets[leg] = position / N_LEGS
    return offsets


GAITS = {
    # name: (duty factor, how many legs swing at once)
    "wave": 4 / 5,         # one leg in the air at a time, four on the ground
    "ripple": 3 / 5,       # two legs in the air at a time (never neighbours), three on the ground
}


def smoothstep(u):
    """0 to 1 with zero slope at both ends: no jerk when a foot starts or stops moving."""
    return u * u * (3 - 2 * u)


class Gait:
    def __init__(self, name="wave", period=1.0, step_height=0.035, radius=0.21, height=0.09):
        self.duty = GAITS[name]
        self.period = period
        self.step_height = step_height
        self.height = height
        self.home = neutral_feet(radius, height)          # neutral footholds, body frame
        self.offsets = offsets_for(ORDER)
        self.phase = 0.0                                   # of the whole cycle, 0 to 1
        self.feet = self.home.copy()                       # current foot targets, body frame
        self.swing_start = self.home.copy()
        self.was_swinging = np.zeros(N_LEGS, dtype=bool)

    def leg_phases(self):
        """Each leg's own phase: 0 to duty on the ground, duty to 1 in the air."""
        return (self.phase - self.offsets) % 1.0

    def stance(self):
        return self.leg_phases() < self.duty

    def update(self, dt, v=(0.0, 0.0), omega=0.0):
        """Advance by dt with body velocity v (m/s, body frame) and turn rate omega (rad/s).
        Returns the (5, 3) foot targets in the body frame."""
        vx, vy = v
        self.phase = (self.phase + dt / self.period) % 1.0
        phases = self.leg_phases()
        stance_time = self.duty * self.period
        swing_time = (1 - self.duty) * self.period
        c, s = np.cos(-omega * dt), np.sin(-omega * dt)
        for i in range(N_LEGS):
            if phases[i] < self.duty:
                # On the ground: the foot stays put in the world, so in the body frame it moves
                # backwards by the body's motion: rotate by -omega dt, shift by -v dt.
                x, y, z = self.feet[i]          # the height stays where the foot landed
                self.feet[i] = [c * x - s * y - vx * dt, s * x + c * y - vy * dt, z]
                self.was_swinging[i] = False
            else:
                if not self.was_swinging[i]:              # just lifted off
                    self.swing_start[i] = self.feet[i]
                    self.was_swinging[i] = True
                u = min((phases[i] - self.duty) / (1 - self.duty) + dt / swing_time, 1.0)
                # Land half a stride ahead of home, so the foot passes home mid-stance.
                hx, hy, _ = self.home[i]
                half = stance_time / 2
                target = np.array([hx + (vx - omega * hy) * half,
                                   hy + (vy + omega * hx) * half])
                start = self.swing_start[i]
                xy = start[:2] + (target - start[:2]) * smoothstep(u)
                # from the lift-off height to the nominal ground height, with an arc on top
                z = (start[2] + (-self.height - start[2]) * smoothstep(u)
                     + self.step_height * np.sin(np.pi * u))
                self.feet[i] = [xy[0], xy[1], z]
        return self.feet.copy()
```

The gait returns foot positions; `angles_from_feet` from Stage 3 turns them into servo targets. A walking controller is three lines.

## 3. Walking

`walk.py` walks forward at 6 cm/s for 12 s, and records what the foot switches say, the true stability margin, and leg 0's foot target:

```python
"""Walk forward with the wave gait. Record what the feet really did, and how stable it was."""
import matplotlib.pyplot as plt
import numpy as np

from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod
from stability import stability_margin

SPEED = 0.06                                   # m/s
robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
gait = Gait("wave", period=1.0)
start = robot.true_position()
log = {"t": [], "planned": [], "touch": [], "margin": [], "tilt": [], "foot0": []}
for k in range(round(12.0 / CONTROL_DT)):
    feet = gait.update(CONTROL_DT, v=(SPEED, 0.0))
    robot.set_targets(angles_from_feet(feet))
    robot.step()
    touch = robot.read_feet()
    feet_world = np.array([robot.data.site(f"foot{i}").xpos for i in range(5)])
    com = robot.data.subtree_com[robot.model.body("body").id]
    log["t"].append(robot.time)
    log["planned"].append(gait.stance())
    log["touch"].append(touch)
    log["margin"].append(stability_margin(feet_world[touch], com) if touch.sum() >= 3 else -0.1)
    log["tilt"].append(np.degrees(np.abs(robot.true_rpy()[:2])).max())
    log["foot0"].append(feet[0])
log = {key: np.array(value) for key, value in log.items()}

moved = robot.true_position() - start
steady = log["t"] > 2.0
print(f"walked {moved[0]:.3f} m forward, {moved[1]:+.3f} m sideways in 12 s:"
      f" {moved[0] / 12:.3f} m/s (asked {SPEED})")
print(f"feet on the ground: {log['touch'][steady].sum(axis=1).mean():.2f} on average"
      f" (planned {log['planned'][steady].sum(axis=1).mean():.2f})")
print(f"switches agree with the plan {np.mean(log['touch'][steady] == log['planned'][steady]):.0%}"
      " of the time")
print(f"stability margin: smallest {log['margin'][steady].min() * 100:.1f} cm,"
      f" average {log['margin'][steady].mean() * 100:.1f} cm;"
      f" largest tilt {log['tilt'].max():.1f} deg")

fig, (diagram, margin, foot) = plt.subplots(3, 1, figsize=(11, 8.5), sharex=True,
                                            gridspec_kw={"height_ratios": [2, 1, 1.2]})
for leg in range(5):
    diagram.fill_between(log["t"], leg - 0.4, leg + 0.4, where=~log["planned"][:, leg],
                         color="0.4", step="post", label="planned swing" if leg == 0 else None)
    diagram.fill_between(log["t"], leg - 0.25, leg + 0.25, where=log["touch"][:, leg],
                         color="tab:green", step="post",
                         label="foot switch closed" if leg == 0 else None)
diagram.set(ylabel="leg", yticks=range(5), title="Wave gait: one leg in the air at a time",
            xlim=(4, 8))
diagram.legend(loc="upper right", fontsize=9, ncol=2)
margin.plot(log["t"], log["margin"] * 100)
margin.axhline(0, color="tab:red", ls="--")
margin.set(ylabel="stability\nmargin (cm)")
foot.plot(log["t"], log["foot0"][:, 0] - neutral_feet()[0, 0], label="forward")
foot.plot(log["t"], log["foot0"][:, 2] - neutral_feet()[0, 2], label="up")
foot.set(xlabel="time (s)", ylabel="leg 0 foot target,\nbody frame (m)")
foot.legend(fontsize=9)
plt.tight_layout()
plt.show()
```

```text
walked 0.770 m forward, -0.025 m sideways in 12 s: 0.064 m/s (asked 0.06)
feet on the ground: 3.72 on average (planned 4.00)
switches agree with the plan 94% of the time
stability margin: smallest 5.5 cm, average 6.7 cm; largest tilt 1.0 deg
```

![Three plots against time. Top, a gait diagram: for each leg, grey blocks where the plan says swing and green bars where its foot switch is closed; the grey blocks step through the legs in the order 0, 2, 4, 1, 3, and the green fills the rest, except for leg 2, whose switch keeps opening for a third of a second after each landing. Middle, the stability margin, mostly between 5 and 7 cm, with short spikes to 17 cm. Bottom, leg 0's foot target: a slow backward ramp during stance, then a quick forward move with a 3.5 cm lift during swing.](./wave-gait.png)

It walks: one leg in the air at a time, body tilting less than 1°, the margin never below 5.5 cm. The spikes to 17 cm are the moments between swings when all five feet are down. Three things in the numbers deserve a closer look.

**It walks 6% faster than asked.** The feet are spheres. During stance the tibia tilts as the leg sweeps back, so the sphere rolls a little on the floor and its centre moves forward, about 6 mm per stance. The robot gains that every step. Real rubber feet do the same.

**It drifts.** 2.5 cm sideways and about 2° of heading in 12 s, from the servos' centring errors: each leg's stride is slightly off. Stage 6 fixes the heading with the gyro.

**Leg 2's switch keeps opening.** After every landing, leg 2's foot switch closes, flickers, and opens for a third of a second, although the plan says it's on the ground. With five legs down, the load is shared according to tiny differences in foot height. Leg 2's femur and knee servos are off-centre by +1.4° and -1.1°, which together hold its foot about 2 mm high, so it barely touches. Exercise 3 calibrates the servos and the problem disappears.

## 4. Exercises

**1.** How high should the feet lift? Try step heights of 1, 3.5 and 6 cm on the flat floor and on the blocks of Stage 7 (`build(blocks=40)`).

<details>
<summary>Solution</summary>

```python
"""How high should a foot lift? Walk with different step heights and compare."""
import numpy as np

from build_model import build
from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod

for terrain, model in [("flat floor", build().compile()), ("blocks", build(blocks=40).compile())]:
    for height in (0.01, 0.035, 0.06):
        robot = Pentapod(model, start_angles=angles_from_feet(neutral_feet()))
        gait = Gait("wave", period=1.0, step_height=height)
        tilts = []
        for _ in range(round(20 / CONTROL_DT)):
            robot.set_targets(angles_from_feet(gait.update(CONTROL_DT, v=(0.08, 0))))
            robot.step()
            tilts.append(np.degrees(np.abs(robot.true_rpy()[:2])).max())
        mass = robot.model.body_subtreemass[1]
        distance = robot.true_position()[0]
        print(f"{terrain:10s} step height {height * 100:3.1f} cm: moved {distance:.2f} m,"
              f" cost of transport {robot.energy / (mass * 9.81 * distance):.2f},"
              f" worst tilt {max(tilts):4.1f} deg")
```

```text
flat floor step height 1.0 cm: moved 1.51 m, cost of transport 0.86, worst tilt  1.1 deg
flat floor step height 3.5 cm: moved 1.70 m, cost of transport 1.45, worst tilt  1.1 deg
flat floor step height 6.0 cm: moved 1.69 m, cost of transport 1.78, worst tilt  1.0 deg
blocks     step height 1.0 cm: moved 0.20 m, cost of transport 10.17, worst tilt  1.8 deg
blocks     step height 3.5 cm: moved 1.36 m, cost of transport 2.18, worst tilt  8.6 deg
blocks     step height 6.0 cm: moved 1.59 m, cost of transport 2.24, worst tilt  8.6 deg
```

The **cost of transport** (energy divided by weight times distance; Stage 6 explains it) rises with step height: lifting costs work. But at 1 cm the feet scuff the floor and lose distance, and on blocks they catch on every edge: the robot gets 20 cm and stops. Lift as little as the ground allows: about 3.5 cm on flat floors, more on rough ones.

</details>

**2.** What limits the stride? Find how far all the feet can move forward and back from home, and the stride each gait needs for 0.2 m/s.

<details>
<summary>Solution</summary>

```python
"""What limits the stride? Find how far forward and back each foot can reach."""
import numpy as np

from kinematics import Unreachable, angles_from_feet, neutral_feet

home = neutral_feet()
for direction, sign in [("forward", 1), ("backward", -1)]:
    reach = 0.0
    for d in np.arange(0.0, 0.2, 0.001):
        feet = home + np.array([sign * d, 0, 0])      # every foot shifted along x together
        try:
            angles_from_feet(feet)
            reach = d
        except Unreachable:
            break
    print(f"all feet can move {reach * 100:.1f} cm {direction} from home")
for name, duty, period in [("wave", 0.8, 1.0), ("ripple", 0.6, 0.8)]:
    print(f"{name}: stride = speed x {duty} x {period} s, so 0.2 m/s needs a"
          f" {0.2 * duty * period * 100:.1f} cm stride")
```

```text
all feet can move 9.0 cm forward from home
all feet can move 10.0 cm backward from home
wave: stride = speed x 0.8 x 1.0 s, so 0.2 m/s needs a 16.0 cm stride
ripple: stride = speed x 0.6 x 0.8 s, so 0.2 m/s needs a 9.6 cm stride
```

A foot travels one stride, $v\beta T$, during each stance. The legs reach about 9 cm either way, so strides up to about 18 cm fit, and the wave gait could in theory reach 0.2 m/s. In practice, Stage 6 finds the limit comes earlier, from the servos' speed and the feet slipping.

</details>

**3.** Calibrate the servos: on the test stand, ask every servo for 0, measure where it really goes, and subtract that from every target. Does leg 2's switch stop flickering?

<details>
<summary>Solution</summary>

```python
"""Calibrate the servos: measure each one's centring error on the test stand, then cancel it."""
import numpy as np

from build_model import build
from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod

# 1. On the stand, with the legs unloaded, ask every servo for 0 and see where it really goes.
#    (On the real robot you would read the angles with a protractor or a jig.)
stand = Pentapod(build(fixed=True).compile(), seed=0)
stand.set_targets(np.zeros((5, 3)))
for _ in range(50):
    stand.step()
offsets = stand.true_joint_angles()                 # the centring error of each servo
print("measured offsets (deg):\n", np.degrees(offsets).round(1))
print("true trims (deg):\n", np.degrees(stand.trim.reshape(5, 3)).round(1))


# 2. Walk the same robot (same seed: the same servos) with and without the correction
def walk(correction):
    robot = Pentapod(seed=0, start_angles=angles_from_feet(neutral_feet()) - correction)
    gait = Gait("wave", period=1.0)
    agree = []
    for _ in range(round(12 / CONTROL_DT)):
        robot.set_targets(angles_from_feet(gait.update(CONTROL_DT, v=(0.06, 0))) - correction)
        robot.step()
        if robot.time > 2:
            agree.append(robot.read_feet() == gait.stance())
    print(f"heading after 12 s {np.degrees(robot.true_rpy()[2]):+.1f} deg;"
          f" foot switches agree with the plan, per leg: {np.mean(agree, axis=0).round(2)}")


print("uncalibrated:", end=" ")
walk(np.zeros((5, 3)))
print("calibrated:  ", end=" ")
walk(offsets)
```

```text
measured offsets (deg):
 [[ 0.2 -0.7  0.1]
 [ 0.2 -1.3  0.1]
 [ 2.   0.9 -1.2]
 [-1.9 -1.5 -0.1]
 [-3.5 -0.9 -2. ]]
true trims (deg):
 [[ 0.2 -0.2  1. ]
 [ 0.2 -0.8  0.5]
 [ 2.   1.4 -1.1]
 [-1.9 -0.9  0.1]
 [-3.5 -0.3 -1.9]]
uncalibrated: heading after 12 s -1.9 deg; foot switches agree with the plan, per leg: [1.   0.98 0.7  1.   1.  ]
calibrated:   heading after 12 s -0.4 deg; foot switches agree with the plan, per leg: [1. 1. 1. 1. 1.]
```

After calibration every switch agrees with the plan, and the heading drift drops from 1.9° to 0.4°. The measured offsets aren't exactly the true ones: on the stand the legs sag slightly under their own weight, which shifts the femur and tibia readings by about half a degree. Still good enough. On the real robot, you'd do this with a jig that holds each leg at a known angle. Stage 9 comes back to it.

</details>

**4.** Could it walk on SG90 micro servos, the cheap blue ones: 0.18 N·m stall torque and a little faster?

<details>
<summary>Solution</summary>

```python
"""Could it stand on SG90 micro servos (0.18 N m stall torque, faster but weaker)?"""
import numpy as np

import build_model
from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod

for name, stall, speed in [("MG996R-class", 1.0, 7.0), ("SG90-class", 0.18, 10.0)]:
    build_model.STALL_TORQUE = stall            # build() reads these when it makes the servos
    build_model.BACK_EMF = stall / speed
    model = build_model.build().compile()
    for joint in range(6, model.nv):            # the servo joints' damping is set from BACK_EMF
        model.dof_damping[joint] = stall / speed + build_model.FRICTION_DAMPING
    robot = Pentapod(model, start_angles=angles_from_feet(neutral_feet()))
    for _ in range(100):                        # hold the standing pose for 2 s
        robot.step()
    print(f"{name}: standing, body height {robot.true_position()[2]:.3f} m (about 0.100 is"
          f" right); worst femur torque {np.abs(robot.joint_torques()[:, 1]).max():.2f} N m")
    gait, lowest = Gait("wave", period=1.0), 1.0     # now try to walk for 10 s
    for _ in range(500):
        robot.set_targets(angles_from_feet(gait.update(CONTROL_DT, v=(0.06, 0))))
        robot.step()
        lowest = min(lowest, robot.true_position()[2])
    print(f"   walking: moved {robot.true_position()[0]:.2f} m in 10 s (0.64 is right);"
          f" lowest body height {lowest:.3f} m")
```

```text
MG996R-class: standing, body height 0.100 m (about 0.100 is right); worst femur torque 0.27 N m
   walking: moved 0.64 m in 10 s (0.64 is right); lowest body height 0.098 m
SG90-class: standing, body height 0.092 m (about 0.100 is right); worst femur torque 0.18 N m
   walking: moved 0.37 m in 10 s (0.64 is right); lowest body height 0.081 m
```

It stands, sagging, with its femur servos already at stall. Walking puts the weight on four legs, then three, and it limps: the body sinks to 8 cm, and it covers barely half the distance. For a 1.5 kg robot, micro servos are too weak; a lighter robot with shorter legs might manage. Checking the torque margin in simulation before buying 15 servos is cheaper than finding out after.

</details>

## 5. Common bugs

| Symptom | Cause |
| --- | --- |
| The robot walks backward | Stance feet must move by $-\mathbf v$ in the body frame |
| It shuffles on the spot | Landing points not ahead of home, so each stance undoes the last |
| Feet slam down or jerk | Linear interpolation in swing: use a smooth profile with zero speed at the ends |
| It tips during some swings | Two neighbouring legs in the air at once: check the phase offsets |
| A foot switch flickers in stance | Uneven foot heights: calibrate the servos (or feel for the ground, Stage 7) |
| `Unreachable` when walking fast | The stride is longer than the leg can reach: lower the speed or raise the period |

## 6. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Duty factor | $\beta$ = fraction of the cycle in stance; wave: $4/5$ |
| Stance foot | $\dot{\mathbf p} = -\mathbf v - \omega\times\mathbf p$ |
| Landing point | $\mathbf p_{\text{home}} + (\mathbf v + \omega\times\mathbf p_{\text{home}})\,\beta T/2$ |
| Swing profile | $s(u) = 3u^2 - 2u^3$ forward, $h\sin(\pi u)$ up |
| Stride | $v\beta T$ |
| Walk | `feet = gait.update(dt, v=(vx, vy), omega=w)`, `robot.set_targets(angles_from_feet(feet))` |

**Next:** [Stage 6: Faster gaits and steering](/projects/Legged%20Simulation/gaits-and-steering/).
