---
title: "Ch 10: Nonlinear Control of Manipulators"
description: Partitioned nonlinear control, computed-torque control of the full arm, practical issues with models, today's industrial controllers, Lyapunov stability, Cartesian-based control and adaptive control.
order: 10
tags:
  - robotics
  - craig
  - control
  - computed-torque
  - lyapunov
---

## 1. Why nonlinear control?

Chapter 9 treated each joint as a fixed linear system. In reality the arm's dynamics (Chapter 6) are **nonlinear** (sines, cosines, velocity products), **coupled** (one joint's motion produces torques on the others) and **configuration-dependent**. A linear controller tuned for one configuration is over- or under-damped in others. This chapter uses the dynamic model **inside** the controller to cancel these effects.

## 2. Nonlinear and time-varying systems

### 2.1 Two approaches

- **Linearization:** approximate the system by a linear model about an operating point. This is only valid near that point.
- **Partitioning with a nonlinear model:** use the same structure as Chapter 9,

$$
f = \alpha f' + \beta,
$$

but with $\alpha$ and $\beta$ now nonlinear functions chosen to cancel the nonlinearities exactly. If the model is right, the system seen from $f'$ is again a **unit mass**, and the servo law $f' = \ddot{x}_d + k_v\dot{e} + k_pe$ gives the same linear error dynamics as before:

$$
\ddot{e} + k_v\dot{e} + k_pe = 0 .
$$

### 2.2 Examples

| System | $\alpha$ | $\beta$ |
| --- | --- | --- |
| Nonlinear spring: $m\ddot{x} + b\dot{x} + qx^3 = f$ | $m$ | $b\dot{x} + qx^3$ |
| Coulomb friction: $m\ddot{x} + b\dot{x} + c\operatorname{sgn}(\dot{x}) = f$ | $m$ | $b\dot{x} + c\operatorname{sgn}(\dot{x})$ |
| Time-varying mass $m(t)$ | $m(t)$ | the remaining terms |

Whatever the nonlinearity, if it can be modelled, it can be put in $\beta$ (or in $\alpha$, for a varying inertia).

## 3. Multi-input, multi-output systems

For $n$ joints, everything becomes vectors and matrices. The partitioned law is

$$
F = \alpha F' + \beta,
$$

where $\alpha$ is an $n\times n$ matrix chosen to **decouple** the inputs, and $\beta$ an $n\times1$ vector. With diagonal gain matrices $K_p$ and $K_v$, each joint's error then obeys its own independent second-order equation.

## 4. The control problem for manipulators

### 4.1 Computed-torque control

The manipulator dynamics are

$$
\tau = M(\Theta)\ddot{\Theta} + V(\Theta, \dot{\Theta}) + G(\Theta) + F(\Theta, \dot{\Theta}).
$$

The **model-based** part chooses

$$
\tau = \alpha\tau' + \beta,
\qquad
\alpha = M(\Theta),
\qquad
\beta = V(\Theta, \dot{\Theta}) + G(\Theta) + F(\Theta, \dot{\Theta}).
$$

Because $M$ is always invertible, the arm then behaves like $n$ independent unit masses: $\ddot{\Theta} = \tau'$. The **servo** part:

$$
\tau' = \ddot{\Theta}_d + K_v\dot{E} + K_pE,
\qquad
E = \Theta_d - \Theta .
$$

The closed-loop error equation is

$$
\ddot{E} + K_v\dot{E} + K_pE = 0 .
$$

With $K_p$ and $K_v$ diagonal, the joints are **decoupled**, and critical damping for every joint in every configuration needs only $k_{vi} = 2\sqrt{k_{pi}}$. This **computed-torque** (or inverse-dynamics) controller is the nonlinear version of Chapter 9's partitioned controller.

### 4.2 Two loops

- **Servo loop:** forms the errors and multiplies them by gains, and must run fast.
- **Model-based loop:** computes $M$, $V$, $G$ and $F$ with the Chapter 6 equations.

## 5. Practical considerations

### 5.1 Computation time

The model must, in principle, be evaluated at the servo rate (for example 200 Hz), which was expensive.

**Feedforward nonlinear control:** compute the model from the **desired** trajectory instead of the measured one, outside the servo loop:

$$
\tau = M(\Theta_d)\,\ddot{\Theta}_d + V(\Theta_d, \dot{\Theta}_d) + G(\Theta_d) + F(\Theta_d, \dot{\Theta}_d) + K_p'E + K_v'\dot{E}.
$$

If the path is known in advance, these torques can even be **precomputed** off-line. The catch: decoupling is no longer complete. The error equation becomes approximately $M(\Theta)\ddot{E} + K_v'\dot{E} + K_p'E = 0$, so the effective gains, and the poles, move around as the configuration changes. This needs a **robust** choice of constant gains, or precomputed configuration-dependent gains.

**Dual-rate computed torque:** write the dynamics in configuration-space form, $M(\Theta)$, $B(\Theta)$, $C(\Theta)$ and $G(\Theta)$, which depend on position only. They change only as fast as the arm's configuration does, so they can be updated by a background process at a slow rate (say 60 Hz), while the servo loop runs fast.

### 5.2 Imperfect models

The parameters are rarely known exactly: friction is very hard to model, parameters drift as the robot ages, and payloads change the last link's mass properties. With **estimates** $\hat{M}$, $\hat{V}$, $\hat{G}$, $\hat{F}$, the error equation becomes

$$
\ddot{E} + K_v\dot{E} + K_pE = \hat{M}^{-1}\left[(M - \hat{M})\ddot{\Theta} + (V - \hat{V}) + (G - \hat{G}) + (F - \hat{F})\right].
$$

The mismatch acts as a forcing term that excites servo errors, and in bad cases can make the system unstable. If the model were perfect, the right side would vanish.

### 5.3 Disturbances

With a perfect model and an external disturbance torque $\tau_d$ at the joints:

$$
\ddot{E} + K_v\dot{E} + K_pE = M^{-1}(\Theta)\,\tau_d .
$$

The left side is decoupled, but because $M$ is not diagonal, a disturbance on one joint produces errors on all of them. For a constant disturbance the steady-state error is $E = K_p^{-1}M^{-1}(\Theta)\,\tau_d$.

## 6. Industrial robot control systems

Because the parameters are uncertain and computing the model used to be costly, manufacturers mostly use **simple error-driven control**. In this chapter's notation, $\alpha = I$ and $\beta = 0$, and the servo law is per-joint PID:

$$
\tau = K_pE + K_v\dot{E} + K_i\int E\,dt ,
$$

often without the $\ddot{\Theta}_d$ term, run by one processor per joint.

- With no decoupling, joints disturb one another; high gains suppress the errors.
- Fixed gains can't give critical damping everywhere, so "average" gains are chosen for approximate critical damping in the **middle** of the workspace. In extreme configurations, the arm becomes under- or overdamped.
- **Gravity compensation** is the simplest model-based addition, and removes static errors caused by gravity:

$$
\tau = K_pE + K_v\dot{E} + K_i\int E\,dt + \hat{G}(\Theta).
$$

It needs communication between the joint controllers, or a central processor.

- **Approximate decoupling:** model only the inertia and gravity terms, drop the velocity and friction terms, and simplify $M$ to its major couplings. A simplified PUMA 560 mass matrix costs about 10% of the full computation and is accurate to within 1%.

## 7. Lyapunov stability analysis

### 7.1 The energy idea

For a damped mass-spring system $m\ddot{x} + b\dot{x} + kx = 0$, the total energy is

$$
v = \frac{1}{2}m\dot{x}^2 + \frac{1}{2}kx^2 \ge 0,
\qquad
\dot{v} = m\dot{x}\ddot{x} + kx\dot{x} = -b\dot{x}^2 \le 0 .
$$

Energy can only leave the system, so it must come to rest; the only resting point is $x = 0$. We proved stability **without solving the differential equation**.

### 7.2 Lyapunov's direct method

For a system $\dot{X} = f(X)$, find a generalized energy function $v(X)$ such that:

1. $v(X)$ has continuous first partial derivatives, and $v(X) > 0$ for every $X$ except $v(0) = 0$;
2. $\dot{v}(X) \le 0$ along every trajectory of the system.

Then the system is **stable**. If $\dot{v} < 0$ except at $X = 0$, it is **asymptotically stable**. If $\dot{v}$ is only $\le 0$ (semidefinite), check that the system can't "get stuck" anywhere except the origin (the LaSalle–Lefschetz extension) to conclude asymptotic stability.

Lyapunov's method works directly on **nonlinear** systems. It tells you about **stability**, not **performance**: it says nothing about overshoot or speed of response.

### 7.3 Why industrial robots work: PD with gravity compensation

The control law (regulation to a fixed goal $\Theta_d$, with $E = \Theta_d - \Theta$):

$$
\tau = K_pE - K_d\dot{\Theta} + G(\Theta),
$$

with $K_p$ and $K_d$ diagonal and positive definite. The candidate Lyapunov function, kinetic energy plus "spring" energy in the gains:

$$
v = \frac{1}{2}\dot{\Theta}^{T}M(\Theta)\dot{\Theta} + \frac{1}{2}E^{T}K_pE .
$$

Using the property of manipulator dynamics $\dot{\Theta}^{T}V(\Theta, \dot{\Theta}) = \frac{1}{2}\dot{\Theta}^{T}\dot{M}(\Theta)\dot{\Theta}$, its derivative is

$$
\dot{v} = -\dot{\Theta}^{T}K_d\dot{\Theta} \le 0 .
$$

If the arm stops ($\dot{\Theta} = \ddot{\Theta} = 0$), the closed loop reduces to $K_pE = 0$, so $E = 0$: the arm can't get stuck away from the goal. The system is **globally asymptotically stable**.

This explains why simple error-driven servos with gravity models, like most industrial controllers, are stable.

## 8. Cartesian-based control

### 8.1 Joint-based control of Cartesian paths

So far, Cartesian paths were converted to joint trajectories first (Chapter 7), using IK plus numerical differentiation, which amplifies noise and adds lag. **Cartesian-based** schemes instead compute the error in Cartesian space: sensed joint positions go through forward kinematics, and the result is compared with the desired Cartesian position **inside the servo loop**. This avoids the trajectory conversion but puts kinematics in the loop, which may force a lower servo rate.

### 8.2 Two intuitive schemes

| Scheme | Idea |
| --- | --- |
| **Inverse-Jacobian controller** | Map the Cartesian error $\delta\mathcal{X}$ to joint errors $\delta\Theta = J^{-1}\delta\mathcal{X}$, then apply joint gains |
| **Transpose-Jacobian controller** | Multiply the Cartesian error by gains to get a Cartesian force, then map it to torques: $\tau = J^{T}K\,\delta\mathcal{X}$ |

Both can be made stable (with velocity feedback added), but neither performs well over the whole workspace: no fixed gains give fixed closed-loop poles. ($J^{T} = J^{-1}$ only for special cases such as a purely Cartesian arm.)

### 8.3 Cartesian decoupling

Use the Cartesian dynamics from Chapter 6:

$$
\mathcal{F} = M_x(\Theta)\,\ddot{\mathcal{X}} + V_x(\Theta, \dot{\Theta}) + G_x(\Theta).
$$

Choose $\mathcal{F} = M_x(\Theta)\,\mathcal{F}' + V_x + G_x$ with a Cartesian servo law $\mathcal{F}' = \ddot{\mathcal{X}}_d + K_v\dot{E}_x + K_pE_x$, and apply it through

$$
\tau = J^{T}(\Theta)\,\mathcal{F}.
$$

This gives decoupled, critically damped **Cartesian** error dynamics in every configuration, and Cartesian paths are used directly with no conversion. As in the joint case, a **dual-rate** implementation updates the position-dependent parameters slowly, while the Cartesian servo runs fast (500 Hz or more).

## 9. Adaptive control

Since the model is never exact, use the **servo errors** to tune the model's parameters on line: an adaptation law watches the state and errors and adjusts $\hat{M}$, $\hat{V}$, $\hat{G}$ until the errors vanish. Such a controller **learns its own dynamics**, including unknown payloads. Globally stable schemes with exactly this structure exist (Craig, Hsu and Sastry); the design details are beyond the book.

## 10. Common mistakes

> **Common mistake:** believing computed-torque control removes the need for feedback. The model is never exact; the servo part handles the mismatch.

> **Common mistake:** confusing stability with performance. A Lyapunov proof says the arm settles, not how fast or how smoothly.

> **Common mistake:** treating the inverse-Jacobian and transpose-Jacobian schemes as equivalent. They differ except in special cases, and neither gives constant error dynamics.

## 11. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Partitioning | $\tau = \alpha\tau' + \beta$ |
| Computed torque | $\alpha = M(\Theta)$, $\beta = V + G + F$ |
| Servo law | $\tau' = \ddot{\Theta}_d + K_v\dot{E} + K_pE$ |
| Error dynamics | $\ddot{E} + K_v\dot{E} + K_pE = 0$ |
| PD plus gravity | $\tau = K_pE - K_d\dot{\Theta} + G(\Theta)$ |
| Lyapunov function | $v = \frac{1}{2}\dot{\Theta}^{T}M\dot{\Theta} + \frac{1}{2}E^{T}K_pE$ |
| Cartesian control | $\tau = J^{T}(M_x\mathcal{F}' + V_x + G_x)$ |

Source: book Ch. 10, §10.1–10.9.
