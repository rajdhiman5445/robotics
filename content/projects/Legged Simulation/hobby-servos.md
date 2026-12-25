---
title: "Stage 2: Hobby Servos"
description: What is inside a hobby servo and how to model one - a DC motor, a gearbox and a position loop with a torque limit - then the pentapod's hardware layer, and tests on a stand - step responses, sag under load, and stalling.
order: 2
tags:
  - mujoco
  - robotics
  - legged
---

## 1. Inside a hobby servo

A hobby servo is a small closed-loop system in a box:

- a **DC motor**, spinning fast with little torque;
- a **gearbox** (about 300:1), trading the speed for torque;
- a **potentiometer** on the output shaft, measuring its angle;
- a **control board** comparing that angle with the target and driving the motor.

You set the target with a pulse every 20 ms (50 Hz): about 1 ms means one end of the range, 2 ms the other, 1.5 ms the middle. That's all the interface there is. The servo **doesn't tell you its angle or its load**. You send targets and hope; the robot only knows what its other sensors tell it.

## 2. A model of the servo

The control board is roughly a proportional controller: the further the shaft is from the target, the harder it drives the motor, up to full power. The motor is the one from the rover project: its torque falls as it speeds up, because of back-EMF. Together, the torque at the joint is

$$
\tau = \tau_{s}\,\operatorname{clip}\!\big(K\,(\theta^{*} - \theta),\, -1,\, 1\big) - b\,\dot\theta, \qquad b = \frac{\tau_s}{\omega_0},
$$

where $\theta^{*}$ is the target, $\tau_s$ the stall torque and $\omega_0$ the no-load speed. Near the target the servo acts like a spring; further away it pushes with all it has, and its speed is limited by the back-EMF.

| Parameter | Value | Meaning |
| --- | --- | --- |
| $\tau_s$ | 1.0 N·m | Stall torque: the most it can push |
| $\omega_0$ | 7 rad/s | No-load speed: about 0.15 s per 60° |
| $K$ | 8 per rad | Full power at about 7° of error |
| $b$ | 0.14 N·m·s | Back-EMF braking |
| Armature | 0.001 kg·m² | The motor's rotor, seen through the gearbox |

MuJoCo can run this inside its own step, in C: a **position actuator** computes $k_p(\theta^{*} - \theta)$ and its **force range** clips the result, which is exactly the first term with $k_p = \tau_s K$; the joint's **damping** is the second. That's what `build_model.py` set up in Stage 1. So every 1 ms physics step, each of the 15 servos runs its own loop, while your code only updates the targets every 20 ms, like a real servo's PWM signal.

Real servos have a few more quirks, and two matter here:

- **Centring errors.** A servo's horn fits on a splined shaft with 25 teeth, 14.4° apart. You fit it as close as you can and trim the rest in software, but some error remains. The simulation gives each servo a random error with a standard deviation of 1.5°.
- **No feedback.** The model knows each joint's true angle, but the robot's code is not allowed to read it.

## 3. The hardware layer

As in the rover project, one file is the robot's "hardware": everything above it uses only what a real robot would have. Create `pentapod.py`:

```python
"""The simulated pentapod's 'hardware': 15 hobby servos, an IMU and five foot switches.

Like a real hobby servo, each joint is a DC motor with its own position loop inside: you send a
target angle 50 times a second and get nothing back. Everything above this file only uses
set_targets, step, time, read_imu and read_feet.
"""
import numpy as np
import mujoco

from build_model import BACK_EMF, FOOT_RADIUS, N_LEGS, build

CONTROL_DT = 0.02          # 50 Hz: the frame rate of a hobby servo's PWM signal
TOUCH_THRESHOLD = 0.5      # N, the force that closes a foot switch


class Pentapod:
    def __init__(self, model=None, start_angles=None, seed=0, noise=True, trim_error=True):
        self.model = model if model is not None else build().compile()
        self.data = mujoco.MjData(self.model)
        self.rng = np.random.default_rng(seed)
        self.noise = noise
        self.substeps = round(CONTROL_DT / self.model.opt.timestep)
        self.qadr = np.array([self.model.joint(f"{j}{i}").qposadr[0]
                              for i in range(N_LEGS) for j in ("coxa", "femur", "tibia")])
        self.vadr = np.array([self.model.joint(f"{j}{i}").dofadr[0]
                              for i in range(N_LEGS) for j in ("coxa", "femur", "tibia")])
        # The servos' velocities, and the gyro and accelerometer, as slices of MuJoCo's arrays
        self.servo_dofs = slice(self.vadr[0], self.vadr[-1] + 1)
        start = self.model.sensor("gyro").adr[0]
        assert self.model.sensor("accel").adr[0] == start + 3
        self.imu_slice = slice(start, start + 6)
        servo_joints = [self.model.joint(f"{j}{i}").id
                        for i in range(N_LEGS) for j in ("coxa", "femur", "tibia")]
        self.lower, self.upper = self.model.jnt_range[servo_joints].T
        # Every servo horn sits on its spline a little off: centring errors of about 1.5 degrees
        self.trim = self.rng.normal(0, np.radians(1.5), 15) if trim_error else np.zeros(15)
        self.gyro_bias = self.rng.normal(0, 0.01, 3) if noise else np.zeros(3)
        self.energy = 0.0          # J of mechanical work done by the servos
        self.gyro_sum, self.accel_sum = np.zeros(3), np.zeros(3)
        start = np.zeros((N_LEGS, 3)) if start_angles is None else np.asarray(start_angles)
        if self.model.nq > 15:              # free to move (not on the test stand)
            self._place(start)
        self.set_targets(start)
        for _ in range(25):                            # settle for half a second
            self.step()
        self.data.time = 0.0
        self.energy = 0.0

    def _place(self, angles):
        """Put the robot in the given pose, resting on the floor."""
        self.data.qpos[self.qadr] = np.asarray(angles).ravel()
        mujoco.mj_forward(self.model, self.data)
        bottom = min(self.data.geom(f"foot{i}").xpos[2] for i in range(N_LEGS)) - FOOT_RADIUS
        shell = self.data.geom("shell").xpos[2] - self.model.geom("shell").size[1]
        self.data.qpos[2] += 0.001 - min(bottom, shell)
        mujoco.mj_forward(self.model, self.data)

    # ---- the interface to the rest of the code ----
    @property
    def time(self):
        return self.data.time

    def set_targets(self, angles):
        """Joint angle targets in radians, shape (5, 3): coxa, femur, tibia for each leg."""
        self.targets = np.clip(np.asarray(angles, dtype=float).ravel(), self.lower, self.upper)

    def step(self):
        """Advance 20 ms. The servos' loops run inside MuJoCo at every 1 ms physics step."""
        self.data.ctrl[:] = self.targets + self.trim     # a mis-centred horn adds its offset
        imu_sum = np.zeros(6)
        qdot = self.data.qvel[self.servo_dofs]          # views: they update as the sim runs
        imu = self.data.sensordata[self.imu_slice]
        for _ in range(self.substeps):
            mujoco.mj_step(self.model, self.data)
            imu_sum += imu                                   # the IMU samples at 1 kHz
            # Mechanical work of the motors: servo torque minus back-EMF braking, times speed
            motor_torque = self.data.actuator_force - BACK_EMF * qdot
            self.energy += np.abs(motor_torque) @ np.abs(qdot) * self.model.opt.timestep
        self.gyro_sum, self.accel_sum = imu_sum[:3], imu_sum[3:]

    def read_imu(self):
        """Gyro (rad/s) and accelerometer (m/s^2), each a 3-vector in the body frame."""
        # Like an IMU with its low-pass filter on: averages over the last 20 ms. A single
        # sample would miss short jolts of rotation when feet land, and would catch the servos'
        # 50 Hz shake at the same point every time.
        gyro = self.gyro_sum / self.substeps
        accel = self.accel_sum / self.substeps
        if self.noise:
            gyro += self.gyro_bias + self.rng.normal(0, 0.005, 3)
            accel += self.rng.normal(0, 0.05, 3)
        return gyro, accel

    def read_feet(self):
        """Five foot switches: True where the foot is pressing on something."""
        return np.array([self.data.sensor(f"foot{i}_touch").data[0] > TOUCH_THRESHOLD
                         for i in range(N_LEGS)])

    # ---- the truth, for checking (a real robot doesn't have these) ----
    def true_joint_angles(self):
        return self.data.qpos[self.qadr].reshape(N_LEGS, 3).copy()

    def joint_torques(self):
        """The torque each servo's motor is producing, N m, shape (5, 3)."""
        qdot = self.data.qvel[self.vadr]
        return (self.data.actuator_force - BACK_EMF * qdot).reshape(N_LEGS, 3)

    def true_position(self):
        return self.data.qpos[:3].copy()

    def true_rpy(self):
        """Roll, pitch, yaw of the body in radians."""
        w, x, y, z = self.data.qpos[3:7]
        roll = np.arctan2(2 * (w * x + y * z), 1 - 2 * (x * x + y * y))
        pitch = np.arcsin(np.clip(2 * (w * y - z * x), -1, 1))
        yaw = np.arctan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z))
        return np.array([roll, pitch, yaw])

    def push(self, force):
        """Apply a horizontal force (N) to the body until the next push call."""
        self.data.xfrc_applied[self.model.body("body").id, :3] = force


def run(robot, controller, duration, view=False, key_callback=None):
    """Call controller(robot) every 20 ms for `duration` seconds; it sets the servo targets.

    With view=True, watch in the MuJoCo viewer in real time; key_callback(keycode) is called
    on key presses there. Stops early if the controller returns True.
    """
    viewer = None
    if view:
        import time
        import mujoco.viewer
        viewer = mujoco.viewer.launch_passive(robot.model, robot.data, key_callback=key_callback)
        viewer.cam.type = mujoco.mjtCamera.mjCAMERA_TRACKING
        viewer.cam.trackbodyid = robot.model.body("body").id
        viewer.cam.distance = 1.0
    end = robot.time + duration
    while robot.time < end - 1e-9:
        if viewer is not None and not viewer.is_running():
            break
        tick = time.time() if viewer is not None else 0
        result = controller(robot)
        robot.step()
        if viewer is not None:
            viewer.sync()
            time.sleep(max(0.0, CONTROL_DT - (time.time() - tick)))
        if isinstance(result, (bool, np.bool_)) and bool(result):
            break
    if viewer is not None:
        viewer.close()
```

The interface:

| Method | Real-robot equivalent |
| --- | --- |
| `set_targets(angles)` | Send 15 servo pulses (a (5, 3) array of angles, clipped to each joint's range) |
| `step()` | Wait 20 ms |
| `read_imu()` | Read the IMU: gyro (rad/s) and accelerometer (m/s²), averaged over the last 20 ms |
| `read_feet()` | Five micro switches in the feet |
| `time` | The clock |

The `true_...` methods, `joint_torques()` and `energy` are for checking your work; a real robot doesn't have them. Why the IMU readings are averaged over the 20 ms rather than read once is a story for Stage 6.

## 4. Tests on a stand

Before letting a new robot walk, test its servos with the body held still. `build(fixed=True)` bolts the body in the air: a **test stand**, like the rover's in its Stage 2. `servo_test.py` sends leg 0's femur servo steps of 10°, 30° and 60°, then holds the leg straight out and pushes its foot down with a growing force:

```python
"""Test the servos on a stand: step responses, and how much a loaded servo sags."""
import matplotlib.pyplot as plt
import mujoco
import numpy as np

from build_model import build
from pentapod import Pentapod

model = build(fixed=True).compile()
FEMUR0 = 1                      # leg 0's femur in the (5, 3) target array is [0, 1]


def step_response(size_deg, seconds=0.5):
    """Leg 0's femur starts at 0 and is asked for size_deg. Returns times and true angles."""
    robot = Pentapod(model, trim_error=False)
    targets = np.zeros((5, 3))
    targets[0, FEMUR0] = np.radians(size_deg)
    robot.set_targets(targets)
    times, angles = [0.0], [0.0]
    for _ in range(round(seconds / 0.001)):        # step the physics directly: 1 ms resolution
        robot.data.ctrl[:] = robot.targets
        mujoco.mj_step(robot.model, robot.data)
        times.append(robot.time)
        angles.append(np.degrees(robot.data.qpos[robot.qadr[FEMUR0]]))
    return np.array(times), np.array(angles)


fig, (left, right) = plt.subplots(1, 2, figsize=(12, 4.5))
print("step    90% reached   overshoot")
for size in (10, 30, 60):
    t, a = step_response(size)
    t90 = t[np.argmax(a >= 0.9 * size)]
    print(f"{size:3d} deg   {t90 * 1000:5.0f} ms     {max(a.max() - size, 0):.2f} deg")
    left.plot(t * 1000, a, label=f"step to {size} deg")
left.set(xlabel="time (ms)", ylabel="femur angle (deg)", title="Step responses (leg sticking out)")
left.legend()

# Sag: hold leg 0 straight out and push its foot down with a growing force
loads = np.arange(0, 7.5, 0.5)
sags = []
for force in loads:
    robot = Pentapod(model, trim_error=False)
    robot.set_targets(np.zeros((5, 3)))
    foot = robot.model.body("tibia0").id
    for _ in range(50):
        robot.data.xfrc_applied[:] = 0
        mujoco.mj_applyFT(robot.model, robot.data, [0, 0, -force], [0, 0, 0],
                          robot.data.site("foot0").xpos, foot, robot.data.qfrc_applied)
        robot.step()
        robot.data.qfrc_applied[:] = 0
    sags.append(-np.degrees(robot.true_joint_angles()[0, FEMUR0]))
    if force in (1.0, 3.0, 5.0, 6.0):
        print(f"{force:.1f} N at the foot: femur sags {sags[-1]:5.1f} deg,"
              f" torque {abs(robot.joint_torques()[0, FEMUR0]):.2f} N m")
right.plot(loads, sags, "o-")
right.set(xlabel="downward force on the foot (N)", ylabel="femur sag (deg)",
          title="A loaded servo sags, then gives way")
plt.tight_layout()
plt.show()
```

```text
step    90% reached   overshoot
 10 deg      47 ms     0.29 deg
 30 deg      94 ms     0.55 deg
 60 deg     169 ms     0.77 deg
1.0 N at the foot: femur sags   1.9 deg, torque 0.26 N m
3.0 N at the foot: femur sags   4.6 deg, torque 0.64 N m
5.0 N at the foot: femur sags   8.1 deg, torque 1.00 N m
6.0 N at the foot: femur sags  31.3 deg, torque 1.00 N m
```

![Two plots. Left: the femur angle against time for steps to 10, 30 and 60 degrees; each rises along the same straight slope, then levels off with a slight overshoot, the 60 degree step after about 200 ms. Right: the femur's sag against the force on the foot, rising in a straight line to 8 degrees at 5 N, then jumping to over 40 degrees at 7 N.](./servo-test.png)

What the tests show:

- **Big moves are speed-limited.** All three steps climb the same slope: about 6 rad/s, close to the no-load speed. A 60° move takes about 170 ms. That limits how fast a leg can swing, and so how fast the robot can walk.
- **Small overshoot.** Under a degree: the back-EMF damps the loop well.
- **A loaded servo sags.** Near its target the servo is a spring with stiffness $\tau_s K = 8$ N·m per radian, so a load torque $\tau$ deflects it by $\tau / 8$ radians. 1 N at the foot, 0.2 m out, plus the leg's own weight is 0.26 N·m: 1.9°, as measured. Every servo on a standing robot sags a little, and the robot ends up slightly lower than you asked.
- **Past the stall torque, it gives way.** At 5 N the servo is at its 1 N·m limit. More force, and the leg is pushed down until the foot's lever arm is short enough for 1 N·m to hold it.

## 5. Exercises

**1.** The servo's internal gain $K$ is a design choice of its maker. Try 3, 8 and 20 per radian: what changes in the step response and the sag?

<details>
<summary>Solution</summary>

```python
"""What does the servo's internal gain do? Step response and sag for three gains."""
import mujoco
import numpy as np

from build_model import STALL_TORQUE, build
from pentapod import Pentapod

FEMUR0 = 1


def make_model(gain):
    model = build(fixed=True).compile()
    kp = STALL_TORQUE * gain
    model.actuator_gainprm[:, 0] = kp          # torque = kp (target - angle), limited to stall
    model.actuator_biasprm[:, 1] = -kp
    return model


for gain in (3, 8, 20):
    model = make_model(gain)
    # step to 30 degrees, 1 ms resolution
    robot = Pentapod(model, trim_error=False)
    targets = np.zeros((5, 3))
    targets[0, FEMUR0] = np.radians(30)
    robot.set_targets(targets)
    angles = []
    for _ in range(500):
        robot.data.ctrl[:] = robot.targets
        mujoco.mj_step(robot.model, robot.data)
        angles.append(np.degrees(robot.data.qpos[robot.qadr[FEMUR0]]))
    angles = np.array(angles)
    t90 = np.argmax(angles >= 27) + 1
    # sag with 3 N pushing down on the foot of the outstretched leg
    robot = Pentapod(model, trim_error=False)
    robot.set_targets(np.zeros((5, 3)))
    for _ in range(50):
        mujoco.mj_applyFT(robot.model, robot.data, [0, 0, -3.0], [0, 0, 0],
                          robot.data.site("foot0").xpos, robot.model.body("tibia0").id,
                          robot.data.qfrc_applied)
        robot.step()
        robot.data.qfrc_applied[:] = 0
    sag = -np.degrees(robot.true_joint_angles()[0, FEMUR0])
    print(f"gain {gain:2d}/rad: 90% of a 30 deg step in {t90} ms, overshoot"
          f" {max(angles.max() - 30, 0):.1f} deg, final {angles[-1]:.1f} deg;"
          f" sag under 3 N {sag:.1f} deg")
```

```text
gain  3/rad: 90% of a 30 deg step in 133 ms, overshoot 0.0 deg, final 28.7 deg; sag under 3 N 11.8 deg
gain  8/rad: 90% of a 30 deg step in 94 ms, overshoot 0.5 deg, final 29.5 deg; sag under 3 N 4.6 deg
gain 20/rad: 90% of a 30 deg step in 91 ms, overshoot 1.4 deg, final 29.8 deg; sag under 3 N 1.8 deg
```

A higher gain makes the servo stiffer: less sag under load and a smaller error even from the leg's own weight (the "final" angle). The speed barely changes above a gain of 8, because big moves are limited by the motor's speed, not the gain. The price is more overshoot, and on a real servo, buzzing and heat when it holds a load. Digital servos run a higher gain than analog ones, and feel stiffer for it.

</details>

**2.** Predict the sag under 3 N by hand, from the stiffness $\tau_s K$ and the torque the test measured. Does it agree?

<details>
<summary>Solution</summary>

The test reports a torque of 0.64 N·m at 3 N: $3 \times 0.2$ m from the foot, plus about 0.04 N·m from the leg's own weight. The stiffness is $1.0 \times 8 = 8$ N·m/rad, so the sag is $0.64 / 8 = 0.080$ rad $= 4.6°$. Exactly what was measured: below the stall torque, the servo is a linear spring.

</details>

## 6. Common bugs

| Symptom | Cause |
| --- | --- |
| The robot vibrates or explodes | Servo too stiff for the time step; this model uses `implicitfast` integration and 1 ms steps |
| Joints move impossibly fast | No back-EMF damping: the speed limit comes from it |
| A leg holds any load | No force range on the actuator: real servos stall |
| The robot works in simulation but its legs droop on the real one | Real servos are weaker at low battery voltage; check the torque margin |
| Reading `true_joint_angles()` in a controller | A hobby servo can't tell you that; use only what the real robot will have |

## 7. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Servo torque | $\tau = \tau_s\operatorname{clip}(K(\theta^* - \theta), -1, 1) - b\dot\theta$ |
| Back-EMF | $b = \tau_s / \omega_0$ |
| Stiffness near the target | $\tau_s K$ N·m per radian |
| In MuJoCo | Position actuator, `forcerange` $\pm\tau_s$, joint `damping` $= b$ |
| Send targets | `robot.set_targets(angles)` then `robot.step()` |
| Test stand | `Pentapod(build(fixed=True).compile())` |

**Next:** [Stage 3: Leg kinematics](/projects/Legged%20Simulation/leg-kinematics/).
