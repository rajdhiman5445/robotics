---
title: "Ch 4: Inverse Manipulator Kinematics"
description: Solvability, workspace, multiple solutions, algebraic and geometric solutions, Pieper's method, the PUMA 560 solution, and accuracy versus repeatability.
order: 4
tags:
  - robotics
  - craig
  - kinematics
  - inverse-kinematics
---

## 1. The problem

**Inverse kinematics (IK):** given the desired position and orientation of the tool relative to the station, find **every** set of joint angles that achieves it.

The pipeline is:

1. Convert the goal into the wrist frame relative to the base, ${}^{B}_{W}T$ (§7).
2. Solve ${}^{0}_{N}T(\theta) = {}^{B}_{W}T$ for the joint variables $\theta$.

For a 6-DOF arm, the matrix equation gives 12 equations, of which only 6 are independent: the 9 rotation entries carry 3 DOF, plus 3 position entries. The equations are **nonlinear** (sines and cosines of the unknowns), so there's no general algorithm like Gaussian elimination.

## 2. Solvability

### 2.1 Existence: the workspace

A solution exists only if the goal is in the **workspace**.

- **Dexterous workspace:** points the end-effector can reach with **every** orientation.
- **Reachable workspace:** points it can reach with **at least one** orientation. The dexterous workspace is a subset of it.

For a planar two-link arm with $l_1 \ge l_2$, the reachable workspace is the ring $l_1 - l_2 \le r \le l_1 + l_2$. If $l_1 = l_2$ the dexterous workspace is the single point at the origin; otherwise it is empty.

Moving the tool point (the tool frame) changes the workspace. Joint limits shrink it. With fewer than 6 DOF, the arm can't reach general 6-DOF goals at all (§3).

### 2.2 Multiple solutions

A goal can often be reached in several ways: a planar arm's "elbow up" and "elbow down". The system must pick one, usually the **closest** to the current configuration, weighting small joints more cheaply than big ones, while also considering obstacles.

The number of solutions depends on how many link parameters are non-zero. For a 6R arm:

| Link lengths | Maximum number of solutions |
| --- | --- |
| $a_1 = a_3 = a_5 = 0$ | $\le 4$ |
| $a_3 = a_5 = 0$ | $\le 8$ |
| $a_3 = 0$ | $\le 16$ |
| all $a_i \ne 0$ | $\le 16$ |

So a fully general 6R arm can have **up to 16** solutions. The PUMA 560 has **up to 8**.

### 2.3 Method of solution

A manipulator is **solvable** if there is an algorithm that finds **all** the solutions for a given pose. Iterative numerical methods that might miss some solutions don't count.

- **Closed-form solutions** are analytic, either **algebraic** or **geometric**. They are fast, give all the solutions, and are what industrial controllers use.
- **Numerical solutions** are iterative and much slower.

Key results:

- Every 6-DOF serial chain with revolute and prismatic joints is solvable, but in general only numerically.
- A **sufficient** condition for a closed-form solution of a 6-revolute arm: **three neighbouring joint axes intersect at a point**. Almost every industrial arm is designed this way, with three intersecting wrist axes, precisely so that it can be solved analytically.

## 3. Arms with fewer than six DOF

An arm with $n < 6$ joints can reach only an $n$-dimensional **subspace** of goal poses. Describing that subspace is part of solving the arm. For example, a planar two-link arm's tool frame always has its $Z$ axis normal to the plane, so its subspace is $\{(x, y)\}$ with an orientation that follows from them.

For a general goal, first **project** it onto the reachable subspace: find the "nearest" reachable pose, then solve for that. The Yasukawa Motoman (5 DOF) example in §6.1 does exactly this.

## 4. Algebraic vs. geometric solution: the planar 3-link arm

Goal: wrist position $(x, y)$ and orientation $\phi$ (so $\phi = \theta_1 + \theta_2 + \theta_3$). From Chapter 3's forward kinematics, $x = l_1c_1 + l_2c_{12}$ and $y = l_1s_1 + l_2s_{12}$.

### 4.1 Algebraic solution

Square and add the position equations:

$$
x^2 + y^2 = l_1^2 + l_2^2 + 2l_1l_2c_2
\quad\Longrightarrow\quad
c_2 = \frac{x^2 + y^2 - l_1^2 - l_2^2}{2l_1l_2}.
$$

A solution exists only if $-1 \le c_2 \le 1$. Then

$$
s_2 = \pm\sqrt{1 - c_2^2},
\qquad
\theta_2 = \operatorname{Atan2}(s_2, c_2).
$$

The sign choice is the elbow-up versus elbow-down solution. Next, define $k_1 = l_1 + l_2c_2$ and $k_2 = l_2s_2$, so that $x = k_1c_1 - k_2s_1$ and $y = k_1s_1 + k_2c_1$. Then

$$
\theta_1 = \operatorname{Atan2}(y, x) - \operatorname{Atan2}(k_2, k_1),
\qquad
\theta_3 = \phi - \theta_1 - \theta_2 .
$$

### 4.2 Geometric solution

Treat the arm as a triangle with sides $l_1$, $l_2$ and $\sqrt{x^2+y^2}$. The law of cosines gives the same $c_2$ (using $\cos(180° + \theta_2) = -c_2$). For $\theta_1$, let

$$
\beta = \operatorname{Atan2}(y, x),
\qquad
\cos\psi = \frac{x^2 + y^2 + l_1^2 - l_2^2}{2l_1\sqrt{x^2+y^2}},
$$

with $0 \le \psi \le 180°$. Then $\theta_1 = \beta - \psi$ when $\theta_2 > 0$, and $\theta_1 = \beta + \psi$ when $\theta_2 < 0$.

### 4.3 Useful algebraic tools

**Tangent of the half angle.** The substitution

$$
u = \tan\frac{\theta}{2},
\qquad
\cos\theta = \frac{1-u^2}{1+u^2},
\qquad
\sin\theta = \frac{2u}{1+u^2}
$$

turns a transcendental equation into a **polynomial** in $u$. This is how IK reduces to polynomials (book §4.5).

**The equation $a\cos\theta + b\sin\theta = c$** appears constantly. Its solutions are

$$
\theta = 2\tan^{-1}\!\left(\frac{b \pm \sqrt{b^2 + a^2 - c^2}}{a + c}\right),
$$

real only when $a^2 + b^2 \ge c^2$. If $a + c = 0$, then $\theta = 180°$. Equivalently, $\theta = \operatorname{Atan2}(b, a) \pm \operatorname{Atan2}\!\left(\sqrt{a^2+b^2-c^2},\ c\right)$.

Appendix C of the book lists closed forms for other recurring equations, such as $\sin\theta = a$ and pairs of equations in $\sin\theta$ and $\cos\theta$.

## 5. Pieper's solution: three intersecting axes

If the **last three axes intersect** at one point (a spherical wrist), the origins of frames $\{4\}$, $\{5\}$ and $\{6\}$ all sit at that point. The position of this **wrist point** depends only on $\theta_1, \theta_2, \theta_3$:

$$
{}^{0}P_{4ORG} = {}^{0}_{1}T\,{}^{1}_{2}T\,{}^{2}_{3}T\,{}^{3}P_{4ORG}.
$$

This **decouples** the problem:

1. **Position:** solve the wrist-point equation for $\theta_1, \theta_2, \theta_3$. Squaring and adding reduces it to a polynomial of at most degree 4 in the half-angle variable.
2. **Orientation:** with the first three angles known, compute ${}^{0}_{3}R$, then the wrist must provide

$$
{}^{3}_{6}R = {}^{0}_{3}R^{T}\;{}^{0}_{6}R,
$$

which is solved for $\theta_4, \theta_5, \theta_6$ like a set of Euler angles (Chapter 2).

## 6. Example: the PUMA 560

With the Chapter 3 parameters and goal ${}^{0}_{6}T = \begin{bmatrix} r_{ij} & p \end{bmatrix}$, the book solves by premultiplying both sides by the inverse of ${}^{0}_{1}T$ and matching elements whose right-hand sides are simple.

**Joint 1:**

$$
\theta_1 = \operatorname{Atan2}(p_y, p_x) - \operatorname{Atan2}\!\left(d_3,\ \pm\sqrt{p_x^2 + p_y^2 - d_3^2}\right).
$$

**Joint 3**, with $K = \dfrac{p_x^2 + p_y^2 + p_z^2 - a_2^2 - a_3^2 - d_3^2 - d_4^2}{2a_2}$:

$$
\theta_3 = \operatorname{Atan2}(a_3, d_4) - \operatorname{Atan2}\!\left(K,\ \pm\sqrt{a_3^2 + d_4^2 - K^2}\right).
$$

**Joint 2**, through $\theta_{23} = \theta_2 + \theta_3$:

$$
\theta_{23} = \operatorname{Atan2}\!\big[(-a_3 - a_2c_3)p_z + (c_1p_x + s_1p_y)(a_2s_3 - d_4),\ (-d_4 + a_2s_3)p_z + (c_1p_x + s_1p_y)(a_2c_3 + a_3)\big],
$$

$$
\theta_2 = \theta_{23} - \theta_3 .
$$

**Joints 4–6** come from the orientation, by matching the elements of ${}^{3}_{6}R$:

$$
\theta_4 = \operatorname{Atan2}\!\left(-r_{13}s_1 + r_{23}c_1,\ -r_{13}c_1c_{23} - r_{23}s_1c_{23} + r_{33}s_{23}\right),
$$

then $\theta_5$ and $\theta_6$ from the remaining elements in the same way. When $\theta_5 = 0$, axes 4 and 6 line up: the arm is at a **wrist singularity**, and only $\theta_4 + \theta_6$ is determined. The usual choice is to keep $\theta_4$ at its current value.

**Eight solutions.** The two signs in $\theta_1$ and in $\theta_3$ give **4 arm solutions** (left or right shoulder, elbow up or down). Each has a second, **flipped wrist**:

$$
\theta_4' = \theta_4 + 180°,
\qquad
\theta_5' = -\theta_5,
\qquad
\theta_6' = \theta_6 + 180°.
$$

Joint limits typically rule out some of the eight.

### 6.1 The Yasukawa Motoman L-3 (5 DOF)

Because it has 5 joints, a general goal must first be projected onto its reachable subspace. The book does this by rotating the goal's orientation so that it lies in the plane the arm can reach, then solving the remaining equations. It is the worked example of §3's idea.

## 7. Standard frames and SOLVE

The goal is usually given as $\{G\}$ relative to the station. Before running IK, compute the required wrist frame, so that the tool frame lands on the goal:

$$
{}^{B}_{W}T = {}^{B}_{S}T\;{}^{S}_{G}T\;{}^{W}_{T}T^{-1}.
$$

The function that does this and then runs IK is often called `SOLVE`. It is the inverse of Chapter 3's `WHERE`.

## 8. Repeatability and accuracy

- **Taught point:** the arm is moved there physically, and the joint values are recorded. Playing it back needs no IK.
- **Computed point:** given in Cartesian coordinates (from a vision system or CAD), it needs IK.

| Property | Meaning | Depends on |
| --- | --- | --- |
| **Repeatability** | How precisely the arm returns to a taught point | Joint sensors, mechanism |
| **Accuracy** | How precisely it reaches a computed point | Repeatability **and** correct kinematic parameters |

Accuracy is bounded by repeatability and is usually much worse, because the real DH parameters differ slightly from the nominal ones. **Calibration** estimates the real parameters of a particular robot to improve its accuracy. Designs whose IK has a closed form and whose parameters are easy to measure calibrate more easily.

## 9. Computational considerations

- Closed-form IK runs at the servo rate on a controller and is preferred over iterative methods.
- Compute shared sub-expressions once; use **Atan2** rather than inverse cosines for accuracy.
- Lookup tables and approximations can speed up trig functions.

## 10. Common mistakes

> **Common mistake:** returning one solution and calling it "the" solution. IK is defined as finding all the solutions; choosing one is a separate step.

> **Common mistake:** solving for $\theta$ from $\cos\theta$ alone with $\cos^{-1}$. It returns only one of the two angles and is inaccurate near $0°$ and $180°$. Compute both $\sin\theta$ and $\cos\theta$ and use $\operatorname{Atan2}$.

> **Common mistake:** forgetting the existence check. If $\lvert c_2 \rvert > 1$ or a square root's argument is negative, the goal is outside the workspace.

## 11. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Planar elbow angle | $c_2 = (x^2 + y^2 - l_1^2 - l_2^2)/(2l_1l_2)$ |
| Planar shoulder angle | $\theta_1 = \operatorname{Atan2}(y,x) - \operatorname{Atan2}(k_2,k_1)$ |
| Half-angle substitution | $u = \tan(\theta/2)$ |
| Pieper decoupling | ${}^{3}_{6}R = {}^{0}_{3}R^{T}\,{}^{0}_{6}R$ |
| PUMA wrist flip | $(\theta_4 + 180°,\ -\theta_5,\ \theta_6 + 180°)$ |
| Goal to wrist | ${}^{B}_{W}T = {}^{B}_{S}T\,{}^{S}_{G}T\,{}^{W}_{T}T^{-1}$ |

Source: book Ch. 4, §4.1–4.11, and Appendix C.
