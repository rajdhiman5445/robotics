---
title: "Ch 8: Manipulator-Mechanism Design"
description: Designing an arm from task requirements, the common kinematic configurations and wrists, workspace quality measures, redundancy and closed chains, actuation, stiffness, and position and force sensing.
order: 8
tags:
  - robotics
  - craig
  - mechanism-design
  - sensors
  - actuators
---

## 1. Scope

A robot system has four parts: the manipulator with its internal (**proprioceptive**) sensors, the end-effector, external sensors and effectors (vision, part feeders), and the controller. This chapter covers only the **manipulator**.

Design is **iterative**: a problem found while solving a detail often forces you to revisit an earlier, higher-level decision. Ultimately, performance is limited by practical factors: load capacity, speed, workspace size and repeatability.

## 2. Basing the design on task requirements

Robots are nominally universal, but economics means each design suits a class of tasks.

### 2.1 Number of degrees of freedom

**Match the DOF to the task.** Not every task needs six.

- **Symmetric tools.** A spinning grinding wheel, a welding torch or a glue nozzle doesn't care about rotation about its own axis. Imagine a **fictitious joint** along that axis: the arm needs only **5 DOF**. A 6-DOF arm doing such a task is **redundant** for it (infinitely many solutions). Many industrial robots are 5-DOF for this reason.
- **Inherently planar tasks.** Placing parts on a circuit board needs $x$, $y$ and a rotation $\theta$, plus one motion normal to the board: **4 DOF**.
- **Positioning devices.** A tilt/roll platform that presents a pipe for welding supplies 2 DOF, so in theory a 3-DOF arm could do the weld. In practice, collision avoidance usually needs more.
- **Symmetric parts** can also reduce the DOF needed, if their orientation about the symmetry axis never matters later.

### 2.2 Workspace, load, speed, accuracy

- **Workspace** (also called work volume or work envelope): its size, its shape, where its singularities lie, and how much the arm itself **intrudes** into it.
- **Load capacity** depends on the structure, the transmission and the actuators, and on configuration and duty cycle.
- **Speed:** for pick-and-place, **cycle time** is dominated by accelerating and decelerating, so acceleration capability matters more than peak speed. Some processes, such as welding and painting, set their own speed.
- **Repeatability and accuracy** are expensive, so specify only what the task needs: a spray gun with an 8-inch spot doesn't need 0.001-inch accuracy. Accuracy depends more on manufacturing and calibration than on the design.

## 3. Kinematic configuration

Almost all industrial arms are **wrist-partitioned**: the first three joints form a **positioning structure** that places the **wrist point**, and the last $n - 3$ joints have axes that intersect there and **orient** the tool. Such arms always have closed-form IK (Chapter 4). The positioning structure is usually **kinematically simple**: twists of 0° or ±90°, and many lengths and offsets equal to zero.

Arms are classified by their first three joints:

| Configuration | First three joints | Strengths | Weaknesses |
| --- | --- | --- | --- |
| **Cartesian (gantry)** | Three orthogonal prismatic | Trivial IK, very stiff, can be huge, no singularities from these joints | Fixtures must sit inside the robot; hard to retrofit into workcells |
| **Articulated** (elbow, anthropomorphic) | Waist, shoulder, elbow (revolute) | Least intrusion, reaches into confined spaces, less structure | More complex kinematics |
| **SCARA** | Three parallel revolute, plus vertical prismatic | First joints carry no weight; big base motors make it very fast (up to about 10 times a typical articulated arm) | Mostly planar, suited to assembly |
| **Spherical** | Like articulated, but the elbow is prismatic | Telescoping link suits some tasks | Prismatic link may stick out the back |
| **Cylindrical** | Vertical prismatic, vertical revolute, horizontal prismatic | Simple geometry | Larger structure for its workspace |

SCARA stands for "selectively compliant assembly robot arm".

### 3.1 Wrists

- The usual wrist has **two or three revolute joints with orthogonal, intersecting axes**. Three orthogonal axes can reach any orientation (if joint limits allow) and keep closed-form IK.
- Practical three-axis wrists suffer from severe joint limits. The **three-roll wrist** (Cincinnati Milacron) uses intersecting but **non-orthogonal** axes, so every joint can rotate without limit. The price is a cone of orientations it cannot reach, but the wrist can be mounted so that the link occupies that cone anyway.
- **Non-intersecting** wrist axes may lose closed-form IK, but they keep it if, for example, joint 4 is parallel to joints 2 and 3 on an articulated arm.
- A **5-DOF welding robot** with a two-axis wrist must mount its symmetric tool **orthogonal** to the joint-5 axis. If the tool axis were parallel to joint 5, the fictitious sixth axis would be permanently singular.

## 4. Quantitative measures of workspace attributes

### 4.1 Structural length index

How much linkage is needed to generate a given workspace? Define the **length sum** and the **structural length index**:

$$
L = \sum_{i=1}^{N}\left(a_{i-1} + d_i\right),
\qquad
Q_L = \frac{L}{\sqrt[3]{W}},
$$

where $W$ is the workspace volume. For a prismatic joint, $d_i$ is its range of travel. **Lower is better.**

| Positioning structure | $Q_L$ |
| --- | --- |
| Cartesian, equal travel on all axes (the best Cartesian case) | 3.0 |
| Ideal articulated arm | about 0.62 |
| SCARA with equal links and optimal stroke | about 1.29 |

This quantifies why articulated arms intrude least into their own workspace.

### 4.2 Well-conditioned workspace and manipulability

Near singularities, motion and force application become poorly conditioned. The **manipulability** measure is

$$
w = \sqrt{\det\left(J(\Theta)\,J^{T}(\Theta)\right)},
\qquad
w = \lvert\det J(\Theta)\rvert \ \text{for a non-redundant arm}.
$$

A good design has a large region of high $w$.

**Inertia ellipsoids** use the Cartesian mass matrix $M_x(\Theta) = J^{-T}MJ^{-1}$ from Chapter 6:

$$
X^{T}M_x(\Theta)\,X = 1 .
$$

The ellipsoid's axes point along the eigenvectors of $M_x$, with lengths equal to the reciprocal square roots of the eigenvalues. A nearly **spherical** ellipsoid means the arm can accelerate equally well in every direction (**isotropic**). For a two-link arm, the ellipses are round near the middle of the workspace and flatten at its boundaries.

## 5. Redundant and closed-chain structures

### 5.1 Redundant arms

Six DOF are enough for general positioning, but more can help:

- A **micromanipulator**: a few fast, precise joints at the end of a conventional arm handle fine motion and force control.
- **Avoiding singularities**: every 3-DOF wrist has singular configurations (when all three axes lie in a plane), but a 4-DOF wrist can avoid them.
- **Avoiding obstacles**: a 6-DOF arm reaches a pose in finitely many ways; a **7-DOF** arm has infinitely many, so it can choose one that avoids collisions.

### 5.2 Closed-chain mechanisms

Closed loops (like the drive linkages of the Motoman L-3) increase **stiffness** but reduce joint range and workspace.

The **Stewart mechanism** is a fully parallel 6-DOF manipulator: six linear actuators join the base (through 2-DOF universal joints) to the end-effector (through 3-DOF ball joints). It is very stiff but has limited motion, and it **reverses** the usual kinematics: IK is easy, forward kinematics is hard and may have no closed form.

The DOF of a closed-loop mechanism is not obvious. **Grübler's formula** gives it:

$$
F = 6(l - n - 1) + \sum_{i=1}^{n} f_i,
$$

where $l$ is the number of links (including the base), $n$ the number of joints and $f_i$ the DOF of joint $i$. For planar mechanisms, replace the 6 with 3. For the Stewart platform: $l = 14$, $n = 18$ and $\sum f_i = 36$, giving $F = 6(14 - 18 - 1) + 36 = 6$.

## 6. Actuation schemes

### 6.1 Where to put the actuator

- **Direct drive:** the actuator sits at the joint with no reduction. Simple, and the most controllable, but motors are usually best at high speed and low torque, and they are heavy.
- **Remote actuators** near the base reduce the arm's inertia (so actuators can be smaller) but need a **transmission**, which adds friction and flexibility. Remote actuation often **couples** joints, as in the Motoman.
- Placing the reduction **at the joint** means the transmission runs at high speed and low torque, so it flexes less, but the reducer's weight is carried out on the arm.

### 6.2 Reduction and transmission elements

**Gears** (spur, bevel, worm, helical) give large reductions compactly. Their drawbacks are **backlash** (output motion possible with the input fixed) and **friction**: meshing tighter to remove backlash increases friction. With gear ratio $\eta > 1$:

$$
\dot{\theta}_o = \frac{1}{\eta}\dot{\theta}_i,
\qquad
\tau_o = \eta\,\tau_i .
$$

Speed goes down and torque goes up by the ratio.

**Belts, cables, bands and chains** combine transmission with reduction. With input pulley radius $r_1$ and output radius $r_2$, the ratio is $\eta = r_2/r_1$. They are longitudinally flexible in proportion to their length, and need a **preload** to stay engaged, which adds strain and friction. Roller chains can bend around small pulleys while staying stiff.

**Lead screws and ball screws** turn rotation into translation with a large reduction. They are very stiff and carry big loads; ball screws have very low friction.

### 6.3 Actuators

| Actuator | Pros | Cons |
| --- | --- | --- |
| Hydraulic | Very high force, no reduction needed; used on early and large robots | Pumps, hoses and valves; messy; seal friction hurts force control |
| Pneumatic | Clean, simple | Hard to control accurately (air compressibility, seal friction) |
| DC brush motor | Easiest to interface and control | Brush wear and friction; torque limited by winding heating |
| Brushless motor | No brushes; windings on the case cool better | Needs electronic commutation from a shaft sensor |
| AC or stepper | | Rare: hard to control (AC) or low torque (stepper) |

Electric motors are the most common choice for small and medium arms because they are easy to control and interface.

## 7. Stiffness and deflections

Stiffness matters for two reasons. The tool position is **computed** from joint sensors through forward kinematics, so links that sag under load make it wrong. And flexibility causes **resonances** (Chapter 9).

**Combining springs:**

$$
k_{\mathrm{parallel}} = k_1 + k_2,
\qquad
\frac{1}{k_{\mathrm{series}}} = \frac{1}{k_1} + \frac{1}{k_2}.
$$

A drive train is a chain of elements in series, so its weakest element dominates.

| Element | Stiffness | Symbols |
| --- | --- | --- |
| Round shaft (torsion) | $k = \dfrac{G\pi d^4}{32\,l}$ | $G$ shear modulus, $d$ diameter, $l$ length |
| Output gear | $k = C_g\,b\,r^2$ | $b$ face width, $r$ radius; $C_g \approx 1.34\times10^{10}$ N/m² for steel |
| Belt | $k = \dfrac{AE}{l}$ | $A$ area, $E$ elastic modulus, $l$ free length plus a third of the wrapped length |
| Hollow round link (cantilever) | $k = \dfrac{3\pi E\left(d_o^4 - d_i^4\right)}{64\,l^3}$ | $d_o$, $d_i$ outer and inner diameters |
| Hollow square link (cantilever) | $k = \dfrac{E\left(w_o^4 - w_i^4\right)}{4\,l^3}$ | $w_o$, $w_i$ outer and inner widths |

Typical moduli: steel $E \approx 2\times10^{11}$ N/m², $G \approx 7.5\times10^{10}$ N/m²; aluminium about a third of each.

**Gears scale stiffness by the square of the ratio.** A stiffness $k_i$ on the input side looks like

$$
k_o = \eta^2 k_i
$$

from the output side. So when a large reduction is the **last** stage, the flexibility of everything before it barely matters.

These estimates are optimistic: real joints, bearings and mountings add compliance that is hard to model. In practice the **drive train is often far more flexible than the links**. Finite-element analysis gives better predictions.

## 8. Position sensing

Nearly all arms are **servo-controlled**: torque commands come from the error between the sensed and desired joint positions. The sensor usually sits on the **actuator shaft** (co-located), which works if the drive train is stiff and backlash-free.

| Sensor | How it works | Notes |
| --- | --- | --- |
| **Optical encoder** | A disk of fine lines chops a light beam; two channels 90° out of phase give count and direction | Most popular; an index pulse sets the home position |
| **Resolver** | Outputs the sine and cosine of the shaft angle | More robust, lower resolution; often geared up |
| **Potentiometer** | Voltage proportional to angle | Simple, but poor resolution, linearity and noise |
| **Tachometer** | Analog voltage proportional to speed | Often absent: velocity is then computed by differencing positions, which adds noise and lag |

## 9. Force sensing

Most force sensors use **strain gauges** (metal foil or semiconductor) bonded to a flexure. They are placed in three typical locations:

1. **At the joint actuators:** measure actuator torque, but sense contact at the tool poorly.
2. **At the wrist,** between the last joint and the end-effector: measure 3 to 6 components of force and torque. The classic **Scheinman wrist sensor** has 8 pairs of strain gauges on a cross-bar; a constant $6\times8$ **calibration matrix** maps the 8 readings to the force-torque vector, which can then be moved to any frame with the Chapter 5 force transform.
3. **At the fingertips:** 1 to 4 force components.

Design trade-offs:

- **Stiffness against sensitivity:** a stiffer sensor deflects less, so it is less sensitive.
- **Overload protection:** limit stops need some built-in flexibility, because a very stiff flexure deflects too little to make practical stops.
- **Hysteresis:** comes mainly from bolted, press-fit or welded joints near the flexure. Machine the flexure from one piece.
- **Differential measurement** improves linearity and rejects temperature effects and off-axis loads.
- **Foil gauges** are durable but give tiny signals. **Semiconductor gauges** give about 70 times more signal but break more easily under overload.

## 10. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Structural length index | $Q_L = L/\sqrt[3]{W}$, with $L = \sum (a_{i-1} + d_i)$ |
| Manipulability | $w = \sqrt{\det(JJ^{T})}$ |
| Inertia ellipsoid | $X^{T}M_xX = 1$ |
| Grübler's formula | $F = 6(l - n - 1) + \sum f_i$ |
| Gear ratio | $\dot{\theta}_o = \dot{\theta}_i/\eta$, $\tau_o = \eta\tau_i$ |
| Series stiffness | $1/k = 1/k_1 + 1/k_2$ |
| Stiffness through a reduction | $k_o = \eta^2 k_i$ |

Source: book Ch. 8, §8.1–8.9.
