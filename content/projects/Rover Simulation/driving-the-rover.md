---
title: "Stage 2: Driving the Rover"
description: A DC motor model and how it maps to MuJoCo, measuring the motors on a test stand, differential-drive kinematics, open-loop driving and why it drifts, and driving the rover with the keyboard.
order: 2
tags:
  - mujoco
  - robotics
  - motors
---

## 1. A DC motor in two equations

The rover's motors are small brushed DC motors with gearboxes, driven by **PWM** through an H-bridge (like an L298N). Two equations describe a DC motor:

- The torque is proportional to the current: $\tau = k_t\, i$.
- The voltage across it is the resistive drop plus the **back-EMF**, which grows with speed: $V = i R + k_e\, \omega$.

With PWM at duty cycle $u \in [-1, 1]$ from a supply $V_s$, the average voltage is $V = u V_s$. Eliminating the current:

$$
\tau = \underbrace{\frac{k_t V_s}{R}}_{K}\, u \;-\; \underbrace{\frac{k_t k_e}{R}}_{b}\, \omega.
$$

So torque falls linearly with speed. At $\omega = 0$ the motor gives its **stall torque** $K u$; with no load it speeds up until the torque reaches zero, at the **no-load speed** $\omega_0 = K u / b$. A gearbox multiplies the torque and divides the speed, but the shape is the same, so we write everything as seen at the wheel. Our rover's motors have $K = 0.08$ N·m and $b = 0.004$ N·m·s, so $\omega_0 = 20$ rad/s at full duty (about 190 rpm, typical of a "TT" gear motor).

MuJoCo's `general` actuator computes $\text{force} = \text{gain} \cdot \text{ctrl} + \text{bias}_0 + \text{bias}_1 \cdot q + \text{bias}_2 \cdot \dot q$. So the motor model is exactly:

```xml
<general joint="left_wheel" ctrlrange="-1 1" ctrllimited="true"
         gainprm="0.08" biastype="affine" biasprm="0 0 -0.004"/>
```

with `ctrl` as the duty cycle. Gearbox friction (`frictionloss` on the joint) costs a further constant 0.002 N·m whenever the wheel turns.

## 2. Measure the motors on a stand

Before driving a real robot, you'd put it on a box with the wheels off the ground and measure each motor. Do the same here. `motor_test.py` holds the rover still with a **weld** constraint (fixing the chassis to the world), removes the floor, and switches off gravity. It's an example of editing a model in code with `MjSpec`, MuJoCo's model-building API.

```python
"""Measure the motors with the rover on a stand: steady speed for each duty, and a step response."""
import matplotlib.pyplot as plt
import mujoco
import numpy as np

from rover import CONTROL_DT, TICKS_PER_REV, Rover

TICK_TO_RAD = 2 * np.pi / TICKS_PER_REV


def rover_on_stand():
    """The rover held in the air, wheels spinning freely: how you'd test real motors."""
    spec = mujoco.MjSpec.from_file('rover.xml')
    spec.delete(spec.geom('floor'))
    spec.option.gravity = [0, 0, 0]
    spec.add_equality(type=mujoco.mjtEq.mjEQ_WELD, objtype=mujoco.mjtObj.mjOBJ_BODY,
                      name1='chassis')                 # weld the chassis to the world
    return Rover(model=spec.compile())


# 1. Steady-state speed versus duty: drive for 2 s, then measure over the last second
duties = np.linspace(0.0, 1.0, 21)
speeds = []
for duty in duties:
    rover = rover_on_stand()
    rover.set_motors(duty, duty)
    for _ in range(round(1.0 / CONTROL_DT)):        # 1 s to get up to speed
        rover.step()
    start = rover.read_encoders()
    for _ in range(round(1.0 / CONTROL_DT)):        # then count ticks for 1 s
        rover.step()
    speeds.append((rover.read_encoders() - start) * TICK_TO_RAD / 1.0)
speeds = np.array(speeds)

print(" duty   left rad/s   right rad/s")
for d, (wl, wr) in zip(duties[::4], speeds[::4]):
    print(f"{d:5.2f}   {wl:9.2f}   {wr:10.2f}")

# 2. Step response: duty 0.6 from standstill, wheel speed from tick differences
rover = rover_on_stand()
rover.set_motors(0.6, 0.6)
t, w = [], []
prev = rover.read_encoders()
for _ in range(round(0.8 / CONTROL_DT)):
    rover.step()
    ticks = rover.read_encoders()
    t.append(rover.time)
    w.append((ticks[0] - prev[0]) * TICK_TO_RAD / CONTROL_DT)
    prev = ticks
w = np.array(w)
final = w[-10:].mean()
t63 = t[int(np.argmax(w >= 0.63 * final))]
print(f"\nstep to duty 0.6: final speed {final:.1f} rad/s, reaches 63% after {t63:.2f} s")

fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))
axes[0].plot(duties, speeds[:, 0], "o-", label="left motor")
axes[0].plot(duties, speeds[:, 1], "s-", label="right motor")
axes[0].set(xlabel="duty cycle", ylabel="wheel speed (rad/s)", title="(a) steady speed")
axes[0].legend()
axes[1].step(t, w, where="post", label="from encoder ticks")
axes[1].axhline(final, ls="--", color="gray", label="final speed")
axes[1].set(xlabel="time (s)", ylabel="left wheel speed (rad/s)", title="(b) step to duty 0.6")
axes[1].legend()
plt.tight_layout()
plt.show()
```

```text
 duty   left rad/s   right rad/s
 0.00        0.00         0.00
 0.20        3.51         3.32
 0.40        7.50         7.10
 0.60       11.50        10.91
 0.80       15.50        14.70
 1.00       19.50        18.50

step to duty 0.6: final speed 11.5 rad/s, reaches 63% after 0.08 s
```

![Two plots. Left: wheel speed against duty cycle, two nearly straight lines with the right motor slightly below the left. Right: the left wheel's speed after a step to duty 0.6, rising in staircase steps to about 11.5 rad/s within 0.2 s and then wobbling by one step.](./motor-test.png)

What the numbers say:

- **Speed is linear in duty**, as the model predicts, but offset: the left motor reaches 19.5 rad/s rather than 20, because friction eats a fixed 0.002 N·m. Setting the torque to zero, $0.08u - 0.002 = 0.004\omega$, so $\omega = 20u - 0.5$: below a duty of 0.025, the wheel doesn't turn at all. That is a small **deadband**.
- **The right motor is 5% weaker**: 18.5 rad/s at full duty.
- **The motor responds in a few hundredths of a second.** With wheel and rotor inertia $J$, the speed obeys $J\dot\omega = Ku - b\omega$, a first-order system with time constant $J/b \approx 0.06$ s. On the ground it's slower, because the motors also have to accelerate the rover.
- **The speed measurement is a staircase.** Speed comes from counting ticks per 20 ms, and one tick in 20 ms is $2\pi/360/0.02 = 0.87$ rad/s. That is the encoder's **speed resolution** at this loop rate. Stage 3 smooths it.

## 3. Differential-drive kinematics

A differential-drive robot has two wheels on one axle, a distance $b$ apart, each of radius $r$. Spinning the left and right wheels at $\omega_L$ and $\omega_R$ moves the robot forward at speed $v$ and turns it at rate $\omega$:

$$
v = \frac{r\,(\omega_R + \omega_L)}{2}, \qquad \omega = \frac{r\,(\omega_R - \omega_L)}{b}.
$$

Equal speeds drive straight; opposite speeds spin on the spot; anything else drives an arc of radius $R = v/\omega$ around a point on the axle line (the **instantaneous centre of rotation**). Turned around, for a wanted $(v, \omega)$:

$$
\omega_L = \frac{v - \omega b/2}{r}, \qquad \omega_R = \frac{v + \omega b/2}{r}.
$$

Controllers think in $(v, \omega)$, the motors in wheel speeds, and these formulas translate. Create `diff_drive.py`:

```python
"""Differential-drive kinematics: body velocity <-> wheel speeds."""
from rover import WHEEL_BASE, WHEEL_RADIUS


def wheel_speeds(v, omega, r=WHEEL_RADIUS, b=WHEEL_BASE):
    """Forward speed v (m/s) and turn rate omega (rad/s) -> wheel speeds (rad/s)."""
    left = (v - omega * b / 2) / r
    right = (v + omega * b / 2) / r
    return left, right


def body_velocity(w_left, w_right, r=WHEEL_RADIUS, b=WHEEL_BASE):
    """Wheel speeds (rad/s) -> forward speed v (m/s) and turn rate omega (rad/s)."""
    v = r * (w_right + w_left) / 2
    omega = r * (w_right - w_left) / b
    return v, omega
```

## 4. Open-loop driving

The simplest way to get a wheel speed: since full duty gives about 20 rad/s, send duty $= \omega_{\text{wanted}} / 20$. This is **open-loop** control: compute the command, send it, and hope. `open_loop_drive.py` asks for 0.3 m/s straight ahead for 6 s, once with ideal parts and once with the real rover:

```python
"""Drive 'straight' with fixed duty cycles, with ideal motors and with real (mismatched) ones."""
import matplotlib.pyplot as plt
import numpy as np

from diff_drive import wheel_speeds
from rover import Rover, run

NO_LOAD_SPEED = 20.0     # rad/s at duty 1.0, from the motor test


def drive_open_loop(rover, v, omega, duration):
    """Convert (v, omega) to duties assuming duty = wheel speed / no-load speed."""
    w_left, w_right = wheel_speeds(v, omega)
    path = []

    def controller(r):
        r.set_motors(w_left / NO_LOAD_SPEED, w_right / NO_LOAD_SPEED)
        path.append(r.true_pose())

    run(rover, controller, duration)
    return np.array(path)


ideal = drive_open_loop(Rover(motor_mismatch=0.0, wheel_error=False), v=0.3, omega=0.0,
                        duration=6.0)
real = drive_open_loop(Rover(), v=0.3, omega=0.0, duration=6.0)          # right motor 5% weaker
for name, path in [("ideal motors", ideal), ("real motors", real)]:
    x, y, yaw = path[-1]
    print(f"{name:13s}: asked for (1.80, 0.00), reached ({x:.2f}, {y:.2f}),"
          f" heading {np.degrees(yaw):.0f} deg")

fig, ax = plt.subplots(figsize=(8, 4.5))
ax.plot(ideal[:, 0], ideal[:, 1], label="ideal motors")
ax.plot(real[:, 0], real[:, 1], label="right motor 5% weaker")
ax.plot(0, 0, "o", color="#7bc47f", ms=10, label="start")
ax.set(xlabel="x (m)", ylabel="y (m)", aspect="equal")
ax.legend(loc="lower left")
plt.show()
```

```text
ideal motors : asked for (1.80, 0.00), reached (1.65, 0.00), heading -0 deg
real motors  : asked for (1.80, 0.00), reached (1.41, -0.64), heading -50 deg
```

![Top view of two paths from the origin: the ideal one straight along the x axis to 1.65 m, the real one curving right and ending 0.64 m below the axis.](./open-loop-drift.png)

Two separate failures:

1. **Even ideal motors fall short**, 1.65 m instead of 1.80. The duty-to-speed rule ignores friction and the time to speed up. This error is the same every time, so you could calibrate it away.
2. **The real rover curves right by 50°**. The 5% weaker right motor makes the right wheel slower, so the rover turns toward it. Small errors in wheel speed become large errors in heading, and heading errors grow into position errors with every metre driven.

Open loop has no way to notice either. Stage 3 measures the wheels and corrects them.

## 5. Drive it with the keyboard

`teleop.py` lets you drive in the viewer with the arrow keys:

```python
"""Drive the rover with the arrow keys in the MuJoCo viewer.

Up/down: faster/slower. Left/right: turn more left/right. S: stop.
"""
import numpy as np

from diff_drive import wheel_speeds
from rover import Rover, run

KEY_RIGHT, KEY_LEFT, KEY_DOWN, KEY_UP, KEY_S = 262, 263, 264, 265, 83   # GLFW key codes
NO_LOAD_SPEED = 20.0
command = {"v": 0.0, "omega": 0.0}


def on_key(keycode):
    if keycode == KEY_UP:
        command["v"] += 0.1
    elif keycode == KEY_DOWN:
        command["v"] -= 0.1
    elif keycode == KEY_LEFT:
        command["omega"] += 0.5
    elif keycode == KEY_RIGHT:
        command["omega"] -= 0.5
    elif keycode == KEY_S:
        command["v"], command["omega"] = 0.0, 0.0
    command["v"] = float(np.clip(command["v"], -0.5, 0.5))
    command["omega"] = float(np.clip(command["omega"], -3.0, 3.0))
    print(f"v = {command['v']:+.1f} m/s, omega = {command['omega']:+.1f} rad/s")


def controller(rover):
    w_left, w_right = wheel_speeds(command["v"], command["omega"])
    rover.set_motors(w_left / NO_LOAD_SPEED, w_right / NO_LOAD_SPEED)


if __name__ == "__main__":
    run(Rover(), controller, duration=600.0, view=True, key_callback=on_key)
```

```bash
python teleop.py
```

The viewer follows the rover. Up and down change the forward speed in steps of 0.1 m/s; left and right change the turn rate; **S** stops. Each press prints the new command in the terminal. Try to drive straight with turn rate 0: you'll find yourself pressing left now and then, to cancel the weak right motor. You are the feedback loop, doing by eye what Stage 3 automates.

> The key codes are GLFW's: 262–265 are the arrow keys, 83 is S. The viewer uses some keys itself (Space pauses its display, for example); if a key you choose also does something in the viewer, pick another.

## 6. Exercises

**1.** From the model's numbers, what's the rover's top speed in m/s? Check it by driving at full duty for a few seconds.

<details>
<summary>Solution</summary>

The left wheel's no-load speed is 19.5 rad/s, so the top speed is about $19.5 \times 0.033 = 0.64$ m/s. Measured, using the truth:

```python
import numpy as np
from rover import Rover, run

rover = Rover()
run(rover, lambda r: r.set_motors(1.0, 1.0), 3.0)     # get up to speed
x0 = rover.true_pose()
run(rover, lambda r: r.set_motors(1.0, 1.0), 1.0)
x1 = rover.true_pose()
print(f"top speed {np.hypot(*(x1[:2] - x0[:2])):.2f} m/s")
```

It prints `top speed 0.63 m/s`, slightly less because the right motor is weaker and the rover curves.

</details>

**2.** Drive an open-loop circle of radius 0.5 m at 0.2 m/s for one full turn ($2\pi/\omega$ seconds). How close to a circle do you get, with real and with ideal motors?

<details>
<summary>Solution</summary>

$\omega = v / R = 0.4$ rad/s, so the wheel speeds are $(0.2 \mp 0.4 \times 0.075)/0.033$: 5.15 and 6.97 rad/s, duties 0.258 and 0.348.

```python
import numpy as np
from diff_drive import wheel_speeds
from rover import Rover, run

v, omega = 0.2, 0.4
w_left, w_right = wheel_speeds(v, omega)
for name, kwargs in [("real", {}), ("ideal", dict(motor_mismatch=0.0, wheel_error=False))]:
    rover, path = Rover(**kwargs), []

    def circle(r):
        r.set_motors(w_left / 20.0, w_right / 20.0)
        path.append(r.true_pose())

    run(rover, circle, 2 * np.pi / omega)
    path = np.array(path)
    print(name, "turned", round(np.degrees(np.unwrap(path[:, 2])[-1])), "deg")
```

The real rover turns only about 300°, because its weak right motor is the outer wheel. Surprisingly, the ideal one over-turns, about 404°: friction costs both wheels the same 0.5 rad/s, which is a bigger share of the slower inner wheel's speed, so the speed difference, and the turn rate, comes out larger than planned. Open loop gets neither right.

</details>

**3.** Use the motor test to **trim** the open-loop commands: scale the right duty by 19.5 / 18.5. Does the rover now drive straight?

<details>
<summary>Solution</summary>

```python
import numpy as np
from diff_drive import wheel_speeds
from rover import Rover, run

TRIM = 19.5 / 18.5
w_left, w_right = wheel_speeds(0.3, 0.0)
rover = Rover()
run(rover, lambda r: r.set_motors(w_left / 20.0, w_right / 20.0 * TRIM), 6.0)
x, y, yaw = rover.true_pose()
print(f"trimmed: end ({x:.2f}, {y:+.2f}), heading {np.degrees(yaw):+.1f} deg")
```

```text
trimmed: end (1.65, -0.14), heading -10.0 deg
```

Much better than 50°, but still 10° off. The rest comes from the tyres: the right one is 1.5% smaller, so at equal wheel speeds it covers less ground. Trimming the motors can't fix that, and in a real robot the mismatch also changes with battery voltage, temperature and wear. Measuring and correcting continuously is the robust answer: feedback.

</details>

**4.** Add a **Q** key to `teleop.py` that spins the rover on the spot at 2 rad/s.

<details>
<summary>Solution</summary>

GLFW's code for Q is 81. In `on_key`, add a branch before the clipping:

```python
    elif keycode == 81:                     # Q: spin on the spot
        command["v"], command["omega"] = 0.0, 2.0
```

</details>

## 7. Common bugs

| Symptom | Cause |
| --- | --- |
| Rover drives backward | Wheel joint axis or wheel order swapped. A positive hinge rotation about +y rolls the wheel toward +x |
| Small commands do nothing | Friction deadband: below a duty of about 0.025 the wheels don't turn |
| Turning is the wrong way | $\omega$ is positive counter-clockwise (to the left), seen from above |
| Commands seem to be ignored | `ctrl` outside `ctrlrange` is clamped; check you send duty, not rad/s |
| Keys don't work in the viewer | The viewer window must have focus, and the key may be one the viewer uses itself |

## 8. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| DC motor | $\tau = K u - b\omega$; stall torque $K$; no-load speed $K/b$ |
| MuJoCo motor | `general`, `gainprm="K"`, `biastype="affine"`, `biasprm="0 0 -b"` |
| Body from wheels | $v = r(\omega_R + \omega_L)/2$, $\omega = r(\omega_R - \omega_L)/b$ |
| Wheels from body | $\omega_{L,R} = (v \mp \omega b/2)/r$ |
| Turning radius | $R = v / \omega$ |
| Speed from ticks | $\Delta\text{ticks} \cdot 2\pi / 360 / \Delta t$ |
| Weld to the world | `spec.add_equality(type=mujoco.mjtEq.mjEQ_WELD, objtype=mujoco.mjtObj.mjOBJ_BODY, name1="chassis")` |

**Next:** [Stage 3: Encoders and PID speed control](/projects/Rover%20Simulation/encoders-and-pid/).
