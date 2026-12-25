---
title: "Ch 13: Off-Line Programming Systems"
description: Why robots are programmed in simulation, the central design issues of an off-line programming system, the Pilot simulator's geometric algorithms, and automating subtasks.
order: 13
tags:
  - robotics
  - craig
  - programming
  - simulation
---

## 1. Motivation

An **off-line programming (OLP) system** is a robot programming environment extended, usually with 3-D graphics, so that programs can be developed **without access to the robot**.

The industrial robot market grew more slowly than predicted, mainly because robots are **too hard to use**: installation and programming need scarce expertise. Applications like spot welding and painting were automated early, assembly much later. Many of the difficulties (Chapter 12) come from the physical world: keeping the world model in sync, resetting the cell during debugging, and irreversible operations like drilling.

Benefits of OLP:

- **Production isn't stopped** while the robot is reprogrammed.
- **CAD data** from product design flows directly into manufacturing, which can cut programming time dramatically.
- Most programming work stays **inside the computer** until the application is nearly done, so trying alternatives is cheap.
- It is the **natural growth path** from explicit programming to task-level programming: start as a graphical extension of an RPL, then add automated solutions to subtasks as they become available, with the user evaluating them in simulation.

The power of a programming system grows with the sophistication of its **world model**: from joint-space teach-by-showing, to kinematic models (Cartesian motion), to RPLs with geometric types and affixments, to full CAD models enabling planning.

## 2. Central issues in OLP systems

### 2.1 User interface

There's a built-in tension: robots are hard to program even when you can see them, yet OLP removes the physical robot. Industrial robots usually have a **two-level interface**: a teach pendant for non-programmers and an RPL for programmers. An OLP system should keep both:

- an **interactive RPL** (interpreted, not edit-compile-run);
- a **graphical** interface for pointing at objects and menus. The key primitive is teaching a 6-DOF **frame** by pointing at a model's surface (taking the local surface normal), then offsetting and reorienting it.

What non-programmers teach graphically should translate into RPL text that programmers can extend.

### 2.2 3-D modeling

Model the robot, fixtures, parts and tools as solids, reusing **CAD models** where possible; so the OLP system should be part of, or interface with, a CAD system, with at least a simple local modeller.

Multiple representations are needed: exact surfaces for computation, **faceted polygons** for fast display. Pointing at the faceted image should pick a point on the true surface.

**Collision detection** warns the user of contacts, with the ability to allow intended "collisions" (assembly) and to warn of near-misses within a tolerance. Exact detection for general solids is hard; for faceted models it is practical.

### 2.3 Kinematic emulation

The simulated robot must behave exactly like the real one.

- **Inverse kinematics:** the OLP system could send joint angles, or send **Cartesian** goals and let the controller run its own IK. The second is preferable, especially since robots are individually calibrated ("arm signature"), which customizes each robot's IK.
- So the simulator must reproduce the controller's **arbitrary choices**: how it resolves singularities (for the PUMA at $\theta_5 = 0$, how it splits $\theta_4 + \theta_6$) and how it picks among multiple solutions (such as the nearest). A mismatch here could be catastrophic. Controllers that accept a Cartesian goal **plus a chosen solution** remove this burden.

### 2.4 Path planning emulation

Robots differ in how they plan and execute paths, so the simulator must copy the vendor's algorithm. The **spatial** shape of the path matters for collision checking; its **timing** matters for cycle-time prediction, and for collisions and synchronization when other things move nearby.

### 2.5 Dynamic emulation

If the arm tracks its trajectories closely, dynamics can be ignored. At high speed or heavy load, tracking errors matter, and simulating them needs the arm's dynamics and the vendor's control law, information that vendors rarely provide.

### 2.6 Multiprocess simulation

Cells contain several robots, conveyors, vision systems and other active devices, so the simulator must run several programs **concurrently**, with signal and wait primitives. Since most robot program statements are about initialization, error checking and I/O, the simulator should also emulate **sensors and I/O**, which lets it verify communication and synchronization, not just motion.

### 2.7 Language translation

Every vendor has its own language. A universal OLP system should **post-process** one internal language into each target's language, and ideally **upload** existing programs. Two benefits: users learn one interface; and a factory with many robots can put cheap, simple controllers at each robot, downloaded from one powerful OLP system in an office.

### 2.8 Workcell calibration

Models are never exact, so **calibration** must be built in. If most points have to be re-taught on the real robot, OLP loses its value. The key trick: many tasks are **many operations relative to one rigid object**. To drill hundreds of holes in a bulkhead, teach just **three points** on the real bulkhead to locate it; all the hole positions then follow from the CAD data in part coordinates. The same applies to PC-board insertion, routing, spot and arc welding, palletizing, painting and deburring.

## 3. Case study: the Pilot simulator

Pilot (Adept Technology) is a suite of simulators; **Pilot/Cell** simulates one workcell. Its design rule: **program the simulator exactly as you would program the real system**. That means the simulated world must react physically on its own, with no simulation-specific commands in the program.

For example, most simulators force the user to write `affix` when the gripper closes and `unaffix` when it opens. In Pilot, closing the gripper should grasp whatever part is there, and opening it should let the part fall. Supporting this requires **geometric algorithms**. Pilot trades accuracy for interactivity, using **quasi-static** approximations instead of full dynamics.

### 3.1 Physical modeling

| Feature | How Pilot models it |
| --- | --- |
| **Stable states** | From a CAD shape, compute the $N$ ways a part can rest stably on a flat surface, and estimate the probability of each with a perturbed quasi-static method. Checked against more than 26,000 real drops of a test part with eight stable states |
| **Drop height** | Use those probabilities for drops at least as high as the part's largest dimension; for lower drops, bias toward keeping the initial orientation |
| **Bouncing** | Parts and surfaces carry a coefficient of restitution; their product sets the maximum bounce distance; direction is uniformly random. Parts can bounce from surface to surface; **bins** catch parts that never bounce out |
| **Tangling** | Parts always rest on planar surfaces; stacked or tangled parts are shown intersecting. A **tangle factor** (0 for marbles, near 1 for coiled springs) controls how hard a falling part tries to find open space. Computing it from geometry is an open problem |

### 3.2 Grasping

- **Which part is grasped:** find the support surface under the gripper, then the parts on it whose bounding box (in their current stable state) contains the TCP; pick the nearest.
- **Grasp locations:** a default grasp, approach and depart height for each stable state, from the bounding box and the gripper type (parallel jaw or suction cup); editable graphically.
- **Self-alignment:** a suction cup can tip the part as it lifts. Pilot pierces the part with a vertical line along the cup's axis and aligns the pierced facet's normal against the cup's face, while minimizing spin about that axis. A parallel-jaw gripper can rotate a part about $Z$ as it closes, automatic only in simple cases.

### 3.3 Other features

- **Pushing:** a **push-bar** on a pneumatic cylinder or leadscrew moves the parts in its path; it can also push trays on and off conveyors.
- **Tray conveyors:** straight and circular track sections, pop-up **gates**, tray **sensors**, merges (spur trays yield to the main line), **directors** at splits, all driven by digital I/O. **Sources** generate trays at random intervals; **sinks** record arrivals, which can be replayed into the next cell's source to study a line one cell at a time.
- **Proximity sensors:** a temporary line segment from the sensor's minimum to maximum range is intersected with the CAD geometry; the nearest hit is compared with the threshold.
- **2-D vision:** emulates stand-off distance and focus, processing time, the order of results, recognition of stable states, failure on touching or overlapping parts, and updating robot goals from vision. Parts in view are pruned for focus and touching, filtered by stable state, then sorted like the real system.
- **Inspectors:** binary sensors that catch parts tagged with a **defect rate**.

## 4. Automating subtasks

OLP is a test bed for automatic planning of parts of an application:

| Subtask | Idea |
| --- | --- |
| **Automatic robot placement** | Search robot base or workpiece placements (a 3-D grid for floor-mounted robots) for collision-free reach of all workpoints, optionally maximizing **manipulability** (Chapter 8) |
| **Collision avoidance and path optimization** | Add collision-free and time-optimal path planners; smaller problems too, such as using the spare DOF of a 6-DOF robot on a 5-DOF weld to avoid collisions |
| **Coordinated motion** | Arc welding often needs the part held at a fixed angle to gravity by a 2–3 DOF positioner moving together with the robot: 9 or more coordinated DOF, usually taught by pendant today |
| **Force-control simulation** | With surface models, simulate contact and evaluate force-controlled assembly strategies |
| **Automatic scheduling** | Plan schedules and communication for interacting processes across several cells |
| **Automatic error assessment** | Model positioning errors and imperfect sensors with tolerances, estimate the probability of success, and suggest where to add sensors |

**Summary:** OLP systems are useful in industry now, and they bridge the gap between today's explicitly programmed robots and tomorrow's task-level systems.

Source: book Ch. 13, §13.1–13.4.
