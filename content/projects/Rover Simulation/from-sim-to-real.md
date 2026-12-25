---
title: "Stage 11: From Simulation to the Real Rover"
description: Moving the simulated rover's code onto real hardware - where each part should run, a serial link that lets the same Python code drive the real rover, the gaps between simulation and reality, and how to test for them in simulation first.
order: 11
tags:
  - mujoco
  - robotics
  - hardware
---

## 1. What carries over

Everything you wrote above the hardware layer is real robot code: the PID loops, odometry, gyro calibration, the avoider, the occupancy grid, A\*, pure pursuit, the explorer, the colour detector. None of it knows it was talking to MuJoCo, because it only ever used `set_motors`, `read_encoders`, `read_imu`, `read_sonars`, `read_camera`, `time` and `step`. Replace the class behind those methods, and the same code drives the real rover.

What doesn't carry over are the **numbers**: gains, thresholds, sizes and noise levels were tuned on the simulated rover. Expect to re-measure and re-tune, with the same experiments you ran here.

## 2. Where should the code run?

Your rover plan uses an **Arduino Uno**: a 16 MHz microcontroller with 2 KB of RAM. Some of this project fits on it, and some doesn't:

| Part | Needs | On an Uno? |
| --- | --- | --- |
| Motor PWM, encoder counting, sonar timing | Precise timing, interrupts | Yes: this is what microcontrollers are for |
| Wheel-speed PID, odometry, gyro calibration | A few floats, 50–100 Hz | Yes |
| Reactive avoider, go-to-goal | A few floats | Yes |
| Occupancy grid | 88 × 88 cells: 7.7 KB even at one byte per cell | No (fits easily on an ESP32, 520 KB) |
| A\*, frontiers, explorer | The grid plus search queues | No |
| Camera and colour detection | Images | No (an ESP32-CAM can do simple colour blobs) |

Three common architectures:

1. **Everything on the microcontroller.** Simple, no cables, but you rewrite everything in C++, and an Uno runs out of memory at mapping. An **ESP32** stretches this a long way.
2. **Microcontroller for hardware, computer for the brain.** The Arduino runs the motors and reads the sensors; a laptop or Raspberry Pi runs the Python code and sends motor commands over USB serial or Wi-Fi. You keep every line of Python from this project.
3. **The same, with ROS 2.** The computer side becomes ROS 2 nodes, with the Arduino talking to them through `micro-ROS` or a serial bridge. That's where the [ROS 2 path](/courses/Robotics/ROS/ROS2%20Coding%20Path/) leads.

Option 2 is the fastest way from here to a real autonomous rover, so the rest of this page sets it up.

## 3. A serial link

The firmware's job is small: drive the motors, count encoder ticks, ping the sonars, read the gyro, and stream the readings to the PC every 20 ms. The PC sends back motor commands. The protocol is two kinds of text lines:

```text
S <left ticks> <right ticks> <gyro z rad/s> <front m> <left m> <right m>     Arduino to PC, every 20 ms
M <left duty> <right duty>                                                PC to Arduino
```

> **About this code:** unlike the rest of the project, the firmware and the `RealRover` class below have **not been run on hardware**, and the sketch hasn't been compiled. The Python class's line parsing was tested against a fake serial port. Treat both as a starting point, check the pin numbers against your wiring, and test each part on its own (motors on a stand first, as in Stage 2).

The firmware, `rover_firmware.ino`, for an Uno with an L298N, two single-channel encoders (like slotted discs with optical sensors), three HC-SR04s and an MPU-6050:

```cpp
// Rover firmware for an Arduino Uno: motors through an L298N, single-channel wheel encoders,
// three HC-SR04 sonars and an MPU-6050 gyro. It streams sensor data to the PC every 20 ms
// and takes motor commands, so the Python code from the simulation can drive the real rover.
#include <Wire.h>

// L298N motor driver. ENA and ENB must be PWM pins.
const int ENA = 5, IN1 = 7, IN2 = 8;      // left motor
const int ENB = 6, IN3 = 9, IN4 = 10;     // right motor
// Encoders on the Uno's two interrupt pins
const int ENC_LEFT = 2, ENC_RIGHT = 3;
// Sonars: trigger and echo pins for front, left, right
const int TRIG[3] = {A0, A1, A2};
const int ECHO[3] = {A3, 11, 12};
const int MPU = 0x68;                      // the MPU-6050's I2C address

volatile long ticks[2] = {0, 0};
volatile int direction[2] = {1, 1};        // a single-channel encoder can't tell direction,
                                           // so count up or down by the commanded direction
float sonar[3] = {-1, -1, -1};
int nextSonar = 0;
unsigned long lastSend = 0, lastCommand = 0;

void countLeft() { ticks[0] += direction[0]; }
void countRight() { ticks[1] += direction[1]; }

void setMotor(int en, int in1, int in2, int side, float duty) {
  duty = constrain(duty, -1.0, 1.0);
  direction[side] = duty >= 0 ? 1 : -1;
  digitalWrite(in1, duty >= 0 ? HIGH : LOW);
  digitalWrite(in2, duty >= 0 ? LOW : HIGH);
  analogWrite(en, (int)(fabs(duty) * 255));
}

float readSonar(int i) {
  digitalWrite(TRIG[i], LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG[i], HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG[i], LOW);
  // Wait at most 12 ms for the echo: about 2 m, the range the map trusts anyway.
  unsigned long us = pulseIn(ECHO[i], HIGH, 12000UL);
  return us == 0 ? -1.0 : us * 343.0e-6 / 2.0;     // metres; -1 means no echo
}

float readGyroZ() {
  Wire.beginTransmission(MPU);
  Wire.write(0x47);                        // GYRO_ZOUT_H
  Wire.endTransmission(false);
  Wire.requestFrom(MPU, 2);
  int high = Wire.read();                  // read the two bytes in a fixed order
  int low = Wire.read();
  int16_t raw = (high << 8) | low;
  return raw / 131.0 * PI / 180.0;         // +-250 deg/s range: 131 per deg/s; to rad/s
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(5);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  for (int i = 0; i < 3; i++) { pinMode(TRIG[i], OUTPUT); pinMode(ECHO[i], INPUT); }
  pinMode(ENC_LEFT, INPUT_PULLUP);
  pinMode(ENC_RIGHT, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(ENC_LEFT), countLeft, RISING);
  attachInterrupt(digitalPinToInterrupt(ENC_RIGHT), countRight, RISING);
  Wire.begin();
  Wire.beginTransmission(MPU);
  Wire.write(0x6B);                        // PWR_MGMT_1: wake the sensor up
  Wire.write(0);
  Wire.endTransmission(true);
}

void loop() {
  // Commands: "M <left> <right>"
  while (Serial.available()) {
    if (Serial.read() == 'M') {
      float left = Serial.parseFloat();
      float right = Serial.parseFloat();
      setMotor(ENA, IN1, IN2, 0, left);
      setMotor(ENB, IN3, IN4, 1, right);
      lastCommand = millis();
    }
  }
  // Safety: stop if the PC has gone quiet for half a second
  if (millis() - lastCommand > 500) {
    setMotor(ENA, IN1, IN2, 0, 0);
    setMotor(ENB, IN3, IN4, 1, 0);
  }
  // Every 20 ms: ping one sonar (they take turns, so each is read every 60 ms) and report
  if (millis() - lastSend >= 20) {
    lastSend = millis();
    sonar[nextSonar] = readSonar(nextSonar);
    nextSonar = (nextSonar + 1) % 3;
    noInterrupts();
    long left = ticks[0], right = ticks[1];
    interrupts();
    Serial.print("S "); Serial.print(left); Serial.print(' '); Serial.print(right);
    Serial.print(' '); Serial.print(readGyroZ(), 4);
    for (int i = 0; i < 3; i++) { Serial.print(' '); Serial.print(sonar[i], 3); }
    Serial.println();
  }
}
```

Some details are worth noticing, because they come from the hardware, not the algorithms:

- **One sonar per loop.** Each ping can take milliseconds to return, so the three sonars take turns, each read every 60 ms. That's also the gap the HC-SR04's makers recommend between pings, so echoes from one ping don't confuse the next. The 12 ms echo timeout limits the range to about 2 m, which is all the map uses.
- **Single-channel encoders** count pulses but can't tell direction, so ticks are added or subtracted according to the commanded direction. They're wrong for a moment when the wheel is coasting after a reversal: a reason to prefer quadrature (two-channel) encoders.
- **A watchdog**: if the PC stops sending commands for half a second (a crash, an unplugged cable), the motors stop.

On the PC side, `real_rover.py` gives the real rover the same interface as `Rover` (install `pyserial` first):

```python
"""The real rover, with the same interface as the simulated one, over a USB serial link.

The Arduino sends one line of sensor data every 20 ms:
    S <left ticks> <right ticks> <gyro z, rad/s> <front m> <left m> <right m>
(a distance of -1 means no echo), and accepts motor commands:
    M <left duty> <right duty>
"""
import time

import numpy as np
import serial          # pip install pyserial


class RealRover:
    def __init__(self, port="/dev/ttyACM0", baud=115200):
        self.link = serial.Serial(port, baud, timeout=0.1)
        time.sleep(2.0)                 # opening the port resets an Arduino; wait for it to boot
        self.link.reset_input_buffer()
        self.start = time.monotonic()
        self.ticks = np.zeros(2, dtype=int)
        self.gyro_z = 0.0
        self.sonars = np.full(3, np.inf)
        self.step()                     # wait for the first sensor line

    @property
    def time(self):
        return time.monotonic() - self.start

    def set_motors(self, left, right):
        left, right = np.clip([left, right], -1.0, 1.0)
        self.link.write(f"M {left:.3f} {right:.3f}\n".encode())

    def step(self):
        """Wait for the next sensor line. The Arduino's 20 ms clock paces the control loop."""
        while True:
            line = self.link.readline().decode(errors="ignore").split()
            if len(line) == 7 and line[0] == "S":
                try:
                    values = [float(v) for v in line[1:]]
                except ValueError:
                    continue                    # a garbled line: skip it
                self.ticks = np.array(values[:2], dtype=int)
                self.gyro_z = values[2]
                self.sonars = np.array([d if d > 0 else np.inf for d in values[3:]])
                return

    def read_encoders(self):
        return self.ticks.copy()

    def read_imu(self):
        return self.gyro_z, np.array([0.0, 0.0, 9.81])   # this firmware sends only the gyro

    def read_sonars(self):
        return self.sonars.copy()

    def stop(self):
        self.set_motors(0.0, 0.0)
        self.link.close()
```

`step()` waits for the next sensor line, so the **Arduino's 20 ms clock paces the Python control loop**, just as `step()` advanced the simulation by 20 ms. Then, for example, Stage 6's wander becomes:

```python
from avoidance import ObstacleAvoider
from control import VelocityController
from real_rover import RealRover
from rover import run

rover = RealRover("/dev/ttyACM0")
avoider, velocity = ObstacleAvoider(), VelocityController()
try:
    run(rover, lambda r: velocity.update(r, *avoider.command(r.read_sonars())), 60.0)
finally:
    rover.stop()
```

Before that runs well, change the constants at the top of `rover.py` (`WHEEL_RADIUS`, `WHEEL_BASE`, `TICKS_PER_REV`) to your rover's, and re-tune the PID's feedforward from a motor test on a stand.

## 4. The reality gap

A simulation is a model, and every model leaves things out. Where the real rover will differ, and what to do about it:

| Gap | On the real rover | What to do |
| --- | --- | --- |
| Motor deadband | Cheap motors may not turn below 20–30% duty, not 2.5% | Measure it on a stand; add it to the feedforward |
| Battery voltage | Speed per duty drops as the battery drains | The PID's integral handles it; re-check the feedforward on a fresh battery |
| Encoder resolution | A 20-slot disc gives 20 ticks per turn, not 360 | Measure speed over longer windows, or time the gaps between ticks |
| Sonar echoes | Missed on angled and soft surfaces far more often than 2%; crosstalk | Filter, fire in turn, distrust single readings |
| Wheel slip | On carpet and smooth floors, especially when turning fast | Rely on the gyro for heading; drive gently |
| Loop timing | Python on a laptop isn't perfectly regular; serial adds a few ms of delay | Measure the real $\Delta t$; keep the motor-level loop on the Arduino |
| Gyro | Vibration from the motors; bias changes with temperature | Mount it on foam; recalibrate at every start |
| Centre of mass, inertia | Not what the model says | Matters most for the balancer: measure, or tune the model to match recorded data |

**Test the gap in simulation first.** A controller that only works on one exact set of parameters will fail on hardware. Run it on many simulated rovers that differ the way real ones do: weaker motors, other tyre sizes, coarser encoders, more noise. If it survives all of them, it has a good chance on the real one. This is called **domain randomization** when it's done systematically, and it's how controllers learned in simulation are made to work on real robots.

## 5. Exercises

**1.** Test the wheel-speed controller for robustness: run it on rovers whose right motor is 5%, 20% and 40% weaker, and on encoders with 360, 40 and 20 ticks per turn. Which change hurts?

<details>
<summary>Solution</summary>

`rover.py` and `control.py` read their tick count from module-level constants, so a test can change them:

```python
"""Is the speed controller robust? Test it on rovers with much worse motors and coarse encoders."""
import numpy as np

import control
import rover as hardware
from control import WheelSpeedController
from rover import Rover


def hold_ten(rover, steps=100):
    """Ask both wheels for 10 rad/s for 2 s; return the true right-wheel speed at the end."""
    ctrl = WheelSpeedController()
    for _ in range(steps):
        ctrl.update(rover, 10.0, 10.0)
        rover.step()
    return rover.data.qvel[7]          # the right wheel joint's true speed, for checking


for mismatch in (0.05, 0.2, 0.4):
    speed = hold_ten(Rover(motor_mismatch=mismatch))
    print(f"right motor {mismatch:.0%} weaker: right wheel at {speed:.2f} rad/s")

for ticks in (360, 40, 20):            # e.g. a 20-slot optical disc on a TT motor
    hardware.TICKS_PER_REV = ticks
    control.TICK_TO_RAD = 2 * np.pi / ticks
    speeds = []
    rover, ctrl = Rover(), WheelSpeedController()
    for _ in range(150):
        ctrl.update(rover, 10.0, 10.0)
        rover.step()
        speeds.append(rover.data.qvel[7])
    print(f"{ticks:3d} ticks/rev: right wheel {np.mean(speeds[50:]):.2f} rad/s on average,"
          f" wobbling by {np.std(speeds[50:]):.2f}")
```

```text
right motor 5% weaker: right wheel at 10.04 rad/s
right motor 20% weaker: right wheel at 10.03 rad/s
right motor 40% weaker: right wheel at 10.02 rad/s
360 ticks/rev: right wheel 10.00 rad/s on average, wobbling by 0.03
 40 ticks/rev: right wheel 9.99 rad/s on average, wobbling by 0.29
 20 ticks/rev: right wheel 9.70 rad/s on average, wobbling by 0.54
```

Weak motors don't matter at all: that's what the integral term is for. Coarse encoders do: with 20 ticks per turn, a wheel at 10 rad/s produces only about 0.6 ticks per 20 ms, so most loop cycles measure either 0 or one tick, and the speed estimate is mostly noise. The wheel wobbles by 0.54 rad/s and averages 3% slow. With such encoders, measure speed over a longer window (100 ms or more), or measure the time between ticks instead of counting them.

</details>

**2.** Run the explorer (Stage 8) on several randomized rovers: different seeds, a weaker motor (`motor_mismatch=0.2`), and no tyre errors (`wheel_error=False`). Does it still finish?

<details>
<summary>Solution</summary>

In `explore.py`'s `main()`, change the rover line to, for example, `Rover(model=make_room(start=START), seed=3, motor_mismatch=0.2)`, and run it a few times with different settings. Record the time, the fraction mapped, the odometry error and any collisions for each. Look for settings where it gets worse: that's where a real rover is likely to struggle, and where to look first when it does.

</details>

**3.** Your rover plan uses TT motors, which usually come without encoders. What changes if the rover has none?

<details>
<summary>Solution</summary>

No wheel-speed feedback (Stage 3) and no odometry distance (Stage 4). The gyro still gives heading, so the rover can drive straight and turn by accurate angles, and the sonars still allow avoidance and mapping, but distances along the ground come only from time × assumed speed, which drifts with battery voltage and floor surface. Cheap fixes: slotted encoder discs with optical sensors (often sold for TT motors), or TT motors with built-in Hall encoders. For anything beyond wandering, encoders are worth adding.

</details>

## 6. Where to go next

- **Build it.** Wire the real rover, test each part on its own, port the stages one by one, and compare the real numbers with the simulated ones.
- **SLAM.** The map smeared because the pose drifted (Stage 7). Scan matching and graph SLAM fix that; with a cheap 2D lidar instead of three sonars, ROS 2's `slam_toolbox` does it for you.
- **ROS 2.** The [ROS 2 path](/courses/Robotics/ROS/ROS2%20Coding%20Path/) turns this code's pieces into nodes and topics, and its Nav2 stage is a production version of Stage 8.
- **Legs.** MuJoCo is at its best with legged robots and contact-rich control. A quadruped is a natural next project.
- **Learning.** MuJoCo is the standard simulator for reinforcement learning in robotics. Train a policy to balance the Stage 10 robot, and compare it with your LQR.

**Back to:** [Rover Simulation overview](/projects/Rover%20Simulation/).
