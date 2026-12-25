---
title: "Ch 7: Trajectory Generation"
description: Smooth joint-space trajectories (cubic, quintic, linear with parabolic blends), Cartesian straight-line paths and their problems, and run-time path generation.
order: 7
tags:
  - robotics
  - craig
  - trajectory-generation
  - splines
---

## 1. The problem

A **trajectory** is a time history of position, velocity and acceleration for each degree of freedom. Trajectory generation covers three things:

1. **Specification:** letting the user describe a motion simply (often just a goal, maybe some via points and times) and letting the system fill in the details.
2. **Representation:** how a planned path is stored.
3. **Generation:** computing position, velocity and acceleration at run time, at the **path-update rate**, typically **60 to 2000 Hz**.

## 2. General considerations

- Motions are described as the **tool frame $\{T\}$ moving relative to the station frame $\{S\}$**, from $\{T_{\mathrm{initial}}\}$ to $\{T_{\mathrm{final}}\}$. This decouples the description from any particular robot or tool size, and allows planning relative to a moving station, such as a conveyor.
- **Via points** are intermediate frames (position and orientation) the tool must pass through. **Path points** are the via points plus the start and goal.
- Motions should be **smooth**: continuous with a continuous first derivative, and sometimes a continuous second derivative. Jerky motion causes wear and excites resonances.

## 3. Joint-space schemes

Each path point is converted to joint angles with inverse kinematics. Then each joint gets a smooth function of time, and all joints start and finish together. The motion is cheap to compute and avoids singularity trouble, but the tool's path between points is not a simple shape in space.

### 3.1 Cubic polynomials

A single joint moving from $\theta_0$ to $\theta_f$ in time $t_f$, starting and ending at rest, has four constraints:

$$
\theta(0) = \theta_0,\quad \theta(t_f) = \theta_f,\quad \dot{\theta}(0) = 0,\quad \dot{\theta}(t_f) = 0 .
$$

Four constraints fit a cubic $\theta(t) = a_0 + a_1 t + a_2 t^2 + a_3 t^3$, with

$$
a_0 = \theta_0,\qquad a_1 = 0,\qquad a_2 = \frac{3}{t_f^2}(\theta_f - \theta_0),\qquad a_3 = -\frac{2}{t_f^3}(\theta_f - \theta_0).
$$

Velocity is parabolic and acceleration is linear in time. The acceleration jumps at the start and end.

### 3.2 Cubic polynomials through via points

If the velocities at the ends of a segment are $\dot{\theta}_0$ and $\dot{\theta}_f$ instead of zero:

$$
a_0 = \theta_0,\qquad
a_1 = \dot{\theta}_0,\qquad
a_2 = \frac{3}{t_f^2}(\theta_f - \theta_0) - \frac{2}{t_f}\dot{\theta}_0 - \frac{1}{t_f}\dot{\theta}_f,\qquad
a_3 = -\frac{2}{t_f^3}(\theta_f - \theta_0) + \frac{1}{t_f^2}(\dot{\theta}_f + \dot{\theta}_0).
$$

How the velocity at each via point gets chosen:

1. **The user specifies** a Cartesian velocity there, mapped to joint rates with the inverse Jacobian (impossible at a singularity).
2. **A heuristic:** join the via points with straight lines. If the slope **changes sign** at a via point, use zero velocity; otherwise use the **average** of the two slopes.
3. **Continuous acceleration:** replace the velocity constraints with continuity of velocity and acceleration at each via point. This gives a linear system (a cubic spline).

### 3.3 Higher-order polynomials (quintic)

To also specify the accelerations at the ends, use a quintic $\theta(t) = a_0 + a_1 t + \cdots + a_5 t^5$, with six constraints ($\theta$, $\dot{\theta}$ and $\ddot{\theta}$ at both ends):

$$
a_0 = \theta_0,\qquad a_1 = \dot{\theta}_0,\qquad a_2 = \frac{\ddot{\theta}_0}{2},
$$

$$
a_3 = \frac{20\theta_f - 20\theta_0 - (8\dot{\theta}_f + 12\dot{\theta}_0)t_f - (3\ddot{\theta}_0 - \ddot{\theta}_f)t_f^2}{2t_f^3},
$$

$$
a_4 = \frac{30\theta_0 - 30\theta_f + (14\dot{\theta}_f + 16\dot{\theta}_0)t_f + (3\ddot{\theta}_0 - 2\ddot{\theta}_f)t_f^2}{2t_f^4},
$$

$$
a_5 = \frac{12\theta_f - 12\theta_0 - (6\dot{\theta}_f + 6\dot{\theta}_0)t_f - (\ddot{\theta}_0 - \ddot{\theta}_f)t_f^2}{2t_f^5}.
$$

Through many via points, higher-order splines with continuous derivatives can be built the same way.

### 3.4 Linear function with parabolic blends (LSPB)

A straight line in $\theta(t)$ would have a velocity jump at each end. Fix this by adding **parabolic blends** at the ends, during which acceleration is constant, so velocity changes smoothly. The plot of $\theta(t)$ is a parabola up to the blend time, a straight line through the midpoint, and a mirrored parabola into the goal; the velocity profile is a trapezoid.

For a **symmetric** blend with duration $t_b$ at each end, total time $t_f$, and blend acceleration $\ddot{\theta}$: the velocity at the end of the blend must equal the slope of the line, so

$$
\ddot{\theta}\,t_b = \frac{\theta_h - \theta_b}{t_h - t_b},
\qquad
\theta_b = \theta_0 + \frac{1}{2}\ddot{\theta}\,t_b^2,
$$

where $t_h = t_f/2$ and $\theta_h = (\theta_0 + \theta_f)/2$ are the halfway time and angle. Combining:

$$
\ddot{\theta}\,t_b^2 - \ddot{\theta}\,t_f\,t_b + (\theta_f - \theta_0) = 0
\quad\Longrightarrow\quad
t_b = \frac{t_f}{2} - \frac{\sqrt{\ddot{\theta}^2 t_f^2 - 4\ddot{\theta}(\theta_f - \theta_0)}}{2\ddot{\theta}}.
$$

A real solution needs

$$
\ddot{\theta} \ge \frac{4(\theta_f - \theta_0)}{t_f^2}.
$$

At equality, the linear part shrinks to nothing and the path is two blends. A larger acceleration gives shorter blends; infinite acceleration recovers the plain line.

### 3.5 LSPB through via points

For neighbouring path points $j$, $k$, $l$ with segment durations $t_{djk}$, the user picks an acceleration magnitude $\lvert \ddot{\theta}_k \rvert$ for each blend. For interior points:

$$
\dot{\theta}_{jk} = \frac{\theta_k - \theta_j}{t_{djk}},\qquad
\ddot{\theta}_k = \operatorname{SGN}(\dot{\theta}_{kl} - \dot{\theta}_{jk})\,\lvert \ddot{\theta}_k \rvert,
$$

$$
t_k = \frac{\dot{\theta}_{kl} - \dot{\theta}_{jk}}{\ddot{\theta}_k},\qquad
t_{jk} = t_{djk} - \frac{1}{2}t_j - \frac{1}{2}t_k .
$$

Here $\dot{\theta}_{jk}$ is the velocity on the linear part of segment $jk$, $t_k$ is the blend duration at point $k$, and $t_{jk}$ is the duration of the linear part.

The **first segment** is special, because the whole first blend lies inside it:

$$
\ddot{\theta}_1 = \operatorname{SGN}(\theta_2 - \theta_1)\,\lvert \ddot{\theta}_1 \rvert,\quad
t_1 = t_{d12} - \sqrt{t_{d12}^2 - \frac{2(\theta_2 - \theta_1)}{\ddot{\theta}_1}},\quad
\dot{\theta}_{12} = \frac{\theta_2 - \theta_1}{t_{d12} - \frac{1}{2}t_1},\quad
t_{12} = t_{d12} - t_1 - \frac{1}{2}t_2 .
$$

The **last segment** is handled the same way, mirrored:

$$
\ddot{\theta}_n = \operatorname{SGN}(\theta_{n-1} - \theta_n)\,\lvert \ddot{\theta}_n \rvert,\quad
t_n = t_{d(n-1)n} - \sqrt{t_{d(n-1)n}^2 + \frac{2(\theta_n - \theta_{n-1})}{\ddot{\theta}_n}},
$$

$$
\dot{\theta}_{(n-1)n} = \frac{\theta_n - \theta_{n-1}}{t_{d(n-1)n} - \frac{1}{2}t_n},\qquad
t_{(n-1)n} = t_{d(n-1)n} - t_n - \frac{1}{2}t_{n-1}.
$$

**Via points are not actually reached** with blends: the path cuts the corner, coming closer the higher the acceleration. To pass through a point exactly:

- **stop there** by repeating the via point in the path; or
- replace it with two **pseudo via points**, one on each side, so that the original lies on the linear part between them. Such a point is called a **through point**.

## 4. Cartesian-space schemes

Joint-space paths reach their path points, but the tool traces a complicated curve between them. Cartesian schemes describe the **path shape in space** directly as functions of time. They cost more at run time, because inverse kinematics must run at the path-update rate.

### 4.1 Cartesian straight-line motion

Represent each path point $\{A\}$ by a $6\times1$ vector: its position, plus its orientation as a scaled angle-axis vector (the unit axis ${}^{S}\hat{K}_A$ multiplied by the angle $\theta_{SA}$):

$$
\mathcal{X}_A = \begin{bmatrix} {}^{S}P_{AORG} \\ {}^{S}K_A \end{bmatrix}.
$$

Then apply the LSPB spline to each of the six components. During the linear part, the tool moves in a straight line.

Why not interpolate the rotation matrix entries? Interpolated entries are not orthonormal, so the intermediate matrices aren't rotations at all.

Two details:

- **Pick the shortest rotation.** Angle-axis isn't unique: $({}^{S}\hat{K}_A, \theta_{SA}) = ({}^{S}\hat{K}_A, \theta_{SA} + n\cdot360°)$. Going from $\{A\}$ to $\{B\}$, choose the representation of ${}^{S}K_B$ that minimizes $\lVert {}^{S}K_B - {}^{S}K_A \rVert$.
- **Use the same blend times for all six components**, so that the motion stays a straight line. That means each component's blend acceleration differs: choose the blend duration, then compute the accelerations.

This scheme gives smooth orientation changes but does **not** guarantee a rotation about a single fixed axis. Industrial robots use other variants, such as interpolating Z-Y-Z-like angles.

## 5. Geometric problems with Cartesian paths

Mapping a continuous Cartesian path to the joints can fail in three ways:

| Problem | What happens | Example |
| --- | --- | --- |
| **Type 1:** intermediate points unreachable | Start and goal are in the workspace, but the straight line between them leaves it | A two-link arm with $l_2 < l_1$ has a hole in the middle of its workspace |
| **Type 2:** high joint rates near a singularity | Joint velocities head toward infinity, so the arm deviates from the path | Equal-length two-link arm passing near the joint-1 axis |
| **Type 3:** start and goal in different solutions | Every point is reachable in some IK solution, but not all in one | Joint limits rule out one elbow configuration |

Type 2 can be handled by slowing the whole path so that every joint stays within its velocity limit: the spatial shape is kept, the timing is lost. Type 3 can be detected during planning, before moving.

**Practical rule:** use **joint-space** motion by default, and Cartesian motion only when the task needs it (for example, a straight weld seam).

## 6. Path generation at run time

At each tick of the path-update clock, the generator produces $\Theta$, $\dot{\Theta}$ and $\ddot{\Theta}$ for the controller.

- **Joint-space, cubic:** evaluate the polynomial at the current $t$; at the end of a segment, load the next coefficients and reset $t$.
- **Joint-space, LSPB:** check whether $t$ is in a linear or blend region and evaluate the right formula:

$$
\text{linear: }\ \theta = \theta_j + \dot{\theta}_{jk}\,t,\quad \dot{\theta} = \dot{\theta}_{jk},\quad \ddot{\theta} = 0;
$$

$$
\text{blend: }\ \theta = \theta_j + \dot{\theta}_{jk}(t - t_{\mathrm{inb}}) + \frac{1}{2}\ddot{\theta}_k t_{\mathrm{inb}}^2,\quad
\dot{\theta} = \dot{\theta}_{jk} + \ddot{\theta}_k t_{\mathrm{inb}},\quad
\ddot{\theta} = \ddot{\theta}_k,
$$

where $t$ is measured from the time of via point $j$ (the line passes through $\theta_j$ there and reaches $\theta_k$ at $t = t_{djk}$), and $t_{\mathrm{inb}} = t - \left(\tfrac{1}{2}t_j + t_{jk}\right)$ is the time spent in the blend so far.

- **Cartesian:** compute $\mathcal{X}$ the same way, convert it to a frame (angle-axis back to a rotation matrix), run **inverse kinematics** to get $\Theta$, and obtain $\dot{\Theta}$ and $\ddot{\Theta}$ by numerical differentiation (or with the inverse Jacobian).

## 7. Describing paths in a robot programming language

Languages let the user write motions compactly; the system then plans the details. In the book's AL-like syntax:

```text
move ARM to C;
move ARM to C with duration = 3*seconds;
move ARM to C linearly with duration = 3*seconds;
move ARM to C via B;
move ARM to C via B, A, D;
```

`linearly` requests Cartesian straight-line motion; otherwise motion is joint-interpolated.

## 8. Planning paths with the dynamic model

The schemes above choose accelerations from simple user limits. A better approach uses the arm's **dynamic model** and the actuators' **torque limits** to plan a **minimum-time** trajectory along a given path: as fast as possible, while no joint ever exceeds its torque capability. The book notes this is computationally heavy and was rarely used in industrial controllers at the time.

## 9. Collision-free path planning

The ideal system would take just a start and a goal and plan a path that avoids obstacles automatically. The book mentions the two main families:

- methods that build a connected graph of the free regions of **configuration space** and search it;
- methods that create **artificial potential fields** around obstacles to repel the arm while the goal attracts it.

Neither was common in industry at the time. Both are covered in detail in this wiki's [path planning chapter](/courses/Robotics/Path%20Planning/path-planning-and-collision-avoidance/).

## 10. Common mistakes

> **Common mistake:** expecting a joint-space move to follow a straight line. Only Cartesian schemes control the path shape.

> **Common mistake:** choosing an LSPB acceleration below $4(\theta_f - \theta_0)/t_f^2$. No blend exists then: the move can't be completed in the given time.

> **Common mistake:** assuming the arm passes through every via point. With blends it only passes near them.

## 11. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Rest-to-rest cubic | $a_2 = 3(\theta_f - \theta_0)/t_f^2$, $a_3 = -2(\theta_f - \theta_0)/t_f^3$ |
| Cubic, end velocities | $a_1 = \dot{\theta}_0$, plus $a_2$, $a_3$ from §3.2 |
| Quintic | 6 coefficients from position, velocity and acceleration at both ends |
| LSPB blend time | $t_b = t_f/2 - \sqrt{\ddot{\theta}^2t_f^2 - 4\ddot{\theta}(\theta_f - \theta_0)}/(2\ddot{\theta})$ |
| LSPB feasibility | $\ddot{\theta} \ge 4(\theta_f - \theta_0)/t_f^2$ |
| Cartesian path point | $\mathcal{X} = [\,{}^{S}P_{AORG};\ {}^{S}K_A\,]$ |

Source: book Ch. 7, §7.1–7.9.
