---
title: Legged Simulation
description: Build a five-legged walking robot in MuJoCo and Python, driven by hobby servos - leg kinematics, balance, wave and ripple gaits, steering, rough ground, a gait learned with reinforcement learning, and a plan for the real one.
order: 0
tags:
  - mujoco
  - robotics
  - legged
  - project
---

![The pentapod, a round brown body with five legs spread around it like a star, crossing a field of low blocks on a checkered floor.](./rough-ground-render.png)

## 1. What this is

A learn-by-building project, like the [Rover Simulation](/projects/Rover%20Simulation/), but with legs. You design a **pentapod**, a five-legged walker, in MuJoCo, and write everything it needs to walk, one stage at a time. At the end your robot:

- moves each foot where you want with **inverse kinematics**, and its body with **body IK**;
- knows when it would tip over, from its **support polygon and stability margin**;
- walks with a **wave gait** (four feet down) and a faster **ripple gait** (three down), in any direction, turning on the spot;
- holds its heading with a **gyro**, and can be driven from the keyboard;
- crosses **slopes and blocks**, feeling for the ground with foot switches and keeping its body level with the IMU;
- has a second, **learned gait**, trained with **PPO** reinforcement learning, to compare with the hand-written ones.

The robot is our own design, with a body plan borrowed from Rocky, the five-legged engineer in *Project Hail Mary*: a round body with five legs spread evenly around it. Five legs is an unusual number, and an interesting one. There is no front or back, it can walk in any direction equally well, and it can always lift two legs while three stay down, but never two neighbours.

## 2. A robot you could build

The pentapod is sized for **15 standard hobby servos** (MG996R class, three per leg), and the simulation models them as they are: a stall torque of about 1 N·m, a top speed of about 7 rad/s, a position loop that sags under load, and centring errors of a degree or two. The IMU has bias and noise; the feet have simple switches. Stage 9 has a parts list, a power budget measured in the simulation, and a hardware layer for a Raspberry Pi.

## 3. Setup

The same as for the rover: Python 3.10 or newer, and

```bash
mkdir -p ~/pentapod && cd ~/pentapod
python3 -m venv .venv
source .venv/bin/activate
pip install mujoco numpy matplotlib
```

Stage 8 also needs PyTorch (`pip install torch`; the CPU version is enough). Every file goes flat in `~/pentapod/`, and every script runs from there, so the files can import each other.

> **On a machine without a display**, set `export MUJOCO_GL=egl` for offscreen rendering.

## 4. The one rule: hardware versus brain

Stage 2 builds `pentapod.py`, the robot's **hardware layer**:

| You can use (hardware) | For checking only (truth) |
| --- | --- |
| `set_targets(angles)`: 15 servo angles, as a 5 × 3 array | `true_position()`, `true_rpy()`: where the body really is |
| `read_imu()`: gyro and accelerometer, with bias and noise | `true_joint_angles()`, `joint_torques()`: what the servos really do |
| `read_feet()`: five foot switches | `energy`: the work the servos have done |
| `time`, `step()`: the clock, and one 20 ms control period | `push(...)`: shove the robot |

**Controllers may only use the left column**, just like the rover: that's what lets Stage 9 swap in the real robot.

## 5. The stages

| # | Stage | You will build | Time |
| --- | --- | --- | --- |
| 1 | [Building the pentapod](/projects/Legged%20Simulation/building-the-pentapod/) | The robot in MjSpec, a first look at it standing and collapsing | 2 h |
| 2 | [Hobby servos](/projects/Legged%20Simulation/hobby-servos/) | A servo model, the hardware layer, step and load tests | 2 h |
| 3 | [Leg kinematics](/projects/Legged%20Simulation/leg-kinematics/) | Forward and inverse kinematics; a leg that draws shapes | 2–3 h |
| 4 | [Standing and balance](/projects/Legged%20Simulation/standing-and-balance/) | Standing up, body IK, the support polygon, lifting legs | 2–3 h |
| 5 | [Walking with the wave gait](/projects/Legged%20Simulation/walking-wave-gait/) | A gait generator, and the first walk | 3 h |
| 6 | [Faster gaits and steering](/projects/Legged%20Simulation/gaits-and-steering/) | The ripple gait, cost of transport, turning, a gyro heading hold, teleop | 2–3 h |
| 7 | [Rough ground](/projects/Legged%20Simulation/rough-ground/) | Feet that feel, IMU leveling, slopes, blocks and steps | 3 h |
| 8 | [Learning to walk](/projects/Legged%20Simulation/learning-to-walk/) | A training environment and PPO, from scratch in PyTorch | 3–4 h, plus training |
| 9 | [From simulation to a real pentapod](/projects/Legged%20Simulation/from-sim-to-real/) | Parts, a power budget, calibration, a Raspberry Pi hardware layer | 1–2 h |

## 6. How the stages fit together

- **Stages 1–2** are the **body**: a model and the servos that move it.
- **Stages 3–4** are **geometry**: where the feet are, and where the weight is.
- **Stages 5–7** are **walking**, first on flat ground with a fixed rhythm, then steering, then feeling its way over rough ground.
- **Stage 8** throws the hand-written gait away and lets **reinforcement learning** find one, and compares the two.
- **Stage 9** takes it back to **hardware**.

Stages 1 to 7 need nothing beyond this project. Stage 8 builds on the [reinforcement learning notes](/courses/Artificial%20Intelligence/RL/Reinforcement_Learning/) and [PyTorch fundamentals](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/pytorch-fundamentals/). The [Craig robotics guide](/courses/Robotics/Craig%20Robotics%20Guide/) covers the frames and rotations behind Stages 3 and 4.

> **About the code:** every script was run on MuJoCo 4.2, NumPy 2.5 and PyTorch 2.16 (CPU), and every printed result and plot on these pages comes from those runs. The simulation includes random servo errors and sensor noise from fixed seeds, so your numbers should match closely; with other versions they may differ slightly. Two things couldn't be run where these pages were written: the interactive viewer and keyboard driving (the keyboard logic was tested by calling it directly), and the Raspberry Pi code in Stage 9 (tested with fake hardware libraries, not on a real robot).

## 7. How to study with it

1. **Type the code** rather than pasting it, and run it after each section.
2. **Watch it in the viewer.** `run(robot, controller, seconds, view=True)` opens it. A gait looks wrong long before the numbers say so.
3. **Break things on purpose**: swing neighbouring legs together, turn the gyro calibration off, set the step height to zero. Learn what each mistake looks like.
4. **Do the exercises** before opening the solutions.

**Start:** [Stage 1: Building the pentapod](/projects/Legged%20Simulation/building-the-pentapod/).
