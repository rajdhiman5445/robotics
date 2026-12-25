---
title: "Stage 10: Self-Balancing Robot"
description: A two-wheeled robot that falls over in half a second without control - its equations of motion, linearization, a state-space model checked against MuJoCo, an LQR controller, a complementary-filter tilt estimate, push recovery and driving while balancing.
order: 10
tags:
  - mujoco
  - robotics
  - control
---

![The self-balancing robot: a tall blue body standing on two black wheels, leaning slightly forward.](./balancer.png)

## 1. A robot that can't stand still

This stage builds a new robot: a tall body on a single axle with two wheels, like a tiny Segway. It's an **inverted pendulum**: its centre of mass is above the wheels, so the slightest tilt makes gravity tilt it further. Without control it falls over in about half a second. The only way to stay up is to keep driving the wheels under the centre of mass, many times a second.

It's the classic control-theory robot, because it needs ideas the rover didn't: a **model** of the dynamics, a controller designed from the model, and an **estimate** of a quantity no sensor measures directly (the tilt).

## 2. The robot

Create `balancer.xml`: a 1 kg body, 24 cm tall with its centre 12 cm above the axle, on 8 cm wheels, with stronger motors than the rover's (stall torque 0.25 N·m each, no-load speed 30 rad/s) and an IMU:

```xml
<mujoco model="balancer">
  <!-- A two-wheeled self-balancing robot: a tall body on one axle, like a tiny Segway. -->
  <compiler angle="degree"/>
  <option timestep="0.002" integrator="implicitfast"/>

  <visual>
    <headlight ambient="0.4 0.4 0.4" diffuse="0.6 0.6 0.6"/>
    <global offwidth="1280" offheight="960"/>
  </visual>

  <asset>
    <texture name="grid" type="2d" builtin="checker" width="512" height="512"
             rgb1="0.32 0.30 0.28" rgb2="0.26 0.24 0.22"/>
    <material name="floor" texture="grid" texrepeat="8 8" reflectance="0.05"/>
  </asset>

  <worldbody>
    <light pos="0 0 3" dir="0 0 -1" diffuse="0.7 0.7 0.7"/>
    <geom name="floor" type="plane" size="10 10 0.1" material="floor"/>

    <!-- The body frame sits on the axle. The body is 30 cm tall; its centre is 12 cm up. -->
    <body name="body" pos="0 0 0.04">
      <freejoint name="root"/>
      <geom name="body" type="box" size="0.03 0.08 0.12" pos="0 0 0.12" mass="1.0"
            rgba="0.25 0.45 0.80 1"/>
      <geom name="top" type="box" size="0.035 0.085 0.01" pos="0 0 0.25" mass="0.01"
            rgba="0.95 0.95 0.95 1"/>
      <site name="imu" pos="0 0 0.05"/>

      <body name="left_wheel" pos="0 0.1 0">
        <joint name="left_wheel" type="hinge" axis="0 1 0" armature="0.0002" frictionloss="0.001"/>
        <geom type="cylinder" size="0.04 0.012" zaxis="0 1 0" mass="0.05"
              contype="0" conaffinity="0" rgba="0.1 0.1 0.1 1"/>
        <geom name="left_tyre" type="sphere" size="0.04" mass="0" friction="1.0 0.005 0.0001"
              rgba="0 0 0 0"/>
      </body>
      <body name="right_wheel" pos="0 -0.1 0">
        <joint name="right_wheel" type="hinge" axis="0 1 0" armature="0.0002" frictionloss="0.001"/>
        <geom type="cylinder" size="0.04 0.012" zaxis="0 1 0" mass="0.05"
              contype="0" conaffinity="0" rgba="0.1 0.1 0.1 1"/>
        <geom name="right_tyre" type="sphere" size="0.04" mass="0" friction="1.0 0.005 0.0001"
              rgba="0 0 0 0"/>
      </body>
    </body>
  </worldbody>

  <!-- Stronger geared motors than the rover's: stall torque 0.25 N m, no-load speed 30 rad/s.
       torque = 0.25 * duty - 0.0083 * (wheel speed relative to the body) -->
  <actuator>
    <general name="left_motor" joint="left_wheel" ctrlrange="-1 1" ctrllimited="true"
             gainprm="0.25" biastype="affine" biasprm="0 0 -0.0083"/>
    <general name="right_motor" joint="right_wheel" ctrlrange="-1 1" ctrllimited="true"
             gainprm="0.25" biastype="affine" biasprm="0 0 -0.0083"/>
  </actuator>

  <sensor>
    <jointpos name="left_angle" joint="left_wheel"/>
    <jointpos name="right_angle" joint="right_wheel"/>
    <gyro name="gyro" site="imu"/>
    <accelerometer name="accel" site="imu"/>
  </sensor>
</mujoco>
```

The pieces are the same as the rover's: a free joint, sphere tyres, `general` motor actuators, encoders and an IMU. The control loop runs at **100 Hz** instead of 50, because this robot moves faster than the rover's world does.

## 3. Equations of motion

Describe the robot with two coordinates: $x$, how far the axle has rolled, and $\theta$, the body's tilt from vertical (positive leaning forward, toward $+x$). The parameters:

| Symbol | Meaning | Value |
| --- | --- | --- |
| $M$ | Body mass | 1.01 kg |
| $h$ | Height of the body's centre of mass above the axle | 0.121 m |
| $I_b$ | Body's moment of inertia about its centre of mass (pitch) | 0.0053 kg·m² |
| $m_w$, $I_w$, $r$ | Each wheel's mass, inertia (with motor armature), radius | 0.05 kg, 0.00024 kg·m², 0.04 m |
| $\tau$ | Total motor torque, between body and wheels | |

The motors push the wheels forward and, by reaction, the body backward. With Lagrange's equations (kinetic energy of the rolling wheels and the swinging body, potential energy of the raised centre of mass), the motion obeys:

$$
\left(M + 2m_w + \frac{2I_w}{r^2}\right)\ddot x + M h \cos\theta\, \ddot\theta - M h \sin\theta\, \dot\theta^2 = \frac{\tau}{r},
$$

$$
M h \cos\theta\, \ddot x + \left(M h^2 + I_b\right)\ddot\theta - M g h \sin\theta = -\tau.
$$

The first is the wheels being pushed along; the second is the body tipping, with gravity's $M g h \sin\theta$ pulling it further over. The motors' torque, from Stage 2's model, depends on the wheel's speed **relative to the body**, $\dot x / r - \dot\theta$:

$$
\tau = 2\left(K u - b\left(\frac{\dot x}{r} - \dot\theta\right)\right).
$$

## 4. Linearize, and check against MuJoCo

Near upright, $\theta$ is small: $\cos\theta \approx 1$, $\sin\theta \approx \theta$, and $\dot\theta^2 \approx 0$. The equations become linear, and can be written with the state $s = (x, \dot x, \theta, \dot\theta)$ as

$$
\dot s = A s + B u.
$$

`balancer.py` holds the hardware layer (like `rover.py`) and builds $A$ and $B$ from the parameters in the MuJoCo model, by solving the two linear equations for $\ddot x$ and $\ddot\theta$:

```python
"""The self-balancing robot's "hardware", plus its linearized model."""
import mujoco
import numpy as np

CONTROL_DT = 0.01          # balancing needs a faster loop: 100 Hz
TICKS_PER_REV = 360
WHEEL_RADIUS = 0.04


class Balancer:
    def __init__(self, xml_path="balancer.xml", tilt=0.0, seed=0, noise=True):
        self.model = mujoco.MjModel.from_xml_path(xml_path)
        self.data = mujoco.MjData(self.model)
        self.rng = np.random.default_rng(seed)
        self.noise = noise
        self.gyro_bias = self.rng.normal(0.0, 0.01, size=3) if noise else np.zeros(3)
        self.substeps = round(CONTROL_DT / self.model.opt.timestep)
        self._body = self.model.body("body").id
        # start tilted forward by `tilt` radians (rotation about the y axis)
        self.data.qpos[3:7] = [np.cos(tilt / 2), 0, np.sin(tilt / 2), 0]
        for _ in range(5):                  # let the wheels touch down, so the sensors are valid
            mujoco.mj_step(self.model, self.data)
        self.data.time = 0.0

    @property
    def time(self):
        return self.data.time

    def set_motors(self, left, right):
        self.data.ctrl[:] = np.clip([left, right], -1.0, 1.0)

    def step(self):
        for _ in range(self.substeps):
            mujoco.mj_step(self.model, self.data)

    def read_encoders(self):
        """Wheel ticks (left, right), measured relative to the body, like a motor's encoder."""
        angles = np.array([self.data.sensor("left_angle").data[0],
                           self.data.sensor("right_angle").data[0]])
        return np.floor(angles / (2 * np.pi) * TICKS_PER_REV).astype(int)

    def read_imu(self):
        """(gyro: 3 values in rad/s, accelerometer: 3 values in m/s^2), in the body frame."""
        gyro = self.data.sensor("gyro").data.copy()
        accel = self.data.sensor("accel").data.copy()
        if self.noise:
            gyro += self.gyro_bias + self.rng.normal(0.0, 0.005, size=3)
            accel += self.rng.normal(0.0, 0.1, size=3)
        return gyro, accel

    def push(self, force_x):
        """Push the body sideways-on (world x) at its middle; call push(0) to stop pushing."""
        self.data.xfrc_applied[self._body, 0] = force_x

    # truth, for checking only
    def true_pitch(self):
        w, x, y, z = self.data.qpos[3:7]
        return np.arcsin(np.clip(2 * (w * y - z * x), -1, 1))

    def true_x(self):
        return self.data.qpos[0]

    def fallen(self):
        return abs(self.true_pitch()) > np.radians(60)


def linear_model(model):
    """The linearized dynamics s_dot = A s + B u, for s = (x, x_dot, theta, theta_dot)
    and u = the duty sent to both motors. Parameters are read from the MuJoCo model."""
    body = model.body("body").id
    wheel = model.body("left_wheel").id
    M = model.body_mass[body]                  # MuJoCo adds up each body's geom masses
    m_w = model.body_mass[wheel]
    r = WHEEL_RADIUS
    # h: the body's centre of mass height above the axle; I_b: its inertia about that centre
    h = model.body_ipos[body][2]
    I_b = model.body_inertia[body][1]
    I_w = model.body_inertia[wheel][1] + model.dof_armature[model.joint("left_wheel").dofadr[0]]
    k = model.actuator_gainprm[0, 0]           # torque per unit duty, per motor
    b = -model.actuator_biasprm[0, 2]          # back-EMF damping, per motor
    g = 9.81

    # Mass matrix and right-hand side of the two linearized equations of motion:
    #   (M + 2 m_w + 2 I_w / r^2) x_dd + M h theta_dd = tau / r
    #   M h x_dd + (M h^2 + I_b) theta_dd - M g h theta = -tau
    # with total motor torque tau = 2 k u - 2 b (x_dot / r - theta_dot).
    mass = np.array([[M + 2 * m_w + 2 * I_w / r**2, M * h],
                     [M * h, M * h**2 + I_b]])
    # rows: [coefficient of x_dot, theta, theta_dot, u] in each right-hand side
    rhs = np.array([[-2 * b / r**2, 0.0, 2 * b / r, 2 * k / r],
                    [2 * b / r, M * g * h, -2 * b, -2 * k]])
    acc = np.linalg.solve(mass, rhs)   # x_dd, theta_dd in terms of (x_dot, theta, theta_dot, u)
    A = np.array([[0, 1, 0, 0],
                  [0, acc[0, 0], acc[0, 1], acc[0, 2]],
                  [0, 0, 0, 1],
                  [0, acc[1, 0], acc[1, 1], acc[1, 2]]])
    B = np.array([[0], [acc[0, 3]], [0], [acc[1, 3]]])
    return A, B
```

Is the model right? `check_model.py` lets the robot fall from 3° with the motors off, and compares MuJoCo with the linear model's prediction:

```python
"""Compare the linear model with MuJoCo: let the robot fall from a small tilt, motors off."""
import numpy as np
from scipy.linalg import expm

from balancer import Balancer, linear_model

robot = Balancer(tilt=0.05, noise=False)
A, B = linear_model(robot.model)
np.set_printoptions(precision=2, suppress=True)
print("A =\n", A)
print("B =", B.ravel())
print("poles:", np.round(np.linalg.eigvals(A).real, 1))

s0 = np.array([0.0, 0.0, 0.05, 0.0])          # x, x_dot, tilt, tilt rate
for t in (0.1, 0.2, 0.3):
    while robot.time < t - 1e-9:
        robot.step()
    predicted = expm(A * t) @ s0               # the linear model's answer at time t
    print(f"t = {t:.1f} s: tilt {np.degrees(robot.true_pitch()):5.1f} deg in MuJoCo,"
          f" {np.degrees(predicted[2]):5.1f} deg predicted")
```

```text
A =
 [[  0.     1.     0.     0.  ]
 [  0.   -20.08 -11.38   0.8 ]
 [  0.     0.     0.     1.  ]
 [  0.   142.81 128.97  -5.71]]
B = [   0.     24.19    0.   -172.05]
poles: [  0.  -29.1  -4.3   7.6]
t = 0.1 s: tilt   4.2 deg in MuJoCo,   4.2 deg predicted
t = 0.2 s: tilt   7.9 deg in MuJoCo,   8.0 deg predicted
t = 0.3 s: tilt  15.9 deg in MuJoCo,  16.7 deg predicted
```

The model matches the simulation closely while the tilt is small, and drifts apart as it grows (by 0.3 s the small-angle approximation is getting worse). Two things to read from it:

- **The poles** (eigenvalues of $A$) describe how the robot moves with no control. One is **positive, +7.6**: a mode that grows like $e^{7.6t}$, doubling every 0.09 s. That's the fall.
- **The signs of $B$**: driving the wheels forward ($u > 0$) accelerates the axle forward (+24) and tips the body **backward** (-172). To catch a forward lean, you drive forward, which pushes the wheels back under the body.

## 5. LQR: designing the controller

With four state variables all affecting each other, tuning a PID by hand is hard. A **linear-quadratic regulator** (LQR) designs the whole controller from the model. Use full **state feedback**, $u = -K s$, and choose $K$ to minimize

$$
J = \int_0^\infty \left(s^\top Q\, s + u^\top R\, u\right) dt,
$$

where $Q$ says how much you dislike each state being away from zero, and $R$ how much you dislike using the motors. The best $K$ comes from the solution $P$ of the **algebraic Riccati equation**:

$$
A^\top P + P A - P B R^{-1} B^\top P + Q = 0, \qquad K = R^{-1} B^\top P.
$$

SciPy solves it (`scipy.linalg.solve_continuous_are`). We choose $Q = \operatorname{diag}(10, 1, 100, 1)$: tilt matters most, position somewhat; and $R = 10$ to keep the motor commands moderate. The result:

```text
LQR gain K: [-1.   -2.31 -5.47 -0.61]
closed-loop poles: [-62. +0.j   -9.6+0.j   -1.3+0.4j  -1.3-0.4j]
```

All four closed-loop poles are negative: every mode now decays, so the robot is stable. The slow pair (-1.3) is the robot drifting back to its spot over a couple of seconds; the fast ones are the balancing itself.

Look at the signs of $K$. Since $u = -Ks$, a positive tilt gives $u = +5.47\theta$: lean forward, drive forward. But a positive **position** error also gives a **forward** command, $+1.0x$, which looks backwards: if the robot is ahead of where it should be, why drive further forward? Because it can't just drive back: driving backward would tip it forward and it would fall. It first has to **lean backward**, and the way to lean back is to drive the wheels forward briefly. LQR found that from the model by itself. You'll see it in the plot below.

## 6. Estimating the tilt

Nothing measures the tilt directly. The IMU gives two imperfect sources:

- The **accelerometer** measures gravity's reaction tilted with the body: $(-g\sin\theta, 0, g\cos\theta)$ when still, so $\theta_{\text{acc}} = \operatorname{atan2}(-a_x, a_z)$. Correct on average, but noisy and thrown off whenever the robot accelerates.
- The **gyro** measures the tilt rate. Integrated, it's smooth and unaffected by acceleration, but it drifts.

A **complementary filter** combines them: integrate the gyro, and pull gently toward the accelerometer:

$$
\hat\theta_k = \alpha\left(\hat\theta_{k-1} + \dot\theta_{\text{gyro}}\,\Delta t\right) + (1 - \alpha)\,\theta_{\text{acc}}.
$$

With $\alpha = 0.98$ at 100 Hz, the gyro rules over short times and the accelerometer over about half a second ($\alpha\Delta t / (1-\alpha) = 0.49$ s). It's the cheap cousin of a Kalman filter, and it's what most hobby balancing robots run.

The **position** comes from the encoders. They measure the wheel angle relative to the body, so the distance rolled is $x = r(\varphi_{\text{enc}} + \theta)$.

Create `balance_control.py`:

```python
"""LQR balancing with a complementary-filter tilt estimate."""
import numpy as np
from scipy.linalg import solve_continuous_are

from balancer import CONTROL_DT, TICKS_PER_REV, WHEEL_RADIUS


def lqr(A, B, Q, R):
    """Gain K for u = -K s that minimizes the integral of s'Qs + u'Ru."""
    P = solve_continuous_are(A, B, Q, R)
    return np.linalg.solve(R, B.T @ P)


class TiltEstimator:
    """Complementary filter: trust the gyro over short times, the accelerometer over long times."""

    def __init__(self, alpha=0.98):
        self.alpha = alpha
        self.pitch = None

    def update(self, gyro, accel, dt=CONTROL_DT):
        # Standing still, the accelerometer reads gravity's reaction, tilted with the body:
        # (-g sin(pitch), 0, g cos(pitch)). Noisy, and confused by any acceleration.
        pitch_accel = np.arctan2(-accel[0], accel[2])
        if self.pitch is None:
            self.pitch = pitch_accel
        # The gyro's pitch rate integrates smoothly, but its bias makes it drift.
        self.pitch = (self.alpha * (self.pitch + gyro[1] * dt)
                      + (1 - self.alpha) * pitch_accel)
        return self.pitch


class BalanceController:
    def __init__(self, K, gyro_bias=np.zeros(3), alpha=0.98, dt=CONTROL_DT):
        self.K = np.asarray(K).ravel()
        self.tilt = TiltEstimator(alpha)
        self.gyro_bias = gyro_bias
        self.dt = dt                            # time between calls to update()
        self.prev_x = None
        self.x_dot = 0.0
        self.x_ref, self.v_ref = 0.0, 0.0       # where we want to be, and how fast to go there

    def update(self, robot):
        gyro, accel = robot.read_imu()
        gyro = gyro - self.gyro_bias
        pitch = self.tilt.update(gyro, accel, self.dt)
        pitch_rate = gyro[1]
        # Encoders measure the wheel angle relative to the body, so add the body's pitch
        # to get how far the wheels have really rolled.
        wheel = np.mean(robot.read_encoders()) * 2 * np.pi / TICKS_PER_REV
        x = WHEEL_RADIUS * (wheel + pitch)
        if self.prev_x is None:
            self.prev_x = x
        self.x_dot = 0.7 * self.x_dot + 0.3 * (x - self.prev_x) / self.dt   # smoothed
        self.prev_x = x

        self.x_ref += self.v_ref * self.dt
        state = np.array([x - self.x_ref, self.x_dot - self.v_ref, pitch, pitch_rate])
        u = float(-self.K @ state)
        robot.set_motors(u, u)
        return state, u
```

## 7. Balance

`balance.py` starts the robot tilted 6°, pushes it forward and then backward at 3 s and 6 s (4 N for 0.1 s), and then asks it to drive forward 1 m at 0.25 m/s and stop:

```python
"""Balance with LQR: start tilted, survive two pushes, then drive forward 1 m and stop."""
import sys

import matplotlib.pyplot as plt
import numpy as np

from balance_control import BalanceController, lqr
from balancer import Balancer, linear_model

A, B = linear_model(Balancer(noise=False).model)
print("open-loop poles:", np.round(np.linalg.eigvals(A).real, 1))
Q = np.diag([10.0, 1.0, 100.0, 1.0])      # care about: position, speed, tilt, tilt rate
R = np.array([[10.0]])                    # and about using the motors
K = lqr(A, B, Q, R)
print("LQR gain K:", np.round(K.ravel(), 2))
print("closed-loop poles:", np.round(np.linalg.eigvals(A - B @ K), 1))

robot = Balancer(tilt=np.radians(6))
controller = BalanceController(K)
log = {k: [] for k in ("t", "pitch", "pitch_est", "x", "x_ref", "u")}
events = [(3.0, 3.1, +4.0), (6.0, 6.1, -4.0)]           # (start, end, force in N)

while robot.time < 16.0:
    t = robot.time
    robot.push(sum(f for start, end, f in events if start <= t < end))
    controller.v_ref = 0.25 if 9.0 <= t < 13.0 else 0.0  # drive forward 1 m, then stop
    state, u = controller.update(robot)
    robot.step()
    for key, value in zip(log, (t, robot.true_pitch(), state[2], robot.true_x(),
                                controller.x_ref, u)):
        log[key].append(value)
    if robot.fallen():
        print(f"fell over at t = {t:.2f} s")
        sys.exit()

log = {k: np.array(v) for k, v in log.items()}
print(f"after the pushes (t = 9 s): x = {log['x'][log['t'] < 9][-1]:+.3f} m")
print(f"end: x = {log['x'][-1]:.3f} m (target {log['x_ref'][-1]:.2f} m),"
      f" pitch {np.degrees(log['pitch'][-1]):+.2f} deg;"
      f" largest tilt {np.degrees(np.abs(log['pitch']).max()):.1f} deg,"
      f" largest duty {np.abs(log['u']).max():.2f}")
err = np.degrees(log["pitch_est"] - log["pitch"])
print(f"tilt estimate error: mean {err.mean():+.2f} deg, worst {np.abs(err).max():.2f} deg")

fig, axes = plt.subplots(3, 1, figsize=(12, 9), sharex=True)
axes[0].plot(log["t"], np.degrees(log["pitch"]), label="true tilt")
axes[0].plot(log["t"], np.degrees(log["pitch_est"]), "--", label="estimated tilt")
axes[0].set(ylabel="tilt (deg)")
axes[1].plot(log["t"], log["x"], label="position")
axes[1].plot(log["t"], log["x_ref"], "--", label="target")
axes[1].set(ylabel="x (m)")
axes[2].plot(log["t"], log["u"], color="#7bc47f")
axes[2].set(ylabel="motor duty", xlabel="time (s)")
for ax in axes:
    for start, _, f in events:
        ax.axvspan(start, start + 0.1, color="#e06c5a", alpha=0.35)
axes[0].legend(loc="upper right")
axes[1].legend(loc="upper left")
axes[0].text(3.15, axes[0].get_ylim()[1] * 0.7, "push", color="#e06c5a")
plt.tight_layout()
plt.show()
```

```text
open-loop poles: [  0.  -29.1  -4.3   7.6]
LQR gain K: [-1.   -2.31 -5.47 -0.61]
closed-loop poles: [-62. +0.j   -9.6+0.j   -1.3+0.4j  -1.3-0.4j]
after the pushes (t = 9 s): x = -0.025 m
end: x = 1.059 m (target 1.00 m), pitch -1.67 deg; largest tilt 9.5 deg, largest duty 0.80
tilt estimate error: mean -0.03 deg, worst 4.11 deg
```

![Three plots over 16 seconds. Top: true and estimated tilt; a quick recovery from 6 degrees at the start, a swing after each push marked in red at 3 and 6 seconds, and a swing as driving starts at 9 and stops at 13 seconds; the dashed estimate follows the true tilt closely, slightly ahead or behind during fast swings. Middle: position against target; small excursions after the pushes, and the position following the target ramp from 0 to 1 m, overshooting a little at the end. Bottom: the motor duty, mostly within plus or minus 0.6.](./balance-response.png)

Things to see in the plots:

- **Start**: it recovers from 6° within half a second.
- **Pushes**: each push knocks it over to about 7°; it catches itself, rolls with the push, and comes back to its spot within a couple of seconds.
- **Starting to drive** (9 s): the position first **dips backward** and the duty goes briefly negative, before the robot heads forward: it backs up to lean forward, exactly the effect the signs of $K$ predicted. Stopping (13 s) is the mirror image: a forward lunge, so it can lean back to brake. Control engineers call this **non-minimum-phase** behaviour; you'll see a person on a Segway do the same.
- **The estimate** tracks the true tilt to within 0.1° on average, but lags by up to 4° during the fastest swings. The controller copes.

## 8. Exercises

**1.** What's the biggest push the robot survives? Try pushes of 0.1 s with increasing force.

<details>
<summary>Solution</summary>

```python
"""Find the biggest 0.1 s push the balancer survives."""
from balance_control import BalanceController, lqr
from balancer import Balancer, linear_model

import numpy as np

A, B = linear_model(Balancer(noise=False).model)
K = lqr(A, B, np.diag([10.0, 1.0, 100.0, 1.0]), np.array([[10.0]]))

for force in (4, 6, 8, 10, 12, 15):
    robot, controller = Balancer(), BalanceController(K)
    while robot.time < 4.0 and not robot.fallen():
        robot.push(force if 1.0 <= robot.time < 1.1 else 0.0)
        controller.update(robot)
        robot.step()
    print(f"push {force:2d} N for 0.1 s: {'fell over' if robot.fallen() else 'recovered'}")
```

```text
push  4 N for 0.1 s: recovered
push  6 N for 0.1 s: recovered
push  8 N for 0.1 s: recovered
push 10 N for 0.1 s: recovered
push 12 N for 0.1 s: fell over
push 15 N for 0.1 s: fell over
```

Between 10 and 12 N. The limit is the motors: to catch a big push, the wheels must accelerate under the body quickly, and at full duty there's no more torque to give. Stronger motors, a higher centre of mass (it falls more slowly) or a heavier $Q$ weight on tilt would all raise the limit.

</details>

**2.** How slow can the control loop be? Update the motors only every 2, 4, 6, ... steps of 10 ms, telling the controller the real interval (`dt`).

<details>
<summary>Solution</summary>

```python
"""How slow can the control loop be? Update the motors only every N steps of 10 ms."""
import numpy as np

from balance_control import BalanceController, lqr
from balancer import CONTROL_DT, Balancer, linear_model

A, B = linear_model(Balancer(noise=False).model)
K = lqr(A, B, np.diag([10.0, 1.0, 100.0, 1.0]), np.array([[10.0]]))

for every in (1, 2, 4, 6, 8, 10):
    robot = Balancer(tilt=np.radians(3))
    controller = BalanceController(K, dt=every * CONTROL_DT)
    steps, tilts = 0, []
    while robot.time < 6.0 and not robot.fallen():
        if steps % every == 0:
            controller.update(robot)
        robot.step()
        steps += 1
        tilts.append(np.degrees(robot.true_pitch()))
    rate = 1 / (every * CONTROL_DT)
    if robot.fallen():
        print(f"loop at {rate:5.1f} Hz: fell over at {robot.time:.2f} s")
    else:
        print(f"loop at {rate:5.1f} Hz: standing, tilt wobbles by"
              f" {np.std(tilts[-300:]):.2f} deg (last 3 s)")
```

```text
loop at 100.0 Hz: standing, tilt wobbles by 0.17 deg (last 3 s)
loop at  50.0 Hz: standing, tilt wobbles by 0.07 deg (last 3 s)
loop at  25.0 Hz: standing, tilt wobbles by 1.02 deg (last 3 s)
loop at  16.7 Hz: fell over at 4.35 s
loop at  12.5 Hz: fell over at 0.84 s
loop at  10.0 Hz: fell over at 1.64 s
```

It balances down to 25 Hz, wobbling more, and falls at 16.7 Hz. The rule of thumb is to sample several times faster than the fastest thing you're controlling: the fall doubles every 0.09 s, so a 60 ms interval is too long. (50 Hz wobbles a little less than 100 Hz here, because each reading averages over a longer interval; on real hardware, sensor noise and timing jitter favour the faster loop.)

Before adding `dt`, this experiment made the robot fall at 50 Hz: the estimator integrated the gyro as if 10 ms had passed when 20 ms had. On a microcontroller, **measure the real interval every loop** (`micros()` on an Arduino) rather than assuming it.

</details>

**3.** Make it turn on the spot while balancing. The balance controller gives both wheels the same duty $u$; add a difference, from a controller on the gyro's yaw rate.

<details>
<summary>Solution</summary>

```python
"""Turn on the spot while balancing: add a yaw-rate controller on top of the balance controller."""
import numpy as np

from balance_control import BalanceController, lqr
from balancer import Balancer, linear_model

A, B = linear_model(Balancer(noise=False).model)
K = lqr(A, B, np.diag([10.0, 1.0, 100.0, 1.0]), np.array([[10.0]]))
robot, controller = Balancer(), BalanceController(K)
TURN_RATE = 1.0                                   # rad/s, counter-clockwise
K_TURN = 0.2
turn_integral, yaw = 0.0, 0.0

while robot.time < 8.0 and not robot.fallen():
    state, u = controller.update(robot)           # balancing: the same duty for both wheels
    gyro, _ = robot.read_imu()
    error = (TURN_RATE if robot.time >= 2.0 else 0.0) - gyro[2]
    turn_integral += error * 0.01
    turn = K_TURN * error + 1.0 * turn_integral   # a PI controller on the yaw rate
    robot.set_motors(u - turn, u + turn)          # ... plus a difference for turning
    robot.step()
    yaw += robot.data.qvel[5] * 0.01              # true yaw rate, integrated, for checking

print(f"{'fell over' if robot.fallen() else 'still standing'} at {robot.time:.1f} s;"
      f" turned {np.degrees(yaw):.0f} deg (asked for {np.degrees(6 * TURN_RATE):.0f});"
      f" tilt now {np.degrees(robot.true_pitch()):+.1f} deg")
```

```text
still standing at 8.0 s; turned 337 deg (asked for 344); tilt now -0.1 deg
```

Balancing and turning barely interact: balancing uses the **sum** of the wheel torques, turning uses the **difference**. That separation is why two-wheeled robots can be controlled with two independent loops. Combine this with `controller.v_ref`, and you can drive the balancer around like the rover.

</details>

**4.** Change $Q$ to care less about tilt: `diag(10, 1, 10, 1)`. Predict how the response to a push changes, then try it.

<details>
<summary>Solution</summary>

With less weight on tilt, LQR accepts more tilt in exchange for less effort, so expect bigger swings and a lower push limit. Running exercise 1's sweep with both weightings, and recording the largest tilt:

| Push | Tilt weight 100 | Tilt weight 10 |
| --- | --- | --- |
| 4 N | recovers, max tilt 8.0° | recovers, max tilt 9.7° |
| 8 N | recovers, max tilt 15.6° | recovers, max tilt 19.3° |
| 10 N | recovers, max tilt 24.2° | falls |

The gains change less than you might expect: $K$ goes from $(-1, -2.31, -5.47, -0.61)$ to $(-1, -2.17, -4.19, -0.57)$, mostly in the tilt gain. That's enough to cost 20% more tilt and one step lower on the push scale. Trading performance against effort with $Q$ and $R$, rather than tuning four gains by hand, is the main appeal of LQR.

</details>

## 9. Common bugs

| Symptom | Cause |
| --- | --- |
| Falls immediately, driving the wrong way | A sign error: tilt or wheel direction convention, or $u = +Ks$ instead of $-Ks$ |
| The estimate starts at zero although the robot is tilted | The accelerometer read before the robot touched the ground: in free fall it reads zero |
| Stands, but slowly drifts away | Gyro bias or a tilt offset: it balances at the wrong angle and keeps rolling to compensate |
| Oscillates and then falls | Loop too slow, a wrong `dt`, or gains from a model that doesn't match the robot |
| Fine in the simulation, falls on hardware | Motor deadband and backlash, a slower or irregular loop, a different centre of mass: measure them |
| `solve_continuous_are` fails | $A$, $B$ not stabilizable (a wrong model), or $R$ not positive |

## 10. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| State | $s = (x, \dot x, \theta, \dot\theta)$ |
| Linear model | $\dot s = As + Bu$; unstable if any eigenvalue of $A$ has a positive real part |
| LQR cost | $J = \int (s^\top Q s + u^\top R u)\,dt$ |
| LQR gain | `P = solve_continuous_are(A, B, Q, R)`, $K = R^{-1}B^\top P$, $u = -Ks$ |
| Tilt from accelerometer | $\theta = \operatorname{atan2}(-a_x, a_z)$ |
| Complementary filter | $\hat\theta = \alpha(\hat\theta + \dot\theta_{\text{gyro}}\Delta t) + (1-\alpha)\theta_{\text{acc}}$ |
| Position | $x = r(\varphi_{\text{enc}} + \theta)$ |
| Turning | left $= u - u_{\text{turn}}$, right $= u + u_{\text{turn}}$ |

**Next:** [Stage 11: From simulation to the real rover](/projects/Rover%20Simulation/from-sim-to-real/).
