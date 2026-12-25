---
title: "Stage 1: MuJoCo Basics and the Rover Model"
description: How MuJoCo describes and simulates a robot - MJCF bodies, joints, geoms, sites, actuators and sensors - then the rover's model, its hardware layer in Python, the viewer and offscreen pictures.
order: 1
tags:
  - mujoco
  - robotics
  - simulation
---

## 1. How MuJoCo works

MuJoCo splits a simulation into two objects:

| Object | Holds | Changes? |
| --- | --- | --- |
| `MjModel` | The fixed description: bodies, joints, masses, shapes, motors, sensors, the timestep | No (you can edit it, but nothing in the simulation does) |
| `MjData` | The state and everything computed from it: positions `qpos`, velocities `qvel`, motor commands `ctrl`, sensor readings, contacts, time | Every step |

You build the model from an **MJCF** XML file, make a data object for it, and call `mujoco.mj_step(model, data)` to advance time by one timestep. Each step, MuJoCo works out the forces (gravity, motors, contacts, friction), the resulting accelerations, and integrates them.

The XML is a tree of **bodies**. Each body can have:

- **joints**: how it moves relative to its parent body. A `hinge` rotates about an axis, a `slide` moves along one, and a `freejoint` gives six degrees of freedom (a body that can move anywhere, like a whole robot on the floor).
- **geoms**: shapes, used for collisions and for drawing. Their sizes and densities (or masses) also give the body its mass and inertia.
- **sites**: named points with an orientation, where sensors are mounted.
- **cameras** and **lights**.

Motors are **actuators** attached to joints, and **sensors** read joints or sites. The world is the root body, `worldbody`.

> **Positions and quaternions.** For a free joint, `qpos` holds 7 numbers: the position (x, y, z) and the orientation as a **quaternion** (w, x, y, z). MuJoCo puts w first; many other libraries put it last. Velocities `qvel` hold 6: linear velocity, then angular velocity. So `nq` (position numbers) and `nv` (velocity numbers) differ for free joints.

## 2. The rover model

Create `~/rover_sim/rover.xml`:

```xml
<mujoco model="rover">
  <!-- Units: metres, kilograms, seconds, radians (angles in this file are in degrees). -->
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
    <geom name="floor" type="plane" size="5 5 0.1" material="floor"/>

    <!-- The rover. Its frame sits midway between the wheel centres: the point it turns about.
         A free joint lets the whole body move and rotate in 3-D. -->
    <body name="chassis" pos="0 0 0.033">
      <freejoint name="root"/>
      <!-- 20 x 14 x 5 cm body; its mass includes the battery, Arduino and motor driver -->
      <geom name="chassis" type="box" size="0.10 0.07 0.025" pos="-0.04 0 0.012" mass="0.70"
            rgba="0.25 0.45 0.80 1"/>
      <!-- a small "head" at the front, so you can see which way the rover faces -->
      <geom name="head" type="box" size="0.01 0.03 0.012" pos="0.06 0 0.024" mass="0.01"
            rgba="0.95 0.95 0.95 1"/>

      <!-- Sensor mounting points. A rangefinder measures along its site's +z axis.
           A real ultrasonic sensor hears echoes from a cone about 30 degrees wide, so each
           sonar gets three rays: its centre line and 10 degrees either side. -->
      <site name="imu" pos="0 0 0.012"/>
      <site name="sonar_front" pos="0.07 0 0.012" zaxis="1.000 0.000 0"/>
      <site name="sonar_front_a" pos="0.07 0 0.012" zaxis="0.985 0.174 0"/>
      <site name="sonar_front_b" pos="0.07 0 0.012" zaxis="0.985 -0.174 0"/>
      <site name="sonar_left" pos="0.06 0.05 0.012" zaxis="0.866 0.500 0"/>
      <site name="sonar_left_a" pos="0.06 0.05 0.012" zaxis="0.766 0.643 0"/>
      <site name="sonar_left_b" pos="0.06 0.05 0.012" zaxis="0.940 0.342 0"/>
      <site name="sonar_right" pos="0.06 -0.05 0.012" zaxis="0.866 -0.500 0"/>
      <site name="sonar_right_a" pos="0.06 -0.05 0.012" zaxis="0.940 -0.342 0"/>
      <site name="sonar_right_b" pos="0.06 -0.05 0.012" zaxis="0.766 -0.643 0"/>
      <!-- A camera looks along its own -z axis; xyaxes points it forward along the rover's +x. -->
      <camera name="front_cam" pos="0.07 0 0.042" xyaxes="0 -1 0 0 0 1" fovy="60"/>

      <!-- Drive wheels: 6.6 cm diameter, 15 cm apart, 4 cm in front of the middle of the box -->
      <body name="left_wheel" pos="0 0.075 0">
        <joint name="left_wheel" type="hinge" axis="0 1 0" armature="0.0002" frictionloss="0.002"/>
        <!-- drawn as a cylinder; collides as a sphere, so the tyre touches the floor at one point -->
        <geom type="cylinder" size="0.033 0.013" zaxis="0 1 0" mass="0.05"
              contype="0" conaffinity="0" rgba="0.1 0.1 0.1 1"/>
        <geom name="left_tyre" type="sphere" size="0.033" mass="0" friction="1.0 0.005 0.0001"
              rgba="0 0 0 0"/>
      </body>
      <body name="right_wheel" pos="0 -0.075 0">
        <joint name="right_wheel" type="hinge" axis="0 1 0" armature="0.0002" frictionloss="0.002"/>
        <!-- drawn as a cylinder; collides as a sphere, so the tyre touches the floor at one point -->
        <geom type="cylinder" size="0.033 0.013" zaxis="0 1 0" mass="0.05"
              contype="0" conaffinity="0" rgba="0.1 0.1 0.1 1"/>
        <geom name="right_tyre" type="sphere" size="0.033" mass="0" friction="1.0 0.005 0.0001"
              rgba="0 0 0 0"/>
      </body>

      <!-- Rear caster ball. condim="1" makes its contact frictionless, like a free-rolling caster;
           priority="1" makes this geom's settings win over the floor's in the contact. -->
      <geom name="caster" type="sphere" size="0.012" pos="-0.11 0 -0.021" condim="1" priority="1"
            mass="0.01" rgba="0.7 0.7 0.7 1"/>
    </body>
  </worldbody>

  <!-- DC motor + gearbox, as seen at the wheel:
       torque = 0.08 * duty - 0.004 * wheel_speed   (duty in [-1, 1], like PWM via an H-bridge)
       stall torque 0.08 N m at full duty; no-load speed 0.08 / 0.004 = 20 rad/s (about 190 rpm) -->
  <actuator>
    <general name="left_motor" joint="left_wheel" ctrlrange="-1 1" ctrllimited="true"
             gainprm="0.08" biastype="affine" biasprm="0 0 -0.004"/>
    <general name="right_motor" joint="right_wheel" ctrlrange="-1 1" ctrllimited="true"
             gainprm="0.08" biastype="affine" biasprm="0 0 -0.004"/>
  </actuator>

  <sensor>
    <jointpos name="left_angle" joint="left_wheel"/>
    <jointpos name="right_angle" joint="right_wheel"/>
    <gyro name="gyro" site="imu"/>
    <accelerometer name="accel" site="imu"/>
    <rangefinder name="sonar_front" site="sonar_front"/>
    <rangefinder name="sonar_front_a" site="sonar_front_a"/>
    <rangefinder name="sonar_front_b" site="sonar_front_b"/>
    <rangefinder name="sonar_left" site="sonar_left"/>
    <rangefinder name="sonar_left_a" site="sonar_left_a"/>
    <rangefinder name="sonar_left_b" site="sonar_left_b"/>
    <rangefinder name="sonar_right" site="sonar_right"/>
    <rangefinder name="sonar_right_a" site="sonar_right_a"/>
    <rangefinder name="sonar_right_b" site="sonar_right_b"/>
  </sensor>
</mujoco>
```

The design choices, and why:

| Part | Choice | Why |
| --- | --- | --- |
| Chassis frame | At the midpoint of the axle, 3.3 cm up (the wheel radius) | A differential-drive robot turns about this point, so odometry and control formulas stay simple |
| Wheels | Drawn as cylinders, collide as spheres | A sphere touches a flat floor at exactly one point, like a narrow tyre. Cylinder contacts on a plane are less smooth and add drag when turning |
| Caster | A frictionless sphere (`condim="1"`) | A ball caster rolls freely in every direction. `priority="1"` makes the caster's contact settings win over the floor's |
| Motors | `general` actuators with an affine bias | A model of a DC motor with a gearbox, explained in Stage 2 |
| `armature`, `frictionloss` | Small values on the wheel joints | The motor's rotor inertia seen through the gearbox, and gearbox friction |
| Encoders | `jointpos` sensors | The wheel angle. The Python layer turns it into whole ticks |
| IMU | `gyro` and `accelerometer` on one site | Angular velocity and acceleration in the rover's frame |
| Sonars | Three `rangefinder` rays per sonar | A rangefinder casts one ray along its site's z axis. An HC-SR04 hears echoes from a cone about 30° wide, so three rays (centre and ±10°) approximate the cone |
| Camera | `xyaxes="0 -1 0 0 0 1"` | A MuJoCo camera looks along its own -z axis. These axes make it look forward |

The total mass is about 0.82 kg, close to a small Arduino rover with a battery pack.

## 3. Look at it

MuJoCo ships with a viewer. From `~/rover_sim`:

```bash
python -m mujoco.viewer --mjcf=rover.xml
```

The rover sits on the floor; nothing moves yet, because the motors get zero commands. Things to try:

- **Mouse**: left-drag rotates the view, right-drag moves it, scroll zooms.
- **Double-click** the rover to select it, then hold **Ctrl** and drag with the right mouse button to push it around.
- **Space** pauses and resumes, **Backspace** resets.
- The panels on the left and right show options; under **Rendering** you can turn on contact points and forces, and the yellow lines are the sonar rays.

## 4. Simulate from Python

Create `hello_mujoco.py`:

```python
"""First contact with MuJoCo: load the rover, look inside, and simulate one second."""
import mujoco
import numpy as np

model = mujoco.MjModel.from_xml_path("rover.xml")   # the fixed description: bodies, joints...
data = mujoco.MjData(model)                         # the changing state: positions, velocities...

print(f"timestep {model.opt.timestep} s, {model.nbody} bodies, {model.njnt} joints")
print(f"nq = {model.nq} position numbers, nv = {model.nv} velocity numbers,"
      f" nu = {model.nu} motors")
print("joints:", [model.joint(i).name for i in range(model.njnt)])
print("sensors:", [model.sensor(i).name for i in range(model.nsensor)])
print(f"total mass {model.body_subtreemass[0]:.2f} kg")

data.ctrl[:] = [0.5, 0.5]                           # both motors at half power
while data.time < 1.0:
    mujoco.mj_step(model, data)                     # advance 2 ms

print(f"after {data.time:.2f} s: chassis at x = {data.qpos[0]:.3f} m,"
      f" height {data.qpos[2]:.3f} m")
print("left wheel angle (rad):", np.round(data.sensor("left_angle").data, 2))
print("front sonar (m):", np.round(data.sensor("sonar_front").data, 2), "(-1 means no echo)")
```

```bash
python hello_mujoco.py
```

Output:

```text
timestep 0.002 s, 4 bodies, 3 joints
nq = 9 position numbers, nv = 8 velocity numbers, nu = 2 motors
joints: ['root', 'left_wheel', 'right_wheel']
sensors: ['left_angle', 'right_angle', 'gyro', 'accel', 'sonar_front', 'sonar_front_a', 'sonar_front_b', 'sonar_left', 'sonar_left_a', 'sonar_left_b', 'sonar_right', 'sonar_right_a', 'sonar_right_b']
total mass 0.82 kg
after 1.00 s: chassis at x = 0.259 m, height 0.033 m
left wheel angle (rad): [7.89]
front sonar (m): [-1.] (-1 means no echo)
```

The four bodies are the world, the chassis and two wheels. `nq` is 9: seven for the free joint, one per wheel. Half power for one second moved the rover 26 cm, and the front sonar sees nothing, because the floor is empty.

You looked things up by name: `model.joint(i).name`, `data.sensor("left_angle").data`. Named access is much safer than remembering array indices.

## 5. The hardware layer

The rover's control code should never touch `MjData` directly, just as code on a real robot can't reach into the laws of physics. Instead, `rover.py` wraps the simulation in **driver-like methods** that behave like real parts, imperfections included.

Create `rover.py`:

```python
"""The rover's "hardware": a MuJoCo simulation wrapped in sensor and motor drivers.

Your control code should only use the HARDWARE methods: set_motors, read_encoders, read_imu,
read_sonars, read_camera, and the time. They behave like the real parts: motors that aren't
identical, encoders that count whole ticks, a gyro with bias and noise, sonars that sometimes
miss. The TRUTH methods are for checking your results, like a motion-capture system in a lab;
the real rover won't have them.
"""
import time

import mujoco
import numpy as np

# Nominal dimensions, as you would measure them with a ruler
WHEEL_RADIUS = 0.033      # m
WHEEL_BASE = 0.15         # m, distance between the wheel centres
TICKS_PER_REV = 360       # encoder ticks per wheel revolution
CONTROL_DT = 0.02         # s, the control loop runs at 50 Hz, like a typical Arduino loop
SONAR_MAX = 4.0           # m, HC-SR04 maximum range
SONAR_MIN = 0.02          # m, HC-SR04 minimum range


class Rover:
    def __init__(self, model=None, xml_path='rover.xml', seed=0, motor_mismatch=0.05,
                 wheel_error=True, noise=True):
        self.model = model if model is not None else mujoco.MjModel.from_xml_path(xml_path)
        self.data = mujoco.MjData(self.model)
        self.rng = np.random.default_rng(seed)
        self.noise = noise
        # Real motors are never identical: the right one is a little weaker.
        self.model.actuator_gainprm[1, 0] *= 1.0 - motor_mismatch
        # Nor are tyres: the true wheel sizes and spacing differ a little from the nominal
        # WHEEL_RADIUS and WHEEL_BASE you measured with a ruler.
        if wheel_error:
            self.model.geom('left_tyre').size[0] = 0.0333
            self.model.geom('right_tyre').size[0] = 0.0328
            self.model.body('left_wheel').pos[1] = 0.0765
            self.model.body('right_wheel').pos[1] = -0.0765
        # A real gyro reads slightly wrong even when still: a constant bias of about 1 deg/s.
        self.gyro_bias = 0.0
        if noise:
            self.gyro_bias = self.rng.uniform(0.01, 0.03) * self.rng.choice([-1, 1])
        self.substeps = round(CONTROL_DT / self.model.opt.timestep)
        self._renderer = None
        self._chassis = self.model.body('chassis').id
        # let the rover settle onto its wheels, then start the clock at zero
        for _ in range(100):
            mujoco.mj_step(self.model, self.data)
        self.data.time = 0.0

    # ---------------------------------------------------------------- HARDWARE
    @property
    def time(self):
        """Seconds since start (like millis() / 1000 on an Arduino)."""
        return self.data.time

    def set_motors(self, left, right):
        """Motor duty cycles in [-1, 1], like PWM through an H-bridge motor driver."""
        self.data.ctrl[0] = float(np.clip(left, -1.0, 1.0))
        self.data.ctrl[1] = float(np.clip(right, -1.0, 1.0))

    def step(self):
        """Advance the world by one control period (CONTROL_DT seconds)."""
        for _ in range(self.substeps):
            mujoco.mj_step(self.model, self.data)

    def read_encoders(self):
        """Total encoder ticks (left, right) since start. Whole ticks only."""
        angles = np.array([self.data.sensor('left_angle').data[0],
                           self.data.sensor('right_angle').data[0]])
        return np.floor(angles / (2 * np.pi) * TICKS_PER_REV).astype(int)

    def read_imu(self):
        """(yaw rate in rad/s, acceleration: 3 values in m/s^2), in the rover's frame."""
        gyro_z = self.data.sensor('gyro').data[2]
        accel = self.data.sensor('accel').data.copy()
        if self.noise:
            gyro_z += self.gyro_bias + self.rng.normal(0.0, 0.005)
            accel += self.rng.normal(0.0, 0.05, size=3)
        return gyro_z, accel

    def read_sonars(self):
        """Distances (front, left, right) in metres. np.inf means no echo."""
        out = []
        for name in ('sonar_front', 'sonar_left', 'sonar_right'):
            # the nearest echo anywhere in the beam (three rays); MuJoCo gives -1 for no hit
            rays = [self.data.sensor(name + suffix).data[0] for suffix in ('', '_a', '_b')]
            hits = [r for r in rays if r >= 0]
            d = min(hits) if hits else np.inf
            if d > SONAR_MAX:
                d = np.inf
            elif self.noise:
                d += self.rng.normal(0.0, 0.005 + 0.01 * d)
                if self.rng.random() < 0.02:    # an occasional missed echo
                    d = np.inf
            if d < SONAR_MIN:
                d = SONAR_MIN
            out.append(d)
        return np.array(out)

    def read_camera(self, width=160, height=120):
        """An RGB image from the front camera, as a (height, width, 3) uint8 array."""
        if self._renderer is None or self._renderer.width != width:
            self._renderer = mujoco.Renderer(self.model, height, width)
            self._camera_options = mujoco.MjvOption()
            # don't draw the sonar rays: a real camera can't see ultrasound
            self._camera_options.flags[mujoco.mjtVisFlag.mjVIS_RANGEFINDER] = False
        self._renderer.update_scene(self.data, camera='front_cam',
                                    scene_option=self._camera_options)
        return self._renderer.render()

    # ------------------------------------------------------------------- TRUTH
    def true_pose(self):
        """Ground-truth (x, y, yaw) of the chassis. For checking only."""
        x, y = self.data.qpos[0], self.data.qpos[1]
        w, qx, qy, qz = self.data.qpos[3:7]
        yaw = np.arctan2(2 * (w * qz + qx * qy), 1 - 2 * (qy * qy + qz * qz))
        return np.array([x, y, yaw])

    def push(self, force_x, force_y=0.0):
        """Apply a horizontal force (N, world frame) to the chassis until the next call."""
        self.data.xfrc_applied[self._chassis, :2] = [force_x, force_y]


def run(rover, controller, duration, view=False, key_callback=None):
    """Call controller(rover) once per control period for `duration` seconds,
    or until the controller returns True. (Any other return value is ignored.)

    With view=True, show the MuJoCo viewer and run in real time; key_callback(keycode)
    receives key presses from the viewer window.
    """
    end = rover.time + duration
    if not view:
        while rover.time < end:
            if _wants_stop(controller(rover)):
                return
            rover.step()
        return
    import mujoco.viewer
    with mujoco.viewer.launch_passive(rover.model, rover.data,
                                      key_callback=key_callback) as viewer:
        viewer.cam.type = mujoco.mjtCamera.mjCAMERA_TRACKING     # follow the rover
        viewer.cam.trackbodyid = rover.model.body('chassis').id
        viewer.cam.distance = 1.5
        start_wall, start_sim = time.time(), rover.time
        while viewer.is_running() and rover.time < end:
            if _wants_stop(controller(rover)):
                return
            rover.step()
            viewer.sync()
            ahead = (rover.time - start_sim) - (time.time() - start_wall)
            if ahead > 0:
                time.sleep(ahead)                 # don't run faster than real time


def _wants_stop(result):
    """True only for a real boolean True (Python's or NumPy's), not for other values."""
    return isinstance(result, (bool, np.bool_)) and bool(result)
```

What it adds on top of the plain simulation:

- **Motor mismatch.** The right motor's torque gain is 5% lower. Every pair of cheap DC motors differs like this.
- **Wheel errors.** The true tyre radii are 33.3 mm and 32.8 mm, and the wheels are 15.3 cm apart. The constants at the top say 33 mm and 15 cm: what you'd measure with a ruler. Odometry will have to live with the difference.
- **Encoders** that count whole ticks, 360 per wheel turn: about 0.58 mm of travel per tick.
- **A gyro** with a constant bias (here about 1.3°/s) and noise, and an accelerometer with noise.
- **Sonars** with noise that grows with distance, a 2% chance of a missed echo per reading, and the HC-SR04's 2 cm to 4 m range. A missed echo or nothing in range reads `inf`.
- **A 50 Hz control loop.** `step()` runs 10 physics steps of 2 ms. A controller runs once per step, like the `loop()` of an Arduino sketch.
- **`run(rover, controller, duration)`**: calls `controller(rover)` once per step. Pass `view=True` to watch it live in the viewer at real-time speed. If the controller returns something true, `run` stops early.
- **The truth.** `true_pose()` reads the real position and yaw, where yaw comes from the quaternion $(w, q_x, q_y, q_z)$ as

$$
\psi = \operatorname{atan2}\left(2(w q_z + q_x q_y),\ 1 - 2(q_y^2 + q_z^2)\right).
$$

Try it, in `try_rover.py`:

```python
from rover import Rover, run

rover = Rover()
print("start pose:", rover.true_pose().round(3))


def forward(r):
    r.set_motors(0.5, 0.5)


run(rover, forward, duration=2.0)
print("after 2 s:", rover.true_pose().round(3))
print("encoders:", rover.read_encoders())
gyro_z, accel = rover.read_imu()
print(f"gyro z {gyro_z:+.4f} rad/s, accel {accel.round(2)}")
print("sonars:", rover.read_sonars())
```

```text
start pose: [-0.    -0.    -0.001]
after 2 s: [ 0.549 -0.076 -0.295]
encoders: [1001  937]
gyro z -0.1470 rad/s, accel [-0.01 -0.05  9.83]
sonars: [inf inf inf]
```

Both motors got the same command, yet the rover turned 0.295 rad (17°) to the right in two seconds, and the right encoder counted 6% fewer ticks. That's the weaker right motor. The accelerometer reads about +9.8 upward: standing still, it measures the floor pushing up against gravity. Stage 2 deals with the turning, and Stage 3 fixes it properly.

## 6. Pictures without a window

You can render images offscreen, which is how the rover's camera works and how the pictures on these pages were made. Create `first_picture.py`:

```python
"""Take pictures of the rover without opening a window (offscreen rendering)."""
import matplotlib.pyplot as plt
import mujoco

model = mujoco.MjModel.from_xml_path("rover.xml")
data = mujoco.MjData(model)
mujoco.mj_forward(model, data)              # compute positions etc. for the current state

renderer = mujoco.Renderer(model, height=480, width=640)

camera = mujoco.MjvCamera()                 # a free camera, placed by where it looks
camera.lookat[:] = [0.0, 0.0, 0.03]         # the point it looks at
camera.distance = 0.6                       # metres from that point
camera.elevation = -25                      # degrees: negative looks down
camera.azimuth = 150                        # degrees around the vertical axis
renderer.update_scene(data, camera=camera)
plt.imsave("rover.png", renderer.render())

renderer.update_scene(data, camera="front_cam")     # the rover's own camera
plt.imsave("rover_view.png", renderer.render())
print("saved rover.png and rover_view.png")
```

`mj_forward` computes everything that depends on the current state (positions of every part, sensor values) without advancing time; rendering needs it if no step has run yet. `rover.png` looks like this:

![The rover close up: a blue box on two black wheels, with a white marker at the front and three sonar rays drawn as yellow lines.](./rover-closeup.png)

`rover_view.png` is what the rover's camera sees: an empty floor stretching to the horizon.

## 7. Exercises

**1.** Make the rover's battery heavier: increase the chassis mass from 0.70 to 1.2 kg. Run `hello_mujoco.py` again. Does it go further or less far in one second, and why?

<details>
<summary>Solution</summary>

Change `mass="0.70"` to `mass="1.2"` on the chassis geom. The rover travels a little less far in the first second (0.239 m instead of 0.259 m): more mass means it accelerates more slowly. Its top speed doesn't change, though: after 3 s both versions cruise at 0.31 m/s. On a flat floor nothing resists steady motion except the motor's back-EMF and friction, and those don't depend on the weight.

</details>

**2.** Add a fourth sonar that faces backward, mounted at the back of the chassis. Give it three rays like the others, and check that it appears in the sensor list.

<details>
<summary>Solution</summary>

The back of the box is at x = -0.14 m in the chassis frame. Add sites:

```xml
<site name="sonar_back" pos="-0.145 0 0.012" zaxis="-1.000 0.000 0"/>
<site name="sonar_back_a" pos="-0.145 0 0.012" zaxis="-0.985 0.174 0"/>
<site name="sonar_back_b" pos="-0.145 0 0.012" zaxis="-0.985 -0.174 0"/>
```

and sensors:

```xml
<rangefinder name="sonar_back" site="sonar_back"/>
<rangefinder name="sonar_back_a" site="sonar_back_a"/>
<rangefinder name="sonar_back_b" site="sonar_back_b"/>
```

To read it from `Rover`, add `'sonar_back'` to the tuple of names in `read_sonars`. Placing the site just outside the box matters: a rangefinder ignores its own body, but it's clearer not to start a ray inside a shape.

</details>

**3.** Print how many contacts there are (`data.ncon`) while the rover stands still, and which geoms they're between. How many do you expect?

<details>
<summary>Solution</summary>

```python
import mujoco

model = mujoco.MjModel.from_xml_path("rover.xml")
data = mujoco.MjData(model)
for _ in range(100):
    mujoco.mj_step(model, data)
print("contacts:", data.ncon)
for c in data.contact[:data.ncon]:
    print(model.geom(c.geom1).name, "touches", model.geom(c.geom2).name)
```

Three: the floor with `left_tyre`, `right_tyre` and `caster`. The drawn cylinders have `contype="0" conaffinity="0"`, which turns their collisions off.

</details>

**4.** In `first_picture.py`, change the free camera to look straight down on the rover from 1 m above.

<details>
<summary>Solution</summary>

Set `camera.elevation = -90` and `camera.distance = 1.0`, and keep `lookat` on the rover. The azimuth then only rotates the picture.

</details>

## 8. Common bugs

| Symptom | Cause |
| --- | --- |
| `ValueError: ParseXML: Error opening file 'rover.xml'` | Running the script from another folder. Run from `~/rover_sim`, or build the path from `__file__` |
| A rendered image is all black or shows everything at the origin | No `mj_forward` or `mj_step` before rendering, so positions weren't computed |
| An OpenGL or GLFW error as soon as anything renders | No display. Set `MUJOCO_GL=egl` before running |
| The rover sinks into the floor or jitters | Geoms overlapping the floor at the start, or a timestep too large for the masses involved |
| Rotations come out wrong | Quaternion order: MuJoCo uses (w, x, y, z) |
| `AttributeError: module 'mujoco' has no attribute 'viewer'` | Write `import mujoco.viewer`; it isn't imported with `mujoco` |

## 9. Cheat sheet

| Task | Code |
| --- | --- |
| Load | `model = mujoco.MjModel.from_xml_path("rover.xml")`, `data = mujoco.MjData(model)` |
| Step / update without stepping | `mujoco.mj_step(model, data)` / `mujoco.mj_forward(model, data)` |
| Command motors | `data.ctrl[:] = [left, right]` |
| Read a sensor | `data.sensor("name").data` |
| State | `data.qpos`, `data.qvel`, `data.time` |
| Look up by name | `model.body("chassis").id`, `model.joint("left_wheel")`, `model.geom("caster")` |
| Viewer from the shell | `python -m mujoco.viewer --mjcf=rover.xml` |
| Viewer from Python | `with mujoco.viewer.launch_passive(model, data) as v: ... v.sync()` |
| Render offscreen | `r = mujoco.Renderer(model, h, w)`, `r.update_scene(data, camera=...)`, `r.render()` |
| Our rover | `rover = Rover()`, `run(rover, controller, seconds, view=True)` |

**Next:** [Stage 2: Driving the rover](/projects/Rover%20Simulation/driving-the-rover/).
