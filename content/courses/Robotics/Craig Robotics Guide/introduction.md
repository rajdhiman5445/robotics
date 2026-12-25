---
title: "Ch 1: Introduction"
description: What a manipulator is, the vocabulary of the field, the map of problems the book solves, and its notation.
order: 1
tags:
  - robotics
  - craig
  - manipulators
---

## 1. What the book is about

The book studies the **mechanics and control of mechanical manipulators**, the robot arms used in industry. It is one slice of robotics, alongside locomotion, computer vision and artificial intelligence. It borrows from:

- **mechanical engineering:** statics and dynamics of machines;
- **mathematics:** describing spatial motion;
- **control theory:** making the arm follow a motion or apply a force;
- **electrical engineering:** sensors and interfaces;
- **computer science:** programming the robot.

**Industrial robot or fixed automation?** The line is drawn by programmability. A device that can be reprogrammed for a wide variety of tasks is a robot. A machine limited to one class of task, such as an NC milling machine, is usually called **fixed automation**.

Economic context from the chapter: robot prices fell while labour costs rose through the 1990s, and in 2000 about 78% of US installations did welding or material handling, with assembly at about 10%.

## 2. Basic vocabulary

| Term | Meaning |
| --- | --- |
| **Link** | A nearly rigid body of the arm |
| **Joint** | Connects two neighbouring links and allows relative motion |
| **Revolute joint** | Rotates; its variable is a **joint angle** |
| **Prismatic joint** | Slides; its variable is a **joint offset** |
| **Degrees of freedom (DOF)** | Number of independent position variables needed to locate every part of the mechanism |
| **End-effector** | Device at the free end: gripper, welding torch, electromagnet |
| **Tool frame** | Frame attached to the end-effector |
| **Base frame** | Frame attached to the fixed base |
| **TCP** | Tool Center Point, the operational point whose motion the user programs |

A typical industrial arm is an **open kinematic chain** with one variable per joint, so **number of joints = DOF**. This isn't true of mechanisms in general: a four-bar linkage has three moving members but only one DOF.

**Cartesian space** (also called **task space** or **operational space**) describes a position with three numbers and an orientation with three numbers. **Joint space** describes the arm by its joint variables.

## 3. The map of problems

Each chapter of the book solves one of these problems. This map is the backbone of the whole subject.

| Problem | Question it answers | Chapter |
| --- | --- | --- |
| Spatial description | How do we describe position and orientation, and change frames? | 2 |
| Forward kinematics | Given joint values, where is the tool frame relative to the base? | 3 |
| Inverse kinematics | Given a tool pose, which joint values (all of them) reach it? | 4 |
| Velocities and static forces | How do joint rates map to tool velocity, and tool forces to joint torques? | 5 |
| Dynamics | Which joint torques produce a given motion, and what motion results from given torques? | 6 |
| Trajectory generation | How should each joint move smoothly in time from A to B? | 7 |
| Mechanism design | How many joints, which arrangement, which actuators and sensors? | 8 |
| Linear control | How do we compute torques that track a trajectory, using linear models? | 9 |
| Nonlinear control | How do we use the full nonlinear dynamics in the controller? | 10 |
| Force control | How do we control contact forces, and mix force and position control? | 11 |
| Programming | How does a human describe the task to the robot? | 12 |
| Off-line programming | How do we program and simulate without tying up the real robot? | 13 |

### 3.1 Key ideas previewed

- **Frames.** Every object (link, tool, part) gets a rigidly attached coordinate frame. Position and orientation of the object = position and orientation of its frame relative to a reference frame.
- **Forward kinematics** converts a joint-space description into a Cartesian-space one. It is a static geometry problem and always has a unique answer.
- **Inverse kinematics** is harder: the equations are nonlinear, a closed-form solution may not exist, and there may be zero, one or many solutions. Where solutions exist defines the **workspace**.
- **Jacobian.** A configuration-dependent matrix mapping joint velocities to Cartesian velocities. Where it loses rank, the arm is at a **singularity**. The same matrix maps contact forces to joint torques.
- **Dynamics** has two uses: computing the torques needed for a motion (control), and computing the motion produced by torques (simulation).
- **Trajectory generation** gives each joint a smooth function of time; motions usually start and end together. **Via points** are intermediate locations; a **spline** is a smooth function through them.
- **Force control** complements position control. In free space only position control makes sense; against a rigid surface, pure position control can build up large forces or lose contact. Real tasks need **hybrid control**: position control along some directions, force control along the others. Example: wash a window by holding a force normal to the glass while moving tangentially.

### 3.2 The singularity story

A rear gunner's mount in a WWI biplane has two rotary axes, **azimuth** and **elevation**. It can point anywhere in the upper hemisphere. But to track a target that passes overhead, the azimuth must spin faster and faster, and directly overhead it would need infinite speed. Pointing straight up aligns the gun with the azimuth axis, so azimuth rotation no longer changes the aim: the mechanism locally behaves as if it had one DOF.

The lesson: **any two-DOF orienting mechanism with exactly two revolute joints has such a singularity.** Singularities don't stop the arm from reaching a point, but they cause trouble for motion near it.

### 3.3 Why six joints?

A specialised robot needs only as many joints as its task: placing parts on a flat circuit board needs four (three for position, one to rotate about the vertical). A **general-purpose** robot needs at least **six**: three to position a body in 3-D space and three to orient it.

## 4. Notation used throughout the book

1. Uppercase symbols are vectors or matrices; lowercase are scalars.
2. **Leading** superscripts and subscripts name frames. ${}^{A}P$ is a position vector written in frame $\{A\}$. ${}^{A}_{B}R$ is the rotation matrix describing frame $\{B\}$ relative to frame $\{A\}$.
3. Trailing superscripts mean inverse or transpose: $R^{-1}$, $R^{T}$.
4. Trailing subscripts are informal: a component ($P_x$) or a label ($P_{\mathrm{bolt}}$).
5. Trig shorthand: $\cos\theta_1 = c\theta_1 = c_1$, $\sin\theta_1 = s_1$, $c_{12} = \cos(\theta_1+\theta_2)$.
6. Vectors are column vectors; a row vector is written with an explicit transpose.

**The bookkeeping rule.** Mechanics texts often write things like

$$
{}^{0}\omega_4 = {}^{0}\omega_1 + {}^{1}\omega_2 + {}^{2}\omega_3 + {}^{3}\omega_4,
$$

which is elegant but hides the real work: vectors can only be added once they are expressed in the **same** frame. The book therefore always carries the frame in the notation and never adds vectors written in different frames. This makes every formula directly computable.

> **Habit to build:** before adding or comparing two vectors, check that their leading superscripts match. If they don't, rotate one of them first.

Source: book Ch. 1, §1.1–1.3.
