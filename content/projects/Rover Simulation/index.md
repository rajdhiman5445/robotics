---
title: Rover Simulation
description: Build a simulated twin of your rover in MuJoCo and Python, then make it drive, sense, map, plan and explore on its own, ending with a self-balancing robot.
order: 0
tags:
  - mujoco
  - robotics
  - project
---

![The simulated rover in its room, with its three sonar beams drawn in yellow, a red ball in the far corner, and grey obstacles.](./room-overview.png)

## 1. What this is

A learn-by-building project: you write a **mobile robot's whole software stack** in Python, against a physics simulation of the robot, one stage at a time. At the end your rover:

- holds its wheel speeds with **PID** control, whatever the motors are like;
- knows where it is from **odometry** (wheel encoders plus a gyro);
- drives to goals, avoids obstacles with **ultrasonic sensors**, and builds an **occupancy-grid map**;
- **explores an unknown room on its own**: it maps it, plans paths with **A\***, and stops when nothing unexplored is left;
- finds a red ball with its **camera** and drives up to it.

A final, harder stage builds a different robot, a **self-balancing two-wheeler**, and keeps it upright with an **LQR** controller, through pushes and while driving.

The rover is a **twin of the one in [The Rover](/projects/The%20Rover/project_idea/)**: two small geared DC motors driven by PWM, a caster ball, wheel encoders, HC-SR04-style ultrasonic sensors, an IMU and a small camera. The simulation includes the things that make real robots hard: the two motors aren't identical, the tyres aren't exactly the size you measured, the gyro has a bias, the sonars are noisy and sometimes miss. So the code you write here is the code you'd put on the real rover, and Stage 11 is about doing exactly that.

## 2. Why MuJoCo

**MuJoCo** (Multi-Joint dynamics with Contact) is a fast, accurate physics engine, open source and maintained by Google DeepMind. You describe a robot in an XML file (MJCF), and step its physics from Python with plain NumPy arrays. No middleware and no build system: one `pip install`, and a 20-line script runs a robot. That makes it a good place to learn control and autonomy, the parts that are the same on any robot.

It has a viewer with a mouse-controlled camera for watching your robot, and offscreen rendering for camera images.

## 3. Setup

You need Python 3.10 or newer. Make a project folder with its own virtual environment:

```bash
mkdir -p ~/rover_sim && cd ~/rover_sim
python3 -m venv .venv
source .venv/bin/activate
pip install mujoco numpy matplotlib scipy
```

If you already have a `.venv` with MuJoCo, you can use it and only add what's missing (`pip install numpy matplotlib scipy`). SciPy is only needed in Stage 10.

Check it works:

```bash
python -c "import mujoco; print(mujoco.__version__)"
```

Every file in this project goes **flat in `~/rover_sim/`**, and every script is run from there (`python motor_test.py`), so the files can import each other. Put the folder under git and commit after each stage.

> **On a machine without a display** (a server, or over SSH), the viewer can't open, but everything else works. Set `export MUJOCO_GL=egl` so offscreen rendering uses the GPU without a window.

## 4. The one rule: hardware versus brain

Stage 1 builds `rover.py`, the rover's **hardware layer**: a `Rover` class with the same kind of interface the real robot will have.

| You can use (hardware) | For checking only (truth) |
| --- | --- |
| `set_motors(left, right)`: PWM duty cycles from -1 to 1 | `true_pose()`: where the rover really is |
| `read_encoders()`: whole encoder ticks per wheel | `push(...)`: shove the robot |
| `read_imu()`: gyro and accelerometer, with bias and noise | |
| `read_sonars()`: three distances, with noise and missed echoes | |
| `read_camera()`: an RGB image | |
| `time`, `step()`: the clock, and one 20 ms control period | |

**Your controllers and estimators may only use the left column.** The right column is a motion-capture system you can use to grade your work; the real rover won't have one. Keeping to this rule is what makes the code portable.

## 5. The stages

| # | Stage | You will build | Time |
| --- | --- | --- | --- |
| 1 | [MuJoCo basics and the rover model](/projects/Rover%20Simulation/mujoco-basics/) | The rover in MJCF, its hardware layer, the viewer | 2–3 h |
| 2 | [Driving the rover](/projects/Rover%20Simulation/driving-the-rover/) | A motor model, differential-drive kinematics, keyboard driving | 2 h |
| 3 | [Encoders and PID speed control](/projects/Rover%20Simulation/encoders-and-pid/) | Closed-loop wheel speeds that ignore motor differences | 2–3 h |
| 4 | [Odometry and the IMU](/projects/Rover%20Simulation/odometry-and-imu/) | Dead reckoning from encoders, fused with a gyro | 2–3 h |
| 5 | [Go to goal](/projects/Rover%20Simulation/go-to-goal/) | A steering law and a waypoint follower | 1–2 h |
| 6 | [Obstacle avoidance](/projects/Rover%20Simulation/obstacle-avoidance/) | A room to drive in, and a sonar-driven state machine | 2–3 h |
| 7 | [Mapping](/projects/Rover%20Simulation/mapping/) | An occupancy grid map from sonar, with log-odds | 3 h |
| 8 | [Path planning and exploration](/projects/Rover%20Simulation/path-planning/) | A\*, pure pursuit, and the autonomous explorer | 3–4 h |
| 9 | [Camera: find the red ball](/projects/Rover%20Simulation/camera-find-red-object/) | Colour detection and visual servoing | 2 h |
| 10 | [Self-balancing robot](/projects/Rover%20Simulation/self-balancing-robot/) | A new robot, its equations of motion, LQR, tilt estimation | 4–5 h |
| 11 | [From simulation to the real rover](/projects/Rover%20Simulation/from-sim-to-real/) | A porting plan, and what changes on hardware | 1–2 h |

The times are rough estimates for reading, typing the code, running it and doing the exercises.

## 6. How the stages fit together

- **Stages 1–3** are the **body**: a model, motors, and control that makes the motors do what you ask.
- **Stages 4–5** are **knowing where you are** and getting somewhere.
- **Stages 6–8** are **autonomy**: reacting to obstacles, remembering them in a map, and planning through it. Stage 8's explorer uses everything before it.
- **Stage 9** adds **vision**.
- **Stage 10** is **control theory** in earnest, on a robot that falls over within half a second without it.
- **Stage 11** takes it back to **hardware**.

Each stage has the code to type, what you should see when it works (the numbers on each page come from real runs of that code), the theory behind it, exercises with hidden solutions, common bugs, and a cheat sheet.

> **About the code:** every script was run on MuJoCo 4.2 with Python 3, and every printed result and plot on these pages comes from those runs. With another MuJoCo version or operating system, small numbers may differ slightly; the behaviour should be the same. The parts that need a screen (the interactive viewer and keyboard driving) couldn't be run where the pages were written: the keyboard logic was checked by calling it directly, and the viewer calls follow MuJoCo's documented API.

## 7. How to study with it

1. **Type the code** rather than pasting it. Run it after each section.
2. **Watch it in the viewer.** Most scripts accept a `view=True` change; seeing the robot do something wrong tells you more than any number.
3. **Break things on purpose**: set a gain ten times too high, remove the gyro calibration, turn the noise off. Learn what each mistake looks like.
4. **Do the exercises** before opening the solutions.
5. **Read the theory links.** The [Craig robotics guide](/courses/Robotics/Craig%20Robotics%20Guide/) covers frames and rotations; the [ROS 2 path](/courses/Robotics/ROS/ROS2%20Coding%20Path/) is where this code could go next.

**Start:** [Stage 1: MuJoCo basics and the rover model](/projects/Rover%20Simulation/mujoco-basics/).
