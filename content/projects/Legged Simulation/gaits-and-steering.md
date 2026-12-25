---
title: "Stage 6: Faster Gaits and Steering"
description: The ripple gait with two legs in the air, comparing gaits by speed, stability and cost of transport, walking in any direction, turning on the spot, holding a heading with the gyro, and driving the pentapod from the keyboard.
order: 6
tags:
  - mujoco
  - robotics
  - legged
---

## 1. The ripple gait

The wave gait keeps four feet down, which is safe but slow: each leg spends only a fifth of the cycle moving forward. To go faster, lift **two legs at a time**. With $\beta = 3/5$, each leg swings for two fifths of the cycle, and three feet are always down.

Stage 4 showed which pairs are allowed: never two neighbours. Lifting legs in the order 0, 2, 4, 1, 3, with each swing overlapping the next, the pairs in the air are (0, 2), (2, 4), (4, 1), (1, 3), (3, 0): never neighbours, and always a triangle of feet around the centre. This **ripple gait** is already in `gait.py`, as `Gait("ripple")`.

## 2. Comparing gaits

Three numbers describe a gait:

- **Speed**, and the top speed before it starts to stumble.
- **Stability margin**: the smallest distance from the centre of mass to the edge of the support polygon, during the walk.
- **Cost of transport**: the energy used, divided by weight times distance,

$$
\text{CoT} = \frac{E}{m g d}.
$$

It has no units, so it compares machines of any size; lower is better. A person walking is around 0.2, and small legged robots are typically well above 1.

`compare_gaits.py` walks each gait at a range of speeds for 10 s and measures all three, plus the largest servo torque and how often fewer than three switches were closed:

```python
"""Compare the wave and ripple gaits: how fast, how stable, how much energy."""
import numpy as np

from gait import Gait
from kinematics import Unreachable, angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod
from stability import stability_margin

G = 9.81


def trial(name, period, speed, seconds=10.0):
    robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
    gait = Gait(name, period=period)
    mass = robot.model.body_subtreemass[robot.model.body("body").id]
    margins, torques, tilt, few_feet, samples = [], [], 0.0, 0, 0
    try:
        for _ in range(round(seconds / CONTROL_DT)):
            robot.set_targets(angles_from_feet(gait.update(CONTROL_DT, v=(speed, 0.0))))
            robot.step()
            if robot.time > 2.0:
                touch = robot.read_feet()
                feet = np.array([robot.data.site(f"foot{i}").xpos for i in range(5)])
                com = robot.data.subtree_com[robot.model.body("body").id]
                samples += 1
                if touch.sum() >= 3:
                    margins.append(stability_margin(feet[touch], com))
                else:
                    few_feet += 1              # fewer than three feet down: no support polygon
                torques.append(np.abs(robot.joint_torques()).max())
            tilt = max(tilt, np.degrees(np.abs(robot.true_rpy()[:2])).max())
    except Unreachable:
        return None
    distance = robot.true_position()[0]
    return {"speed": distance / seconds, "margin": min(margins), "tilt": tilt,
            "few": few_feet / samples,
            "torque": max(torques), "cot": robot.energy / (mass * G * distance)}


print("gait    period  asked  got    smallest margin  under 3 feet  largest tilt  peak torque"
      "  cost of transport")
for name, period, speeds in [("wave", 1.0, [0.04, 0.06, 0.08, 0.10, 0.12]),
                             ("ripple", 0.8, [0.06, 0.12, 0.18, 0.24, 0.30])]:
    for speed in speeds:
        r = trial(name, period, speed)
        if r is None:
            print(f"{name:8s} {period:.1f} s  {speed:.2f}    a foot target is out of reach")
            continue
        print(f"{name:7s} {period:.1f} s   {speed:.2f}   {r['speed']:.3f}"
              f"  {r['margin'] * 100:5.1f} cm"
              f"         {r['few']:5.1%}         {r['tilt']:4.1f} deg      {r['torque']:.2f} N m"
              f"     {r['cot']:.2f}")
```

```text
gait    period  asked  got    smallest margin  under 3 feet  largest tilt  peak torque  cost of transport
wave    1.0 s   0.04   0.043    5.8 cm          0.0%          0.9 deg      0.41 N m     2.31
wave    1.0 s   0.06   0.064    5.5 cm          0.0%          1.0 deg      0.41 N m     1.72
wave    1.0 s   0.08   0.085    5.1 cm          0.0%          1.1 deg      0.43 N m     1.46
wave    1.0 s   0.10   0.105    4.8 cm          0.0%          2.3 deg      0.44 N m     1.36
wave    1.0 s   0.12   0.126    4.5 cm         10.0%          3.3 deg      0.60 N m     1.32
ripple  0.8 s   0.06   0.063    5.3 cm          0.0%          1.0 deg      0.38 N m     1.53
ripple  0.8 s   0.12   0.126    4.6 cm          0.0%          0.9 deg      0.42 N m     1.02
ripple  0.8 s   0.18   0.188    3.9 cm          0.0%          1.0 deg      0.45 N m     0.96
ripple  0.8 s   0.24   0.250    3.7 cm          5.0%          3.1 deg      0.55 N m     1.00
ripple  0.8 s   0.30   0.312    3.0 cm         22.5%          5.9 deg      0.76 N m     1.10
```

What the table says:

- **The ripple gait is about twice as fast** before trouble: 0.18 m/s cleanly, against 0.10 for the wave.
- **Faster costs stability.** The margin shrinks as the speed grows, and at the top speeds feet start to bounce and skip (the "under 3 feet" column): the body rocks, and the peak torque jumps.
- **Faster is cheaper, up to a point.** Much of the energy goes into lifting and holding the legs every cycle, whatever the speed, so covering more ground per cycle lowers the cost per metre. Past the clean top speed, stumbling wastes energy and the cost rises again.
- **The ripple gait is cheaper at the same speed**: 1.53 against 1.72 at 6 cm/s. One likely reason: with fewer feet down, fewer legs fight each other's small position errors.

A useful rule: walk with the wave gait on difficult ground, and with the ripple gait when speed matters.

## 3. Walking in any direction, and turning

The gait takes a velocity $(v_x, v_y)$ and a turn rate $\omega$, in the body frame. Since the pentapod has no front, $v_y$ works just as well as $v_x$: it walks sideways without turning. And with $\mathbf v = 0$ and $\omega \neq 0$, the feet move around the centre: it **turns on the spot**.

Without feedback, the servos' small errors add up: each stride is slightly wrong, and the robot's heading drifts. The fix is the rover's: **integrate the gyro** to track the heading, and correct the turn command,

$$
\omega_{\text{cmd}} = \omega_{\text{plan}} + K\,(\psi_{\text{plan}} - \hat\psi),
$$

where $\psi_{\text{plan}}$ is the heading the commands should have produced and $\hat\psi$ the gyro's estimate. First, measure the gyro's bias while standing still, as in the rover's odometry stage.

Create `steering.py`:

```python
"""Steering helpers: a gyro heading hold, and a route of timed velocity commands."""
import numpy as np

from pentapod import CONTROL_DT


def calibrate_gyro(robot, seconds=2.0):
    """Stand still and average the gyro: whatever it reads now is bias."""
    readings = []
    for _ in range(round(seconds / CONTROL_DT)):
        robot.step()
        readings.append(robot.read_imu()[0])
    return np.mean(readings, axis=0)


class HeadingHold:
    """Integrate the gyro to track heading, and correct the turn command to follow the plan."""

    def __init__(self, gyro_bias, gain=2.0):
        self.bias = gyro_bias
        self.gain = gain
        self.heading = 0.0          # estimated from the gyro
        self.planned = 0.0          # where the commands say we should be facing

    def update(self, robot, omega):
        gyro, _ = robot.read_imu()
        self.heading += (gyro[2] - self.bias[2]) * CONTROL_DT
        self.planned += omega * CONTROL_DT
        return omega + self.gain * (self.planned - self.heading)


def follow_route(robot, gait, route, heading_hold=None):
    """Walk a list of (seconds, vx, vy, omega) segments. Returns the true path (x, y, yaw)."""
    from kinematics import angles_from_feet
    path = []
    for seconds, vx, vy, omega in route:
        for _ in range(round(seconds / CONTROL_DT)):
            w = heading_hold.update(robot, omega) if heading_hold else omega
            robot.set_targets(angles_from_feet(gait.update(CONTROL_DT, v=(vx, vy), omega=w)))
            robot.step()
            x, y, _ = robot.true_position()
            path.append((x, y, robot.true_rpy()[2]))
    return np.array(path)
```

`walk_square.py` walks two 1 m squares with the ripple gait: one without turning (forward, left, back, right), and one turning 90° on the spot at each corner. Each with and without the heading hold:

```python
"""Walk two 1 m squares: one without turning (sideways and backwards), one turning at the
corners. Each with and without a gyro heading hold."""
import matplotlib.pyplot as plt
import numpy as np

from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import Pentapod
from steering import HeadingHold, calibrate_gyro, follow_route

V = 0.125                               # m/s: 8 s per 1 m side
TURN = 0.5                              # rad/s: pi/2 takes 3.14 s
SIDEWAYS = [(8, V, 0, 0), (8, 0, V, 0), (8, -V, 0, 0), (8, 0, -V, 0)]
TURNING = [(8, V, 0, 0), (np.pi / 2 / TURN, 0, 0, TURN)] * 4

fig, axes = plt.subplots(1, 2, figsize=(12, 6))
for ax, (title, route) in zip(axes, [("Square without turning", SIDEWAYS),
                                     ("Square with turns on the spot", TURNING)]):
    for hold in (False, True):
        robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
        bias = calibrate_gyro(robot)
        start = robot.true_position()[:2]
        path = follow_route(robot, Gait("ripple", period=0.8), route,
                            HeadingHold(bias) if hold else None)
        path[:, :2] -= start
        end_error = np.linalg.norm(path[-1, :2]) * 100
        heading_error = np.degrees((path[-1, 2] + np.pi) % (2 * np.pi) - np.pi)
        label = "gyro heading hold" if hold else "open loop"
        print(f"{title:30s} {label:18s}: ends {end_error:4.1f} cm from the start,"
              f" heading {heading_error:+5.1f} deg")
        ax.plot(path[:, 0], path[:, 1], label=f"{label}: ends {end_error:.0f} cm off")
        for x, y, yaw in path[::200]:          # arrows: which way the body faces
            ax.arrow(x, y, 0.06 * np.cos(yaw), 0.06 * np.sin(yaw), width=0.006,
                     color=ax.lines[-1].get_color())
    ax.plot([0, 1, 1, 0, 0], [0, 0, 1, 1, 0], "--", color="0.6", label="planned")
    ax.set(title=title, xlabel="x (m)", ylabel="y (m)", aspect="equal",
           xlim=(-0.25, 1.3), ylim=(-0.25, 1.3))
    ax.legend(loc="center", fontsize=9)
plt.tight_layout()
plt.show()
```

```text
Square without turning         open loop         : ends  9.2 cm from the start, heading  -3.9 deg
Square without turning         gyro heading hold : ends  2.1 cm from the start, heading  -1.7 deg
Square with turns on the spot  open loop         : ends 33.9 cm from the start, heading -23.5 deg
Square with turns on the spot  gyro heading hold : ends  2.4 cm from the start, heading  -0.9 deg
```

![Two plots of the paths, with arrows showing which way the body faces. Left, the square without turning: the open-loop path drifts and its arrows rotate slowly; the heading-hold path is close to the dashed square. Right, the square with turns: the open-loop path under-turns at every corner and ends far off at the left; with the heading hold, the path follows the square closely.](./walk-squares.png)

Turning is where open loop suffers most: the corners come out short, the errors add up, and by the end the robot faces 23° off and is 34 cm from where it started. The gyro turns that into 2.4 cm. Neither run uses any position sensor, so what's left is drift the gyro can't see: sideways slips.

## 4. Driving it yourself

`teleop.py` drives the pentapod from the keyboard in the viewer: arrow keys to walk forward, back and sideways (press again to go faster), Q and E to turn, G to switch gaits, Space to stop. The heading hold keeps it straight.

```python
"""Drive the pentapod from the keyboard in the MuJoCo viewer.

Arrow keys: walk forward/back/left/right (press again to go faster). Q / E: turn left / right.
G: switch between the wave and ripple gaits. Space: stop.
"""
import numpy as np

from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod, run
from steering import HeadingHold, calibrate_gyro

UP, DOWN, LEFT, RIGHT = 265, 264, 263, 262          # GLFW key codes
STEP_V, MAX_V, STEP_W, MAX_W = 0.03, 0.18, 0.15, 0.6


class Teleop:
    def __init__(self, robot):
        self.vx = self.vy = self.omega = 0.0
        self.gaits = {"ripple": Gait("ripple", period=0.8), "wave": Gait("wave", period=1.0)}
        self.gait_name = "ripple"
        self.hold = HeadingHold(calibrate_gyro(robot))

    def on_key(self, key):
        if key == UP:
            self.vx += STEP_V
        elif key == DOWN:
            self.vx -= STEP_V
        elif key == LEFT:
            self.vy += STEP_V
        elif key == RIGHT:
            self.vy -= STEP_V
        elif key == ord("Q"):
            self.omega += STEP_W
        elif key == ord("E"):
            self.omega -= STEP_W
        elif key == ord(" "):
            self.vx = self.vy = self.omega = 0.0
        elif key == ord("G"):
            old = self.gaits[self.gait_name]
            self.gait_name = "wave" if self.gait_name == "ripple" else "ripple"
            self.gaits[self.gait_name].feet = old.feet.copy()    # carry on from where the feet are
        # the wave gait is slower: keep its commands within what it can do
        limit = MAX_V if self.gait_name == "ripple" else 0.10
        self.vx, self.vy = np.clip([self.vx, self.vy], -limit, limit)
        self.omega = float(np.clip(self.omega, -MAX_W, MAX_W))
        print(f"{self.gait_name}: vx {self.vx:+.2f} m/s, vy {self.vy:+.2f} m/s,"
              f" turn {self.omega:+.2f} rad/s")

    def __call__(self, robot):
        omega = self.hold.update(robot, self.omega)
        feet = self.gaits[self.gait_name].update(CONTROL_DT, (self.vx, self.vy), omega)
        robot.set_targets(angles_from_feet(feet))


if __name__ == "__main__":
    robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
    teleop = Teleop(robot)
    print(__doc__)
    run(robot, teleop, duration=3600, view=True, key_callback=teleop.on_key)
```

```bash
python teleop.py
```

The key handling was tested here by calling `on_key` directly, without a viewer: four presses of the up arrow, then switching to the wave gait (the speed is capped at its 0.10 m/s), then sideways while turning, for 13 s in all. The robot stayed level and turned the 34° its commands asked for. Watching it in the viewer is something to try on your own machine.

## 5. Exercises

**1.** Change the ripple gait's leg order to 0, 1, 2, 3, 4, so that neighbours swing together. What happens?

<details>
<summary>Solution</summary>

```python
"""Ripple gait with the legs lifting in order around the body: pairs of neighbours swing."""
import numpy as np

import gait as gait_module
from gait import Gait, offsets_for
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod

for order in ([0, 2, 4, 1, 3], [0, 1, 2, 3, 4]):
    robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
    g = Gait("ripple", period=0.8)
    g.offsets = offsets_for(order)
    tilts = []
    for _ in range(round(10 / CONTROL_DT)):
        robot.set_targets(angles_from_feet(g.update(CONTROL_DT, v=(0.12, 0))))
        robot.step()
        tilts.append(np.degrees(np.abs(robot.true_rpy()[:2])).max())
    print(f"order {order}: moved {robot.true_position()[0]:.2f} m in 10 s,"
          f" tilt mean {np.mean(tilts):.1f} deg, worst {np.max(tilts):.1f} deg")
assert gait_module.ORDER == [0, 2, 4, 1, 3]
```

```text
order [0, 2, 4, 1, 3]: moved 1.26 m in 10 s, tilt mean 0.5 deg, worst 0.9 deg
order [0, 1, 2, 3, 4]: moved 0.71 m in 10 s, tilt mean 2.9 deg, worst 6.4 deg
```

With neighbours in the air together, the centre of mass falls outside the remaining triangle every fifth of a cycle, and the robot tips onto its swinging feet: 6° of rocking, and it covers barely half the distance. Stage 4's rule, enforced by the order of five numbers.

</details>

**2.** `read_imu` averages the gyro over each 20 ms step. What if it took one reading per step instead, as a quick implementation might?

<details>
<summary>Solution</summary>

```python
"""What if the gyro is read once per 20 ms, instead of averaged over the 20 ms?"""
import numpy as np

from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import Pentapod
from steering import HeadingHold, calibrate_gyro, follow_route


class SnapshotGyro(Pentapod):
    """The same robot, but read_imu takes one instantaneous gyro sample."""

    def read_imu(self):
        gyro, accel = super().read_imu()
        return self.data.sensor("gyro").data + self.gyro_bias + self.rng.normal(0, 0.005, 3), accel


V = 0.125
SIDEWAYS = [(8, V, 0, 0), (8, 0, V, 0), (8, -V, 0, 0), (8, 0, -V, 0)]
for name, cls in [("averaged over 20 ms", Pentapod), ("one sample per 20 ms", SnapshotGyro)]:
    robot = cls(start_angles=angles_from_feet(neutral_feet()))
    bias = calibrate_gyro(robot)
    start = robot.true_position()[:2]
    hold = HeadingHold(bias)
    path = follow_route(robot, Gait("ripple", period=0.8), SIDEWAYS, hold)
    print(f"gyro {name:21s}: gyro says heading {np.degrees(hold.heading):+.1f} deg,"
          f" truly {np.degrees(path[-1, 2]):+.1f} deg;"
          f" ends {np.linalg.norm(path[-1, :2] - start) * 100:.1f} cm from the start")
```

```text
gyro averaged over 20 ms  : gyro says heading -0.6 deg, truly -1.7 deg; ends 2.1 cm from the start
gyro one sample per 20 ms : gyro says heading -0.5 deg, truly -5.6 deg; ends 7.4 cm from the start
```

With single samples, the gyro misses most of the drift: it reports -0.5° while the body turns -5.6°. When a foot lands, the body twists in a short jolt, a few milliseconds long, which falls between the samples. Integrating samples is only right if the signal doesn't change much between them (the sampling theorem again, from a different angle). On a real IMU, read it fast and average, or turn on its built-in low-pass filter (the MPU-6050's "DLPF").

</details>

**3.** How fast can it turn on the spot? Try turn rates from 0.5 to 2.5 rad/s with the ripple gait, and measure the turn it really makes.

<details>
<summary>Solution</summary>

```python
"""How fast can the pentapod turn on the spot?"""
import numpy as np

from build_model import JOINT_RANGES
from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod
from steering import follow_route

for omega in (0.5, 1.0, 1.5, 2.0, 2.5):
    # How far do the coxa servos need to turn? (The plan, before set_targets clips it)
    gait, widest = Gait("ripple", period=0.8), 0.0
    for _ in range(200):
        angles = angles_from_feet(gait.update(CONTROL_DT, (0, 0), omega))
        widest = max(widest, np.degrees(np.abs(angles[:, 0])).max())
    robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
    start = robot.true_rpy()[2]
    path = follow_route(robot, Gait("ripple", period=0.8), [(4.0, 0, 0, omega)])
    turned = np.unwrap(np.concatenate([[start], path[:, 2]]))[-1] - start
    print(f"asked {omega:.1f} rad/s: turned {np.degrees(turned):4.0f} deg of"
          f" {np.degrees(omega * 4):4.0f} ({turned / (omega * 4):.0%});"
          f" coxa targets up to {widest:4.1f} deg (limit {JOINT_RANGES['coxa'][1]})")
```

```text
asked 0.5 rad/s: turned  113 deg of  115 (98%); coxa targets up to 22.7 deg (limit 55)
asked 1.0 rad/s: turned  226 deg of  229 (99%); coxa targets up to 43.5 deg (limit 55)
asked 1.5 rad/s: turned  335 deg of  344 (97%); coxa targets up to 61.7 deg (limit 55)
asked 2.0 rad/s: turned  438 deg of  458 (96%); coxa targets up to 77.4 deg (limit 55)
asked 2.5 rad/s: turned  517 deg of  573 (90%); coxa targets up to 91.3 deg (limit 55)
```

Up to about 1.3 rad/s, the plan fits within the coxa servos' range and the robot turns almost exactly as asked. Faster, the plan wants the coxa servos past their 55° limit; `set_targets` clips the targets without a word, the feet slip to make up for it, and the turn falls behind: 90% at 2.5 rad/s. The limit is the stride again: a foot at radius $R$ sweeps $\omega R\beta T$ around the body in each stance. Silent clipping is convenient but hides problems: printing a warning when a target is clipped is a good habit.

</details>

## 6. Common bugs

| Symptom | Cause |
| --- | --- |
| The robot rocks in the ripple gait | Neighbouring legs swinging together |
| It turns the wrong way | Sign of $\omega$: positive is counter-clockwise, seen from above |
| The heading hold makes it oscillate | Gain too high, or the gyro bias not removed |
| The gyro misses rotation | Sampled once per step: average it, or use the IMU's low-pass filter |
| Switching gaits makes the feet jump | The new gait starts from its home footholds: carry the current feet over |

## 7. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Ripple gait | $\beta = 3/5$, order 0, 2, 4, 1, 3: never neighbours together |
| Cost of transport | $E / (m g d)$ |
| Any direction | `gait.update(dt, v=(vx, vy), omega=w)` |
| Heading hold | $\omega_{\text{cmd}} = \omega + K(\psi_{\text{plan}} - \hat\psi)$ |
| Gyro bias | `calibrate_gyro(robot)` while standing still |
| A route | `follow_route(robot, gait, [(seconds, vx, vy, omega), ...], hold)` |

**Next:** [Stage 7: Rough ground](/projects/Legged%20Simulation/rough-ground/).
