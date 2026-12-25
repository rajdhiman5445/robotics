---
title: "Ch 6: Manipulator Dynamics"
description: Rigid-body acceleration, inertia tensors, the iterative Newton-Euler algorithm, the structure of the dynamic equations, Lagrange's method, Cartesian dynamics, friction and simulation.
order: 6
tags:
  - robotics
  - craig
  - dynamics
  - newton-euler
  - lagrangian
---

## 1. The two dynamics problems

Dynamics relates joint torques to motion. It comes in two directions:

| Problem | Given | Find | Used for |
| --- | --- | --- | --- |
| **Inverse dynamics** | $\Theta$, $\dot{\Theta}$, $\ddot{\Theta}$ (a trajectory) | Torques $\tau$ | Control (Chapter 10) |
| **Forward dynamics** | Torques $\tau$ | $\ddot{\Theta}$, then motion by integration | Simulation |

The book derives the equations two ways: the **iterative Newton–Euler** method (forces and moments on each link) and the **Lagrangian** method (energy).

## 2. Acceleration of a rigid body

Differentiating the Chapter 5 velocity results gives the **linear acceleration** of a point $Q$ that moves in a frame $\{B\}$, which itself moves relative to $\{A\}$:

$$
{}^{A}\dot{V}_Q = {}^{A}\dot{V}_{BORG}
+ {}^{A}_{B}R\,{}^{B}\dot{V}_Q
+ 2\,{}^{A}\Omega_B \times {}^{A}_{B}R\,{}^{B}V_Q
+ {}^{A}\dot{\Omega}_B \times {}^{A}_{B}R\,{}^{B}Q
+ {}^{A}\Omega_B \times \left({}^{A}\Omega_B \times {}^{A}_{B}R\,{}^{B}Q\right).
$$

The terms are: the frame's acceleration, the point's own acceleration, the **Coriolis** term (factor 2), the angular-acceleration term, and the **centripetal** term.

**Angular acceleration**, when $\{B\}$ rotates relative to $\{A\}$ and $\{C\}$ rotates relative to $\{B\}$:

$$
{}^{A}\dot{\Omega}_C = {}^{A}\dot{\Omega}_B + {}^{A}_{B}R\,{}^{B}\dot{\Omega}_C + {}^{A}\Omega_B \times {}^{A}_{B}R\,{}^{B}\Omega_C .
$$

## 3. Mass distribution: the inertia tensor

For a single-axis rotation, the moment of inertia is a scalar. For general 3-D rotation, a body's mass distribution is described by its **inertia tensor** relative to a frame $\{A\}$:

$$
{}^{A}I = \begin{bmatrix} I_{xx} & -I_{xy} & -I_{xz} \\ -I_{xy} & I_{yy} & -I_{yz} \\ -I_{xz} & -I_{yz} & I_{zz} \end{bmatrix},
$$

with the **mass moments of inertia** on the diagonal and the **mass products of inertia** off it ($\rho$ is the density, $v$ the volume):

$$
I_{xx} = \iiint_V (y^2 + z^2)\,\rho\,dv,
\qquad
I_{xy} = \iiint_V xy\,\rho\,dv,
$$

and similarly for the others.

- For some orientation of the frame, the products of inertia vanish. Those axes are the **principal axes**, and the diagonal entries are the **principal moments of inertia**. They are the **eigenvalues** of the tensor, and the principal axes are its eigenvectors.
- **Parallel-axis theorem.** With $\{C\}$ at the centre of mass and $\{A\}$ a translated copy, and $(x_c, y_c, z_c)$ the centre of mass in $\{A\}$:

$$
{}^{A}I_{zz} = {}^{C}I_{zz} + m\left(x_c^2 + y_c^2\right),
\qquad
{}^{A}I_{xy} = {}^{C}I_{xy} + m\,x_c y_c .
$$

- **Rotating the frame:** ${}^{A}I = {}^{A}_{C}R\;{}^{C}I\;{}^{A}_{C}R^{T}$.
- The trace is invariant under rotation, and a symmetric body has principal axes along its symmetry axes.

## 4. Newton's and Euler's equations

Each link is a rigid body. With $v_C$ the velocity of its **centre of mass**, $m$ its mass and ${}^{C}I$ its inertia about the centre of mass:

$$
F = m\,\dot{v}_C \qquad\text{(Newton)},
$$

$$
N = {}^{C}I\,\dot{\omega} + \omega \times {}^{C}I\,\omega \qquad\text{(Euler)},
$$

where $F$ is the total force on the body, $N$ the total moment about its centre of mass, and $\omega$ its angular velocity. The $\omega \times I\omega$ term is the gyroscopic effect.

## 5. Iterative Newton–Euler formulation

Inverse dynamics in two sweeps. Everything is written in each link's own frame, and $\hat{Z} = [0\ 0\ 1]^{T}$.

### 5.1 Outward sweep: kinematics, for i = 0 to 5

Start with $\omega_0 = \dot{\omega}_0 = 0$ and $v_0 = 0$. For a revolute joint $i+1$:

$$
{}^{i+1}\omega_{i+1} = {}^{i+1}_{i}R\,{}^{i}\omega_i + \dot{\theta}_{i+1}\,{}^{i+1}\hat{Z}_{i+1},
$$

$$
{}^{i+1}\dot{\omega}_{i+1} = {}^{i+1}_{i}R\,{}^{i}\dot{\omega}_i + {}^{i+1}_{i}R\,{}^{i}\omega_i \times \dot{\theta}_{i+1}\,{}^{i+1}\hat{Z}_{i+1} + \ddot{\theta}_{i+1}\,{}^{i+1}\hat{Z}_{i+1},
$$

$$
{}^{i+1}\dot{v}_{i+1} = {}^{i+1}_{i}R\left({}^{i}\dot{\omega}_i \times {}^{i}P_{i+1} + {}^{i}\omega_i \times \left({}^{i}\omega_i \times {}^{i}P_{i+1}\right) + {}^{i}\dot{v}_i\right),
$$

$$
{}^{i+1}\dot{v}_{C_{i+1}} = {}^{i+1}\dot{\omega}_{i+1} \times {}^{i+1}P_{C_{i+1}} + {}^{i+1}\omega_{i+1} \times \left({}^{i+1}\omega_{i+1} \times {}^{i+1}P_{C_{i+1}}\right) + {}^{i+1}\dot{v}_{i+1}.
$$

Then the inertial force and moment acting on each link:

$$
{}^{i+1}F_{i+1} = m_{i+1}\,{}^{i+1}\dot{v}_{C_{i+1}},
\qquad
{}^{i+1}N_{i+1} = {}^{C_{i+1}}I_{i+1}\,{}^{i+1}\dot{\omega}_{i+1} + {}^{i+1}\omega_{i+1} \times {}^{C_{i+1}}I_{i+1}\,{}^{i+1}\omega_{i+1}.
$$

For a **prismatic** joint, the angular terms drop the joint-rate parts (${}^{i+1}\omega_{i+1} = {}^{i+1}_{i}R\,{}^{i}\omega_i$, and likewise for $\dot{\omega}$), and the linear acceleration gains the slide terms:

$$
{}^{i+1}\dot{v}_{i+1} = {}^{i+1}_{i}R\left({}^{i}\dot{\omega}_i \times {}^{i}P_{i+1} + {}^{i}\omega_i \times \left({}^{i}\omega_i \times {}^{i}P_{i+1}\right) + {}^{i}\dot{v}_i\right) + 2\,{}^{i+1}\omega_{i+1} \times \dot{d}_{i+1}\,{}^{i+1}\hat{Z}_{i+1} + \ddot{d}_{i+1}\,{}^{i+1}\hat{Z}_{i+1}.
$$

### 5.2 Inward sweep: forces, for i = 6 down to 1

Start from the force and moment on the environment, ${}^{N+1}f_{N+1}$ and ${}^{N+1}n_{N+1}$ (zero in free space):

$$
{}^{i}f_i = {}^{i}_{i+1}R\,{}^{i+1}f_{i+1} + {}^{i}F_i,
$$

$$
{}^{i}n_i = {}^{i}N_i + {}^{i}_{i+1}R\,{}^{i+1}n_{i+1} + {}^{i}P_{C_i} \times {}^{i}F_i + {}^{i}P_{i+1} \times {}^{i}_{i+1}R\,{}^{i+1}f_{i+1},
$$

$$
\tau_i = {}^{i}n_i^{T}\,{}^{i}\hat{Z}_i .
$$

(For a prismatic joint, $\tau_i = {}^{i}f_i^{T}\,{}^{i}\hat{Z}_i$.)

### 5.3 Gravity for free

Set ${}^{0}\dot{v}_0 = G$, where $G$ has the magnitude of gravity but points **upward**. This is equivalent to the base accelerating upward at 1 g, which produces exactly the same effect on the links as gravity, at no extra computational cost.

## 6. Iterative vs. closed form

Given numbers for $\Theta$, $\dot{\Theta}$ and $\ddot{\Theta}$, the iteration computes torques directly. Running it **symbolically** instead produces **closed-form** equations, which show the structure of the dynamics and are often cheaper to evaluate for a specific arm.

## 7. Example: two-link planar arm with point masses

Masses $m_1$ and $m_2$ sit at the distal ends of links of length $l_1$ and $l_2$, with gravity along $-\hat{Y}_0$. The result:

$$
\begin{aligned}
\tau_1 ={}& m_2 l_2^2(\ddot{\theta}_1 + \ddot{\theta}_2) + m_2 l_1 l_2 c_2 (2\ddot{\theta}_1 + \ddot{\theta}_2) + (m_1 + m_2) l_1^2 \ddot{\theta}_1 \\
& - m_2 l_1 l_2 s_2 \dot{\theta}_2^2 - 2 m_2 l_1 l_2 s_2 \dot{\theta}_1 \dot{\theta}_2 + m_2 l_2 g c_{12} + (m_1 + m_2) l_1 g c_1, \\
\tau_2 ={}& m_2 l_1 l_2 c_2 \ddot{\theta}_1 + m_2 l_1 l_2 s_2 \dot{\theta}_1^2 + m_2 l_2 g c_{12} + m_2 l_2^2(\ddot{\theta}_1 + \ddot{\theta}_2).
\end{aligned}
$$

Each line has acceleration terms, velocity-product terms and gravity terms, which leads directly to the general structure below.

## 8. Structure of the dynamic equations

### 8.1 State-space form

$$
\tau = M(\Theta)\,\ddot{\Theta} + V(\Theta, \dot{\Theta}) + G(\Theta).
$$

| Term | Size | Meaning |
| --- | --- | --- |
| $M(\Theta)$ | $n\times n$ | **Mass matrix**: symmetric and positive definite, depends on configuration |
| $V(\Theta, \dot{\Theta})$ | $n\times1$ | **Centrifugal and Coriolis** terms |
| $G(\Theta)$ | $n\times1$ | **Gravity** terms |

For the two-link example:

$$
M(\Theta) = \begin{bmatrix} l_2^2 m_2 + 2l_1l_2m_2c_2 + l_1^2(m_1+m_2) & l_2^2m_2 + l_1l_2m_2c_2 \\ l_2^2m_2 + l_1l_2m_2c_2 & l_2^2m_2 \end{bmatrix}.
$$

### 8.2 Configuration-space form

The velocity terms are always products of two joint rates, so they can be split:

$$
\tau = M(\Theta)\,\ddot{\Theta} + B(\Theta)\,[\dot{\Theta}\dot{\Theta}] + C(\Theta)\,[\dot{\Theta}^2] + G(\Theta).
$$

- $[\dot{\Theta}\dot{\Theta}] = [\dot{\theta}_1\dot{\theta}_2,\ \dot{\theta}_1\dot{\theta}_3,\ \ldots,\ \dot{\theta}_{n-1}\dot{\theta}_n]^{T}$ holds the **Coriolis** products, and $B$ is $n \times n(n-1)/2$.
- $[\dot{\Theta}^2] = [\dot{\theta}_1^2,\ \ldots,\ \dot{\theta}_n^2]^{T}$ holds the **centrifugal** squares, and $C$ is $n\times n$.

Every matrix here depends **only on position**. A controller can update them at the rate the arm's configuration changes, which is slower than the servo rate.

## 9. Lagrangian formulation

An energy-based alternative that gives the same equations.

**Kinetic energy** of link $i$, and of the whole arm:

$$
k_i = \frac{1}{2} m_i v_{C_i}^{T} v_{C_i} + \frac{1}{2}\,{}^{i}\omega_i^{T}\,{}^{C_i}I_i\,{}^{i}\omega_i,
\qquad
k(\Theta, \dot{\Theta}) = \frac{1}{2}\dot{\Theta}^{T} M(\Theta)\,\dot{\Theta}.
$$

Kinetic energy is always positive for a moving arm, which is why $M$ is positive definite.

**Potential energy** of link $i$, with ${}^{0}g$ the gravity vector and $u_{\mathrm{ref}_i}$ a constant chosen to make the minimum zero:

$$
u_i = -m_i\,{}^{0}g^{T}\,{}^{0}P_{C_i} + u_{\mathrm{ref}_i},
\qquad
u = \sum_{i=1}^{n} u_i .
$$

**Lagrangian** $\mathcal{L} = k - u$. Since $u$ doesn't depend on $\dot{\Theta}$, the equations of motion are

$$
\frac{d}{dt}\frac{\partial k}{\partial \dot{\Theta}} - \frac{\partial k}{\partial \Theta} + \frac{\partial u}{\partial \Theta} = \tau .
$$

| | Newton–Euler | Lagrangian |
| --- | --- | --- |
| Based on | Force and moment balance per link | Scalar energies of the whole arm |
| Strength | Efficient recursive computation | Systematic, gives structure, no constraint forces |
| Cost (general) | $O(n)$ | Higher unless carefully organised |

## 10. Dynamics in Cartesian space

For Cartesian control, write the dynamics in terms of the end-effector's Cartesian acceleration $\ddot{\mathcal{X}}$ and the force-moment vector $\mathcal{F}$ acting on it:

$$
\mathcal{F} = M_x(\Theta)\,\ddot{\mathcal{X}} + V_x(\Theta, \dot{\Theta}) + G_x(\Theta).
$$

Using $\tau = J^{T}\mathcal{F}$ and $\ddot{\mathcal{X}} = \dot{J}\dot{\Theta} + J\ddot{\Theta}$:

$$
M_x(\Theta) = J^{-T}(\Theta)\,M(\Theta)\,J^{-1}(\Theta),
$$

$$
V_x(\Theta, \dot{\Theta}) = J^{-T}(\Theta)\left(V(\Theta, \dot{\Theta}) - M(\Theta)\,J^{-1}(\Theta)\,\dot{J}(\Theta)\,\dot{\Theta}\right),
$$

$$
G_x(\Theta) = J^{-T}(\Theta)\,G(\Theta).
$$

$\mathcal{F}$ is a fictitious force on the end-effector; joint torques follow from $\tau = J^{T}\mathcal{F}$. These equations blow up at singularities, where $J^{-1}$ doesn't exist. The Cartesian configuration-space form splits $V_x$ into $B_x(\Theta)[\dot{\Theta}\dot{\Theta}] + C_x(\Theta)[\dot{\Theta}^2]$, as in §8.2.

## 11. Non-rigid-body effects: friction

The rigid-body model leaves out friction, which in geared arms can be around **25%** of the torque needed in typical motions.

| Model | Torque |
| --- | --- |
| Viscous | $\tau_{\mathrm{friction}} = v\,\dot{\theta}$ |
| Coulomb | $\tau_{\mathrm{friction}} = c\,\operatorname{sgn}(\dot{\theta})$ |
| Both | $\tau_{\mathrm{friction}} = c\,\operatorname{sgn}(\dot{\theta}) + v\,\dot{\theta}$ |
| Position-dependent | $\tau_{\mathrm{friction}} = f(\theta, \dot{\theta})$ |

For Coulomb friction, the **static** coefficient (at $\dot{\theta} = 0$) is usually larger than the **dynamic** one. Position dependence comes from imperfect parts, such as eccentric gears. The more complete model is

$$
\tau = M(\Theta)\,\ddot{\Theta} + V(\Theta, \dot{\Theta}) + G(\Theta) + F(\Theta, \dot{\Theta}).
$$

Link flexibility (bending, which causes resonances) is still ignored: it is very hard to model.

## 12. Dynamic simulation

Solve the model for acceleration:

$$
\ddot{\Theta} = M^{-1}(\Theta)\left[\tau - V(\Theta, \dot{\Theta}) - G(\Theta) - F(\Theta, \dot{\Theta})\right],
$$

then integrate forward in time. The simplest scheme, **Euler integration**, with step $\Delta t$:

$$
\dot{\Theta}(t + \Delta t) = \dot{\Theta}(t) + \ddot{\Theta}(t)\,\Delta t,
\qquad
\Theta(t + \Delta t) = \Theta(t) + \dot{\Theta}(t)\,\Delta t + \frac{1}{2}\ddot{\Theta}(t)\,\Delta t^2 .
$$

$\Delta t$ must be small enough for the discretization to be a good approximation, and large enough to keep the computation affordable. Better integrators (such as Runge–Kutta) are recommended for accurate work.

## 13. Computational considerations

- Iterative Newton–Euler costs $126n - 99$ multiplications and $106n - 92$ additions: it is $O(n)$.
- The first, straightforward Lagrangian formulations cost $O(n^4)$. For $n = 6$, Newton–Euler is about **100 times** faster.
- The efficiency comes from the recursion and from expressing every quantity in the local link frame.
- Closed-form equations for a specific arm can be faster still: about 30 multiplications for the two-link example, against 153 for the general iteration with $n = 2$.
- So design matters: a **kinematically simple** arm (twists of 0° or ±90°, many zero lengths and offsets) and a **dynamically simple** arm (inertia tensors diagonal in each link's centre-of-mass frame) have simple dynamics.

## 14. Common mistakes

> **Common mistake:** using the inertia tensor about the link frame origin in Euler's equation. It must be about the **centre of mass**; use the parallel-axis theorem to move it.

> **Common mistake:** forgetting gravity, or giving it the wrong sign. With the Newton–Euler trick, the fictitious base acceleration points **up**.

> **Common mistake:** expecting $V$ to be linear in the rates. It is quadratic: products and squares of joint velocities.

## 15. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Newton | $F = m\dot{v}_C$ |
| Euler | $N = {}^{C}I\dot{\omega} + \omega \times {}^{C}I\omega$ |
| Joint torque | $\tau_i = {}^{i}n_i^{T}\,{}^{i}\hat{Z}_i$ |
| State-space form | $\tau = M\ddot{\Theta} + V + G$ |
| Lagrange | $\frac{d}{dt}\frac{\partial k}{\partial\dot{\Theta}} - \frac{\partial k}{\partial\Theta} + \frac{\partial u}{\partial\Theta} = \tau$ |
| Cartesian mass matrix | $M_x = J^{-T}MJ^{-1}$ |
| Simulation | $\ddot{\Theta} = M^{-1}(\tau - V - G - F)$ |

Source: book Ch. 6, §6.1–6.13.
