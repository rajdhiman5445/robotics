---
title: "Ch 9: Linear Control of Manipulators"
description: Feedback control of a joint modelled as a second-order system, damping, control-law partitioning, trajectory following, disturbance rejection with PID, sampling, motor and gearing models, and an industrial controller.
order: 9
tags:
  - robotics
  - craig
  - control
  - pid
---

## 1. The control problem

Trajectory generation (Chapter 7) gives the desired $\Theta_d(t)$, $\dot{\Theta}_d(t)$ and $\ddot{\Theta}_d(t)$. The controller must compute the actuator torques that make the arm follow them. Running the dynamics model open loop is not enough: the model is imperfect and disturbances act on the arm. So we use **feedback**.

Joint sensors (encoders, sometimes tachometers) measure $\Theta$ and $\dot{\Theta}$. The **servo error** is

$$
E = \Theta_d - \Theta,
\qquad
\dot{E} = \dot{\Theta}_d - \dot{\Theta},
$$

and the control law computes torque from it. This chapter treats each joint as an **independent, linear, second-order system**, an approximation that works well for highly geared arms. Chapter 10 handles the full nonlinear, coupled dynamics.

The first requirement is **stability**: errors must stay bounded and ideally decay. Beyond that, the goal is good performance despite disturbances and model errors.

## 2. Second-order linear systems

### 2.1 The mass-spring-damper

A block of mass $m$ on a spring of stiffness $k$, with viscous friction $b$:

$$
m\ddot{x} + b\dot{x} + kx = 0 .
$$

Its **characteristic equation** and roots (the **poles**) are

$$
ms^2 + bs + k = 0,
\qquad
s_{1,2} = -\frac{b}{2m} \pm \frac{\sqrt{b^2 - 4mk}}{2m}.
$$

The poles determine the motion:

| Case | Condition | Poles | Response |
| --- | --- | --- | --- |
| **Overdamped** | $b^2 > 4mk$ | Real, unequal | Sluggish, no oscillation: $x = c_1e^{s_1t} + c_2e^{s_2t}$ |
| **Underdamped** | $b^2 < 4mk$ | Complex: $\lambda \pm \mu i$ | Decaying oscillation: $x = e^{\lambda t}(c_1\cos\mu t + c_2\sin\mu t)$ |
| **Critically damped** | $b^2 = 4mk$ | Real, equal: $-b/(2m)$ | Fastest response without overshoot: $x = (c_1 + c_2t)e^{-bt/(2m)}$ |

The system is stable if every pole has a negative real part. In robotics, **critical damping** is usually wanted: the arm should arrive quickly and **never overshoot**, because overshoot could drive the tool into the workpiece.

### 2.2 Damping ratio and natural frequency

Rewrite the characteristic equation in standard form:

$$
s^2 + 2\zeta\omega_n s + \omega_n^2 = 0,
\qquad
\omega_n = \sqrt{\frac{k}{m}},
\qquad
\zeta = \frac{b}{2\sqrt{km}}.
$$

$\omega_n$ is the **natural frequency** and $\zeta$ the **damping ratio**. For $\zeta < 1$ the poles are

$$
\lambda = -\zeta\omega_n,
\qquad
\mu = \omega_n\sqrt{1 - \zeta^2},
$$

where $\mu$ is the **damped natural frequency**. $\zeta = 1$ is critical damping; $\zeta > 1$ is overdamped.

### 2.3 Laplace transform view

Taking the Laplace transform turns the differential equation into an algebraic one. The **transfer function** from input force $F(s)$ to position $X(s)$ is

$$
\frac{X(s)}{F(s)} = \frac{1}{ms^2 + bs + k},
$$

and its poles (roots of the denominator) are the ones above.

## 3. Control of a second-order system

Suppose the block has an actuator applying force $f$. A **position regulation** control law, using position and velocity feedback:

$$
f = -k_p x - k_v\dot{x}.
$$

Here $k_p$ is the **position gain** and $k_v$ the **velocity gain**. Substituting:

$$
m\ddot{x} + (b + k_v)\dot{x} + (k + k_p)x = 0 .
$$

The closed-loop system behaves like a mass-spring-damper with stiffness $k' = k + k_p$ and damping $b' = b + k_v$. By choosing the gains, we can set any stiffness and damping we like. For critical damping: $b' = 2\sqrt{mk'}$.

## 4. Control-law partitioning

Split the controller into a **model-based** part and a **servo** part:

$$
f = \alpha f' + \beta .
$$

Choose $\alpha$ and $\beta$ so that, seen from the new input $f'$, the system looks like a **unit mass**:

$$
\alpha = m,
\qquad
\beta = b\dot{x} + kx
\quad\Longrightarrow\quad
\ddot{x} = f'.
$$

Now design the servo part for a unit mass:

$$
f' = -k_p x - k_v\dot{x}
\quad\Longrightarrow\quad
\ddot{x} + k_v\dot{x} + k_p x = 0 .
$$

The gains are now **independent of the system parameters**, and the rule for critical damping is simply

$$
k_v = 2\sqrt{k_p}.
$$

This structure (cancel the known dynamics, then servo a unit mass) is the template for all of Chapter 10.

## 5. Trajectory-following control

To follow a trajectory $x_d(t)$ with known $\dot{x}_d$ and $\ddot{x}_d$, let $e = x_d - x$ and use

$$
f' = \ddot{x}_d + k_v\dot{e} + k_p e .
$$

Combined with $\ddot{x} = f'$, this gives the **error equation**:

$$
\ddot{e} + k_v\dot{e} + k_p e = 0 .
$$

It is written in **error space**: the error obeys a second-order system whose behaviour we choose with the gains. The $\ddot{x}_d$ term is a **feedforward** that supplies the acceleration the trajectory needs, so feedback only corrects errors.

## 6. Disturbance rejection

### 6.1 Steady-state error

Add an unknown disturbance force $f_{\mathrm{dist}}$:

$$
\ddot{e} + k_v\dot{e} + k_p e = \frac{f_{\mathrm{dist}}}{m}.
$$

If the disturbance is constant, the error settles to

$$
e = \frac{f_{\mathrm{dist}}}{m\,k_p}.
$$

Higher position gain means a smaller steady-state error, but never zero.

### 6.2 Adding an integral term (PID)

$$
f' = \ddot{x}_d + k_v\dot{e} + k_p e + k_i\int e\,dt .
$$

The error equation becomes third-order. Differentiating it once:

$$
\dddot{e} + k_v\ddot{e} + k_p\dot{e} + k_i e = \frac{\dot{f}_{\mathrm{dist}}}{m}.
$$

For a constant disturbance, the right side is zero, so in steady state $e = 0$: the integral term **removes steady-state error**. Many industrial controllers are PD or PID; the integral term is often switched on only near the goal, because it can cause overshoot and instability.

## 7. Continuous vs. discrete-time control

The controller is a digital computer, so it samples the sensors and updates the torques at the **servo rate**. Analysing it as continuous-time is fine **if the servo rate is high enough**. Things that set the required rate:

| Concern | Requirement |
| --- | --- |
| Tracking reference inputs | Sample rate at least twice the bandwidth of the reference (an absolute lower bound, rarely the limit) |
| Disturbance rejection | Sample period about 10 times shorter than the disturbance's correlation time |
| Anti-aliasing | Rate high enough that little energy aliases from unfiltered sensors |
| Structural resonances | Rate at least twice the resonant frequency, to suppress vibration |

## 8. Modeling and control of a single joint

### 8.1 The DC torque motor

Current $i_a$ in the armature produces torque, and the spinning rotor generates a **back-emf** voltage:

$$
\tau_m = k_m i_a,
\qquad
v = k_e\dot{\theta}_m .
$$

The armature circuit, with inductance $l_a$, resistance $r_a$ and applied voltage $v_a$:

$$
l_a\frac{di_a}{dt} + r_a i_a = v_a - k_e\dot{\theta}_m .
$$

In practice motors are driven by **current amplifiers**, so the actuator acts as a **pure torque source**, and the inductance pole is fast enough to neglect.

### 8.2 Gearing and effective inertia

A gear reduction with ratio $\eta > 1$ between the motor and the link:

$$
\tau = \eta\,\tau_m,
\qquad
\dot{\theta} = \frac{1}{\eta}\dot{\theta}_m .
$$

A torque balance at the rotor (rotor inertia $I_m$, rotor friction $b_m$; link inertia $I$, link friction $b$):

$$
\tau_m = I_m\ddot{\theta}_m + b_m\dot{\theta}_m + \frac{1}{\eta}\left(I\ddot{\theta} + b\dot{\theta}\right).
$$

In motor variables, and in link variables:

$$
\tau_m = \left(I_m + \frac{I}{\eta^2}\right)\ddot{\theta}_m + \left(b_m + \frac{b}{\eta^2}\right)\dot{\theta}_m,
\qquad
\tau = \left(I + \eta^2 I_m\right)\ddot{\theta} + \left(b + \eta^2 b_m\right)\dot{\theta}.
$$

$I + \eta^2 I_m$ is the **effective inertia** seen at the link, and $b + \eta^2 b_m$ the **effective damping**.

**Why this matters:** the link inertia $I$ changes with configuration and payload (Chapter 6), but in a **highly geared** joint, $\eta^2 I_m$ is a large constant part of the total. So the percentage variation is small, and treating the effective inertia as **constant** is reasonable. To make sure the joint is **never underdamped**, design with the **maximum** inertia $I_{\max}$: at lower inertias the joint is then overdamped, never oscillatory. Direct-drive arms ($\eta = 1$) don't get this benefit.

### 8.3 Unmodeled flexibility

Gears, shafts, bearings and links all flex, adding resonances the model ignores. If the stiffness is high, these resonances are far above the modelled dynamics and can be neglected, **provided the controller does not excite them**. The rule of thumb:

$$
\omega_n \le \frac{1}{2}\,\omega_{\mathrm{res}},
$$

where $\omega_{\mathrm{res}}$ is the lowest structural resonance. This caps the gains, and therefore the stiffness and speed of response. Typical industrial arms resonate at **5–25 Hz**; direct-drive designs can reach about 70 Hz.

**Estimating the resonance:** model the flexible element as a spring $k$ driving the effective mass or inertia $m$ (from the Chapter 8 stiffness formulas):

$$
\omega_{\mathrm{res}} = \sqrt{\frac{k}{m}}.
$$

Sometimes the resonance can be measured instead, or found from a combined model of several springs and masses.

### 8.4 The resulting joint controller

With the three assumptions (motor inductance neglected, constant effective inertia $I_{\max} + \eta^2 I_m$, flexibility handled only through the gain limit), each joint gets a partitioned controller:

$$
\tau = \alpha\tau' + \beta,
\qquad
\alpha = I_{\max} + \eta^2 I_m,
\qquad
\beta = (b + \eta^2 b_m)\,\dot{\theta},
$$

$$
\tau' = \ddot{\theta}_d + k_v\dot{e} + k_p e,
$$

with closed-loop error dynamics $\ddot{e} + k_v\dot{e} + k_p e = \tau_{\mathrm{dist}}/\alpha$.

## 9. Architecture of an industrial controller: the PUMA 560

A two-level hierarchy:

- **Top level:** a DEC LSI-11 computer interprets the VAL program, runs inverse kinematics, plans trajectories and sends a new position set-point every **28 ms**. It also handles the terminal, disk and **teach pendant** (a hand-held button box for jogging the arm in joint or Cartesian coordinates).
- **Joint level:** six Rockwell 6503 microprocessors, one per joint, each running a **PID** law on a **0.875 ms** cycle. Each interpolates the set-point, computes the servo error and the control law, and sends a torque command through a DAC to an **analog current amplifier**.
- **Sensing:** incremental optical encoders on each joint; **no tachometers**, so velocity is estimated by differencing positions between servo cycles.

## 10. Common mistakes

> **Common mistake:** tuning for the nominal inertia. When the arm's configuration lowers the inertia, the joint becomes underdamped and overshoots. Design for the maximum inertia.

> **Common mistake:** raising the gains without limit to shrink errors. Unmodeled resonances cap the closed-loop natural frequency at about half the lowest resonance.

> **Common mistake:** expecting PD control to hold zero error against gravity. A constant disturbance leaves a steady error $f_{\mathrm{dist}}/(mk_p)$; it takes an integral term (or a gravity model) to remove it.

## 11. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Second-order system | $m\ddot{x} + b\dot{x} + kx = 0$ |
| Natural frequency, damping ratio | $\omega_n = \sqrt{k/m}$, $\zeta = b/(2\sqrt{km})$ |
| Partitioning | $f = \alpha f' + \beta$, so that $\ddot{x} = f'$ |
| Trajectory-following servo | $f' = \ddot{x}_d + k_v\dot{e} + k_pe$ |
| Critical damping | $k_v = 2\sqrt{k_p}$ |
| Steady-state error | $e = f_{\mathrm{dist}}/(mk_p)$ |
| Effective inertia at the link | $I + \eta^2 I_m$ |
| Resonance limit | $\omega_n \le \omega_{\mathrm{res}}/2$ |

Source: book Ch. 9, §9.1–9.10.
