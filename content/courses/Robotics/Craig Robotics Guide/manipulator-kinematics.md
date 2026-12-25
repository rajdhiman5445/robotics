---
title: "Ch 3: Manipulator Kinematics"
description: Link parameters, the Denavit-Hartenberg convention in Craig's form, link transforms, forward kinematics, and the standard frames.
order: 3
tags:
  - robotics
  - craig
  - kinematics
  - denavit-hartenberg
---

## 1. Goal of the chapter

**Forward kinematics:** given the joint variables, compute the position and orientation of the tool frame relative to the base frame. The method:

1. Describe each link with four numbers (the **Denavit–Hartenberg parameters**).
2. Attach a frame to each link by a fixed convention.
3. Write the transform between neighbouring link frames from the four parameters.
4. Multiply the transforms along the chain.

## 2. Links and joints

### 2.1 Lower pairs

A manipulator is a set of rigid **links** connected by **joints**. Joints whose two surfaces slide on each other are called **lower pairs**. There are six: revolute, prismatic, cylindrical, planar, screw and spherical. Industrial arms almost always use only **revolute** and **prismatic** joints, each with one degree of freedom. A joint with $n$ DOF can be modelled as $n$ one-DOF joints connected by zero-length links.

Links are numbered from the immobile base, **link 0**, out to link $n$. Joint $i$ connects link $i-1$ to link $i$. Each joint has a **joint axis**: the line about which a revolute joint rotates, or along which a prismatic joint slides.

### 2.2 Describing a link

For kinematics, a link is just a rigid body that holds two joint axes in a fixed relationship. Two lines in space have a unique **common perpendicular** (the mutual perpendicular) unless they are parallel. That gives two numbers per link:

- **Link length** $a_{i-1}$: the distance between axes $i-1$ and $i$, measured along their common perpendicular.
- **Link twist** $\alpha_{i-1}$: the angle between the two axes, measured in a plane perpendicular to the common perpendicular, using the right-hand rule about it.

Intersecting axes give $a_{i-1} = 0$. Parallel axes have infinitely many common perpendiculars; any can be chosen, and $\alpha_{i-1} = 0$.

### 2.3 Describing the connection between links

Neighbouring links share joint axis $i$. Two more numbers describe how they connect:

- **Link offset** $d_i$: the distance along axis $i$ from where common perpendicular $a_{i-1}$ meets it to where $a_i$ meets it. **It is the joint variable for a prismatic joint.**
- **Joint angle** $\theta_i$: the rotation about axis $i$ between the two common perpendiculars. **It is the joint variable for a revolute joint.**

So each link has **three fixed parameters and one variable**. An $n$-joint arm has $4n$ parameters in total.

### 2.4 First and last links

At the two ends of the chain the parameters are partly arbitrary. The convention is to make as many as possible zero:

- Set $a_0 = 0$ and $\alpha_0 = 0$.
- For a revolute joint 1, set $d_1 = 0$; for a prismatic joint 1, set $\theta_1 = 0$. Similarly for joint $n$.

## 3. Attaching frames to links (Craig's convention)

Frame $\{i\}$ is rigidly attached to link $i$, with its $\hat{Z}_i$ axis along **joint axis $i$**. Craig places the frame at the **near** end of the link. This is called the **modified DH convention**, and it differs from the classic DH convention used in some other texts.

### 3.1 The procedure

1. Identify the joint axes and imagine each as an infinite line. For steps 2–5, consider each neighbouring pair of axes $i$ and $i+1$.
2. Find the common perpendicular between them, or their point of intersection. Put the origin of $\{i\}$ where the common perpendicular meets axis $i$, or at the intersection point.
3. Point $\hat{Z}_i$ along joint axis $i$.
4. Point $\hat{X}_i$ along the common perpendicular from axis $i$ toward axis $i+1$. If the axes intersect, point $\hat{X}_i$ normal to the plane containing them.
5. Complete a right-handed frame with $\hat{Y}_i = \hat{Z}_i \times \hat{X}_i$.
6. Choose $\{0\}$ to coincide with $\{1\}$ when the first joint variable is zero. For $\{N\}$, choose the origin and $\hat{X}_N$ freely, usually to make as many parameters zero as possible.

### 3.2 Reading the parameters off the frames

Once the frames are attached, the four parameters have a precise definition:

| Parameter | Definition |
| --- | --- |
| $a_i$ | distance from $\hat{Z}_i$ to $\hat{Z}_{i+1}$, measured along $\hat{X}_i$ |
| $\alpha_i$ | angle from $\hat{Z}_i$ to $\hat{Z}_{i+1}$, measured about $\hat{X}_i$ |
| $d_i$ | distance from $\hat{X}_{i-1}$ to $\hat{X}_i$, measured along $\hat{Z}_i$ |
| $\theta_i$ | angle from $\hat{X}_{i-1}$ to $\hat{X}_i$, measured about $\hat{Z}_i$ |

Usually $a_i \ge 0$ (it's a distance), while $\alpha_i$, $d_i$ and $\theta_i$ are signed. The frame assignment is **not unique**: the sign of $\hat{Z}_i$ and the choice of $\hat{X}_i$ for intersecting axes are free.

## 4. The link transform

The transform from frame $\{i-1\}$ to frame $\{i\}$ is built from four elementary steps, each applied about or along the newest axes:

$$
{}^{i-1}_{i}T = R_X(\alpha_{i-1})\,D_X(a_{i-1})\,R_Z(\theta_i)\,D_Z(d_i),
$$

which multiplies out to

$$
{}^{i-1}_{i}T =
\begin{bmatrix}
c\theta_i & -s\theta_i & 0 & a_{i-1} \\
s\theta_i c\alpha_{i-1} & c\theta_i c\alpha_{i-1} & -s\alpha_{i-1} & -s\alpha_{i-1} d_i \\
s\theta_i s\alpha_{i-1} & c\theta_i s\alpha_{i-1} & c\alpha_{i-1} & c\alpha_{i-1} d_i \\
0 & 0 & 0 & 1
\end{bmatrix}.
$$

Read it as: rotate about $\hat{X}$ by the twist, slide along $\hat{X}$ by the length, rotate about the new $\hat{Z}$ by the joint angle, slide along $\hat{Z}$ by the offset. This is a function of one variable only: $\theta_i$ for a revolute joint or $d_i$ for a prismatic joint.

> **Classic vs. modified DH.** The classic convention puts frame $\{i\}$ at the far end of link $i$, on axis $i+1$, and builds the transform as $R_Z(\theta_i)D_Z(d_i)D_X(a_i)R_X(\alpha_i)$. Both describe the same robot, but the parameter tables are different. Always check which convention a DH table uses before using it.

## 5. Forward kinematics

Concatenate the link transforms:

$$
{}^{0}_{N}T = {}^{0}_{1}T\;{}^{1}_{2}T\;{}^{2}_{3}T\cdots{}^{N-1}_{N}T .
$$

The result is a function of all $N$ joint variables. Its rotation part gives the orientation of the last link, and its fourth column gives the position of the last frame's origin.

### 5.1 Example: three-link planar arm (RRR)

All three axes are parallel and point out of the plane, with link lengths $L_1$ and $L_2$.

| $i$ | $\alpha_{i-1}$ | $a_{i-1}$ | $d_i$ | $\theta_i$ |
| --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 0 | $\theta_1$ |
| 2 | 0 | $L_1$ | 0 | $\theta_2$ |
| 3 | 0 | $L_2$ | 0 | $\theta_3$ |

Multiplying the three transforms, with $c_{123} = \cos(\theta_1+\theta_2+\theta_3)$:

$$
{}^{0}_{3}T =
\begin{bmatrix}
c_{123} & -s_{123} & 0 & L_1 c_1 + L_2 c_{12} \\
s_{123} & c_{123} & 0 & L_1 s_1 + L_2 s_{12} \\
0 & 0 & 1 & 0 \\
0 & 0 & 0 & 1
\end{bmatrix}.
$$

The angles add because the axes are parallel. Note that $L_3$ does not appear: frame $\{3\}$ sits at joint 3, and the hand is reached by a separate tool transform (§7).

## 6. Actuator space, joint space and Cartesian space

A manipulator's position can be described three ways:

- **Actuator space:** the actuator positions, which is often what the sensors measure.
- **Joint space:** the $n\times1$ **joint vector** of joint variables.
- **Cartesian space:** position along orthogonal axes plus orientation by any Chapter 2 convention (also called task space or operational space).

Actuators don't always drive joints directly. Two motors may act as a **differential pair** on one joint, or a linear actuator may turn a revolute joint through a four-bar linkage. The actuator-to-joint mapping then has to be solved for that specific robot. This chapter maps actuator space to joint space to Cartesian space; Chapter 4 does the reverse.

## 7. Industrial examples

### 7.1 The PUMA 560

A six-revolute-joint arm whose last three axes intersect at one point, the **wrist point**. Its DH parameters in Craig's convention are:

| $i$ | $\alpha_{i-1}$ | $a_{i-1}$ | $d_i$ | $\theta_i$ |
| --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 0 | $\theta_1$ |
| 2 | $-90°$ | 0 | 0 | $\theta_2$ |
| 3 | 0 | $a_2$ | $d_3$ | $\theta_3$ |
| 4 | $-90°$ | $a_3$ | $d_4$ | $\theta_4$ |
| 5 | $90°$ | 0 | 0 | $\theta_5$ |
| 6 | $-90°$ | 0 | 0 | $\theta_6$ |

The book builds ${}^{0}_{6}T$ efficiently in pieces: ${}^{4}_{6}T = {}^{4}_{5}T\,{}^{5}_{6}T$, then ${}^{3}_{6}T$, and in parallel ${}^{1}_{3}T$. Since joints 2 and 3 are parallel, $c_{23}$ and $s_{23}$ appear, just as $c_{12}$ did in the planar arm.

### 7.2 The Yasukawa Motoman L-3

A five-DOF arm in which some joints are driven by **linear actuators** through linkages and others through chains. It shows the actuator-to-joint mapping in practice: the joint angles are found from the actuator readings with trigonometry (for example, the law of cosines on the triangle formed by the actuator and the link), and only then can the DH transforms be applied.

## 8. Frames with standard names

Programming and planning become easier with a fixed vocabulary of frames:

| Frame | Symbol | Meaning |
| --- | --- | --- |
| Base | $\{B\}$ | On the immobile base; same as $\{0\}$ |
| Station | $\{S\}$ | Task-relevant frame (on a table or fixture), also called the universe, world or user frame. Given relative to $\{B\}$: ${}^{B}_{S}T$ |
| Wrist | $\{W\}$ | On the last link; same as $\{N\}$. ${}^{B}_{W}T = {}^{0}_{N}T$ |
| Tool | $\{T\}$ | At the tool tip, for example between the gripper's fingers. Given relative to $\{W\}$: ${}^{W}_{T}T$ |
| Goal | $\{G\}$ | Where the tool should be at the end of a motion, given relative to $\{S\}$ |

## 9. Where is the tool?

The first job of a robot system is to report the tool position relative to the station frame. Walk around the transform graph:

$$
{}^{S}_{T}T = {}^{B}_{S}T^{-1}\;{}^{B}_{W}T\;{}^{W}_{T}T .
$$

The middle term comes from forward kinematics; the outer two are fixed and stored. Many robot systems call this function `WHERE`.

## 10. Computational considerations

- Exploit the structure: many DH parameters are 0 or $\pm90°$, so most products collapse. Multiply only the non-trivial terms.
- Compute sines and cosines once per joint, and use $c_{12}$, $s_{12}$ by the angle-sum identities where axes are parallel.
- Factor shared sub-products ("backward" or "forward" accumulation) instead of multiplying full $4\times4$ matrices.

## 11. Common mistakes

> **Common mistake:** mixing the classic and modified DH conventions. In Craig, row $i$ of the table holds $\alpha_{i-1}$ and $a_{i-1}$ but $d_i$ and $\theta_i$.

> **Common mistake:** putting $\hat{Z}_i$ along the link instead of along joint axis $i$. The $Z$ axis is always the joint axis.

> **Common mistake:** forgetting that the parameters depend on the frame choice. Two people can draw different, equally valid tables for one robot.

## 12. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Link transform | $R_X(\alpha_{i-1})D_X(a_{i-1})R_Z(\theta_i)D_Z(d_i)$ |
| Forward kinematics | ${}^{0}_{N}T = \prod_{i=1}^{N} {}^{i-1}_{i}T$ |
| Planar RRR position | $x = L_1c_1 + L_2c_{12}$, $y = L_1s_1 + L_2s_{12}$ |
| Tool in station | ${}^{S}_{T}T = {}^{B}_{S}T^{-1}\,{}^{B}_{W}T\,{}^{W}_{T}T$ |

Source: book Ch. 3, §3.1–3.10.
