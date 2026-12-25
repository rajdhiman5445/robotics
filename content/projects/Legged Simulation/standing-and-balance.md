---
title: "Stage 4: Standing and Balance"
description: Standing up and the torque it takes, moving and tilting the body with its feet planted, and static stability - the centre of mass, the support polygon and the stability margin - tested by lifting legs until the robot tips.
order: 4
tags:
  - mujoco
  - robotics
  - legged
---

## 1. Standing up

A pentapod lying on its belly stands up by pushing all five feet down at once. `stand_up.py` does it slowly over 2 s for a few stances, and records the largest torque any femur and knee servo needs:

```python
"""Stand up from lying on the belly, and watch how hard the servos work for different stances."""
import numpy as np

from kinematics import angles_from_feet, neutral_feet
from build_model import STALL_TORQUE
from pentapod import CONTROL_DT, Pentapod

LYING = 0.013          # foot centres 1.3 cm below the body centre: the belly is on the floor


def smooth(u):
    u = np.clip(u, 0, 1)
    return u * u * (3 - 2 * u)


def stand_up(radius, height, seconds=2.0):
    robot = Pentapod(start_angles=angles_from_feet(neutral_feet(radius, LYING)))
    times, heights, torques = [], [], []
    for k in range(round((seconds + 1.0) / CONTROL_DT)):
        h = LYING + (height - LYING) * smooth(k * CONTROL_DT / seconds)
        robot.set_targets(angles_from_feet(neutral_feet(radius, h)))
        robot.step()
        times.append(robot.time)
        heights.append(robot.true_position()[2])
        torques.append(np.abs(robot.joint_torques()))
    return np.array(times), np.array(heights), np.array(torques)


print("stance                       final height   peak femur torque   peak knee torque")
for radius, height in [(0.17, 0.09), (0.21, 0.09), (0.25, 0.09), (0.21, 0.13)]:
    t, h, tau = stand_up(radius, height)
    print(f"radius {radius:.2f} m, height {height:.2f} m   {h[-1]:.3f} m"
          f"        {tau[:, :, 1].max():.2f} N m           {tau[:, :, 2].max():.2f} N m")
print(f"(stall torque: {STALL_TORQUE} N m)")
```

```text
stance                       final height   peak femur torque   peak knee torque
radius 0.17 m, height 0.09 m   0.100 m        0.22 N m           0.32 N m
radius 0.21 m, height 0.09 m   0.100 m        0.28 N m           0.22 N m
radius 0.25 m, height 0.09 m   0.097 m        0.39 N m           0.25 N m
radius 0.21 m, height 0.13 m   0.140 m        0.28 N m           0.23 N m
(stall torque: 1.0 N m)
```

On five legs, standing is easy: at most 0.39 N·m, well under the 1 N·m stall torque. A wider stance loads the femurs more (their lever arm to the foot is longer); a narrow one loads the knees more. The body ends 1 cm higher than the asked 9 cm because the "height" is measured to the foot spheres' centres, 1.2 cm above the floor, minus a little servo sag.

## 2. Moving the body, feet planted

With all feet on the ground, the body can move and tilt above them: lean, crouch, look around. That's useful for shifting weight before lifting a leg, for leveling on a slope (Stage 7), and for looking alive.

Keep the footholds fixed in a **ground frame** under the body. If the body moves to position $\mathbf t$ and turns by a rotation $R$ (roll, pitch, yaw), a foothold at $\mathbf p$ is, in the body's own frame, at

$$
\mathbf p_{\text{body}} = R^{\top}(\mathbf p - \mathbf t).
$$

Then leg IK on those body-frame positions gives the joint angles. That's `body_ik` in `kinematics.py`. `body_pose.py` runs a sequence of poses, 1.5 s each, and compares what it asked for with what the body really did:

```python
"""Move and tilt the body while the feet stay planted: inverse kinematics for the whole body."""
import matplotlib.pyplot as plt
import mujoco
import numpy as np

from kinematics import body_ik, neutral_feet
from pentapod import CONTROL_DT, Pentapod

FEET = neutral_feet()          # the footholds, in a frame fixed to the ground under the body
# (name, position offset (m), roll/pitch/yaw (deg)): each held for 1.5 s
POSES = [
    ("lean forward", (0.04, 0, 0), (0, 0, 0)),
    ("lean left", (0, 0.04, 0), (0, 0, 0)),
    ("crouch", (0, 0, -0.03), (0, 0, 0)),
    ("stand tall", (0, 0, 0.03), (0, 0, 0)),
    ("roll right", (0, 0, 0), (12, 0, 0)),
    ("nose down", (0, 0, 0), (0, 12, 0)),
    ("twist", (0, 0, 0), (0, 0, 15)),
    ("look around", (0, 0, 0.02), (8, -8, -15)),
]

robot = Pentapod(start_angles=body_ik(FEET))
start_position = robot.true_position()
renderer = mujoco.Renderer(robot.model, height=500, width=800)
camera = mujoco.MjvCamera()
camera.lookat[:] = [0, 0, 0.08]
camera.distance, camera.elevation, camera.azimuth = 0.6, -18, 140
pictures = {}
current_p, current_r = np.zeros(3), np.zeros(3)
print("pose          asked: position (cm), angles (deg)      got")
for name, position, rpy in POSES:
    target_p, target_r = np.array(position), np.radians(rpy)
    for k in range(round(1.5 / CONTROL_DT)):
        u = min(k * CONTROL_DT / 0.75, 1.0)            # move over 0.75 s, then hold
        u = u * u * (3 - 2 * u)
        p = current_p + (target_p - current_p) * u
        r = current_r + (target_r - current_r) * u
        robot.set_targets(body_ik(FEET, p, r))
        robot.step()
    current_p, current_r = target_p, target_r
    got_p = (robot.true_position() - start_position) * 100
    got_r = np.degrees(robot.true_rpy())
    print(f"{name:13s} {np.round(target_p * 100, 1)}, {np.round(rpy, 1)}   "
          f"{np.round(got_p, 1)}, {np.round(got_r, 1)}")
    if name in ("lean forward", "roll right", "nose down", "look around"):
        renderer.update_scene(robot.data, camera)
        pictures[name] = renderer.render()

fig, axes = plt.subplots(1, 4, figsize=(16, 3.4))
for ax, (name, image) in zip(axes, pictures.items()):
    ax.imshow(image)
    ax.set_title(name)
    ax.axis("off")
plt.tight_layout()
plt.show()
```

```text
pose          asked: position (cm), angles (deg)      got
lean forward  [4. 0. 0.], [0 0 0]   [ 4.3 -0.  -0. ], [-0.  -0.3  0.3]
lean left     [0. 4. 0.], [0 0 0]   [ 0.1  4.4 -0. ], [-0.  -0.2  0.8]
crouch        [ 0.  0. -3.], [0 0 0]   [ 0.  0. -3.], [-0.2 -0.1  0.6]
stand tall    [0. 0. 3.], [0 0 0]   [0. 0. 3.], [-0.1 -0.1  0.6]
roll right    [0 0 0], [12  0  0]   [ 0.1 -0.1 -0. ], [11.9 -0.1  0.7]
nose down     [0 0 0], [ 0 12  0]   [ 0.1  0.  -0.1], [ 0.  11.9  0.6]
twist         [0 0 0], [ 0  0 15]   [-0.  0. -0.], [-0.2 -0.1 15.7]
look around   [0. 0. 2.], [  8  -8 -15]   [-0.1  0.   2. ], [  7.8  -8.2 -14.5]
```

![Four renders of the pentapod with its feet planted: leaning forward, rolled to the right, nose down, and in a combined tilt and twist looking around.](./body-poses.png)

Every pose lands within a few millimetres and under a degree. The leftovers come from the servos' centring errors and sag, and the round feet rolling a little as the legs tilt.

## 3. Static stability

A robot standing still stays up if its **centre of mass** (CoM) is above the **support polygon**: the smallest convex shape enclosing all the feet on the ground. If the CoM's projection on the floor is outside it, gravity tips the robot over the nearest edge.

The **stability margin** is the distance from the CoM's projection to the nearest edge of the support polygon: positive inside, negative outside. It's a number you can compute at every instant of a gait, and keep above zero.

For the pentapod standing with its feet on a circle of radius $R$ = 21 cm:

- **All five feet:** the polygon is a pentagon; its edges are $R\cos 36° = 17$ cm from the centre.
- **One leg lifted:** the edge joining the two neighbours of the lifted leg is $R\cos 72° = 6.5$ cm from the centre: still stable.
- **Two neighbours lifted:** the three remaining feet are all on one side of the robot. The edge joining the outer two is 6.5 cm from the centre, but on the wrong side: the centre is outside the triangle.
- **Two legs that aren't neighbours lifted:** the remaining triangle surrounds the centre with a 6.5 cm margin.

Create `stability.py`. `support_polygon` finds the convex hull of the feet (Andrew's monotone chain), and `stability_margin` the signed distance to its nearest edge:

```python
"""Static stability: is the centre of mass over the area the feet enclose?"""
import numpy as np


def support_polygon(points):
    """Convex hull of 2D points, counter-clockwise (Andrew's monotone chain)."""
    pts = sorted(map(tuple, np.asarray(points)[:, :2]))
    if len(pts) < 3:
        return np.array(pts)

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return np.array(lower[:-1] + upper[:-1])


def stability_margin(feet, com):
    """Distance from the centre of mass (projected down) to the nearest edge of the support
    polygon: positive inside (stable), negative outside (it will tip)."""
    hull = support_polygon(feet)
    if len(hull) < 3:
        return -np.inf                          # one or two feet: no area to stand on
    com = np.asarray(com)[:2]
    margin = np.inf
    for a, b in zip(hull, np.roll(hull, -1, axis=0)):
        edge = b - a
        # signed distance to the edge's line; counter-clockwise hull, so inside is on the left
        d = (edge[0] * (com[1] - a[1]) - edge[1] * (com[0] - a[0])) / np.linalg.norm(edge)
        margin = min(margin, d)
    return margin
```

## 4. Lifting legs until it falls

`lift_legs.py` tries four things, each over 3 s: shift the body (or not), then lift one or two legs 5 cm. It measures the margin just before lifting, using the simulation's true foot positions and centre of mass, and then whether the robot tipped:

```python
"""Lift legs off the ground and see when the pentapod tips over."""
import matplotlib.pyplot as plt
import numpy as np

from kinematics import angles_from_feet, neutral_feet
from pentapod import Pentapod
from stability import stability_margin, support_polygon

EXPERIMENTS = [
    ("lift leg 0", [0], (0.0, 0.0)),
    ("lift legs 0 and 2 (not neighbours)", [0, 2], (0.0, 0.0)),
    ("lift legs 0 and 1 (neighbours)", [0, 1], (0.0, 0.0)),
    ("shift the body, then lift 0 and 1", [0, 1], (-0.081, -0.059)),   # 10 cm toward leg 3
]


def smooth(u):
    u = np.clip(u, 0, 1)
    return u * u * (3 - 2 * u)


fig, axes = plt.subplots(1, 4, figsize=(16, 4.4))
for ax, (label, lifted, shift) in zip(axes, EXPERIMENTS):
    robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
    home = neutral_feet()
    worst_tilt = 0.0
    for k in range(150):                     # 3 s: shift (0-1 s), lift (1-2 s), hold (2-3 s)
        t = k * 0.02
        feet = home - np.array([*shift, 0]) * smooth(t)        # feet move back = body moves on
        for leg in lifted:
            feet[leg, 2] += 0.05 * smooth(t - 1.0)
        robot.set_targets(angles_from_feet(feet))
        robot.step()
        if k == 49:                          # 1 s: shifted, about to lift. Where is everything?
            feet_world = np.array([robot.data.site(f"foot{i}").xpos for i in range(5)])
            com = robot.data.subtree_com[robot.model.body("body").id].copy()
        roll, pitch, _ = robot.true_rpy()
        worst_tilt = max(worst_tilt, np.degrees(np.hypot(roll, pitch)))
    down = [i for i in range(5) if i not in lifted]
    margin = stability_margin(feet_world[down], com)    # computed before lifting: a prediction
    fell = worst_tilt > 5
    print(f"{label:36s} margin {margin * 100:+5.1f} cm, worst tilt {worst_tilt:5.1f} deg"
          f" -> {'TIPPED' if fell else 'stable'}")
    hull = support_polygon(feet_world[down])
    ax.fill(*np.vstack([hull, hull[:1]]).T, alpha=0.3, color="tab:red" if fell else "tab:green")
    ax.plot(feet_world[down, 0], feet_world[down, 1], "o", ms=10, color="0.85", label="foot down")
    ax.plot(feet_world[lifted, 0], feet_world[lifted, 1], "o", ms=10, mfc="none", color="0.85",
            label="foot to lift")
    for i in range(5):
        ax.annotate(str(i), feet_world[i, :2] * 1.2, ha="center", va="center")
    ax.plot(*com[:2], "x", ms=12, mew=3, color="tab:orange", label="centre of mass")
    ax.set(title=f"{label}\nmargin {margin * 100:+.1f} cm: {'tips over' if fell else 'stays up'}",
           aspect="equal",
           xlim=(-0.3, 0.3), ylim=(-0.3, 0.3))
    ax.set_xticks([])
    ax.set_yticks([])
axes[0].legend(loc="lower left", fontsize=8)
plt.tight_layout()
plt.show()
```

```text
lift leg 0                           margin  +6.2 cm, worst tilt   0.5 deg -> stable
lift legs 0 and 2 (not neighbours)   margin  +6.2 cm, worst tilt   0.4 deg -> stable
lift legs 0 and 1 (neighbours)       margin  -6.9 cm, worst tilt  10.9 deg -> TIPPED
shift the body, then lift 0 and 1    margin  +1.5 cm, worst tilt   2.5 deg -> stable
```

![Four top views of the feet, the support polygon of the feet staying down, and the centre of mass. Lifting leg 0, or legs 0 and 2, leaves a green polygon around the centre of mass. Lifting neighbours 0 and 1 leaves a red triangle of legs 2, 3 and 4 with the centre of mass outside it. After shifting the body toward leg 3, the centre of mass is just inside the same triangle.](./lift-legs.png)

The margin predicts the outcome. Lifting two neighbours tips the robot onto its lifted feet. That's the rule every pentapod gait must respect: **never lift two neighbouring legs at once**, unless the body first moves over the remaining feet.

The last experiment does exactly that, and teaches a lesson about mass. The geometry says the centre of mass needs to move 6.5 cm toward leg 3 to reach the triangle's edge. But an 8.5 cm shift of the body wasn't enough: it tipped. The legs hold 59% of the robot's mass and their feet stay put, so the centre of mass moves only about three quarters as far as the body. It took a 10 cm shift to get a margin of 1.5 cm; at 11 cm, a foot was out of reach.

## 5. Exercises

**1.** On three legs, how much harder do the servos work than on five? Predict which of the three standing legs works hardest, and check.

<details>
<summary>Solution</summary>

On five legs the load is shared in a way that depends on millimetre differences in foot height. On three it's fixed by statics: the three upward forces must add up to the weight, and their moments about the centre of mass must cancel. That's three equations for three unknowns:

```python
"""How much harder do the servos work on three legs than on five, and which leg works hardest?"""
import numpy as np

from kinematics import angles_from_feet, neutral_feet
from pentapod import Pentapod

robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
weight = robot.model.body_subtreemass[1] * 9.81
for _ in range(50):
    robot.step()
on_five = np.abs(robot.joint_torques()[:, 1])
feet = neutral_feet()
feet[[0, 2], 2] += 0.05                              # lift legs 0 and 2
for _ in range(100):
    robot.set_targets(angles_from_feet(feet))
    robot.step()
on_three = np.abs(robot.joint_torques()[:, 1])
print("femur torques, five legs down (N m): ", on_five.round(2))
print("femur torques, legs 0, 2 lifted (N m):", on_three.round(2))

# On three feet the split is fixed: the forces must add up to the weight, and their moments
# about the centre of mass must cancel. Three equations, three unknowns.
down = [1, 3, 4]
P = neutral_feet()[down, :2]                         # foot positions; centre of mass at (0, 0)
A = np.vstack([P.T, np.ones(3)])                     # sum F_i x_i = 0, sum F_i y_i = 0, sum F_i = 1
share = np.linalg.solve(A, [0, 0, 1])
lever = 0.12 - 0.045                                 # foot's horizontal distance from the femur
for leg, s in zip(down, share):
    print(f"leg {leg}: carries {s:.0%} of the weight: predicted femur torque"
          f" {s * weight * lever:.2f} N m, measured {on_three[leg]:.2f} N m")
```

```text
femur torques, five legs down (N m):  [0.13 0.27 0.04 0.27 0.12]
femur torques, legs 0, 2 lifted (N m): [0.04 0.45 0.04 0.24 0.26]
leg 1: carries 45% of the weight: predicted femur torque 0.49 N m, measured 0.45 N m
leg 3: carries 28% of the weight: predicted femur torque 0.30 N m, measured 0.24 N m
leg 4: carries 28% of the weight: predicted femur torque 0.30 N m, measured 0.26 N m
```

Leg 1 is alone on its side of the robot, so it carries 45% of the weight. Even so, the busiest servo is at under half its stall torque. The predictions are a little high because the knee takes part of each leg's load.

</details>

**2.** Make the body draw a horizontal 3 cm circle while all five feet stay planted. How closely does it follow?

<details>
<summary>Solution</summary>

```python
"""Make the body draw a 3 cm circle in the air while all five feet stay planted."""
import numpy as np

from kinematics import body_ik, neutral_feet
from pentapod import CONTROL_DT, Pentapod

FEET = neutral_feet()
robot = Pentapod(start_angles=body_ik(FEET, (0.03, 0, 0)))
start = robot.true_position() - np.array([0.03, 0, 0])
errors = []
for k in range(round(8 / CONTROL_DT)):               # two circles, 4 s each
    angle = 2 * np.pi * k * CONTROL_DT / 4
    wanted = np.array([0.03 * np.cos(angle), 0.03 * np.sin(angle), 0])
    robot.set_targets(body_ik(FEET, wanted))
    robot.step()
    errors.append(np.linalg.norm(robot.true_position() - start - wanted))
print(f"body position error: mean {np.mean(errors) * 1000:.1f} mm,"
      f" worst {np.max(errors) * 1000:.1f} mm")
```

```text
body position error: mean 2.9 mm, worst 4.5 mm
```

`body_ik` with a position going around a circle is all it takes. The robot follows to within a few millimetres: the servos lag slightly behind the moving targets, and the centring errors shift the whole circle a little.

</details>

## 6. Common bugs

| Symptom | Cause |
| --- | --- |
| The body moves the opposite way | Moving the body by $\mathbf t$ means moving the feet by $-\mathbf t$ in the body frame |
| Tilts come out twice as big, or in the wrong direction | $R$ instead of $R^{\top}$, or rotation order mixed up |
| `Unreachable` in a big pose | Some foot is out of the leg's workspace: smaller poses, or move the footholds |
| The robot tips although the margin says stable | The margin was computed with the body centre, not the true centre of mass, or before the legs moved |
| The margin is $-\infty$ | Fewer than three feet down: no polygon at all |

## 7. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Body pose to feet | $\mathbf p_{\text{body}} = R^{\top}(\mathbf p - \mathbf t)$, `body_ik(feet, position, rpy)` |
| Support polygon | Convex hull of the feet on the ground |
| Stability margin | Distance from the CoM's projection to the nearest polygon edge; positive is stable |
| Pentagon edge | $R\cos 36°$ from the centre; with one leg up, $R\cos 72°$ |
| The rule | Never lift two neighbouring legs at once |
| Three-leg load split | Solve $\sum F_i = W$, $\sum F_i\,\mathbf p_i = 0$ |

**Next:** [Stage 5: Walking with the wave gait](/projects/Legged%20Simulation/walking-wave-gait/).
