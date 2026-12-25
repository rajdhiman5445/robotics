---
title: "Stage 3: Leg Kinematics"
description: Forward and inverse kinematics of a three-joint leg - from joint angles to the foot and back with the law of cosines - frames for the body and each leg, a check against MuJoCo, and a leg drawing shapes on the test stand.
order: 3
tags:
  - mujoco
  - robotics
  - legged
---

## 1. Thinking in feet, not joints

Walking is easiest to plan in terms of **where the feet go**: this foot moves 5 cm forward, that one lifts 3 cm. But the servos take **joint angles**. Two maps connect them:

- **Forward kinematics (FK):** joint angles to foot position. Always has one answer.
- **Inverse kinematics (IK):** foot position to joint angles. The one you need for walking. It may have two answers, or none if the foot is out of reach.

## 2. Frames

Positions only mean something relative to a **frame**:

- The **body frame** sits at the centre of the body: x forward (toward leg 0), y left, z up.
- Each **leg frame** sits at its coxa joint, turned so that x points straight out from the body, with z up.

Leg $i$'s frame is the body frame turned by $\psi_i = 72° \times i$ and moved to the coxa joint at $R_b(\cos\psi_i, \sin\psi_i, 0)$, with $R_b$ = 9 cm. Converting a point between them is a rotation and a shift; doing the leg math in the leg frame means one IK for all five legs.

## 3. Forward kinematics

Seen from above, the coxa angle $\gamma$ turns the whole leg. Seen from the side, the leg is a two-link arm: the femur (length $L_2$) at angle $\alpha$ above horizontal, the tibia (length $L_3$) at a further angle $\beta$ (negative bends the knee down). With the coxa link $L_1$ in front of them, the foot's horizontal reach and height are

$$
r = L_1 + L_2\cos\alpha + L_3\cos(\alpha + \beta), \qquad z = L_2\sin\alpha + L_3\sin(\alpha + \beta),
$$

and in the leg frame the foot is at $(r\cos\gamma,\; r\sin\gamma,\; z)$.

## 4. Inverse kinematics

Given the foot at $(x, y, z)$ in the leg frame:

1. **Coxa:** point the leg at the foot: $\gamma = \operatorname{atan2}(y, x)$.
2. **Reduce to the side view:** the foot's horizontal distance from the femur joint is $r' = \sqrt{x^2 + y^2} - L_1$, and its straight-line distance is $d = \sqrt{r'^2 + z^2}$.
3. **Law of cosines** in the triangle femur joint - knee - foot, with sides $L_2$, $L_3$ and $d$. The angle at the knee, and the angle at the femur joint between the femur and the line to the foot, are

$$
\kappa = \arccos\frac{L_2^2 + L_3^2 - d^2}{2L_2L_3}, \qquad \phi = \arccos\frac{L_2^2 + d^2 - L_3^2}{2L_2d}.
$$

4. **Femur and tibia:** the line to the foot points at $\operatorname{atan2}(z, r')$; the femur is $\phi$ above it, and the knee bends down by what $\kappa$ leaves of a straight leg:

$$
\alpha = \operatorname{atan2}(z, r') + \phi, \qquad \beta = -(\pi - \kappa).
$$

If $d > L_2 + L_3$ the foot is too far; if $d < \lvert L_2 - L_3\rvert$ it's too close. Either way there's no triangle, and the code raises `Unreachable` rather than sending nonsense to the servos.

The other triangle, with the knee pointing down instead of up, is also a solution. Exercise 1 shows why we never use it.

On top of the leg IK, two more functions make walking easy:

- `angles_from_feet(feet)` takes all five feet in the **body frame** and returns the 15 joint angles.
- `body_ik(feet, position, rpy)` keeps the feet fixed on the ground and moves and turns the **body** above them. Stage 4 uses it.

Create `kinematics.py`:

```python
"""Leg and body kinematics for the pentapod.

Frames: the body frame has x forward (toward leg 0), y left, z up, origin at the body centre.
Each leg's frame has its origin at the coxa joint, x pointing radially outward, z up.
Foot positions are those of the centre of the foot sphere.
"""
import numpy as np

from build_model import BODY_RADIUS, COXA, FEMUR, LEG_ANGLES, N_LEGS, TIBIA

FOOT = TIBIA - 0.012       # from the tibia joint to the foot sphere's centre
HIPS = np.stack([BODY_RADIUS * np.cos(LEG_ANGLES), BODY_RADIUS * np.sin(LEG_ANGLES),
                 np.zeros(N_LEGS)], axis=1)          # coxa joints in the body frame


class Unreachable(ValueError):
    pass


def leg_fk(coxa, femur, tibia):
    """Joint angles to the foot position in the leg frame."""
    r = COXA + FEMUR * np.cos(femur) + FOOT * np.cos(femur + tibia)   # horizontal reach
    z = FEMUR * np.sin(femur) + FOOT * np.sin(femur + tibia)
    return np.array([r * np.cos(coxa), r * np.sin(coxa), z])


def leg_ik(foot):
    """Foot position in the leg frame to joint angles (knee up). Raises Unreachable."""
    x, y, z = foot
    coxa = np.arctan2(y, x)
    r = np.hypot(x, y) - COXA            # horizontal distance from the femur joint
    d = np.hypot(r, z)                   # straight-line distance from femur joint to foot
    if d > FEMUR + FOOT or d < abs(FEMUR - FOOT):
        raise Unreachable(f"foot {np.round(foot, 3)} is {d:.3f} m from the femur joint")
    # law of cosines: the triangle femur joint - knee - foot
    knee_inner = np.arccos((FEMUR**2 + FOOT**2 - d**2) / (2 * FEMUR * FOOT))
    femur = np.arctan2(z, r) + np.arccos((FEMUR**2 + d**2 - FOOT**2) / (2 * FEMUR * d))
    tibia = -(np.pi - knee_inner)
    return np.array([coxa, femur, tibia])


def to_leg_frame(i, point):
    """A point in the body frame, expressed in leg i's frame."""
    c, s = np.cos(LEG_ANGLES[i]), np.sin(LEG_ANGLES[i])
    dx, dy, dz = np.asarray(point) - HIPS[i]
    return np.array([c * dx + s * dy, -s * dx + c * dy, dz])


def to_body_frame(i, point):
    c, s = np.cos(LEG_ANGLES[i]), np.sin(LEG_ANGLES[i])
    x, y, z = point
    return HIPS[i] + np.array([c * x - s * y, s * x + c * y, z])


def feet_from_angles(angles):
    """(5, 3) joint angles to (5, 3) foot positions in the body frame."""
    return np.array([to_body_frame(i, leg_fk(*angles[i])) for i in range(N_LEGS)])


def angles_from_feet(feet):
    """(5, 3) foot positions in the body frame to (5, 3) joint angles."""
    return np.array([leg_ik(to_leg_frame(i, feet[i])) for i in range(N_LEGS)])


def rotation(roll, pitch, yaw):
    """Rotation matrix from body to world for the given roll, pitch, yaw (radians)."""
    cr, sr, cp, sp, cy, sy = (np.cos(roll), np.sin(roll), np.cos(pitch), np.sin(pitch),
                              np.cos(yaw), np.sin(yaw))
    return np.array([[cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
                     [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
                     [-sp, cp * sr, cp * cr]])


def body_ik(feet_ground, position=(0, 0, 0), rpy=(0, 0, 0)):
    """Joint angles that put the feet at `feet_ground` (fixed points, in a frame on the ground
    under the body's neutral position) with the body moved to `position` and turned by `rpy`."""
    R = rotation(*rpy)
    feet_body = (np.asarray(feet_ground) - np.asarray(position)) @ R    # R^T (p - t), row-wise
    return angles_from_feet(feet_body)


def neutral_feet(radius=0.21, height=0.09):
    """Foot positions in the body frame for standing: on a circle, `height` below the body."""
    return np.stack([radius * np.cos(LEG_ANGLES), radius * np.sin(LEG_ANGLES),
                     np.full(N_LEGS, -height)], axis=1)
```

## 5. Checking it

Kinematics code with a sign wrong somewhere still produces numbers, so check it against something independent. MuJoCo computes the same foot positions from its model, and IK should undo FK. Create `check_kinematics.py`:

```python
"""Check the kinematics against MuJoCo, and check that IK undoes FK."""
import mujoco
import numpy as np

from build_model import COXA, build
from kinematics import angles_from_feet, feet_from_angles, leg_fk, leg_ik, neutral_feet

# 1. Forward kinematics: put random joint angles into MuJoCo and compare foot positions
model = build(floor=False).compile()
data = mujoco.MjData(model)
qadr = [model.joint(f"{j}{i}").qposadr[0] for i in range(5) for j in ("coxa", "femur", "tibia")]
servo_joints = [model.joint(f"{j}{i}").id for i in range(5) for j in ("coxa", "femur", "tibia")]
low, high = model.jnt_range[servo_joints].T
rng = np.random.default_rng(1)
worst = 0.0
for _ in range(200):
    angles = rng.uniform(low, high).reshape(5, 3)
    data.qpos[:] = 0
    data.qpos[3] = 1                       # body at the origin, not rotated
    data.qpos[qadr] = angles.ravel()
    mujoco.mj_kinematics(model, data)      # positions only, no physics
    mujoco_feet = np.array([data.site(f"foot{i}").xpos for i in range(5)])
    worst = max(worst, np.abs(mujoco_feet - feet_from_angles(angles)).max())
print(f"FK against MuJoCo, worst error: {worst:.1e} m")

# 2. Inverse kinematics: IK(FK(angles)) should give the angles back
worst = 0.0
for _ in range(2000):
    a = np.array([rng.uniform(-0.9, 0.9), rng.uniform(-1.4, 1.4), rng.uniform(-2.7, -0.05)])
    foot = leg_fk(*a)
    if np.hypot(foot[0], foot[1]) - COXA < 0.01:
        continue                           # foot folded back under the femur joint: skip
    worst = max(worst, np.abs(leg_ik(foot) - a).max())
print(f"IK(FK(angles)) worst error: {worst:.1e} rad")
print("standing pose (deg), each leg: coxa, femur, tibia =",
      np.degrees(angles_from_feet(neutral_feet())[0]).round(1))
```

```text
FK against MuJoCo, worst error: 1.7e-16 m
IK(FK(angles)) worst error: 1.9e-14 rad
standing pose (deg), each leg: coxa, femur, tibia = [   0.    13.  -104.5]
```

Both agree to rounding error. The standing pose puts every foot 21 cm from the centre and 9 cm below the body: femur tilted up 13°, knee bent so the tibia points nearly straight down.

## 6. Drawing with a foot

The real test: send IK angles to the servos and see where the foot goes. On the test stand, `leg_draw.py` makes leg 0's foot draw a 6 cm square in its vertical plane and a 4 cm circle in the horizontal plane:

```python
"""On the test stand, make leg 0's foot draw shapes with inverse kinematics, and compare
where the foot really went."""
import matplotlib.pyplot as plt
import numpy as np

from build_model import JOINT_RANGES, build
from kinematics import COXA, FEMUR, FOOT, leg_ik, to_leg_frame
from pentapod import CONTROL_DT, Pentapod

model = build(fixed=True).compile()
CENTRE = np.array([0.12, 0.0, -0.09])        # leg 0's neutral foothold, in its own frame


def draw(path, seconds, trim_error):
    """Send leg 0's foot around `path` (a function of 0..1) once; return commanded and true."""
    robot = Pentapod(model, trim_error=trim_error)
    rest = np.tile(leg_ik(CENTRE), (5, 1))
    angles = rest.copy()
    angles[0] = leg_ik(path(0.0))               # start at the shape's first point
    robot.set_targets(angles)
    for _ in range(25):
        robot.step()
    asked, got = [], []
    steps = round(seconds / CONTROL_DT)
    for k in range(steps + 25):              # one loop, then 0.5 s at the end point
        target = path(min(k / steps, 1.0))
        angles = rest.copy()
        angles[0] = leg_ik(target)
        robot.set_targets(angles)
        robot.step()
        true_foot = robot.data.site("foot0").xpos - robot.data.body("body").xpos
        asked.append(target)
        got.append(to_leg_frame(0, true_foot))
    return np.array(asked), np.array(got)


def square(u, side=0.06):
    """A square in the leg's vertical plane: out, up, in, down."""
    corners = CENTRE + side / 2 * np.array([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1],
                                            [-1, 0, -1]])
    k = min(int(u * 4), 3)
    return corners[k] + (corners[k + 1] - corners[k]) * (u * 4 - k)


def circle(u, radius=0.04):
    """A horizontal circle around the neutral foothold."""
    return CENTRE + radius * np.array([np.cos(2 * np.pi * u), np.sin(2 * np.pi * u), 0])


fig, (side, top) = plt.subplots(1, 2, figsize=(12, 5.2))
# The workspace in the leg's vertical plane: every foot position the joint limits allow
f = np.radians(np.linspace(*JOINT_RANGES["femur"], 120))
t = np.radians(np.linspace(*JOINT_RANGES["tibia"], 120))
F, T = np.meshgrid(f, t)
r = COXA + FEMUR * np.cos(F) + FOOT * np.cos(F + T)
z = FEMUR * np.sin(F) + FOOT * np.sin(F + T)
side.scatter(r.ravel(), z.ravel(), s=1, color="0.35", label="reachable")
angles = leg_ik(CENTRE)
knee = [COXA + FEMUR * np.cos(angles[1]), FEMUR * np.sin(angles[1])]
side.plot([0, COXA, knee[0], CENTRE[0]], [0, 0, knee[1], CENTRE[2]], "o-", lw=3,
          label="leg at rest")
asked, got = draw(square, 4.0, trim_error=False)
side.plot(asked[:, 0], asked[:, 2], "--", label="asked: 6 cm square")
side.plot(got[:, 0], got[:, 2], label="true foot path")
side.axhline(-0.09 - 0.012, color="0.6", lw=1, label="the floor, when standing")
side.set(xlabel="out from the coxa joint (m)", ylabel="up (m)", title="Side view of leg 0",
         aspect="equal")
side.legend(loc="upper right", fontsize=9)

print("drawing                          mean error   worst error")
for label, seconds, trim in [("square, 4 s, servos centred", 4.0, False),
                             ("circle, 4 s, servos centred", 4.0, False),
                             ("circle, 4 s, mis-centred horns", 4.0, True),
                             ("circle, 0.5 s, servos centred", 0.5, False)]:
    asked, got = draw(square if label.startswith("square") else circle, seconds, trim)
    error = np.linalg.norm(asked - got, axis=1) * 1000
    print(f"{label:32s} {error.mean():6.1f} mm   {error.max():6.1f} mm")
    if label.startswith("circle") and "horns" not in label:
        if seconds == 4.0:
            top.plot(asked[:, 0], asked[:, 1], "--", label="asked")
        top.plot(got[:, 0], got[:, 1], label=f"true, one loop in {seconds} s")
top.set(xlabel="out (m)", ylabel="sideways (m)", title="Top view: a 4 cm circle", aspect="equal")
top.legend(fontsize=9)
plt.tight_layout()
plt.show()
```

```text
drawing                          mean error   worst error
square, 4 s, servos centred         1.0 mm      1.8 mm
circle, 4 s, servos centred         1.0 mm      1.5 mm
circle, 4 s, mis-centred horns      1.3 mm      1.9 mm
circle, 0.5 s, servos centred       3.3 mm      6.8 mm
```

![Two plots. Left, a side view of leg 0: a grey crescent of all reachable foot positions, the leg drawn at rest from the coxa joint out and down to its foot, and a 6 cm square traced by the foot, the true path on top of the asked one. Right, a top view: a dashed 4 cm circle asked for, and the true foot paths for a 4 s loop, almost on top of it, and a 0.5 s loop, cutting slightly inside.](./leg-ik.png)

The grey crescent is the leg's **workspace**: every point the foot can reach within the joint limits. The foot follows slow shapes to within 2 mm; what's left is servo sag from the leg's weight, and the horns' centring errors. Drawn 8 times faster, the servos lag, and the foot cuts inside the circle by up to 7 mm. Fast legs are less accurate legs.

## 7. Exercises

**1.** Write the other IK solution, with the knee bent the other way. Does it reach the same foothold? Could the robot use it?

<details>
<summary>Solution</summary>

```python
"""The other answer to the leg IK: the knee below the line from hip to foot."""
import numpy as np

from build_model import JOINT_RANGES
from kinematics import COXA, FEMUR, FOOT, leg_fk, leg_ik


def leg_ik_knee_down(foot):
    x, y, z = foot
    coxa = np.arctan2(y, x)
    r = np.hypot(x, y) - COXA
    d = np.hypot(r, z)
    knee_inner = np.arccos((FEMUR**2 + FOOT**2 - d**2) / (2 * FEMUR * FOOT))
    femur = np.arctan2(z, r) - np.arccos((FEMUR**2 + d**2 - FOOT**2) / (2 * FEMUR * d))
    tibia = +(np.pi - knee_inner)             # the knee bends the other way
    return np.array([coxa, femur, tibia])


foot = np.array([0.12, 0.0, -0.09])
for name, solve in [("knee up", leg_ik), ("knee down", leg_ik_knee_down)]:
    angles = solve(foot)
    back = leg_fk(*angles)
    lo, hi = np.radians(JOINT_RANGES["tibia"])
    print(f"{name:9s}: angles {np.degrees(angles).round(1)} deg, FK gives {back.round(4)},"
          f" tibia within its range: {lo <= angles[2] <= hi}")
```

```text
knee up  : angles [   0.    13.  -104.5] deg, FK gives [ 0.12  0.   -0.09], tibia within its range: True
knee down: angles [   0.  -113.4  104.5] deg, FK gives [ 0.12  0.   -0.09], tibia within its range: False
```

Same foothold, different leg: the femur points down at -113° and the knee bends upward. That needs the tibia servo at +104°, far outside its range (-160° to 0°), and it would put the knee under the body. Joint limits choose the solution: always check them, and pick the branch that respects them.

</details>

**2.** How fast can the foot move? The **Jacobian** $J$ links joint speeds to foot speed, $\dot{\mathbf p} = J\dot{\boldsymbol\theta}$. Compute it at the standing pose, and find the top foot speed in each direction given the servos' 7 rad/s.

<details>
<summary>Solution</summary>

```python
"""How fast can a foot move? The Jacobian links joint speeds to foot speed."""
import numpy as np

from build_model import NO_LOAD_SPEED
from kinematics import leg_fk, leg_ik


def jacobian(angles, h=1e-6):
    """d(foot position)/d(joint angles), by finite differences: a 3 x 3 matrix."""
    J = np.zeros((3, 3))
    for k in range(3):
        step = np.zeros(3)
        step[k] = h
        J[:, k] = (leg_fk(*(angles + step)) - leg_fk(*(angles - step))) / (2 * h)
    return J


angles = leg_ik(np.array([0.12, 0.0, -0.09]))      # the neutral foothold
J = jacobian(angles)
print("J (m per rad):\n", J.round(3))
for name, direction in [("outward", [1, 0, 0]), ("sideways", [0, 1, 0]), ("up", [0, 0, 1])]:
    joint_speeds = np.linalg.solve(J, direction)    # joint speeds for 1 m/s of foot speed
    top = NO_LOAD_SPEED / np.abs(joint_speeds).max()
    print(f"{name:9s}: needs joint speeds {joint_speeds.round(1)} rad/s per m/s;"
          f" top foot speed {top:.2f} m/s")
```

```text
J (m per rad):
 [[ 0.     0.09   0.108]
 [ 0.12   0.     0.   ]
 [ 0.     0.075 -0.003]]
outward  : needs joint speeds [0.  0.4 9. ] rad/s per m/s; top foot speed 0.78 m/s
sideways : needs joint speeds [ 8.3  0.  -0. ] rad/s per m/s; top foot speed 0.84 m/s
up       : needs joint speeds [  0.   12.9 -10.8] rad/s per m/s; top foot speed 0.54 m/s
```

To move the foot at speed $v$ in some direction, solve $J\dot{\boldsymbol\theta} = v\,\mathbf d$ for the joint speeds; the fastest joint hits the 7 rad/s limit first. Lifting is slowest, at 0.54 m/s, because the femur and tibia must both turn fast, in opposite directions. These are unloaded limits; a leg carrying weight is slower. Stage 6 runs into them.

</details>

## 8. Common bugs

| Symptom | Cause |
| --- | --- |
| A leg moves mirror-imaged | Joint axis sign: here the femur and tibia turn about $-y$, so positive lifts |
| One leg is right and the others are wrong | Forgot to rotate into each leg's frame |
| `arccos` returns NaN | The foot is out of reach: check $d$ against $L_2 + L_3$ before calling it |
| Legs fight each other on the stand, stuck and jumping | On a fixed body MuJoCo stops ignoring parent-child contacts: here, coxa against shell; `spec.add_exclude` fixes it |
| Feet land a few millimetres off | Servo sag and centring errors, not the IK: measure on the stand |

## 9. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| FK | $r = L_1 + L_2\cos\alpha + L_3\cos(\alpha+\beta)$, $z = L_2\sin\alpha + L_3\sin(\alpha+\beta)$ |
| Coxa | $\gamma = \operatorname{atan2}(y, x)$ |
| Knee | $\kappa = \arccos\frac{L_2^2 + L_3^2 - d^2}{2L_2L_3}$, $\beta = -(\pi - \kappa)$ |
| Femur | $\alpha = \operatorname{atan2}(z, r') + \arccos\frac{L_2^2 + d^2 - L_3^2}{2L_2d}$ |
| Jacobian | $\dot{\mathbf p} = J\dot{\boldsymbol\theta}$ |
| All legs | `angles_from_feet(feet)`, feet as a (5, 3) array in the body frame |

**Next:** [Stage 4: Standing and balance](/projects/Legged%20Simulation/standing-and-balance/).
