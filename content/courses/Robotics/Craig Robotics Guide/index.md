---
title: "Robotics Guide: Craig's Introduction to Robotics"
description: A chapter-by-chapter concept guide to Craig's Introduction to Robotics (3rd edition), with the key ideas and equations of each chapter and no worked numericals.
order: 0
tags:
  - robotics
  - craig
  - manipulators
---

## 1. What this guide is

A concept guide to John J. Craig, *Introduction to Robotics: Mechanics and Control*, 3rd edition (2005), the book in this folder. Each page covers one chapter: the ideas, the definitions, the key equations and the reasoning behind them, written so you can follow the subject without the book open. Worked numerical examples and exercises are left out; the equations you would use to solve them are all listed.

The book is about **robot manipulators**: arms made of rigid links joined by revolute and prismatic joints.

## 2. How the chapters fit together

The book follows the path from describing where things are to controlling the arm:

| Stage | Question | Chapter |
| --- | --- | --- |
| Describe | How do we write down positions, orientations and frames? | [Ch 2: Spatial descriptions](/courses/Robotics/Craig%20Robotics%20Guide/spatial-descriptions-and-transformations/) |
| Geometry | Where is the tool, given the joints? | [Ch 3: Forward kinematics](/courses/Robotics/Craig%20Robotics%20Guide/manipulator-kinematics/) |
| Geometry | Which joint values put the tool at a goal? | [Ch 4: Inverse kinematics](/courses/Robotics/Craig%20Robotics%20Guide/inverse-manipulator-kinematics/) |
| Motion | How do joint rates map to tool velocity and tool forces to joint torques? | [Ch 5: Jacobians](/courses/Robotics/Craig%20Robotics%20Guide/jacobians-velocities-and-static-forces/) |
| Physics | Which torques produce a motion? | [Ch 6: Dynamics](/courses/Robotics/Craig%20Robotics%20Guide/manipulator-dynamics/) |
| Planning | How should each joint move over time? | [Ch 7: Trajectory generation](/courses/Robotics/Craig%20Robotics%20Guide/trajectory-generation/) |
| Hardware | How do we choose joints, actuators and sensors? | [Ch 8: Mechanism design](/courses/Robotics/Craig%20Robotics%20Guide/manipulator-mechanism-design/) |
| Control | How do we track a trajectory with feedback? | [Ch 9: Linear control](/courses/Robotics/Craig%20Robotics%20Guide/linear-control-of-manipulators/) |
| Control | How do we use the full nonlinear model? | [Ch 10: Nonlinear control](/courses/Robotics/Craig%20Robotics%20Guide/nonlinear-control-of-manipulators/) |
| Control | How do we control contact forces? | [Ch 11: Force control](/courses/Robotics/Craig%20Robotics%20Guide/force-control-of-manipulators/) |
| Software | How do humans program the robot? | [Ch 12: Programming languages](/courses/Robotics/Craig%20Robotics%20Guide/robot-programming-languages-and-systems/) |
| Software | How do we program it in simulation? | [Ch 13: Off-line programming](/courses/Robotics/Craig%20Robotics%20Guide/off-line-programming-systems/) |

[Ch 1: Introduction](/courses/Robotics/Craig%20Robotics%20Guide/introduction/) previews all of these and sets up the notation.

**At run time** a robot chains these stages: a program (Ch 12) names a goal frame, inverse kinematics (Ch 4) turns it into joint angles, the trajectory generator (Ch 7) produces smooth joint set-points, and the controller (Ch 9–11) computes torques using the dynamic model (Ch 6) and the Jacobian (Ch 5).

## 3. Suggested reading order

1. **Core, in order:** Chapters 2, 3, 4 and 5. Everything else depends on frames, DH parameters and the Jacobian.
2. **Dynamics and control:** Chapter 6, then 9 and 10. Chapter 9 sets up the "partitioned controller" that Chapter 10 extends.
3. **Planning:** Chapter 7. It needs Chapter 4 (IK) and Chapter 5 (singularities).
4. **The rest as needed:** Chapter 11 builds on Chapters 5, 6 and 10; Chapters 8, 12 and 13 are largely self-contained.

For obstacle avoidance (only touched on in Ch 7), see this wiki's [path planning chapter](/courses/Robotics/Path%20Planning/path-planning-and-collision-avoidance/).

## 4. Notation cheat sheet

| Symbol | Meaning |
| --- | --- |
| $\{A\}$ | A coordinate frame named A |
| ${}^{A}P$ | A position vector expressed in frame $\{A\}$ |
| ${}^{A}_{B}R$ | Rotation matrix: orientation of $\{B\}$ relative to $\{A\}$ |
| ${}^{A}_{B}T$ | $4\times4$ homogeneous transform of $\{B\}$ relative to $\{A\}$ |
| ${}^{A}P_{BORG}$ | Origin of $\{B\}$ expressed in $\{A\}$ |
| $a_{i-1}$, $\alpha_{i-1}$, $d_i$, $\theta_i$ | DH link length, link twist, link offset, joint angle (Craig's convention) |
| $\Theta$ | Vector of joint variables |
| $c_1$, $s_{12}$ | $\cos\theta_1$, $\sin(\theta_1 + \theta_2)$ |
| $J(\Theta)$ | Jacobian: joint rates to Cartesian velocity |
| $\nu$, $\mathcal{F}$ | $6\times1$ Cartesian velocity and force-moment vectors |
| $M$, $V$, $G$, $F$ | Mass matrix, velocity terms, gravity terms, friction terms |
| $E = \Theta_d - \Theta$ | Servo error |
| $K_p$, $K_v$ | Position and velocity gain matrices |

**The one habit the book insists on:** never add or compare vectors unless they are expressed in the **same** frame. The leading superscript tells you which frame.

## 5. The ten equations to remember

$$
{}^{A}P = {}^{A}_{B}R\,{}^{B}P + {}^{A}P_{BORG}
\qquad\text{(change of frame)}
$$

$$
{}^{A}_{C}T = {}^{A}_{B}T\,{}^{B}_{C}T,
\qquad
{}^{B}_{A}T = \begin{bmatrix} R^{T} & -R^{T}P \\ 0 & 1 \end{bmatrix}
\qquad\text{(compose and invert)}
$$

$$
{}^{i-1}_{i}T = R_X(\alpha_{i-1})\,D_X(a_{i-1})\,R_Z(\theta_i)\,D_Z(d_i)
\qquad\text{(DH link transform)}
$$

$$
{}^{0}_{N}T = {}^{0}_{1}T\,{}^{1}_{2}T\cdots{}^{N-1}_{N}T
\qquad\text{(forward kinematics)}
$$

$$
\nu = J(\Theta)\,\dot{\Theta},
\qquad
\tau = J^{T}(\Theta)\,\mathcal{F}
\qquad\text{(velocity and force duality)}
$$

$$
\tau = M(\Theta)\,\ddot{\Theta} + V(\Theta, \dot{\Theta}) + G(\Theta) + F(\Theta, \dot{\Theta})
\qquad\text{(dynamics)}
$$

$$
\theta(t) = \theta_0 + \frac{3}{t_f^2}(\theta_f - \theta_0)\,t^2 - \frac{2}{t_f^3}(\theta_f - \theta_0)\,t^3
\qquad\text{(rest-to-rest cubic)}
$$

$$
\tau = M(\Theta)\left[\ddot{\Theta}_d + K_v\dot{E} + K_pE\right] + V + G + F
\qquad\text{(computed-torque control)}
$$

$$
\ddot{E} + K_v\dot{E} + K_pE = 0,
\qquad
k_v = 2\sqrt{k_p}
\qquad\text{(critically damped error)}
$$

$$
\det J(\Theta) = 0
\qquad\text{(singularity)}
$$

## 6. Appendices of the book

- **Appendix A:** trigonometric identities. See also the trigonometry cheat sheet in the Intro To Robotics Part 1 folder.
- **Appendix B:** the 24 angle-set conventions (12 fixed-angle, 12 Euler-angle). Summarized in [Ch 2](/courses/Robotics/Craig%20Robotics%20Guide/spatial-descriptions-and-transformations/#8-more-on-representing-orientation).
- **Appendix C:** closed-form solutions of recurring inverse-kinematic equations. The most common ones are in [Ch 4](/courses/Robotics/Craig%20Robotics%20Guide/inverse-manipulator-kinematics/#43-useful-algebraic-tools).
