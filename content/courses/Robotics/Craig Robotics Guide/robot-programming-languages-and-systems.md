---
title: "Ch 12: Robot Programming Languages and Systems"
description: The three levels of robot programming, a sample workcell, what a robot programming language must provide, and the problems peculiar to programming machines that act on the physical world.
order: 12
tags:
  - robotics
  - craig
  - programming
---

## 1. Why the user interface matters

Robots differ from fixed automation by being **programmable**, and with sensors and communication they can adapt as the task proceeds. In practice, much of the difficulty of using industrial robots lies in **programming** them.

A robot is usually a small part of a larger system. A **workcell** is a local collection of equipment: one or more robots, conveyors, part feeders and fixtures. Workcells may be networked so that a central computer controls the whole factory's flow. So robot programming is really part of programming interconnected machines.

The book notes that this material changes quickly, so it focuses on the lasting concepts rather than specific products.

## 2. The three levels of robot programming

### 2.1 Teach by showing

Move the robot to each goal (by hand or with a **teach pendant**, a hand-held button box that drives each joint or Cartesian DOF), record the joint positions, and play them back. Some pendants allow simple tests and branching. This was the original method and is still common, but it can't easily express logic, computed positions or parallelism.

### 2.2 Explicit robot programming languages (RPLs)

Programs written in a computer language with robot-specific features. Three styles:

| Style | Idea | Examples from the book |
| --- | --- | --- |
| Specialized manipulation language | A new language built around robot needs | VAL (Unimation), later V-II and V+; AL (Stanford), notable for force control and parallelism |
| Robot library for an existing language | A standard language plus a robot subroutine package | AR-BASIC (BASIC), JARS (Pascal, NASA JPL) |
| Robot library for a new general-purpose language | A new general language plus robot subroutines | RAPID (ABB), AML (IBM), KAREL (GMF Robotics) |

Early VAL was a weak general language (no floating point, no strings, no subroutine arguments). Studies show that **most statements in real robot programs are not robot-specific**: they handle initialization, logic, branching and communication. That argues for extending general languages rather than inventing new ones.

### 2.3 Task-level programming

The user states **goals** ("grasp the bolt", "insert the pin") and the system plans the details: collision-free paths, grasp locations, strategies. This needs a rich world model and automatic planning. The book stresses that true task-level programming **did not yet exist**; it was a research topic. The line between explicit and task-level languages is sharp: conveniences added to an explicit language don't make it task-level.

## 3. A sample application

A workcell assembles a pin into a bracket. Equipment: a computer-controlled conveyor, a vision system, a robot with a force-sensing wrist, a pin feeder, a computer-controlled press and a pallet. The steps:

1. Run the conveyor until vision detects a bracket.
2. Vision measures the bracket's position and orientation and inspects it for defects.
3. Grasp the bracket with a specified force; check the finger opening to confirm the grasp.
4. Place it in a fixture. The conveyor can restart, so steps 1–2 run **in parallel** with what follows.
5. Take a pin from the feeder and insert it partway using **force control** (alerting the operator if the feeder is empty).
6. Put the assembly in the press, actuate it, and wait for its completion signal.
7. Return it to the fixture and **check by force sensing** (push sideways on the pin) that it is seated correctly.
8. Place good parts on the next free pallet spot (alerting the operator if the pallet is full); drop bad ones in a bin.

This task is beyond teach-by-showing (parallelism, signalling, computed pallet positions from one taught corner) and beyond any task-level system. It is typical of what explicit RPLs are for.

## 4. Requirements of a robot programming language

| Requirement | What it means |
| --- | --- |
| **World modeling** | Geometric types (joint vectors, positions, orientations, frames) with operators, so the cell can be modelled as named frames, as in Chapter 3. Some systems support **affixments**: once two objects are affixed, moving one updates the other. Most systems model only frames, not shapes |
| **Motion specification** | Statements to move to goals, through via points, joint-interpolated or Cartesian straight-line, with speed or duration. Differences show in math on frames, multiple orientation representations, duration constraints, and goals relative to user or moving frames (a conveyor) |
| **Flow of execution** | Tests, branches, loops, subroutines, interrupts; **parallelism** (several robots or devices at once) with signal and wait primitives; **event monitors** that react to sensor events |
| **Programming environment** | Usually **interpreted**, so statements can be run one at a time during debugging, plus editors, debuggers and a file system |
| **Sensor integration** | Query touch and force sensors in if-then-else; background monitors; vision returns object frames relative to the camera, from which goal frames are computed; conveyor tracking; an interface to force-control strategies |

AL specified force control inside motion statements as **six stiffnesses** (three translational, three rotational) plus a **bias force**: to apply a force in a direction, set its stiffness to zero and give the bias.

The motion syntax across languages looks alike. Moving to `goal1`, then in a straight line to `goal2`, then through `via1` to rest at `goal3`, in an AL-like form:

```text
move garm to goal1;
move garm to goal2 linearly;
move garm to goal3 via via1;
```

## 5. Problems peculiar to robot programming

Robot programming has every problem of ordinary programming, plus problems caused by acting on the **physical world**.

### 5.1 Internal world model vs. external reality

The program's model must match the cell at the start and throughout execution. Mismatches cause failed grasps and collisions. To re-run a step during debugging, **physical objects must be put back**, not just variables reset. Positions are uncertain, and assembly often needs more precision than the robot's accuracy (a pin clearance ten times smaller than the arm's accuracy), so locations must be refined with sensors or force strategies.

### 5.2 Context sensitivity

Bottom-up programming assumes small pieces work regardless of what came before. Robot code breaks this rule:

- **Initial conditions:** the starting position changes the trajectory and the speeds during critical moves (for example with joint-space cubic splines).
- **Relocation:** code tuned at one place in the cell often needs re-teaching elsewhere because of limited accuracy. It may even switch IK solutions (left/right shoulder, elbow up/down), producing large unexpected motions.
- **Speed:** testing slowly then speeding up increases servo errors and can change what a force strategy needs.
- **Configuration:** the conditioning of the Jacobian affects how delicately and accurately forces can be applied.

### 5.3 Error detection and recovery

Any motion can fail: a part slips or drops, a part is missing, an insertion jams, a hole can't be found.

- **Detection** needs explicit tests: check the position after a move (no motion during an insertion means a jam; too much means a miss or a slip), take a picture, weigh the load, or check that contact forces stay in bounds.
- Checking everything would make the checks larger than the program, so only the **most likely failures** are checked, which takes experience and testing.
- **Recovery** may be automatic, manual or mixed, and can cause new errors. Recovery code can become **the largest part of the program**. **Parallelism** makes recovery harder still: one process's error can affect others, sometimes requiring several processes to be reset.

## 6. Common mistakes

> **Common mistake:** treating debugging like ordinary software. "Undo" doesn't exist for drilled, painted or welded parts, and the physical cell must be restored by hand.

> **Common mistake:** assuming a motion that worked in testing will work in the full program. Start position, location and speed all change robot behaviour.

Source: book Ch. 12, §12.1–12.5.
