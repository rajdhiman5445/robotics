---
title: "Stage 4: Odometry and the IMU"
description: Dead reckoning - estimating the rover's position from wheel encoders - how its errors grow, gyro bias and calibration, fusing gyro and encoders with a complementary filter, and measuring all of it against the truth.
order: 4
tags:
  - mujoco
  - robotics
  - estimation
---

## 1. Where am I?

To drive to a goal, the rover needs to know where it is. Without GPS or a camera system, the classic answer is **dead reckoning**: start from a known pose, and keep adding up small movements measured by the wheels. This is **odometry**. It's cheap, fast and smooth, and it always drifts. This stage builds it, measures the drift, and uses a gyro to cut it down.

## 2. Odometry from encoders

Each control step, the encoders say how far each wheel rolled: $d_L$ and $d_R$, in metres (ticks times $2\pi r / 360$). From Stage 2's kinematics, the centre moved

$$
\Delta s = \frac{d_L + d_R}{2}, \qquad \Delta\theta = \frac{d_R - d_L}{b}.
$$

Over one short step, the rover moved along a short arc. Using the heading halfway through the step (the **midpoint rule**) is a good approximation:

$$
x \leftarrow x + \Delta s \cos\!\left(\theta + \tfrac{\Delta\theta}{2}\right), \qquad
y \leftarrow y + \Delta s \sin\!\left(\theta + \tfrac{\Delta\theta}{2}\right), \qquad
\theta \leftarrow \theta + \Delta\theta.
$$

The angle is then **wrapped** to $[-\pi, \pi)$, so that 370° and 10° are the same number.

## 3. Why it drifts

Odometry errors come in two kinds:

- **Systematic** errors, the same every time: a tyre radius slightly off, a wrong wheel spacing. They can be calibrated away, at least partly.
- **Random** errors: wheel slip on a bump, tick counting at the edges, a push from outside. They can't be calibrated; they just accumulate.

**Heading errors are the dangerous ones.** If the estimated heading is off by $\delta\theta$, every metre driven afterwards puts the position off sideways by about $\delta\theta$ metres per radian. A 5° heading error turns into 9 cm per metre, so after 10 m the estimate is nearly a metre out. Getting the heading right matters more than anything else.

## 4. The gyro, and its bias

A **gyroscope** measures the turn rate directly, $\omega_z$, in rad/s. Integrating it gives the heading, independent of the wheels, so slip and tyre errors don't affect it. But every MEMS gyro (like the MPU-6050 often used with Arduino) has a **bias**: it reads a small non-zero rate even when perfectly still. Integrated, a bias $\beta$ gives a heading error that grows linearly forever:

$$
\delta\theta(t) = \beta\, t.
$$

Our gyro's bias is 0.0227 rad/s (1.3°/s), a realistic value for an uncalibrated sensor: after one minute, the heading would be 78° off. The fix is simple: **stand still for a few seconds at start-up, average the gyro, and subtract that average from every later reading**. With 5 s of samples, the noise in the average is tiny.

**Fusing the two.** The encoders give a heading change that doesn't drift with time but is wrong whenever the wheels slip or the tyres are mis-sized; the calibrated gyro gives one that is unaffected by the wheels but drifts slowly with any leftover bias. A **complementary filter** blends the two increments:

$$
\Delta\theta = k\, \Delta\theta_{\text{gyro}} + (1 - k)\, \Delta\theta_{\text{enc}}, \qquad 0 \le k \le 1.
$$

With $k$ near 1, the gyro dominates, and the encoders slowly pull back any drift. The best $k$ depends on which sensor is worse on your robot, and the experiment below finds out.

## 5. The code

Create `odometry.py`:

```python
"""Dead reckoning: estimate the rover's pose from wheel encoders, optionally helped by the gyro."""
import numpy as np

from rover import CONTROL_DT, TICKS_PER_REV, WHEEL_BASE, WHEEL_RADIUS

TICK_TO_RAD = 2 * np.pi / TICKS_PER_REV


def wrap_angle(a):
    """Wrap an angle to [-pi, pi)."""
    return (a + np.pi) % (2 * np.pi) - np.pi


class Odometry:
    def __init__(self, x=0.0, y=0.0, theta=0.0, gyro_weight=0.0, gyro_bias=0.0,
                 r=WHEEL_RADIUS, b=WHEEL_BASE):
        self.x, self.y, self.theta = x, y, theta
        self.gyro_weight = gyro_weight     # 0 = heading from encoders only, 1 = gyro only
        self.gyro_bias = gyro_bias         # measured while standing still, subtracted
        self.r, self.b = r, b
        self.prev_ticks = None

    @property
    def pose(self):
        return np.array([self.x, self.y, self.theta])

    def update(self, ticks, gyro_z=None, dt=CONTROL_DT):
        if self.prev_ticks is None:
            self.prev_ticks = ticks
        d_left, d_right = (ticks - self.prev_ticks) * TICK_TO_RAD * self.r   # metres rolled
        self.prev_ticks = ticks

        ds = (d_left + d_right) / 2                    # distance the centre moved
        dtheta_enc = (d_right - d_left) / self.b        # heading change from the wheels
        if gyro_z is None:
            dtheta = dtheta_enc
        else:                                           # complementary blend of the two
            dtheta_gyro = (gyro_z - self.gyro_bias) * dt
            dtheta = self.gyro_weight * dtheta_gyro + (1 - self.gyro_weight) * dtheta_enc

        # Move along the average heading over the step (midpoint rule).
        mid = self.theta + dtheta / 2
        self.x += ds * np.cos(mid)
        self.y += ds * np.sin(mid)
        self.theta = wrap_angle(self.theta + dtheta)
        return self.pose


def calibrate_gyro(rover, seconds=5.0):
    """Average the gyro while the rover stands still: that average is the bias."""
    samples = []
    for _ in range(round(seconds / CONTROL_DT)):
        rover.set_motors(0, 0)
        rover.step()
        samples.append(rover.read_imu()[0])
    return float(np.mean(samples))
```

## 6. Measure it against the truth

`odometry_test.py` drives three laps of a 1 m square by timing (4 s forward, then a quarter turn), and runs four estimators on the same sensor data:

```python
"""Drive three laps of a 1 m square and compare dead-reckoning estimates with the truth."""
import matplotlib.pyplot as plt
import numpy as np

from control import VelocityController
from odometry import Odometry, calibrate_gyro, wrap_angle
from rover import CONTROL_DT, Rover

rover = Rover()
bias = calibrate_gyro(rover)                     # stand still for 5 s first
print(f"gyro bias measured {bias:+.4f} rad/s (true {rover.gyro_bias:+.4f})")

estimators = {
    "encoders only": Odometry(),
    "gyro heading, no calibration": Odometry(gyro_weight=1.0),
    "gyro heading, calibrated": Odometry(gyro_weight=1.0, gyro_bias=bias),
    "blend 0.98, calibrated": Odometry(gyro_weight=0.98, gyro_bias=bias),
}
start = rover.true_pose()                       # the truth, shifted so the start is (0, 0, 0)
t0 = rover.time

# A timed plan: (seconds, v, omega). One side is 1 m at 0.25 m/s, one turn is 90 deg at 1 rad/s.
leg = [(4.0, 0.25, 0.0), (np.pi / 2, 0.0, 1.0)]
plan = leg * 12                                 # 3 laps
velocity = VelocityController()
truth, est = [], {name: [] for name in estimators}
for duration, v, omega in plan:
    for _ in range(round(duration / CONTROL_DT)):
        velocity.update(rover, v, omega)
        rover.step()
        ticks = rover.read_encoders()
        gyro_z, _ = rover.read_imu()
        for name, odo in estimators.items():
            odo.update(ticks, None if odo.gyro_weight == 0 else gyro_z)
            est[name].append(odo.pose)
        truth.append(rover.true_pose() - start)

truth = np.array(truth)
print(f"after {rover.time - t0:.0f} s of driving, true end point"
      f" ({truth[-1, 0]:+.2f}, {truth[-1, 1]:+.2f})")
fig, ax = plt.subplots(figsize=(8, 8))
ax.plot(truth[:, 0], truth[:, 1], color="#F0E8DE", lw=3, label="true path")
for name, poses in est.items():
    poses = np.array(poses)
    pos_err = np.hypot(*(poses[-1, :2] - truth[-1, :2]))
    head_err = np.degrees(wrap_angle(poses[-1, 2] - truth[-1, 2]))
    print(f"{name:30s} final position error {pos_err:.2f} m, heading error {head_err:+6.1f} deg")
    if name in ("encoders only", "gyro heading, calibrated"):
        ax.plot(poses[:, 0], poses[:, 1], "--", label=name)
ax.set(xlabel="x (m)", ylabel="y (m)", aspect="equal")
ax.legend(loc="upper left")
plt.show()
```

```text
gyro bias measured +0.0221 rad/s (true +0.0227)
after 67 s of driving, true end point (-0.16, +0.59)
encoders only                  final position error 1.00 m, heading error  +90.7 deg
gyro heading, no calibration   final position error 0.97 m, heading error  +87.7 deg
gyro heading, calibrated       final position error 0.02 m, heading error   +2.9 deg
blend 0.98, calibrated         final position error 0.05 m, heading error   +4.7 deg
```

![Top view: the true path is a rosette of twelve straight sides, each turn a little more than 90 degrees, so the squares rotate around a centre. A dashed calibrated-gyro estimate follows it closely; a dashed encoders-only estimate drifts away, its squares rotated differently.](./odometry-square.png)

First, the **true** path (white): the "square" isn't one. Timed driving without heading feedback gets every corner and every side slightly wrong, so the laps rotate into a rosette. That's fine here: we're grading the estimators, not the driving.

Then the estimators:

- **Encoders only** is 90° wrong after one minute. Two systematic errors add up: the true wheel spacing (15.3 cm) is wider than the nominal 15 cm, so every turn is overestimated by 2%; and the smaller right tyre makes the rover curve on the straights, which the encoders, counting equal ticks, can't see.
- **Uncalibrated gyro** is just as bad: its 1.3°/s bias over 67 s is 88°, exactly as $\beta t$ predicts.
- **Calibrated gyro** is excellent: 2 cm and 2.9° after 67 s and 12 m of driving.
- **The blend** is slightly worse than the gyro alone, because on this rover the encoders' heading has a systematic error and the calibrated gyro has very little. On a robot with a poorer gyro, or after calibrating the encoders, the balance shifts. This is why you measure instead of guessing.

From here on, the rover uses `Odometry(gyro_weight=1.0, gyro_bias=calibrate_gyro(rover))`: encoders for distance, calibrated gyro for heading. Keep in mind that it still drifts: a few centimetres a minute while driving, more with slip. Stage 7 will show what that does to a map.

## 7. Exercises

**1.** Calibrate the encoders' wheel spacing. Spin on the spot for about ten turns and compare the heading change according to the encoders with the gyro's. The effective spacing is the nominal one times their ratio. Then rerun the square test with `Odometry(b=...)` using your value. How much does it help?

<details>
<summary>Solution</summary>

```python
"""Calibrate the effective wheel base: spin on the spot, compare encoders with the gyro."""
import numpy as np

from control import VelocityController
from odometry import Odometry, calibrate_gyro
from rover import WHEEL_BASE, Rover, run

rover = Rover()
bias = calibrate_gyro(rover)
by_encoders = Odometry()                                   # heading from the wheels only
by_gyro = Odometry(gyro_weight=1.0, gyro_bias=bias)        # heading from the gyro only
velocity = VelocityController()
total = {"enc": 0.0, "gyro": 0.0}


def spin(r):
    velocity.update(r, 0.0, 1.0)
    gyro_z, _ = r.read_imu()
    ticks = r.read_encoders()
    for name, odo in (("enc", by_encoders), ("gyro", by_gyro)):
        before = odo.theta
        odo.update(ticks, gyro_z if name == "gyro" else None)
        total[name] += (odo.theta - before + np.pi) % (2 * np.pi) - np.pi   # unwrapped


run(rover, spin, duration=10 * 2 * np.pi)                 # about ten turns
ratio = total["enc"] / total["gyro"]
print(f"encoders say {np.degrees(total['enc']):.0f} deg, gyro says {np.degrees(total['gyro']):.0f} deg")
print(f"effective wheel base: {WHEEL_BASE * ratio:.4f} m (nominal {WHEEL_BASE} m)")
```

```text
encoders say 3600 deg, gyro says 3521 deg
effective wheel base: 0.1534 m (nominal 0.15 m)
```

The true spacing is 0.153 m: close. With `Odometry(b=0.1534)`, the encoders-only heading error in the square test drops from 91° to 66°. Better, but not good, because the bigger error is the unequal tyres, which the spin test can't reveal: when spinning, a tyre difference shifts the point the rover turns about, but hardly changes how fast it turns. To measure the tyre ratio, drive straight with equal wheel speeds and let the gyro measure the slow turn: a heading change $\Delta\psi$ while the wheels turn through $\Delta\varphi$ means $r_R - r_L = \Delta\psi\, b / \Delta\varphi$. This two-part calibration is the idea behind the UMBmark method for real robots.

</details>

**2.** Without running anything: how far off should the uncalibrated gyro's heading be after the 67 s test, from the bias alone? Compare with the result above.

<details>
<summary>Solution</summary>

$\beta t = 0.0227 \times 67 = 1.52$ rad, or 87°. The test measured 87.7°. Nearly all of the uncalibrated gyro's error is bias; the noise adds only a fraction of a degree.

</details>

**3.** Which kinds of motion can odometry from encoders and a gyro **never** notice? Think of three.

<details>
<summary>Solution</summary>

Anything that moves the rover without turning its wheels the matching amount: wheels slipping on a smooth floor (spinning in place against an obstacle, or skidding in a fast turn); being pushed sideways, since the wheels can't roll sideways and the encoders see nothing (the gyro does catch any rotation); and being picked up and put down elsewhere, the "kidnapped robot" problem. All of these need an outside reference, a map, a camera or beacons, which is where localization and SLAM come in.

</details>

## 8. Common bugs

| Symptom | Cause |
| --- | --- |
| Heading slowly spins even when the rover is still | Gyro bias not subtracted |
| Position estimate jumps at the start | `prev_ticks` not set before the first update |
| The estimate turns the wrong way | Left and right swapped, or the sign of $d_R - d_L$ |
| Heading goes past 180° and things break | Angle not wrapped; or the differences of wrapped angles not wrapped again |
| Good on straights, bad after turns | Wrong wheel spacing $b$ |
| Good when driving slowly, bad when fast | Wheel slip, or a loop period that isn't what the code assumes |

## 9. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Wheel travel | $d = \Delta\text{ticks} \cdot 2\pi r / N$ |
| Distance and turn | $\Delta s = (d_L + d_R)/2$, $\Delta\theta = (d_R - d_L)/b$ |
| Midpoint update | $x \mathrel{+}= \Delta s\cos(\theta + \Delta\theta/2)$, same for $y$ with $\sin$ |
| Wrap an angle | `(a + np.pi) % (2 * np.pi) - np.pi` |
| Gyro drift | $\delta\theta = \beta t$; calibrate $\beta$ while still |
| Complementary blend | $\Delta\theta = k\Delta\theta_{\text{gyro}} + (1-k)\Delta\theta_{\text{enc}}$ |
| Use it | `Odometry(x0, y0, th0, gyro_weight=1.0, gyro_bias=calibrate_gyro(rover))` |

**Next:** [Stage 5: Go to goal](/projects/Rover%20Simulation/go-to-goal/).
