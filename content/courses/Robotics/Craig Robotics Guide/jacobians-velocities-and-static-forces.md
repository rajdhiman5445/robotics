---
title: "Ch 5: Jacobians, Velocities and Static Forces"
description: Linear and angular velocity of rigid bodies, velocity and force propagation along the arm, the Jacobian, singularities, and the velocity-force duality.
order: 5
tags:
  - robotics
  - craig
  - jacobian
  - singularities
  - statics
---

## 1. What this chapter adds

Chapters 3 and 4 were static geometry. Now the arm moves, and touches things:

- **Velocities:** how do joint rates map to the velocity of the tool?
- **Static forces:** which joint torques hold a given force and moment at the tool?

Both are answered by the same matrix, the **Jacobian**, and both lose a direction at a **singularity**.

## 2. Notation for time-varying position and orientation

### 2.1 Linear velocity

The velocity of point $Q$ relative to $\{B\}$, written in $\{B\}$:

$$
{}^{B}V_Q = \frac{d}{dt}\,{}^{B}Q = \lim_{\Delta t\to0}\frac{{}^{B}Q(t+\Delta t) - {}^{B}Q(t)}{\Delta t}.
$$

A velocity can be **computed relative to** one frame and **expressed in** another: ${}^{A}({}^{B}V_Q) = {}^{A}_{B}R\,{}^{B}V_Q$. When both frames are the same, the outer superscript is dropped.

Shorthand: $v_C = {}^{U}V_{CORG}$ is the velocity of frame $\{C\}$'s origin relative to the universe frame, and ${}^{A}v_C$ is that velocity expressed in $\{A\}$.

### 2.2 Angular velocity

${}^{A}\Omega_B$ is the rotation of frame $\{B\}$ relative to $\{A\}$. Its **direction** is the instantaneous axis of rotation and its **magnitude** is the rate of rotation. Likewise $\omega_C = {}^{U}\Omega_C$.

## 3. Velocity of a point in a moving frame

**Translation only** (orientations fixed):

$$
{}^{A}V_Q = {}^{A}V_{BORG} + {}^{A}_{B}R\,{}^{B}V_Q .
$$

**Rotation only**, coincident origins, with $Q$ fixed in $\{B\}$:

$$
{}^{A}V_Q = {}^{A}\Omega_B \times {}^{A}_{B}R\,{}^{B}Q .
$$

**General case:** the frame translates and rotates while $Q$ also moves within $\{B\}$:

$$
{}^{A}V_Q = {}^{A}V_{BORG} + {}^{A}_{B}R\,{}^{B}V_Q + {}^{A}\Omega_B \times {}^{A}_{B}R\,{}^{B}Q .
$$

## 4. More on angular velocity

### 4.1 Derivative of a rotation matrix

Differentiate $R R^{T} = I$ to get $\dot{R}R^{T} + R\dot{R}^{T} = 0$. So $S = \dot{R}R^{T}$ satisfies $S + S^{T} = 0$: it is **skew-symmetric**, with only three independent entries.

$$
\dot{R} = S R,
\qquad
S = \begin{bmatrix} 0 & -\Omega_z & \Omega_y \\ \Omega_z & 0 & -\Omega_x \\ -\Omega_y & \Omega_x & 0 \end{bmatrix},
\qquad
S P = \Omega \times P .
$$

$S$ is the **angular-velocity matrix**, and $\Omega = [\Omega_x\ \Omega_y\ \Omega_z]^{T}$ is the **angular-velocity vector**. This explains the cross product in §3: ${}^{A}V_Q = {}^{A}_{B}\dot{R}\,{}^{B}Q = S\,{}^{A}Q = {}^{A}\Omega_B \times {}^{A}Q$.

### 4.2 Physical meaning

Differentiating the angle-axis formula $R_K(\theta)$ with respect to time, at $\theta = 0$, gives $\Omega = \dot{\theta}\hat{K}$: a rotation rate about an axis. Angular velocities of bodies in a chain **add as vectors** (once expressed in one frame):

$$
{}^{A}\Omega_C = {}^{A}\Omega_B + {}^{A}_{B}R\,{}^{B}\Omega_C .
$$

### 4.3 Angular velocity is not the derivative of the angles

Rates of Euler angles, fixed angles or Euler parameters are **not** the components of $\Omega$. They are related by a configuration-dependent matrix: $\Omega = E(\Theta)\dot{\Theta}$, where $\Theta$ is the chosen angle set. $E$ becomes singular exactly where the angle set is degenerate.

## 5. Velocity propagation from link to link

Treat each link as a rigid body with a linear velocity of its frame's origin, $v_i$, and an angular velocity $\omega_i$. Start at the base ($v_0 = \omega_0 = 0$) and move outward, one link at a time. Everything is written in the link's own frame.

**Revolute joint $i+1$** (rotates about $\hat{Z}_{i+1}$):

$$
{}^{i+1}\omega_{i+1} = {}^{i+1}_{i}R\,{}^{i}\omega_i + \dot{\theta}_{i+1}\,{}^{i+1}\hat{Z}_{i+1},
$$

$$
{}^{i+1}v_{i+1} = {}^{i+1}_{i}R\left({}^{i}v_i + {}^{i}\omega_i \times {}^{i}P_{i+1}\right).
$$

**Prismatic joint $i+1$** (slides along $\hat{Z}_{i+1}$):

$$
{}^{i+1}\omega_{i+1} = {}^{i+1}_{i}R\,{}^{i}\omega_i,
$$

$$
{}^{i+1}v_{i+1} = {}^{i+1}_{i}R\left({}^{i}v_i + {}^{i}\omega_i \times {}^{i}P_{i+1}\right) + \dot{d}_{i+1}\,{}^{i+1}\hat{Z}_{i+1}.
$$

Here ${}^{i+1}\hat{Z}_{i+1} = [0\ 0\ 1]^{T}$, and ${}^{i}P_{i+1}$ is the fourth column of ${}^{i}_{i+1}T$. To get the tool velocity in base coordinates, rotate at the end: ${}^{0}v_N = {}^{0}_{N}R\,{}^{N}v_N$.

## 6. Jacobians

### 6.1 Definition

For any vector function $Y = F(X)$ of $n$ variables, the Jacobian is the matrix of partial derivatives:

$$
\delta Y = \frac{\partial F}{\partial X}\,\delta X = J(X)\,\delta X,
\qquad
\dot{Y} = J(X)\,\dot{X}.
$$

It is a **time-varying linear map**: linear in the rates, but with entries that change with the configuration.

### 6.2 The manipulator Jacobian

For a manipulator, it maps joint rates to the stacked **Cartesian velocity vector** of the end-effector:

$$
{}^{0}\nu = \begin{bmatrix} {}^{0}v \\ {}^{0}\omega \end{bmatrix} = {}^{0}J(\Theta)\,\dot{\Theta}.
$$

For 6 joints, $J$ is $6\times6$: three rows for linear velocity, three for angular. In general it is $6 \times n$. The leading superscript is the frame the result is expressed in.

**Two ways to get it:**

1. Run the velocity propagation of §5 symbolically and read off the coefficients of each $\dot{\theta}_i$.
2. Differentiate the forward-kinematics position directly (this gives the linear-velocity rows).

**Changing the frame** of a Jacobian:

$$
{}^{A}J(\Theta) = \begin{bmatrix} {}^{A}_{B}R & 0 \\ 0 & {}^{A}_{B}R \end{bmatrix} {}^{B}J(\Theta).
$$

### 6.3 Example: two-link planar arm

Propagating velocities to frame $\{3\}$ at the tip, or differentiating $x = l_1c_1 + l_2c_{12}$ and $y = l_1s_1 + l_2s_{12}$, gives (linear rows only):

$$
{}^{3}J(\Theta) = \begin{bmatrix} l_1 s_2 & 0 \\ l_1 c_2 + l_2 & l_2 \end{bmatrix},
\qquad
{}^{0}J(\Theta) = \begin{bmatrix} -l_1 s_1 - l_2 s_{12} & -l_2 s_{12} \\ l_1 c_1 + l_2 c_{12} & l_2 c_{12} \end{bmatrix}.
$$

## 7. Singularities

### 7.1 Inverting the Jacobian

To move the tool at a desired Cartesian velocity (Cartesian control), invert:

$$
\dot{\Theta} = J^{-1}(\Theta)\,\nu .
$$

This fails where $J$ is singular:

$$
\det J(\Theta) = 0 .
$$

These configurations are **singularities**. At one, the arm has lost one or more DOF in Cartesian space: there is a direction it cannot move in, however fast the joints turn. Near one, $J^{-1}$ demands very large joint rates for an ordinary Cartesian velocity.

### 7.2 Two kinds

- **Workspace-boundary singularities:** the arm is fully stretched out or folded back, so the tool is at the edge of the reachable workspace.
- **Workspace-interior singularities:** two or more joint axes line up inside the workspace. Example: the PUMA wrist at $\theta_5 = 0$, where axes 4 and 6 coincide.

### 7.3 Two-link example

$$
\det {}^{3}J = l_1 l_2 s_2 = 0
\quad\Longleftrightarrow\quad
\theta_2 = 0° \text{ or } 180°,
$$

the arm stretched straight or folded back. Moving the tip at unit speed along $\hat{X}_0$ requires

$$
\dot{\theta}_1 = \frac{c_{12}}{l_1 s_2},
\qquad
\dot{\theta}_2 = -\frac{c_{12}}{l_1 s_2} - \frac{c_1}{l_2 s_2},
$$

which blow up as $s_2 \to 0$.

## 8. Static forces in manipulators

### 8.1 Force and moment propagation

With the arm held still, balance forces and moments on each link, starting at the **tool** and moving **inward**. Let $f_i$ be the force and $n_i$ the moment that link $i-1$ exerts on link $i$. With gravity ignored:

$$
{}^{i}f_i = {}^{i}_{i+1}R\,{}^{i+1}f_{i+1},
$$

$$
{}^{i}n_i = {}^{i}_{i+1}R\,{}^{i+1}n_{i+1} + {}^{i}P_{i+1} \times {}^{i}f_i .
$$

The boundary condition is the force and moment the tool applies to the environment, ${}^{N+1}f_{N+1}$ and ${}^{N+1}n_{N+1}$.

### 8.2 Joint torques

The actuator only has to supply the component along its own joint axis; the structure carries the rest:

$$
\tau_i = {}^{i}n_i^{T}\,{}^{i}\hat{Z}_i \quad\text{(revolute)},
\qquad
\tau_i = {}^{i}f_i^{T}\,{}^{i}\hat{Z}_i \quad\text{(prismatic)}.
$$

## 9. Jacobians in the force domain

By the **principle of virtual work**, the work done by the tool force equals the work done by the joint torques for any small displacement:

$$
\mathcal{F}^{T}\delta X = \tau^{T}\delta\Theta,
\qquad
\delta X = J\,\delta\Theta
\quad\Longrightarrow\quad
\tau = J^{T}\mathcal{F}.
$$

Here $\mathcal{F} = [F^{T}\ N^{T}]^{T}$ is the $6\times1$ force-moment vector, expressed in the same frame as $J$: $\tau = {}^{0}J^{T}\,{}^{0}\mathcal{F}$.

**Duality.** The transpose of the velocity Jacobian maps forces. At a singularity, there are directions the tool can't move in (velocity side), and a force in such a direction is resisted by the structure with zero joint torque (force side).

## 10. Cartesian transformation of velocities and forces

A $6\times1$ velocity or force vector seen in one frame can be described in another frame rigidly attached to the same body.

**Velocities:**

$$
\begin{bmatrix} {}^{B}v_B \\ {}^{B}\omega_B \end{bmatrix}
=
\begin{bmatrix} {}^{B}_{A}R & -{}^{B}_{A}R\,{}^{A}P_{BORG}\times \\ 0 & {}^{B}_{A}R \end{bmatrix}
\begin{bmatrix} {}^{A}v_A \\ {}^{A}\omega_A \end{bmatrix},
\qquad
{}^{B}\nu_B = {}^{B}_{A}T_v\,{}^{A}\nu_A .
$$

Here $P\times$ is the skew-symmetric cross-product matrix of $P$. This comes from ${}^{B}v_B = {}^{B}_{A}R\,({}^{A}v_A + {}^{A}\omega_A \times {}^{A}P_{BORG})$ and ${}^{B}\omega_B = {}^{B}_{A}R\,{}^{A}\omega_A$.

**Forces:**

$$
\begin{bmatrix} {}^{A}F_A \\ {}^{A}N_A \end{bmatrix}
=
\begin{bmatrix} {}^{A}_{B}R & 0 \\ {}^{A}P_{BORG}\times\,{}^{A}_{B}R & {}^{A}_{B}R \end{bmatrix}
\begin{bmatrix} {}^{B}F_B \\ {}^{B}N_B \end{bmatrix},
\qquad
{}^{A}\mathcal{F}_A = {}^{A}_{B}T_f\,{}^{B}\mathcal{F}_B .
$$

The two are related by a transpose: ${}^{A}_{B}T_f = {}^{B}_{A}T_v^{T}$. A typical use: a force sensor mounted at the wrist reports forces in its own frame, and we want them at the tool tip.

## 11. Common mistakes

> **Common mistake:** treating Euler-angle rates as an angular velocity. They are related by a configuration-dependent matrix, not equal.

> **Common mistake:** using $\tau = J^{T}\mathcal{F}$ with $J$ and $\mathcal{F}$ expressed in different frames.

> **Common mistake:** thinking a singular arm can't reach the point. It can be at the point; it just can't move or push in certain directions from there.

## 12. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Rotation-matrix derivative | $\dot{R} = SR$, with $S$ skew-symmetric |
| Angular velocity, revolute | ${}^{i+1}\omega_{i+1} = {}^{i+1}_{i}R\,{}^{i}\omega_i + \dot{\theta}_{i+1}\hat{Z}$ |
| Linear velocity | ${}^{i+1}v_{i+1} = {}^{i+1}_{i}R\,({}^{i}v_i + {}^{i}\omega_i \times {}^{i}P_{i+1})$ |
| Jacobian | $\nu = J(\Theta)\dot{\Theta}$ |
| Singularity | $\det J(\Theta) = 0$ |
| Force propagation | ${}^{i}n_i = {}^{i}_{i+1}R\,{}^{i+1}n_{i+1} + {}^{i}P_{i+1} \times {}^{i}f_i$ |
| Joint torque, revolute | $\tau_i = {}^{i}n_i^{T}\,{}^{i}\hat{Z}_i$ |
| Statics | $\tau = J^{T}\mathcal{F}$ |

Source: book Ch. 5, §5.1–5.11.
