---
title: "Stage 9: From Simulation to a Real Pentapod"
description: What it takes to build the real robot - parts, a power budget measured in simulation, servo calibration, a Raspberry Pi hardware layer with the same interface as the simulated one - and the gaps between simulation and reality to test for first.
order: 9
tags:
  - mujoco
  - robotics
  - legged
---

## 1. What carries over

As with the rover, everything above the hardware layer is real robot code: kinematics, body IK, the gaits, steering, the adaptive gait and leveling, even the learned policy. None of it reads anything the real robot doesn't have. Replace `Pentapod` with a class that talks to real servos and sensors, and the same code walks the real robot.

What doesn't carry over is the **numbers**. Servo centring, sag, the stance height that the real servos can hold, the step height the real floor needs: measure them again, with the same experiments.

## 2. Parts

| Part | Choice | Why |
| --- | --- | --- |
| Servos | 15 × MG996R-class, metal gear | The torque the simulation was built around; Stage 5 showed micro servos aren't enough |
| Servo driver | PCA9685 16-channel PWM board | Makes all 15 PWM signals; one I2C connection |
| Computer | Raspberry Pi Zero 2 W, or any Pi | Runs this project's Python and NumPy unchanged |
| IMU | MPU-6050 | Gyro and accelerometer, with a built-in low-pass filter |
| Foot switches | 5 micro switches under rubber feet | Stage 7's touch sensing |
| Battery | 2S LiPo, 7.4 V, 2200 mAh or more | See the power budget |
| Servo power | 6 V regulator ("UBEC"), 10 A or more | See the power budget |
| Pi power | A separate 5 V regulator | So the servos' current spikes don't reset the Pi |

The legs and body can be 3D printed or cut from sheet; keep the link lengths of Stage 1, or change `build_model.py` to match yours and rerun the stages.

## 3. A power budget from simulation

Fifteen servos draw a lot of current, and a regulator that's too small makes the voltage sag, the servos weaken and the computer reset. A DC motor's current is proportional to its torque, so the simulation can estimate the current: each servo draws about 2.5 A at its stall torque. `power_budget.py` samples it at every 1 ms step:

```python
"""How much current do the 15 servos draw? Size the battery and the regulator from simulation."""
import mujoco
import numpy as np

from build_model import STALL_TORQUE
from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from pentapod import BACK_EMF, CONTROL_DT, Pentapod

STALL_CURRENT = 2.5        # A per servo at 6 V (MG996R datasheets say 2.5 to 3 A)
IDLE_CURRENT = 0.01        # A per servo doing nothing
BATTERY_MAH = 2200


def current_draw(robot):
    """A DC motor's current is proportional to its torque: sample it at every 1 ms step."""
    samples = []
    for _ in range(robot.substeps):
        mujoco.mj_step(robot.model, robot.data)
        qdot = robot.data.qvel[robot.servo_dofs]
        torque = robot.data.actuator_force - BACK_EMF * qdot     # the motors' own torque
        amps = np.abs(torque) / STALL_TORQUE * STALL_CURRENT + IDLE_CURRENT
        samples.append(amps.sum())
    return samples


for name, gait, speed in [("standing", None, 0.0), ("wave, 0.08 m/s", "wave", 0.08),
                          ("ripple, 0.18 m/s", "ripple", 0.18)]:
    robot = Pentapod(start_angles=angles_from_feet(neutral_feet()))
    g = Gait(gait, period=1.0 if gait == "wave" else 0.8) if gait else None
    amps = []
    for _ in range(round(10 / CONTROL_DT)):
        feet = g.update(CONTROL_DT, v=(speed, 0)) if g else neutral_feet()
        robot.set_targets(angles_from_feet(feet))
        robot.data.ctrl[:] = robot.targets + robot.trim
        amps += current_draw(robot)
    amps = np.array(amps[2000:])                     # skip the first 2 s
    hours = BATTERY_MAH / 1000 * 0.8 / amps.mean()   # use 80% of the battery
    print(f"{name:17s}: servo current mean {amps.mean():4.2f} A, 99% of the time below"
          f" {np.percentile(amps, 99):4.2f} A, peak {amps.max():4.2f} A;"
          f" {BATTERY_MAH} mAh lasts {hours * 60:3.0f} min")
```

```text
standing         : servo current mean 2.31 A, 99% of the time below 2.31 A, peak 2.31 A; 2200 mAh lasts  46 min
wave, 0.08 m/s   : servo current mean 4.18 A, 99% of the time below 7.74 A, peak 8.82 A; 2200 mAh lasts  25 min
ripple, 0.18 m/s : servo current mean 4.80 A, 99% of the time below 8.72 A, peak 9.46 A; 2200 mAh lasts  22 min
```

Even standing still takes over 2 A: the servos hold the weight all the time. Walking averages 4 to 5 A, with peaks near 9.5 A. So: a regulator rated for at least 10 A continuously, thick wires from it to the servo driver's power terminal, and a large capacitor (1000 µF or more) across that terminal for the spikes. A 2200 mAh battery gives roughly 20 to 25 minutes of walking.

Treat these as estimates: real servos inside their deadband may draw less while holding, and they draw short spikes when starting that this model doesn't have. Measure the real current with a meter before trusting a regulator.

## 4. Calibration

Stage 5's exercise 3 showed what centring errors do: uneven foot loads, a switch that flickers, heading drift. On the real robot, calibrate each servo before the first walk:

1. **Mount the horns** as close to the right angle as the spline allows (14.4° steps on a 25-tooth spline).
2. **Find each servo's centre and direction.** Command each joint to 0 and adjust `CENTRE` until the link is where joint angle 0 should be: coxa straight out, femur horizontal, tibia straight on from the femur. Then command +20° and check that it turned the right way; if not, flip its `DIRECTION`.
3. **Measure the leftover errors** with the robot on a stand, using a printed angle template or a jig, and store them as `trim`, as in the exercise.
4. **Check on the floor:** stand the robot and check that all five foot switches close.

## 5. The hardware layer

`real_pentapod.py` has the same methods as `pentapod.py`:

| Method | On the Pi |
| --- | --- |
| `set_targets` | Clips to the joint ranges, applies the calibration, sends 15 angles to the PCA9685 |
| `step` | Sleeps until the next 20 ms tick, so the loop runs at a steady 50 Hz, and counts overruns |
| `read_imu` | Reads the MPU-6050, with its 44 Hz low-pass filter on: the fix from Stages 6 and 7 |
| `read_feet` | Reads the five switches |
| `relax` | Stops driving the servos |

> **About this code:** unlike the rest of the project, `real_pentapod.py` has **not been run on hardware**. Its arithmetic (servo angle conversion, clipping, IMU decoding) and its 50 Hz timing were tested with fake hardware libraries, in `test_real_pentapod.py`. Check the pin numbers, channels and servo pulse range against your build, and test each part on its own before walking: servos first, with the robot on a stand.

```python
"""The real pentapod on a Raspberry Pi, with the same interface as the simulated one.

Hardware: a PCA9685 servo driver (channels 0-14) and an MPU-6050 IMU on I2C, and five foot
switches between GPIO pins and ground. Install on the Pi:
    pip install numpy adafruit-circuitpython-servokit smbus2 gpiozero
"""
import time

import numpy as np
from adafruit_servokit import ServoKit
from gpiozero import Button
from smbus2 import SMBus

from build_model import JOINT_RANGES

CONTROL_DT = 0.02
CHANNELS = np.arange(15).reshape(5, 3)          # PCA9685 channel of each leg's coxa, femur, tibia
# Servo command (degrees, 0 to 180) when the joint is at 0, and which way the servo turns.
# Set these for your robot during calibration: they depend on how each servo is mounted.
CENTRE = np.tile([90.0, 90.0, 170.0], (5, 1))
DIRECTION = np.ones((5, 3))
FOOT_PINS = [5, 6, 13, 19, 26]                  # GPIO pins of the foot switches, legs 0 to 4
MPU = 0x68


class RealPentapod:
    def __init__(self, trim=np.zeros((5, 3))):
        self.kit = ServoKit(channels=16)
        for ch in CHANNELS.ravel():
            self.kit.servo[ch].set_pulse_width_range(500, 2500)     # check your servo's range
        self.trim = trim                         # calibration offsets, radians (Stage 5)
        self.feet = [Button(pin, pull_up=True) for pin in FOOT_PINS]
        self.bus = SMBus(1)
        self.bus.write_byte_data(MPU, 0x6B, 0)   # wake up
        self.bus.write_byte_data(MPU, 0x1A, 3)   # low-pass filter at 44 Hz: no aliasing
        self.bus.write_byte_data(MPU, 0x1B, 0)   # gyro range +-250 deg/s
        self.bus.write_byte_data(MPU, 0x1C, 0)   # accelerometer range +-2 g
        lower = np.radians([JOINT_RANGES[j][0] for j in ("coxa", "femur", "tibia")])
        upper = np.radians([JOINT_RANGES[j][1] for j in ("coxa", "femur", "tibia")])
        self.lower, self.upper = np.tile(lower, (5, 1)), np.tile(upper, (5, 1))
        self.start = time.monotonic()
        self.next_tick = self.start + CONTROL_DT
        self.overruns = 0                        # control steps that took longer than 20 ms

    @property
    def time(self):
        return time.monotonic() - self.start

    def set_targets(self, angles):
        angles = np.clip(np.asarray(angles, dtype=float), self.lower, self.upper) - self.trim
        commands = CENTRE + DIRECTION * np.degrees(angles)
        for ch, deg in zip(CHANNELS.ravel(), commands.ravel()):
            self.kit.servo[ch].angle = float(np.clip(deg, 0, 180))

    def step(self):
        """Wait for the next 20 ms tick, so the control loop runs at a steady 50 Hz."""
        delay = self.next_tick - time.monotonic()
        if delay > 0:
            time.sleep(delay)
            self.next_tick += CONTROL_DT
        else:                                    # we're late: count it and start afresh
            self.overruns += 1
            self.next_tick = time.monotonic() + CONTROL_DT

    def read_imu(self):
        raw = self.bus.read_i2c_block_data(MPU, 0x3B, 14)
        words = [int.from_bytes(bytes(raw[k:k + 2]), "big", signed=True) for k in range(0, 14, 2)]
        accel = np.array(words[0:3]) / 16384.0 * 9.81           # m/s^2
        gyro = np.radians(np.array(words[4:7]) / 131.0)         # rad/s (words[3] is temperature)
        return gyro, accel

    def read_feet(self):
        return np.array([foot.is_pressed for foot in self.feet])

    def relax(self):
        """Stop driving the servos: the robot sinks down slowly onto its belly."""
        for ch in CHANNELS.ravel():
            self.kit.servo[ch].angle = None
```

The test with fake libraries:

```python
"""Test RealPentapod's arithmetic and timing with fake hardware libraries (no Pi needed)."""
import sys
import time
import types

import numpy as np


class FakeServo:
    angle = None

    def set_pulse_width_range(self, lo, hi):
        pass


class FakeKit:
    def __init__(self, channels):
        self.servo = [FakeServo() for _ in range(channels)]


class FakeBus:
    def __init__(self, n):
        self.writes = []

    def write_byte_data(self, addr, reg, value):
        self.writes.append((reg, value))

    def read_i2c_block_data(self, addr, reg, n):
        # level and still: accel z = 1 g (16384), gyro z = +131 (1 deg/s), temperature anything
        words = [0, 0, 16384, 1000, 0, 0, 131]
        return list(b"".join(w.to_bytes(2, "big", signed=True) for w in words))


class FakeButton:
    def __init__(self, pin, pull_up):
        self.is_pressed = pin in (5, 13)


for name, attrs in [("adafruit_servokit", {"ServoKit": FakeKit}),
                    ("smbus2", {"SMBus": FakeBus}), ("gpiozero", {"Button": FakeButton})]:
    module = types.ModuleType(name)
    module.__dict__.update(attrs)
    sys.modules[name] = module

from kinematics import angles_from_feet, neutral_feet  # noqa: E402
from real_pentapod import RealPentapod  # noqa: E402

robot = RealPentapod()
robot.set_targets(angles_from_feet(neutral_feet()))
print("servo commands, leg 0 (deg):", [round(robot.kit.servo[c].angle, 1) for c in range(3)])
robot.set_targets(np.full((5, 3), 3.0))          # far out of range: must be clipped
print("clipped, leg 0 (deg):", [round(robot.kit.servo[c].angle, 1) for c in range(3)])
gyro, accel = robot.read_imu()
print("imu:", gyro.round(4), accel.round(2), "| feet:", robot.read_feet())
print("setup writes (register, value):", robot.bus.writes)
t0 = time.monotonic()
for _ in range(50):
    robot.step()
print(f"50 steps took {time.monotonic() - t0:.3f} s (1.000 expected), overruns {robot.overruns}")
robot.relax()
assert all(s.angle is None for s in robot.kit.servo[:15])
print("ok")
```

```text
servo commands, leg 0 (deg): [90.0, 103.0, 65.5]
clipped, leg 0 (deg): [145.0, 180.0, 170.0]
imu: [0.     0.     0.0175] [0.   0.   9.81] | feet: [ True False  True False False]
setup writes (register, value): [(107, 0), (26, 3), (27, 0), (28, 0)]
50 steps took 0.998 s (1.000 expected), overruns 0
ok
```

On the Pi, copy the project's files over. `kinematics.py` takes its sizes from `build_model.py`, which imports MuJoCo; `pip install mujoco` works on 64-bit Raspberry Pi OS, or you can move the constants into a small file of their own. Then walking is Stage 5's loop with a different robot:

```python
from gait import Gait
from kinematics import angles_from_feet, neutral_feet
from real_pentapod import RealPentapod

robot = RealPentapod()
gait = Gait("wave", period=1.0)
robot.set_targets(angles_from_feet(neutral_feet()))
try:
    while robot.time < 20:
        robot.set_targets(angles_from_feet(gait.update(0.02, v=(0.05, 0.0))))
        robot.step()
finally:
    robot.relax()
print("overruns:", robot.overruns)
```

Stand the robot up slowly the first time (Stage 4's `stand_up.py` loop), with a hand ready to catch it, and start with slow walking.

## 6. The reality gap

| Gap | On the real robot | What to do |
| --- | --- | --- |
| Servo deadband and backlash | 1 to 2° of play: a foot can't be placed better than that | Stiffer stance (shorter levers), digital servos, or accept it |
| Voltage sag | 15 servos starting at once pull the supply down, and they all weaken | A big enough regulator, thick wires, a capacitor; never power the Pi from the servo supply |
| Servo strength | Real torque varies between servos and with temperature | Keep the margin the simulation shows; check the hottest servo after a long walk |
| Feet | Rubber is grippier and softer than the simulated spheres; switches bounce | Tune the step height; debounce the switches in software |
| Timing | Linux isn't real-time: a step can be late | Count overruns; measure real time between steps instead of assuming 20 ms |
| The model | Masses and centres of mass differ from the CAD | Weigh the parts and update `build_model.py`, then rerun the stages |
| Learned policies | They exploit any detail of the simulation that's wrong | Randomize masses, friction and servo strength in training (Stage 8), and test with the real sensors first |

**Test the gap in simulation first.** Most of the experiments in this project can rerun with a worse robot: weaker servos, more trim error, a noisier IMU, a slippery floor. A gait that still works on all of them will likely work on the real one.

## 7. Where to go next

- **Build it.** A walking pentapod you made yourself is worth the soldering.
- **ROS 2.** The [ROS 2 path](/courses/Robotics/ROS/ROS2%20Coding%20Path/) turns these pieces into nodes: a gait node, a leveling node, a teleop node.
- **Better gaits.** A swing that lifts first, then moves (Stage 7's step exercise), free gaits that choose which leg to lift from the stability margin, and footholds chosen from a map of the ground.
- **A camera** for footholds, using what the rover's camera stage taught.
- **More learning.** Train policies that take a speed command and steer, or learn residual corrections on top of the hand-written gait: often the best of both.

**Back to:** [Legged Simulation overview](/projects/Legged%20Simulation/).
