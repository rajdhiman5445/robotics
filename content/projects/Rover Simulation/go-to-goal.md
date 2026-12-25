---
title: "Stage 5: Go to Goal"
description: A steering law that drives the rover to a point, a waypoint follower built on it, and the first complete loop of sensing, estimating and acting - tested against the truth.
order: 5
tags:
  - mujoco
  - robotics
  - navigation
---

## 1. The first full loop

Every autonomous robot runs the same loop, many times a second:

1. **Sense**: read the encoders and the gyro.
2. **Estimate**: update where you think you are (odometry, Stage 4).
3. **Decide**: work out the forward speed and turn rate that bring you closer to the goal.
4. **Act**: send them to the wheel controllers (Stage 3).

This stage writes step 3 and runs the whole loop for the first time.

## 2. A steering law

The rover is at $(x, y)$ with heading $\theta$, and the goal is at $(x_g, y_g)$. Two numbers describe the situation:

$$
d = \sqrt{(x_g - x)^2 + (y_g - y)^2}, \qquad
\alpha = \operatorname{wrap}\!\left(\operatorname{atan2}(y_g - y,\ x_g - x) - \theta\right),
$$

the distance to the goal and the **heading error**: how far the rover must turn to face it. Then:

$$
\omega = \operatorname{clip}(k\,\alpha), \qquad
v = v_{\max} \cdot \min\!\left(1, \frac{d}{d_{\text{slow}}}\right) \cdot \max(0, \cos\alpha).
$$

- The turn rate is proportional to the heading error, a P controller on heading.
- The forward speed slows down within $d_{\text{slow}}$ of the goal, so the rover doesn't overshoot it.
- The factor $\cos\alpha$ is 1 when facing the goal, 0 at 90° off, and negative behind; clipped at zero, it means **turn first, then drive**. Without it, a rover facing away from the goal would drive off in a big loop.

This law steers **through** points; it doesn't care which way the rover faces on arrival. Controlling the final heading as well needs a slightly richer law, an exercise in many robotics courses (the polar-coordinates controller in Siegwart's *Introduction to Autonomous Mobile Robots*).

A **waypoint follower** chains goals: steer to the current waypoint, and move on to the next when within a tolerance (5 cm).

Create `navigation.py`:

```python
"""Steering laws: turn a goal point into (v, omega) commands."""
import numpy as np

from odometry import wrap_angle


def go_to_goal(pose, goal, v_max=0.3, k_heading=3.0, omega_max=2.0, slow_radius=0.3):
    """Drive toward `goal` (x, y) from `pose` (x, y, theta). Returns (v, omega, distance)."""
    dx, dy = goal[0] - pose[0], goal[1] - pose[1]
    distance = np.hypot(dx, dy)
    heading_error = wrap_angle(np.arctan2(dy, dx) - pose[2])

    omega = np.clip(k_heading * heading_error, -omega_max, omega_max)
    # Slow down near the goal, and don't drive forward while facing the wrong way:
    # cos() is 1 when facing the goal and 0 at 90 degrees off.
    v = v_max * min(1.0, distance / slow_radius) * max(0.0, np.cos(heading_error))
    return v, omega, distance


class WaypointFollower:
    def __init__(self, waypoints, tolerance=0.05, **gains):
        self.waypoints = [np.asarray(w, dtype=float) for w in waypoints]
        self.tolerance = tolerance
        self.gains = gains
        self.index = 0

    @property
    def done(self):
        return self.index >= len(self.waypoints)

    def command(self, pose):
        if self.done:
            return 0.0, 0.0
        v, omega, distance = go_to_goal(pose, self.waypoints[self.index], **self.gains)
        if distance < self.tolerance:
            self.index += 1
        return v, omega
```

## 3. Run it

`go_to_goal.py` visits five waypoints: round a 1 m square, through its centre, and home. The rover only knows its pose from odometry (encoders plus the calibrated gyro):

```python
"""Visit a list of waypoints using odometry (encoders + calibrated gyro) to know where we are."""
import matplotlib.pyplot as plt
import numpy as np

from control import VelocityController
from navigation import WaypointFollower
from odometry import Odometry, calibrate_gyro
from rover import Rover, run

WAYPOINTS = [(1.0, 0.0), (1.0, 1.0), (0.0, 1.0), (0.5, 0.5), (0.0, 0.0)]

rover = Rover()
bias = calibrate_gyro(rover)
odometry = Odometry(gyro_weight=1.0, gyro_bias=bias)
velocity = VelocityController()
follower = WaypointFollower(WAYPOINTS)
start, t0 = rover.true_pose(), rover.time        # after the 5 s gyro calibration
estimated, truth = [], []


def controller(r):
    gyro_z, _ = r.read_imu()
    pose = odometry.update(r.read_encoders(), gyro_z)
    v, omega = follower.command(pose)
    velocity.update(r, v, omega)
    estimated.append(pose)
    truth.append(r.true_pose() - start)
    return follower.done            # returning True stops run()


run(rover, controller, duration=60.0)
print(f"all waypoints reached after {rover.time - t0:.1f} s")
estimated, truth = np.array(estimated), np.array(truth)
err = np.hypot(*(truth[-1, :2] - estimated[-1, :2]))
print(f"rover thinks it is at ({estimated[-1, 0]:+.3f}, {estimated[-1, 1]:+.3f});"
      f" it is really at ({truth[-1, 0]:+.3f}, {truth[-1, 1]:+.3f}); error {100 * err:.1f} cm")

fig, ax = plt.subplots(figsize=(7, 7))
ax.plot(truth[:, 0], truth[:, 1], color="#6fa8dc", lw=3, label="true path")
ax.plot(estimated[:, 0], estimated[:, 1], "--", color="#D1B99D", label="odometry estimate")
wx, wy = zip(*WAYPOINTS)
ax.plot(wx[:-1], wy[:-1], "o", color="#e06c5a", ms=12, label="waypoints")
ax.plot(0, 0, "o", color="#7bc47f", ms=12, label="start and finish")
ax.set(xlabel="x (m)", ylabel="y (m)", aspect="equal")
ax.legend(loc="center right")
plt.show()
```

```text
all waypoints reached after 20.9 s
rover thinks it is at (+0.040, +0.029); it is really at (+0.041, +0.032); error 0.3 cm
```

![Top view: the true path and the odometry estimate lie on top of each other, from the origin along the x axis, a rounded corner at (1, 0), up to (1, 1), a wide sweep to (0, 1), a zig-zag through (0.5, 0.5), and back near the origin. Red dots mark the waypoints.](./go-to-goal.png)

The rover finishes 5 cm from home (that's the tolerance), and its estimate is 3 mm from the truth. Look at the shape:

- At each waypoint, the rover **cuts the corner**: it switches to the next goal 5 cm early and turns while still moving.
- After (1, 1) it **swings wide**: it arrives fast, facing up, and has to turn 90° while rolling on.
- The path from (0, 1) to (0.5, 0.5) to (0, 0) is a sharp zig-zag, which the turn-first rule handles by nearly stopping at the middle point.

None of this needs a model of the rover's dynamics. A simple law on top of good wheel control and good odometry is often enough.

## 4. Exercises

**1.** Change the heading gain `k_heading` to 1 and to 8. How do the time and the path length change? What's the trade-off?

<details>
<summary>Solution</summary>

This script runs the tour with any gain, and also answers exercise 2:

```python
import numpy as np
from control import VelocityController
from navigation import WaypointFollower
from odometry import Odometry, calibrate_gyro
from rover import Rover, run

WAYPOINTS = [(1.0, 0.0), (1.0, 1.0), (0.0, 1.0), (0.5, 0.5), (0.0, 0.0)]


def tour(k_heading=3.0, use_gyro=True):
    rover = Rover()
    bias = calibrate_gyro(rover)
    odometry = Odometry(gyro_weight=1.0 if use_gyro else 0.0, gyro_bias=bias)
    velocity = VelocityController()
    follower = WaypointFollower(WAYPOINTS, k_heading=k_heading)
    start, t0 = rover.true_pose(), rover.time
    path = []

    def controller(r):
        gyro_z, _ = r.read_imu()
        pose = odometry.update(r.read_encoders(), gyro_z if use_gyro else None)
        velocity.update(r, *follower.command(pose))
        path.append(r.true_pose() - start)
        return follower.done

    run(rover, controller, duration=60.0)
    path = np.array(path)
    length = np.sum(np.hypot(*np.diff(path[:, :2], axis=0).T))
    error = np.hypot(*(path[-1, :2] - odometry.pose[:2]))
    return rover.time - t0, length, error


for k in (1.0, 3.0, 8.0):
    t, length, error = tour(k_heading=k)
    print(f"k_heading {k}: {t:.1f} s, drove {length:.2f} m, final error {100 * error:.1f} cm")
t, length, error = tour(use_gyro=False)
print(f"encoders only: {t:.1f} s, final error {100 * error:.1f} cm")
```

```text
k_heading 1.0: 24.0 s, drove 4.61 m, final error 0.1 cm
k_heading 3.0: 20.9 s, drove 4.26 m, final error 0.3 cm
k_heading 8.0: 20.8 s, drove 4.24 m, final error 0.3 cm
encoders only: 20.9 s, final error 37.3 cm
```

With $k = 1$ the rover turns lazily and drives wide arcs: 8% further and 15% slower. Beyond $k = 3$ it barely helps, because the turn rate is clipped at 2 rad/s and the forward speed already waits for the heading. Very high gains on a real robot also make it twitchy: every small noise in the heading estimate becomes a jerk of the wheels.

</details>

**2.** Run the tour with encoder-only odometry (no gyro). How far off is the estimate at the end?

<details>
<summary>Solution</summary>

In the output above, the last line: 37 cm after only 21 s, against 0.3 cm with the gyro. And because the rover steers by its estimate, the **true** path is wrong by the same amount: the rover believes it has come home, and it hasn't. Good control can't make up for bad estimation.

</details>

**3.** Make the rover drive a figure of eight: two loops of radius 0.5 m that touch at the origin. Write the waypoints.

<details>
<summary>Solution</summary>

Put waypoints on two circles centred at (0, 0.5) and (0, -0.5), going round one counter-clockwise and the other clockwise. Eight points per circle is enough:

```python
import numpy as np

angles = np.linspace(0, 2 * np.pi, 9)[1:]
upper = [(0.5 * np.sin(a), 0.5 - 0.5 * np.cos(a)) for a in angles]     # counter-clockwise
lower = [(0.5 * np.sin(a), -0.5 + 0.5 * np.cos(a)) for a in angles]    # clockwise
WAYPOINTS = upper + lower
```

Both circles start and end at the origin, and both start out heading in +x, so the rover crosses from one to the other smoothly. Use these in `go_to_goal.py` in place of the square: the rover takes about 38 s, and its estimate ends within 4 mm of the truth.

</details>

## 5. Common bugs

| Symptom | Cause |
| --- | --- |
| Rover spins in circles near the goal | No slow-down near the goal, or a tolerance smaller than the rover can achieve |
| Rover takes the long way round | Heading error not wrapped: a 350° error instead of -10° |
| Rover drives away from a goal behind it | No $\max(0, \cos\alpha)$ factor |
| Waypoints reached in the estimate but not in reality | Odometry drift. Check against `true_pose()` |
| Very slow at every waypoint | The slow-down radius is too large for the waypoint spacing |

## 6. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Distance and heading error | $d = \sqrt{\Delta x^2 + \Delta y^2}$, $\alpha = \operatorname{wrap}(\operatorname{atan2}(\Delta y, \Delta x) - \theta)$ |
| Turn | $\omega = \operatorname{clip}(k\alpha)$ |
| Drive | $v = v_{\max}\min(1, d/d_{\text{slow}})\max(0, \cos\alpha)$ |
| Follow points | `WaypointFollower(points).command(pose)` gives `(v, omega)` |
| Stop `run` early | Return `True` from the controller |

**Next:** [Stage 6: Obstacle avoidance](/projects/Rover%20Simulation/obstacle-avoidance/).
