---
title: "Stage 1: Building the Pentapod"
description: Designing a five-legged walking robot and building its MuJoCo model in Python with MjSpec - bodies, joints, geoms, sites, actuators and sensors - then loading it, looking inside, and seeing what holds it up.
order: 1
tags:
  - mujoco
  - robotics
  - legged
---

## 1. The robot

The pentapod is a round body with five legs spaced 72° apart. Each leg has three joints, each turned by a hobby servo:

| Joint | Turns about | What it does |
| --- | --- | --- |
| **Coxa** (hip) | Vertical axis | Swings the leg forward and back, around the body |
| **Femur** (thigh) | Horizontal axis | Lifts the leg up and down |
| **Tibia** (knee) | Horizontal axis | Bends the knee, reaching the foot out or in |

Three joints per leg is the minimum to put a foot anywhere in 3D space, so this is the standard layout for multi-legged walkers. Five legs means **15 servos**.

Why five legs? With five, the robot can lift one leg, or two legs that aren't neighbours, and still stand **statically stable** on the rest: it doesn't need to balance dynamically, so it can stop at any moment of a step and stay up. That makes it a forgiving first walker. And with no front or back, it can walk in any direction without turning.

The dimensions and masses are those of a small robot you could build:

| Part | Size | Mass |
| --- | --- | --- |
| Body: shell, battery, electronics, five coxa servos | 20 cm across, 5 cm thick | 0.60 kg |
| Coxa link, with the femur servo | 4.5 cm | 0.07 kg |
| Femur link, with the tibia servo | 8 cm | 0.07 kg |
| Tibia, with a rubber foot | 12 cm | 0.035 kg |
| **Total** | | **1.48 kg** |

The servos are **MG996R-class**: about 1 N·m of stall torque (10 kg·cm) and 0.15 s per 60° unloaded. Cheap, strong for their price, and common in hobby walkers. Stage 2 models them in detail.

Leg 0 points forward (+x), marked by a red dot on the shell. The legs are numbered counter-clockwise seen from above.

## 2. Setup

You need Python 3.10 or newer. Make a project folder with its own virtual environment:

```bash
mkdir -p ~/pentapod && cd ~/pentapod
python3 -m venv .venv
source .venv/bin/activate
pip install mujoco numpy matplotlib
```

Stage 8 also needs PyTorch (`pip install torch`). Every file from this project goes in this one folder, and you run everything from it.

## 3. Building a model in code

In the rover project, the robot was an XML file. Here we build the model in **Python**, with MuJoCo's `MjSpec` API: five identical legs are one function called five times, and the numbers live in Python variables you can change.

A MuJoCo model is a **tree of bodies**. Each body can have:

- **joints** that let it move relative to its parent (here a hinge with an axis and a range; the robot's body gets a free joint, so it can move anywhere);
- **geoms**: shapes for collisions and drawing (capsules for the links, a sphere for each foot, a cylinder for the shell);
- **sites**: marked points (the IMU, and a sphere at each foot for its touch sensor).

Outside the tree come **actuators**, which drive joints, and **sensors**. The tree for one leg is body, then coxa, then femur, then tibia, each attached at the end of the one before.

Three joint properties model the servo's insides; Stage 2 explains them:

- **`armature`**: inertia added to the joint. A servo's tiny motor spins hundreds of times faster than its output shaft, so through the gearbox its rotor feels heavy at the joint.
- **`damping`**: a torque against the joint's speed: the motor's back-EMF (its own braking) plus gearbox friction.
- The **actuator** is a position servo with a torque limit.

Create `build_model.py`. It also has the servo constants, and options for uneven ground that you'll use in Stage 7:

```python
"""Build the pentapod model in code with MjSpec: one function for a leg, called five times."""
import numpy as np
import mujoco

N_LEGS = 5
BODY_RADIUS = 0.09        # m, centre to each coxa joint
COXA, FEMUR, TIBIA = 0.045, 0.08, 0.12     # link lengths, m
FOOT_RADIUS = 0.012
# Masses (kg): the body holds the shell, electronics, battery and the five coxa servos;
# each leg's links carry the servos mounted on them
BODY_MASS, COXA_MASS, FEMUR_MASS, TIBIA_MASS = 0.60, 0.07, 0.07, 0.03
LEG_ANGLES = np.radians(np.arange(N_LEGS) * 360 / N_LEGS)    # leg 0 points forward (+x)

JOINT_RANGES = {"coxa": (-55, 55), "femur": (-90, 90), "tibia": (-160, 0)}   # degrees
SERVO_ARMATURE = 0.001    # kg m^2: the gearbox makes the tiny motor rotor feel heavy at the joint

# The servo: an MG996R-class hobby servo at 6 V
STALL_TORQUE = 1.0        # N m
NO_LOAD_SPEED = 7.0       # rad/s (about 0.15 s per 60 degrees)
SERVO_GAIN = 8.0          # duty per radian of error: full power at about 7 degrees off
BACK_EMF = STALL_TORQUE / NO_LOAD_SPEED     # N m s/rad: the motor's own braking at speed
FRICTION_DAMPING = 0.01   # N m s/rad: gearbox friction


def add_leg(spec, body, i):
    angle = LEG_ANGLES[i]
    c, s = np.cos(angle), np.sin(angle)
    quat = [np.cos(angle / 2), 0, 0, np.sin(angle / 2)]   # turn the leg to point outward
    grey, dark = [0.75, 0.6, 0.45, 1], [0.25, 0.22, 0.2, 1]

    coxa = body.add_body(name=f"coxa{i}", pos=[BODY_RADIUS * c, BODY_RADIUS * s, 0], quat=quat)
    # The coxa servo sits inside the shell. MuJoCo already ignores contacts between a body and
    # its parent, except when the parent is fixed to the world (the test stand), so say it here.
    spec.add_exclude(bodyname1="body", bodyname2=f"coxa{i}")
    coxa.add_joint(name=f"coxa{i}", axis=[0, 0, 1], range=np.radians(JOINT_RANGES["coxa"]),
                   armature=SERVO_ARMATURE, damping=BACK_EMF + FRICTION_DAMPING)
    coxa.add_geom(type=mujoco.mjtGeom.mjGEOM_CAPSULE, fromto=[0, 0, 0, COXA, 0, 0],
                  size=[0.014, 0, 0], mass=COXA_MASS, rgba=dark)

    femur = coxa.add_body(name=f"femur{i}", pos=[COXA, 0, 0])
    # axis -y: a positive femur angle lifts the leg
    femur.add_joint(name=f"femur{i}", axis=[0, -1, 0], range=np.radians(JOINT_RANGES["femur"]),
                    armature=SERVO_ARMATURE, damping=BACK_EMF + FRICTION_DAMPING)
    femur.add_geom(type=mujoco.mjtGeom.mjGEOM_CAPSULE, fromto=[0, 0, 0, FEMUR, 0, 0],
                   size=[0.012, 0, 0], mass=FEMUR_MASS, rgba=grey)

    tibia = femur.add_body(name=f"tibia{i}", pos=[FEMUR, 0, 0])
    # tibia angle 0 = straight on from the femur; negative bends the knee down
    tibia.add_joint(name=f"tibia{i}", axis=[0, -1, 0], range=np.radians(JOINT_RANGES["tibia"]),
                    armature=SERVO_ARMATURE, damping=BACK_EMF + FRICTION_DAMPING)
    tibia.add_geom(type=mujoco.mjtGeom.mjGEOM_CAPSULE, fromto=[0, 0, 0, TIBIA - FOOT_RADIUS, 0, 0],
                   size=[0.008, 0, 0], mass=TIBIA_MASS, rgba=grey)
    tibia.add_geom(name=f"foot{i}", type=mujoco.mjtGeom.mjGEOM_SPHERE,
                   pos=[TIBIA - FOOT_RADIUS, 0, 0],
                   size=[FOOT_RADIUS, 0, 0], mass=0.005, rgba=dark, friction=[1.0, 0.02, 0.001])
    tibia.add_site(name=f"foot{i}", pos=[TIBIA - FOOT_RADIUS, 0, 0], size=[FOOT_RADIUS * 1.2, 0, 0],
                   type=mujoco.mjtGeom.mjGEOM_SPHERE, rgba=[0, 0, 0, 0])   # touch sensor volume

    for joint in ("coxa", "femur", "tibia"):
        # The servo's loop: torque = stall torque x clip(gain x (target - angle), -1, 1).
        # A position actuator with a force limit computes exactly that; the joint damping
        # above is the motor's back-EMF. ctrl is the target angle.
        kp = STALL_TORQUE * SERVO_GAIN
        spec.add_actuator(name=f"{joint}{i}", target=f"{joint}{i}",
                          trntype=mujoco.mjtTrn.mjTRN_JOINT,
                          gainprm=[kp] + [0] * 9, biastype=mujoco.mjtBias.mjBIAS_AFFINE,
                          biasprm=[0, -kp, 0] + [0] * 7,
                          forcelimited=mujoco.mjtLimited.mjLIMITED_TRUE,
                          forcerange=[-STALL_TORQUE, STALL_TORQUE])
        spec.add_sensor(name=f"{joint}{i}_pos", type=mujoco.mjtSensor.mjSENS_JOINTPOS,
                        objtype=mujoco.mjtObj.mjOBJ_JOINT, objname=f"{joint}{i}")
    spec.add_sensor(name=f"foot{i}_touch", type=mujoco.mjtSensor.mjSENS_TOUCH,
                    objtype=mujoco.mjtObj.mjOBJ_SITE, objname=f"foot{i}")


def build(floor=True, height=0.12, fixed=False, slope=0.0, blocks=0, seed=0):
    """The pentapod as an MjSpec. fixed=True bolts the body in the air: a test stand.
    slope tilts the floor (degrees, uphill toward +x); blocks scatters that many random
    blocks, 1 to 3 cm high, on the path ahead."""
    spec = mujoco.MjSpec()
    spec.modelname = "pentapod"
    spec.compiler.degree = False
    spec.option.timestep = 0.001
    spec.option.integrator = mujoco.mjtIntegrator.mjINT_IMPLICITFAST   # stable with stiff servos
    spec.visual.global_.offwidth, spec.visual.global_.offheight = 1600, 1000
    world = spec.worldbody
    spec.add_texture(name="sky", type=mujoco.mjtTexture.mjTEXTURE_SKYBOX,
                     builtin=mujoco.mjtBuiltin.mjBUILTIN_GRADIENT, width=512, height=512,
                     rgb1=[0.45, 0.5, 0.56], rgb2=[0.12, 0.13, 0.15])
    if floor:
        spec.add_texture(name="grid", type=mujoco.mjtTexture.mjTEXTURE_2D,
                         builtin=mujoco.mjtBuiltin.mjBUILTIN_CHECKER, width=512, height=512,
                         rgb1=[0.36, 0.39, 0.43], rgb2=[0.30, 0.33, 0.37])
        grid = spec.add_material(name="grid", texrepeat=[5, 5], texuniform=True)   # 10 cm squares
        grid.textures[mujoco.mjtTextureRole.mjTEXROLE_RGB] = "grid"
        tilt = np.radians(slope)
        world.add_geom(name="floor", type=mujoco.mjtGeom.mjGEOM_PLANE, size=[30, 30, 0.05],
                       material="grid", friction=[1.0, 0.02, 0.001],
                       quat=[np.cos(tilt / 2), 0, -np.sin(tilt / 2), 0])   # about -y: +x goes up
    rng = np.random.default_rng(seed)
    for k in range(blocks):
        half = rng.uniform(0.03, 0.08, 2)                  # 6 to 16 cm across
        h = rng.uniform(0.01, 0.03)                        # 1 to 3 cm high
        x, y = rng.uniform(0.3, 2.3), rng.uniform(-0.45, 0.45)
        yaw = rng.uniform(0, np.pi)
        world.add_geom(name=f"block{k}", type=mujoco.mjtGeom.mjGEOM_BOX, pos=[x, y, h / 2],
                       size=[half[0], half[1], h / 2],
                       quat=[np.cos(yaw / 2), 0, 0, np.sin(yaw / 2)],
                       rgba=[0.55, 0.5, 0.42, 1], friction=[1.0, 0.02, 0.001])
    world.add_light(pos=[0, 0, 3], dir=[0, 0, -1], diffuse=[0.8, 0.8, 0.8])

    body = world.add_body(name="body", pos=[0, 0, 0.3 if fixed else height])
    if not fixed:
        body.add_freejoint(name="root")
    body.add_geom(name="shell", type=mujoco.mjtGeom.mjGEOM_CYLINDER,
                  size=[BODY_RADIUS + 0.01, 0.025, 0],
                  mass=BODY_MASS, rgba=[0.55, 0.45, 0.35, 1])
    body.add_geom(type=mujoco.mjtGeom.mjGEOM_SPHERE, pos=[0.07, 0, 0.022], size=[0.012, 0, 0],
                  mass=0.0, contype=0, conaffinity=0, rgba=[0.9, 0.3, 0.2, 1])   # marks the front
    body.add_site(name="imu", pos=[0, 0, 0])
    body.add_camera(name="track", mode=mujoco.mjtCamLight.mjCAMLIGHT_TRACKCOM,
                    pos=[0.55, -0.55, 0.45], xyaxes=[0.707, 0.707, 0, -0.35, 0.35, 0.87])
    for i in range(N_LEGS):
        add_leg(spec, body, i)
    spec.add_sensor(name="gyro", type=mujoco.mjtSensor.mjSENS_GYRO,
                    objtype=mujoco.mjtObj.mjOBJ_SITE, objname="imu")
    spec.add_sensor(name="accel", type=mujoco.mjtSensor.mjSENS_ACCELEROMETER,
                    objtype=mujoco.mjtObj.mjOBJ_SITE, objname="imu")
    return spec


if __name__ == "__main__":
    spec = build()
    model = spec.compile()
    with open("pentapod.xml", "w") as f:
        f.write(spec.to_xml())                    # the same model as an MJCF file, to read or load
    print(f"bodies {model.nbody}, joints {model.njnt}, actuators {model.nu},"
          f" sensors {model.nsensor}")
    print(f"total mass {sum(model.body_mass):.2f} kg")
```

Run it:

```bash
python build_model.py
```

```text
bodies 17, joints 16, actuators 15, sensors 22
total mass 1.48 kg
```

It also writes `pentapod.xml`: the same model as an MJCF file, so you can read what `MjSpec` built, or open it in the viewer:

```bash
python -m mujoco.viewer --mjcf=pentapod.xml
```

The robot drops onto the floor, holding every joint at 0: legs straight out. Double-click a part to select it; Ctrl + right-drag pushes it.

## 4. Looking inside

`hello_pentapod.py` loads the model, prints what's in it, stands the robot up by setting every servo's target, and then switches the servos off:

```python
"""Load the pentapod, look inside the model, and see what holds it up."""
import mujoco
import numpy as np

from build_model import N_LEGS, build

model = build().compile()
data = mujoco.MjData(model)
print(f"{model.nbody} bodies, {model.njnt} joints, {model.nu} actuators, {model.nsensor} sensors")
print(f"nq = {model.nq} position numbers (7 for the free body + {model.nq - 7} joints),"
      f" nv = {model.nv}")
print("first leg's joints:", [model.joint(j).name for j in range(1, 4)])
print(f"total mass {model.body_subtreemass[1]:.2f} kg")

# A standing pose: femurs 13 degrees up, knees bent 104.5 degrees down, held by the servos
stand = np.tile(np.radians([0, 13, -104.5]), N_LEGS)
qadr = [model.joint(f"{j}{i}").qposadr[0]
        for i in range(N_LEGS) for j in ("coxa", "femur", "tibia")]
data.qpos[qadr] = stand
data.ctrl[:] = stand                     # each actuator's control is its servo's target angle
for _ in range(1000):                    # 1 s of physics at 1 ms per step
    mujoco.mj_step(model, data)
print(f"servos on : body height after 1 s = {data.qpos[2]:.3f} m")

# Now switch the servos off: no stiffness, only the motors' braking is left
model.actuator_gainprm[:, 0] = 0
model.actuator_biasprm[:, 1] = 0
for _ in range(1000):
    mujoco.mj_step(model, data)
print(f"servos off: body height after 1 s more = {data.qpos[2]:.3f} m")
```

```text
17 bodies, 16 joints, 15 actuators, 22 sensors
nq = 22 position numbers (7 for the free body + 15 joints), nv = 21
first leg's joints: ['coxa0', 'femur0', 'tibia0']
total mass 1.48 kg
servos on : body height after 1 s = 0.100 m
servos off: body height after 1 s more = 0.043 m
```

Two things to notice:

- **`nq` is 22 but `nv` is 21.** The free joint's orientation is a quaternion (4 numbers) in `qpos`, but its angular velocity is 3 numbers in `qvel`. The 15 servo joints add one of each.
- **The servos are all that hold it up.** Switched off, the robot slumps onto its belly. A legged robot spends power just standing still, unlike a wheeled one. Stage 4 measures how much torque that takes.

## 5. A picture

`first_picture.py` stands the robot up and renders it offscreen, with a camera that follows the body:

```python
"""Stand the pentapod up and take its picture with an offscreen renderer."""
import matplotlib.pyplot as plt
import mujoco
import numpy as np

from build_model import N_LEGS, build

model = build().compile()
data = mujoco.MjData(model)
stand = np.tile(np.radians([0, 13, -104.5]), N_LEGS)
qadr = [model.joint(f"{j}{i}").qposadr[0]
        for i in range(N_LEGS) for j in ("coxa", "femur", "tibia")]
data.qpos[qadr] = data.ctrl[:] = stand
for _ in range(1000):
    mujoco.mj_step(model, data)

renderer = mujoco.Renderer(model, height=1000, width=1600)
camera = mujoco.MjvCamera()
camera.type = mujoco.mjtCamera.mjCAMERA_TRACKING          # follow the body
camera.trackbodyid = model.body("body").id
camera.distance, camera.elevation, camera.azimuth = 0.75, -30, 135
renderer.update_scene(data, camera)
plt.imsave("pentapod.png", renderer.render())
print("saved pentapod.png")
```

![The pentapod standing on a grey checkered floor: a round brown body with a red dot marking the front, and five legs, each with a dark hip link, a tan thigh pointing slightly up, and a tan shin going straight down to a black ball foot.](./pentapod.png)

On Linux without a display, set `MUJOCO_GL=egl` before rendering.

## 6. Exercises

**1.** How much of the robot's mass is in its legs? Where is its centre of mass?

<details>
<summary>Solution</summary>

```python
"""Where is the mass? How much of the robot is legs?"""
import mujoco

from build_model import build

model = build().compile()
data = mujoco.MjData(model)
mujoco.mj_forward(model, data)
total = model.body_subtreemass[model.body("body").id]
legs = sum(model.body_subtreemass[model.body(f"coxa{i}").id] for i in range(5))
print(f"total {total:.3f} kg; legs {legs:.3f} kg ({legs / total:.0%}); body {total - legs:.3f} kg")
print(f"centre of mass: {data.subtree_com[model.body('body').id].round(4)}"
      f" (body centre {data.xpos[model.body('body').id].round(4)})")
```

```text
total 1.475 kg; legs 0.875 kg (59%); body 0.600 kg
centre of mass: [-0.    0.    0.12] (body centre [0.   0.   0.12])
```

More than half the robot is legs, because the servos ride on them. That matters in Stage 4: when you shift the body to balance, the legs' mass doesn't move with it, so the centre of mass moves less than the body does.

</details>

**2.** Make it a hexapod: change `N_LEGS` to 6 and run `hello_pentapod.py` and `first_picture.py`. What changes?

<details>
<summary>Solution</summary>

Everything is computed from `N_LEGS`, so the model builds with six legs 60° apart:

```text
20 bodies, 19 joints, 18 actuators, 26 sensors
nq = 25 position numbers (7 for the free body + 18 joints), nv = 24
first leg's joints: ['coxa0', 'femur0', 'tibia0']
total mass 1.65 kg
servos on : body height after 1 s = 0.100 m
servos off: body height after 1 s more = 0.049 m
```

Building in code makes this kind of design question quick to try. Set it back to 5 before going on: the later stages assume five legs.

</details>

## 7. Common bugs

| Symptom | Cause |
| --- | --- |
| Joint ranges look wrong by a factor of 57 | Degrees and radians mixed up: this model sets `spec.compiler.degree = False`, so every angle is in radians |
| The model compiles but the legs point the wrong way | Leg bodies need the turn (`quat`) about z; their joints' axes are then in the leg's own frame |
| `ValueError` about a name | Two bodies, joints or actuators with the same name: names in a loop need the leg number |
| Black window or no rendering | On a headless Linux machine set `MUJOCO_GL=egl` (or `osmesa`) |
| The robot explodes at the start | Bodies overlapping each other or the floor at time 0; start it a little above the floor |

## 8. Cheat sheet

| Idea | Code |
| --- | --- |
| New model | `spec = mujoco.MjSpec()` |
| Add a body, joint, geom | `b = parent.add_body(pos=...)`, `b.add_joint(axis=..., range=...)`, `b.add_geom(type=..., size=...)` |
| Compile | `model = spec.compile()`, `data = mujoco.MjData(model)` |
| Save as XML | `spec.to_xml()` |
| Step | `mujoco.mj_step(model, data)`, 1 ms here |
| Joint value | `data.qpos[model.joint("femur0").qposadr[0]]` |
| Servo target | `data.ctrl[k] = angle` |
| View | `python -m mujoco.viewer --mjcf=pentapod.xml` |

**Next:** [Stage 2: Hobby servos](/projects/Legged%20Simulation/hobby-servos/).
