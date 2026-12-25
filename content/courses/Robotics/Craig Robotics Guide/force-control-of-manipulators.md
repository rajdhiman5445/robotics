---
title: "Ch 11: Force Control of Manipulators"
description: Why contact tasks need force control, natural and artificial constraints, force control of a mass-spring system, the hybrid position/force controller, and the compliance and impedance schemes used in industry.
order: 11
tags:
  - robotics
  - craig
  - force-control
  - hybrid-control
  - compliance
---

## 1. Why force control?

Position control is right in free space. But when the tool **touches** something stiff, tiny position errors cause huge contact forces. A sponge on a window can be handled by position control, because the sponge's compliance absorbs the errors; a rigid scraper on glass cannot, and will either lose contact or break something.

Assembly is the motivating application. Mating parts needs **relative** precision higher than most robots' absolute accuracy. Because small relative position errors create large forces between stiff parts, **sensing and controlling the contact force** can raise the effective precision dramatically.

The book notes that the methods here (especially hybrid control) were mostly **not yet in industrial use**; the concepts, however, carry over to any force-control method.

## 2. A framework for partially constrained tasks

### 2.1 Natural constraints

Consider only contact forces (a quasi-static analysis, ignoring gravity and most friction). Each contact situation defines a **generalized surface**:

- **along its normals**, the tool can't move: these are **natural position constraints**;
- **along its tangents** (if frictionless), the tool can't apply force: these are **natural force constraints**.

They arise from the geometry and mechanics of the contact, not from what we want to do. They are written in a task-specific **constraint frame** $\{C\}$, which may be fixed in the environment or move with the tool.

### 2.2 Artificial constraints

The user specifies the task with **artificial constraints**: desired positions (velocities) or forces. They must be **complementary** to the natural ones:

- where there is a natural **position** constraint, specify an artificial **force** constraint;
- where there is a natural **force** constraint, specify an artificial **position** constraint.

So each of the 6 DOF in $\{C\}$ is, at every instant, either position-controlled or force-controlled, never both.

**Examples:**

- **Turning a crank** ($\{C\}$ moves with the crank): the radial direction is a natural position constraint, so we command a force there (often zero); along the tangent we command a velocity.
- **Turning a screw** ($\{C\}$ at the screwdriver tip): the force along the slot is naturally zero, since the driver would slip out; we command rotation about the screw axis and a pushing force along it.

### 2.3 Tasks as sequences of contact states

A task is broken into **subtasks**, each with a fixed set of natural constraints. **Peg-in-hole:**

1. **Free space:** all natural constraints are force constraints (zero), so we command a full position trajectory: approach the surface at $v_{\mathrm{approach}}$ along $\hat{Z}_C$.
2. **On the surface:** the peg can't move along $\hat{Z}_C$ or tilt; we command a small contact force $f_{\mathrm{contact}}$ along $\hat{Z}_C$ while sliding at $v_{\mathrm{slide}}$ to find the hole.
3. **In the hole:** natural position constraints now act sideways; we command insertion at $v_{\mathrm{insert}}$.
4. **Bottomed out:** detected by force.

**Transitions are detected by watching the uncontrolled variable.** While controlling force along $\hat{Z}_C$ (state 2), we monitor velocity along $\hat{Z}_C$: a sudden motion means the peg dropped into the hole. While controlling position (state 3), we watch for a rising force.

The two extremes: in free space every natural constraint is a force constraint (pure position control). Rigidly clamped, every natural constraint is a position constraint (pure force control). Real tasks are mixtures: **hybrid control**.

## 3. Force control of a mass-spring system

Model the environment as a **spring** of stiffness $k_e$, and the manipulator as a mass $m$, with an unknown disturbance $f_{\mathrm{dist}}$ (unmodelled friction or gear cogging):

$$
f = m\ddot{x} + k_e x + f_{\mathrm{dist}}.
$$

The force on the environment is $f_e = k_e x$, so in terms of the controlled variable:

$$
f = m k_e^{-1}\ddot{f}_e + f_e + f_{\mathrm{dist}}.
$$

The partitioned force-control law, with force error $e_f = f_d - f_e$:

$$
f = m k_e^{-1}\left[\ddot{f}_d + k_{vf}\dot{e}_f + k_{pf}e_f\right] + f_e + f_{\mathrm{dist}},
$$

which would give $\ddot{e}_f + k_{vf}\dot{e}_f + k_{pf}e_f = 0$. But $f_{\mathrm{dist}}$ is unknown, so it can't be used. Two choices, with $\alpha = m k_{pf}/k_e$ the effective force-feedback gain:

| Choice of the last term | Steady-state force error |
| --- | --- |
| Use $f_e$, drop $f_{\mathrm{dist}}$ | $e_f = f_{\mathrm{dist}}/\alpha$ |
| Use $f_d$ in place of $f_e + f_{\mathrm{dist}}$ | $e_f = f_{\mathrm{dist}}/(1 + \alpha)$ |

When the environment is **stiff**, $\alpha$ is small, so the second choice is much better.

**Practical version.** Desired forces are usually constant ($\dot{f}_d = \ddot{f}_d = 0$), and measured forces are noisy, so don't differentiate them. Instead use $\dot{f}_e = k_e\dot{x}$, since velocity is measured well:

$$
f = m k_e^{-1}\left[k_{pf}e_f - k_{vf}\dot{x}\right] + f_d .
$$

Read this as: **the force error sets a velocity command for an inner velocity loop.** An integral term is often added. The remaining difficulty is that $k_e$ is usually unknown and varies; gains are chosen assuming a high $k_e$ and made robust to variations.

## 4. The hybrid position/force controller

### 4.1 The ideal case: a Cartesian arm aligned with the constraint frame

For a 3-DOF Cartesian arm whose joints line up with $\{C\}$, touching a surface with normal $\hat{Y}_C$: control joints 1 and 3 ($X$ and $Z$) with the Chapter 9 **position** servo, and joint 2 ($Y$) with the **force** servo.

To change modes freely, supply **both** a full position trajectory and a full force trajectory, and pick which component of each to use with **selection matrices**:

- $S$ is diagonal with ones where **position** control is active.
- $S'$ is the complement, $S' = I - S$, with ones where **force** control is active.

For the surface with normal $\hat{Y}_C$:

$$
S = \begin{bmatrix} 1 & 0 & 0 \\ 0 & 0 & 0 \\ 0 & 0 & 1 \end{bmatrix},
\qquad
S' = \begin{bmatrix} 0 & 0 & 0 \\ 0 & 1 & 0 \\ 0 & 0 & 0 \end{bmatrix}.
$$

Position errors along force-controlled directions are ignored, and vice versa.

### 4.2 A general manipulator

Use the **Cartesian decoupling** of Chapter 10, written in the constraint frame $\{C\}$. Through the model, the arm appears as a set of **independent unit masses**, one per Cartesian DOF of $\{C\}$, exactly like the ideal Cartesian arm. Then:

1. Compute the kinematics, Jacobian and dynamics **in $\{C\}$**, and transform the sensed forces into $\{C\}$.
2. Form the position errors and force errors in $\{C\}$.
3. Select with $S$ and $S'$, compute the unit-mass commands for each direction, and add them.
4. Apply the Cartesian model terms and map to joint torques with $J^{T}$.

In outline:

$$
\tau = J^{T}(\Theta)\left[M_x(\Theta)\left(S\,\mathcal{F}'_{\mathrm{pos}} + S'\,\mathcal{F}'_{\mathrm{force}}\right) + V_x(\Theta, \dot{\Theta}) + G_x(\Theta)\right].
$$

(Velocity feedback is omitted here, as in the book's diagram.)

## 5. Impedance between the two extremes

- An ideal **position** servo is **infinitely stiff**: it rejects all force disturbances.
- An ideal **force** servo has **zero stiffness**: it holds the force whatever the position disturbance.

In between, we can control the tool's **mechanical impedance**: its stiffness (and damping). A good rule is to make the servo stiffness roughly the **inverse** of the environment's: stiff in free space, soft against stiff surfaces, moderate for springy or plastic parts. In the hybrid framework this is done by **lowering the position gain** along a direction of $\{C\}$, and lowering the velocity gain with it to stay critically damped.

## 6. Industrial practice

True hybrid force control wasn't used in industry because of heavy computation, inaccurate dynamic models, a lack of rugged force sensors, and the difficulty for users of specifying force strategies. What is used instead:

### 6.1 Passive compliance

Very stiff arms with stiff servos jam or damage parts during assembly. Successful early assembly worked thanks to compliance in the parts, fixtures or arm. So compliance is designed in on purpose: the **remote center compliance (RCC)** device (Draper Laboratory) is a 6-DOF spring between the wrist and the end-effector, with stiffnesses chosen so that parts self-align instead of jamming. It is passive, so its compliance is fixed.

### 6.2 Compliance through softened servo gains (stiffness control)

Make the tool **behave like a 6-DOF spring** with a diagonal Cartesian stiffness $K_{px}$ (three linear and three torsional stiffnesses):

$$
\mathcal{F} = K_{px}\,\delta\mathcal{X}.
$$

With $\delta\mathcal{X} = J\,\delta\Theta$ and $\tau = J^{T}\mathcal{F}$:

$$
\tau = J^{T}(\Theta)\,K_{px}\,J(\Theta)\,\delta\Theta .
$$

So, instead of the usual joint servo $\tau = K_pE + K_v\dot{E}$, use

$$
\tau = J^{T}(\Theta)\,K_{px}\,J(\Theta)\,E + K_v\dot{E}.
$$

The Jacobian transforms a Cartesian stiffness into the equivalent **joint-space stiffness** (this is Salisbury's stiffness-control idea). Some industrial robots use softened gains this way for grinding, where contact must be kept but delicate force control isn't needed.

### 6.3 Force sensing without force control

- **Guarded move:** move under position control until a force threshold is felt, then stop.
- **Weighing** a grasped object, to check that the right part was picked up.

Some commercial robots offer both.

## 7. Common mistakes

> **Common mistake:** trying to control position and force in the same direction. Along any direction of $\{C\}$ you can control one or the other; the natural constraints decide which.

> **Common mistake:** differentiating a measured force signal. It is noisy; use $\dot{f}_e = k_e\dot{x}$ from the measured velocity instead.

> **Common mistake:** assuming one constraint frame and one $S$ for a whole task. Contact states change, and each needs its own artificial constraints.

## 8. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Environment as a spring | $f_e = k_e x$ |
| Plant, in force terms | $f = mk_e^{-1}\ddot{f}_e + f_e + f_{\mathrm{dist}}$ |
| Practical force law | $f = mk_e^{-1}(k_{pf}e_f - k_{vf}\dot{x}) + f_d$ |
| Steady error, using the desired force | $e_f = f_{\mathrm{dist}}/(1 + \alpha)$, with $\alpha = mk_{pf}/k_e$ |
| Selection | $S$ for position, $S' = I - S$ for force |
| Stiffness control | $\tau = J^{T}K_{px}JE + K_v\dot{E}$ |

Source: book Ch. 11, §11.1–11.7.
