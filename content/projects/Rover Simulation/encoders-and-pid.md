---
title: "Stage 3: Encoders and PID Speed Control"
description: Closed-loop wheel speed control - measuring speed from encoder ticks, filtering, feedforward, P, I and D terms, anti-windup, tuning by experiment - and why equal wheel speeds still don't drive perfectly straight.
order: 3
tags:
  - mujoco
  - robotics
  - control
---

## 1. Closing the loop

Stage 2 sent duty cycles and hoped. **Feedback control** measures what actually happens and corrects the command:

1. Measure each wheel's speed from its encoder.
2. Compare it with the speed you want: the **error** $e = \omega_{\text{target}} - \omega_{\text{measured}}$.
3. Change the duty to shrink the error.
4. Repeat every 20 ms.

Whatever the motors are like (weak, strong, warm, low battery), the loop pushes until the wheel turns at the speed you asked for. That's the point of feedback: it makes the robot's behaviour depend on the **sensor**, which you can trust, instead of on the **actuator**, which you can't.

## 2. Measuring speed

An encoder counts ticks. Speed is ticks per control period, converted to radians per second:

$$
\omega \approx \frac{\Delta \text{ticks}}{\Delta t} \cdot \frac{2\pi}{360}.
$$

At 10 rad/s, that's only about 11 ticks per 20 ms, and one tick more or less changes the estimate by 0.87 rad/s: the staircase in Stage 2's plot. Feeding that jitter straight into the controller makes the motor buzz. A **low-pass filter** smooths it:

$$
\hat\omega_k = \alpha\, \omega_k + (1 - \alpha)\, \hat\omega_{k-1},
$$

which averages over the last few readings. Here $\alpha = 0.5$: smaller is smoother but lags more.

## 3. The PID controller

A PID controller computes the command from the error in three ways:

$$
u = \underbrace{K_{ff}\, \omega_{\text{target}}}_{\text{feedforward}} + \underbrace{K_p\, e}_{\text{now}} + \underbrace{K_i \int e\, dt}_{\text{the past}} + \underbrace{K_d \frac{de}{dt}}_{\text{the trend}}
$$

- **Feedforward** is the open-loop guess from Stage 2: duty $=\omega/20$. It does most of the work, so the feedback only has to fix what the guess gets wrong.
- **Proportional**: push harder the further off you are. Alone, it always leaves some error, because it needs a non-zero error to produce its push.
- **Integral**: add up the error over time. As long as any error remains, the integral keeps growing, so it removes steady errors completely. Too much makes the response overshoot and oscillate.
- **Derivative**: react to how fast things are changing, to damp overshoot. It amplifies measurement noise, so with a quantized encoder it's often left out.

Two practical refinements, both in the code:

- **Derivative on the measurement**, not on the error. When the target jumps, the error jumps, and its derivative would spike; the measurement changes smoothly.
- **Anti-windup.** If you ask for more than the motor can give, the duty saturates at 1 but the error stays large, and the integral keeps growing. When the target finally comes down, that huge integral has to unwind first, and the wheel overshoots. The fix: don't integrate while the output is saturated (unless the error is helping to leave saturation).

Create `control.py`. It has the PID, a controller for both wheels, and one that takes $(v, \omega)$ commands:

```python
"""Feedback control: a PID controller, and closed-loop wheel speed control."""
import numpy as np

from diff_drive import wheel_speeds
from rover import CONTROL_DT, TICKS_PER_REV

TICK_TO_RAD = 2 * np.pi / TICKS_PER_REV


class PID:
    def __init__(self, kp, ki=0.0, kd=0.0, out_min=-1.0, out_max=1.0, feedforward=0.0,
                 anti_windup=True):
        self.kp, self.ki, self.kd = kp, ki, kd
        self.out_min, self.out_max = out_min, out_max
        self.feedforward = feedforward      # output per unit of setpoint, added before limits
        self.anti_windup = anti_windup
        self.reset()

    def reset(self):
        self.integral = 0.0
        self.prev_measurement = None

    def update(self, setpoint, measurement, dt=CONTROL_DT):
        error = setpoint - measurement
        # Derivative of the measurement, not of the error: no spike when the setpoint jumps.
        if self.prev_measurement is None:
            derivative = 0.0
        else:
            derivative = -(measurement - self.prev_measurement) / dt
        self.prev_measurement = measurement

        unclamped = (self.feedforward * setpoint + self.kp * error
                     + self.ki * (self.integral + error * dt) + self.kd * derivative)
        output = float(np.clip(unclamped, self.out_min, self.out_max))
        # Anti-windup: only integrate when the output is not saturated
        # (or when the error would pull it back out of saturation).
        if (not self.anti_windup or output == unclamped
                or np.sign(error) != np.sign(unclamped)):
            self.integral += error * dt
        return output


class WheelSpeedController:
    """Holds each wheel at a target speed (rad/s) using encoder feedback."""

    def __init__(self, kp=0.1, ki=0.5, kd=0.0, feedforward=1 / 20.0, filter_alpha=0.5):
        self.pids = [PID(kp, ki, kd, feedforward=feedforward) for _ in range(2)]
        self.alpha = filter_alpha       # low-pass filter on measured speed: 1 = no filtering
        self.prev_ticks = None
        self.speed = np.zeros(2)        # filtered measured wheel speeds (rad/s)

    def measure(self, ticks):
        if self.prev_ticks is None:
            self.prev_ticks = ticks
        raw = (ticks - self.prev_ticks) * TICK_TO_RAD / CONTROL_DT
        self.prev_ticks = ticks
        self.speed = self.alpha * raw + (1 - self.alpha) * self.speed
        return self.speed

    def update(self, rover, target_left, target_right):
        speed = self.measure(rover.read_encoders())
        left = self.pids[0].update(target_left, speed[0])
        right = self.pids[1].update(target_right, speed[1])
        rover.set_motors(left, right)
        return speed


class VelocityController:
    """Drive the rover with (v, omega) commands: forward speed and turn rate."""

    def __init__(self, **wheel_kwargs):
        self.wheels = WheelSpeedController(**wheel_kwargs)

    def update(self, rover, v, omega):
        w_left, w_right = wheel_speeds(v, omega)
        return self.wheels.update(rover, w_left, w_right)
```

## 4. Tuning by experiment

`tune_pid.py` asks the wheels for 10 rad/s from standstill with four sets of gains, and plots the right wheel (the weak one):

```python
"""Step responses of the wheel-speed controller for a few gain choices."""
import matplotlib.pyplot as plt
import numpy as np

from control import WheelSpeedController
from rover import Rover

TARGET = 10.0           # rad/s, about 0.33 m/s
STEPS = 75              # 1.5 s at 50 Hz

configs = {
    "feedforward only": dict(kp=0.0, ki=0.0),
    "P, kp=0.1": dict(kp=0.1, ki=0.0),
    "PI, kp=0.1, ki=0.5": dict(kp=0.1, ki=0.5),
    "PI, kp=0.8, ki=2 (too high)": dict(kp=0.8, ki=2.0),
}

fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 5))
for name, gains in configs.items():
    rover = Rover()
    ctrl = WheelSpeedController(**gains)
    t, speed, duty = [], [], []
    for _ in range(STEPS):
        measured = ctrl.update(rover, TARGET, TARGET)
        rover.step()
        t.append(rover.time)
        speed.append(measured[1])
        duty.append(rover.data.ctrl[1])     # the duty we just sent to the right motor
    speed = np.array(speed)
    final = speed[-25:].mean()
    print(f"{name:28s} final {final:5.2f} rad/s   peak {speed.max():5.2f}"
          f"   duty wobble {np.std(duty[-25:]):.3f}")
    ax1.plot(t, speed, label=name)
    ax2.plot(t, duty, label=name)
ax1.axhline(TARGET, ls="--", color="gray")
ax1.set(xlabel="time (s)", ylabel="right wheel speed (rad/s)", ylim=(0, 14),
        title="(a) measured speed")
ax2.set(xlabel="time (s)", ylabel="right motor duty", title="(b) controller output")
ax1.legend(loc="lower right")
plt.tight_layout()
plt.show()
```

```text
feedforward only             final  8.93 rad/s   peak  9.19   duty wobble 0.000
P, kp=0.1                    final  9.64 rad/s   peak 10.07   duty wobble 0.009
PI, kp=0.1, ki=0.5           final 10.01 rad/s   peak 10.46   duty wobble 0.016
PI, kp=0.8, ki=2 (too high)  final  9.97 rad/s   peak 10.65   duty wobble 0.169
```

![Two plots over 1.5 s. Left: measured right-wheel speed for four controllers; feedforward only settles near 9, P only near 9.6, both PI versions near the target of 10. Right: the duty each controller sends; the high-gain one swings wildly between 0 and 1 while the others settle smoothly near 0.55.](./pid-step-response.png)

Reading the plot from worst to best:

- **Feedforward only** (open loop) settles 11% short. The weak motor and the rover's weight aren't in the guess.
- **P only** gets closer, but stops short: 9.64, a steady 3.6% error.
- **PI** reaches 10.01 with a small overshoot, in about 0.2 s. The duty in (b) settles near 0.55: the integral has found the extra duty this motor needs.
- **Gains too high** reach the target too, on average, but look at the duty: it swings across nearly its whole range every few steps. The controller is reacting to the encoder's quantization noise, amplified 8 times. On a real robot you'd hear the motor buzz, and it wastes battery and wears the gearbox. The speed plot hides it; **always plot the controller's output**, not just the result.

A practical tuning recipe, for this or any PID loop:

1. Get the **feedforward** right first, from a measurement like Stage 2's motor test.
2. Raise $K_p$ until the response is quick, and back off at the first sign of oscillation or a noisy output.
3. Add $K_i$ until the steady error goes away in a reasonable time. If it overshoots too much, lower it.
4. Only add $K_d$ if you need more damping and your measurement is clean enough.

## 5. Driving straight, closed loop

`drive_straight.py` repeats Stage 2's straight line, now with the velocity controller:

```python
"""Drive 'straight' for 6 s: open loop versus closed-loop wheel speed control."""
import matplotlib.pyplot as plt
import numpy as np

from control import VelocityController
from diff_drive import wheel_speeds
from rover import Rover, run

V = 0.3     # m/s


def open_loop(r):
    w_left, w_right = wheel_speeds(V, 0.0)
    r.set_motors(w_left / 20.0, w_right / 20.0)


velocity = VelocityController()


def closed_loop(r):
    velocity.update(r, V, 0.0)


def drive(controller, duration=6.0):
    """Run `controller` on a fresh rover and return the true path."""
    rover, path = Rover(), []

    def record_and_drive(r):
        controller(r)
        path.append(r.true_pose())

    run(rover, record_and_drive, duration)
    return np.array(path)


paths = {}
for name, controller in [("open loop", open_loop), ("closed-loop wheel speeds", closed_loop)]:
    paths[name] = drive(controller)
    x, y, yaw = paths[name][-1]
    print(f"{name:25s} end ({x:.2f}, {y:+.2f}) m, heading {np.degrees(yaw):+.1f} deg")

fig, ax = plt.subplots(figsize=(9, 4.5))
for name, p in paths.items():
    ax.plot(p[:, 0], p[:, 1], label=name)
ax.plot(0, 0, "o", color="#7bc47f", ms=10, label="start")
ax.set(xlabel="x (m)", ylabel="y (m)", aspect="equal")
ax.legend(loc="lower left")
plt.show()
```

```text
open loop                 end (1.41, -0.64) m, heading -50.2 deg
closed-loop wheel speeds  end (1.77, -0.18) m, heading -10.8 deg
```

The heading error drops from 50° to 11°, and the distance is nearly right (1.77 of 1.80 m). The motor mismatch is gone.

What's left comes from the tyres: the right one is 1.5% smaller, so at **equal wheel speeds** it covers 1.5% less ground. The wheel-speed loop can't see that, because it measures the wheels, not the ground. To fix it you need to measure the **heading** itself, with a gyro, and steer to hold it. That's Stages 4 and 5. This is a general lesson: a feedback loop only corrects what its sensor measures.

## 6. Exercises

**1.** Show why anti-windup matters. Ask both wheels for 25 rad/s (more than they can do) for 2 s, then 10 rad/s, with and without anti-windup. How long does each take to get back to 10?

<details>
<summary>Solution</summary>

```python
import numpy as np
from control import WheelSpeedController
from rover import Rover

for anti_windup in (True, False):
    rover = Rover()
    ctrl = WheelSpeedController()
    for pid in ctrl.pids:
        pid.anti_windup = anti_windup
    speeds = []
    for i in range(200):                      # 2 s asking for 25 rad/s, then 2 s at 10 rad/s
        target = 25.0 if i < 100 else 10.0
        speeds.append(ctrl.update(rover, target, target)[0])
        rover.step()
    after = np.array(speeds[100:])
    settled = next(i for i in range(len(after)) if np.all(np.abs(after[i:] - 10) < 0.6))
    print(f"anti-windup {anti_windup}: back within 0.6 rad/s of 10 after {settled * 0.02:.2f} s")
```

```text
anti-windup True: back within 0.6 rad/s of 10 after 0.54 s
anti-windup False: back within 0.6 rad/s of 10 after 1.78 s
```

Without anti-windup, the integral grows for 2 s while the motor is maxed out, and it takes over three times as long to unwind afterwards, with the wheel spinning too fast all that time. On a robot that just hit a full-power manoeuvre, that's an overshoot you'd see.

</details>

**2.** Add a derivative term, `WheelSpeedController(kd=0.005)`, and compare the duty's wobble with the default. Then try `filter_alpha=1.0` (no filtering). What happens, and why?

<details>
<summary>Solution</summary>

Measured over one second of holding 10 rad/s, the standard deviation of the duty is about 0.017 with the defaults, 0.086 with `kd=0.005`, and 0.046 with no filter. The wheel speed itself stays near 10 rad/s in all three. The derivative of a quantized signal is mostly noise: each one-tick change in 20 ms looks like a sudden acceleration of 0.87 rad/s per 20 ms, and the D term reacts to every one. Removing the filter passes the raw staircase straight to P and I. For this loop, PI with a filter is the right choice.

</details>

**3.** The P-only controller settled at 9.64 rad/s. Without running anything, predict whether $K_p = 0.2$ would settle closer to 10 or further from it, then check.

<details>
<summary>Solution</summary>

Closer. With P only, the steady state is where the extra duty $K_p e$ exactly makes up for what the feedforward misses. A larger $K_p$ needs a smaller $e$ to produce the same extra duty, so the error roughly halves: expect about 9.8. Check by adding `"P, kp=0.2": dict(kp=0.2, ki=0.0)` to `configs` in `tune_pid.py`; it settles at 9.78. The error never reaches zero, which is why the integral term exists.

</details>

**4.** Use `VelocityController` to spin on the spot at 1 rad/s for 3 s. Compare the turn rate it actually achieves (from `true_pose`) with 1 rad/s. Is it right? Why or why not?

<details>
<summary>Solution</summary>

```python
import numpy as np
from control import VelocityController
from rover import Rover, run

rover, velocity = Rover(), VelocityController()
run(rover, lambda r: velocity.update(r, 0.0, 1.0), 1.0)      # get up to speed
yaw0 = rover.true_pose()[2]
run(rover, lambda r: velocity.update(r, 0.0, 1.0), 2.0)
turned = np.unwrap([yaw0, rover.true_pose()[2]])
print(f"turn rate {(turned[1] - turned[0]) / 2.0:.3f} rad/s")
```

It prints `turn rate 0.988 rad/s`, about 1% slow. The controller makes the wheels turn at the right speeds for the nominal radius (33 mm) and wheel spacing (15 cm), but the true spacing is 15.3 cm, and a wider spacing turns more slowly for the same wheel speeds. Again: the loop only fixes what it measures.

</details>

## 7. Common bugs

| Symptom | Cause |
| --- | --- |
| Motor buzzes, duty jumps around | Gains too high for the measurement noise, or a D term on a quantized signal. Lower $K_p$, add filtering |
| Wheel never quite reaches the target | No integral term, or the integral is stuck because of a wrong anti-windup condition |
| Big overshoot after a hard manoeuvre | Integral windup. Check that you stop integrating while saturated |
| Wheel speed wrong by a fixed factor | Wrong ticks per revolution, or wrong $\Delta t$ in the speed calculation |
| First step gives a huge speed | `prev_ticks` not initialised: the first difference is the total count |
| Controller fine in the sim, unstable on hardware | The real loop runs slower or less regularly. Measure the real $\Delta t$ every loop |

## 8. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Speed from ticks | $\omega = \Delta\text{ticks} \cdot (2\pi/N) / \Delta t$ |
| Low-pass filter | $\hat\omega_k = \alpha\omega_k + (1-\alpha)\hat\omega_{k-1}$ |
| PID | $u = K_{ff} r + K_p e + K_i \int e\, dt + K_d\, de/dt$ |
| Anti-windup | Don't integrate while the output is clamped |
| Our gains | $K_{ff} = 1/20$, $K_p = 0.1$, $K_i = 0.5$, $K_d = 0$, $\alpha = 0.5$ |
| Use it | `VelocityController().update(rover, v, omega)` every control step |

**Next:** [Stage 4: Odometry and the IMU](/projects/Rover%20Simulation/odometry-and-imu/).
