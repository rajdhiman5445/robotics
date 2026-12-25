---
title: "Ch 2: Spatial Descriptions and Transformations"
description: Positions, rotation matrices, frames, homogeneous transforms, transform equations, and every common way to represent orientation.
order: 2
tags:
  - robotics
  - craig
  - transformations
  - rotation
---

## 1. Why this chapter matters

Everything in robotics is an object located in space: links, tools, parts, obstacles. Each is described by its **position** and **orientation**. This chapter builds the mathematical language for those descriptions and for changing them from one coordinate frame to another. Every later chapter uses it.

The book assumes a **universe frame** exists, and every other frame can be traced back to it.

## 2. Descriptions

### 2.1 Position

A point is located relative to frame $\{A\}$ by a $3\times1$ **position vector**:

$$
{}^{A}P = \begin{bmatrix} p_x \\ p_y \\ p_z \end{bmatrix}.
$$

The leading superscript says which frame the numbers are measured in. Each component is the projection of the vector onto one axis of $\{A\}$.

### 2.2 Orientation: the rotation matrix

To describe a body's orientation, attach a frame $\{B\}$ to it and write the unit vectors of $\{B\}$'s axes in terms of $\{A\}$. Stack them as columns:

$$
{}^{A}_{B}R = \begin{bmatrix} {}^{A}\hat{X}_B & {}^{A}\hat{Y}_B & {}^{A}\hat{Z}_B \end{bmatrix}
= \begin{bmatrix}
\hat{X}_B\cdot\hat{X}_A & \hat{Y}_B\cdot\hat{X}_A & \hat{Z}_B\cdot\hat{X}_A \\
\hat{X}_B\cdot\hat{Y}_A & \hat{Y}_B\cdot\hat{Y}_A & \hat{Z}_B\cdot\hat{Y}_A \\
\hat{X}_B\cdot\hat{Z}_A & \hat{Y}_B\cdot\hat{Z}_A & \hat{Z}_B\cdot\hat{Z}_A
\end{bmatrix}.
$$

Each entry is the dot product of two unit vectors, so it is the cosine of the angle between them. That is why the entries are called **direction cosines**.

- **Columns** of ${}^{A}_{B}R$ = axes of $\{B\}$ written in $\{A\}$.
- **Rows** of ${}^{A}_{B}R$ = axes of $\{A\}$ written in $\{B\}$.

So the description of $\{A\}$ relative to $\{B\}$ is the transpose, and the inverse of a rotation matrix is its transpose:

$$
{}^{B}_{A}R = {}^{A}_{B}R^{T} = {}^{A}_{B}R^{-1},
\qquad
R^{T}R = I_3 .
$$

### 2.3 Frames

A **frame** packages a position and an orientation: four vectors, or equivalently one rotation matrix plus one position vector giving the frame's origin:

$$
\{B\} = \{\, {}^{A}_{B}R,\ {}^{A}P_{BORG} \,\}.
$$

A pure position is a frame with $R=I$; a pure orientation is a frame with zero position. When drawn, an arrow from one origin to another means "the head frame is known relative to the tail frame".

## 3. Mappings: changing the description of a point

A **mapping** changes how a point is described. The point itself does not move; only the frame we measure it in changes.

### 3.1 Translated frames

If $\{B\}$ has the same orientation as $\{A\}$ and its origin is at ${}^{A}P_{BORG}$:

$$
{}^{A}P = {}^{B}P + {}^{A}P_{BORG}.
$$

Adding vectors from different frames is allowed only in this special case of identical orientations.

### 3.2 Rotated frames

If the origins coincide:

$$
{}^{A}P = {}^{A}_{B}R\,{}^{B}P .
$$

**Notation trick:** a leading subscript "cancels" the leading superscript of the next quantity. Here the $B$'s cancel, leaving an $A$ quantity.

### 3.3 General frames and the homogeneous transform

With both rotation and offset, rotate first, then add the origin offset:

$$
{}^{A}P = {}^{A}_{B}R\,{}^{B}P + {}^{A}P_{BORG}.
$$

To write this as a single matrix product, append a 1 to each position vector and the row $[0\ 0\ 0\ 1]$ to the matrix:

$$
\begin{bmatrix} {}^{A}P \\ 1 \end{bmatrix}
=
\begin{bmatrix} {}^{A}_{B}R & {}^{A}P_{BORG} \\ 0\ 0\ 0 & 1 \end{bmatrix}
\begin{bmatrix} {}^{B}P \\ 1 \end{bmatrix},
\qquad\text{written}\qquad
{}^{A}P = {}^{A}_{B}T\,{}^{B}P .
$$

The $4\times4$ matrix ${}^{A}_{B}T$ is the **homogeneous transform**. It is mainly a notational convenience: a program usually does the rotate-and-add directly instead of multiplying by ones and zeros. (In computer graphics, a different last row or a non-orthonormal upper block gives perspective and scaling.)

## 4. Operators: moving points

The same matrices can also **move** a point within one frame.

| Operator | Formula | Notes |
| --- | --- | --- |
| Translation | ${}^{A}P_2 = {}^{A}P_1 + {}^{A}Q$ | As a matrix: $D_Q(q)$, identity rotation with $Q$ in the last column |
| Rotation | ${}^{A}P_2 = R_K(\theta)\,{}^{A}P_1$ | Rotates the vector by $\theta$ about axis $\hat{K}$ |
| General | ${}^{A}P_2 = T\,{}^{A}P_1$ | Rotation followed by translation |

The key fact: **the rotation matrix that rotates vectors by $R$ is the same as the one that describes a frame rotated by $R$ relative to the reference frame.** Moving a vector "forward" is the same mathematics as moving the frame "backward".

The rotations about the principal axes are:

$$
R_X(\theta)=\begin{bmatrix}1&0&0\\0&c\theta&-s\theta\\0&s\theta&c\theta\end{bmatrix},\quad
R_Y(\theta)=\begin{bmatrix}c\theta&0&s\theta\\0&1&0\\-s\theta&0&c\theta\end{bmatrix},\quad
R_Z(\theta)=\begin{bmatrix}c\theta&-s\theta&0\\s\theta&c\theta&0\\0&0&1\end{bmatrix}.
$$

## 5. Three interpretations of a transform

The same $4\times4$ matrix can be read three ways (book §2.5):

1. **Description of a frame:** ${}^{A}_{B}T$ describes $\{B\}$ relative to $\{A\}$. The columns of $R$ are $\{B\}$'s axes; $P$ is $\{B\}$'s origin.
2. **Mapping:** ${}^{A}_{B}T$ converts ${}^{B}P$ into ${}^{A}P$.
3. **Operator:** $T$ moves a point ${}^{A}P_1$ to a new point ${}^{A}P_2$ in the same frame.

From here on, "frame" and "transform" are used almost interchangeably.

## 6. Transformation arithmetic

### 6.1 Compound transforms

If $\{C\}$ is known relative to $\{B\}$, and $\{B\}$ relative to $\{A\}$:

$$
{}^{A}_{C}T = {}^{A}_{B}T\;{}^{B}_{C}T
=
\begin{bmatrix} {}^{A}_{B}R\,{}^{B}_{C}R & {}^{A}_{B}R\,{}^{B}P_{CORG} + {}^{A}P_{BORG} \\ 0\ 0\ 0 & 1\end{bmatrix}.
$$

### 6.2 Inverting a transform

Inverting a $4\times4$ matrix numerically is wasteful. Use the structure instead:

$$
{}^{B}_{A}T = {}^{A}_{B}T^{-1}
=
\begin{bmatrix} {}^{A}_{B}R^{T} & -{}^{A}_{B}R^{T}\,{}^{A}P_{BORG} \\ 0\ 0\ 0 & 1\end{bmatrix}.
$$

The rotation part is just transposed; the new origin is the old origin rotated into $\{B\}$ and negated.

## 7. Transform equations

When frames form a closed loop, the transform from one frame to another can be computed along either path, so the two products must be equal. For example, if both paths connect $\{U\}$ to $\{D\}$:

$$
{}^{U}_{D}T = {}^{U}_{A}T\;{}^{A}_{D}T = {}^{U}_{B}T\;{}^{B}_{C}T\;{}^{C}_{D}T .
$$

Any one unknown transform in the loop can then be solved for by premultiplying and postmultiplying with inverses:

$$
{}^{B}_{C}T = {}^{U}_{B}T^{-1}\;{}^{U}_{A}T\;{}^{A}_{D}T\;{}^{C}_{D}T^{-1}.
$$

A **transform graph** (frames as nodes, known transforms as arcs) makes this mechanical: walk around the loop, and traverse an arc against its arrow by using the inverse. This is how, in later chapters, the robot locates a bolt relative to its tool, or the tool relative to a table.

## 8. More on representing orientation

### 8.1 Why look for something smaller than a matrix?

A rotation matrix has 9 numbers but only **3 degrees of freedom**: the three columns are unit length (3 constraints) and mutually orthogonal (3 constraints). A **proper orthonormal** matrix has $\det R = +1$; a determinant of $-1$ would describe a left-handed (reflected) frame.

**Cayley's formula** shows that 3 parameters suffice: every proper orthonormal matrix can be written from a $3\times3$ skew-symmetric matrix $S$ (only 3 free entries) as

$$
R = (I_3 - S)^{-1}(I_3 + S),
\qquad
S = \begin{bmatrix} 0 & -s_z & s_y \\ s_z & 0 & -s_x \\ -s_y & s_x & 0 \end{bmatrix}.
$$

(This form covers every rotation except those through exactly 180°.)

**Rotations don't commute:** $R_A R_B \ne R_B R_A$ in general. The order of a sequence of rotations matters.

### 8.2 The two-argument arctangent

Inverse formulas below use $\operatorname{Atan2}(y,x)$, which returns the angle of $(x,y)$ in the full range $(-180°, 180°]$ by checking the signs of both arguments. A plain $\tan^{-1}(y/x)$ loses the quadrant.

### 8.3 X-Y-Z fixed angles (roll, pitch, yaw)

Start with $\{B\}$ aligned with $\{A\}$. Rotate $\{B\}$ about $\hat{X}_A$ by $\gamma$, then about $\hat{Y}_A$ by $\beta$, then about $\hat{Z}_A$ by $\alpha$. All rotations are about the **fixed** reference axes, so each new rotation premultiplies:

$$
{}^{A}_{B}R_{XYZ}(\gamma,\beta,\alpha) = R_Z(\alpha)\,R_Y(\beta)\,R_X(\gamma)
=
\begin{bmatrix}
c\alpha c\beta & c\alpha s\beta s\gamma - s\alpha c\gamma & c\alpha s\beta c\gamma + s\alpha s\gamma \\
s\alpha c\beta & s\alpha s\beta s\gamma + c\alpha c\gamma & s\alpha s\beta c\gamma - c\alpha s\gamma \\
-s\beta & c\beta s\gamma & c\beta c\gamma
\end{bmatrix}.
$$

**Inverse:** given $R = [r_{ij}]$,

$$
\beta = \operatorname{Atan2}\!\left(-r_{31},\ \sqrt{r_{11}^2 + r_{21}^2}\right),\quad
\alpha = \operatorname{Atan2}\!\left(\frac{r_{21}}{c\beta},\ \frac{r_{11}}{c\beta}\right),\quad
\gamma = \operatorname{Atan2}\!\left(\frac{r_{32}}{c\beta},\ \frac{r_{33}}{c\beta}\right).
$$

Taking the positive square root picks the solution with $-90° \le \beta \le 90°$. When $\beta = \pm 90°$, $c\beta = 0$ and only $\alpha \pm \gamma$ is determined: the representation is **degenerate**. The convention is to set $\alpha = 0$, giving $\gamma = \operatorname{Atan2}(r_{12}, r_{22})$ for $\beta = 90°$ and $\gamma = -\operatorname{Atan2}(r_{12}, r_{22})$ for $\beta = -90°$.

### 8.4 Z-Y-X Euler angles

Now rotate about the **moving** axes of $\{B\}$: first about $\hat{Z}_B$ by $\alpha$, then about the new $\hat{Y}_B$ by $\beta$, then about the new $\hat{X}_B$ by $\gamma$. Each rotation about a moving axis postmultiplies:

$$
{}^{A}_{B}R_{Z'Y'X'}(\alpha,\beta,\gamma) = R_Z(\alpha)\,R_Y(\beta)\,R_X(\gamma).
$$

This is the **same matrix** as X-Y-Z fixed angles. The general rule:

> **Duality:** three rotations about fixed axes give the same final orientation as the same three rotations taken in the opposite order about moving axes.

### 8.5 Z-Y-Z Euler angles

Rotate about $\hat{Z}_B$ by $\alpha$, then the new $\hat{Y}_B$ by $\beta$, then the new $\hat{Z}_B$ by $\gamma$:

$$
{}^{A}_{B}R_{Z'Y'Z'}(\alpha,\beta,\gamma) = R_Z(\alpha)R_Y(\beta)R_Z(\gamma)
=
\begin{bmatrix}
c\alpha c\beta c\gamma - s\alpha s\gamma & -c\alpha c\beta s\gamma - s\alpha c\gamma & c\alpha s\beta \\
s\alpha c\beta c\gamma + c\alpha s\gamma & -s\alpha c\beta s\gamma + c\alpha c\gamma & s\alpha s\beta \\
-s\beta c\gamma & s\beta s\gamma & c\beta
\end{bmatrix}.
$$

**Inverse** (choosing $0 \le \beta \le 180°$):

$$
\beta = \operatorname{Atan2}\!\left(\sqrt{r_{31}^2 + r_{32}^2},\ r_{33}\right),\quad
\alpha = \operatorname{Atan2}\!\left(\frac{r_{23}}{s\beta},\ \frac{r_{13}}{s\beta}\right),\quad
\gamma = \operatorname{Atan2}\!\left(\frac{r_{32}}{s\beta},\ \frac{-r_{31}}{s\beta}\right).
$$

Degenerate when $\beta = 0$ or $180°$ (the first and last axes line up). Setting $\alpha = 0$: for $\beta = 0$, $\gamma = \operatorname{Atan2}(-r_{12}, r_{11})$; for $\beta = 180°$, $\gamma = \operatorname{Atan2}(r_{12}, -r_{11})$.

### 8.6 All 24 angle-set conventions

Counting every axis order (consecutive axes must differ) gives **12 fixed-angle sets** and **12 Euler-angle sets**. By duality, each fixed-angle set equals an Euler set taken in reverse order, so there are 12 distinct parameterizations. All 24 are tabulated in the book's Appendix B. Every one of them has degenerate orientations: this is unavoidable with any 3-parameter set (the same phenomenon is called **gimbal lock**).

### 8.7 Equivalent angle-axis

Any orientation can be reached by **one** rotation through angle $\theta$ about a suitable unit axis $\hat{K} = [k_x\ k_y\ k_z]^T$. With $v\theta = 1 - c\theta$:

$$
R_K(\theta) =
\begin{bmatrix}
k_x k_x v\theta + c\theta & k_x k_y v\theta - k_z s\theta & k_x k_z v\theta + k_y s\theta \\
k_x k_y v\theta + k_z s\theta & k_y k_y v\theta + c\theta & k_y k_z v\theta - k_x s\theta \\
k_x k_z v\theta - k_y s\theta & k_y k_z v\theta + k_x s\theta & k_z k_z v\theta + c\theta
\end{bmatrix}.
$$

**Inverse:**

$$
\theta = \cos^{-1}\!\left(\frac{r_{11} + r_{22} + r_{33} - 1}{2}\right),
\qquad
\hat{K} = \frac{1}{2\sin\theta}\begin{bmatrix} r_{32} - r_{23} \\ r_{13} - r_{31} \\ r_{21} - r_{12}\end{bmatrix}.
$$

This always gives $0 \le \theta \le 180°$; the pair $(\hat{K}, \theta)$ and $(-\hat{K}, -\theta)$ describe the same orientation. The formula breaks down as $\theta \to 0$ (axis undefined) and near $180°$ (division by a small $\sin\theta$). The product $\theta\hat{K}$ is a compact 3-number description.

### 8.8 Euler parameters (unit quaternion)

From the angle-axis pair, define four numbers:

$$
\epsilon_1 = k_x \sin\tfrac{\theta}{2},\quad
\epsilon_2 = k_y \sin\tfrac{\theta}{2},\quad
\epsilon_3 = k_z \sin\tfrac{\theta}{2},\quad
\epsilon_4 = \cos\tfrac{\theta}{2},
\qquad
\epsilon_1^2+\epsilon_2^2+\epsilon_3^2+\epsilon_4^2 = 1 .
$$

They are a point on the unit 4-D hypersphere. The rotation matrix is

$$
R_{\epsilon} =
\begin{bmatrix}
1 - 2\epsilon_2^2 - 2\epsilon_3^2 & 2(\epsilon_1\epsilon_2 - \epsilon_3\epsilon_4) & 2(\epsilon_1\epsilon_3 + \epsilon_2\epsilon_4) \\
2(\epsilon_1\epsilon_2 + \epsilon_3\epsilon_4) & 1 - 2\epsilon_1^2 - 2\epsilon_3^2 & 2(\epsilon_2\epsilon_3 - \epsilon_1\epsilon_4) \\
2(\epsilon_1\epsilon_3 - \epsilon_2\epsilon_4) & 2(\epsilon_2\epsilon_3 + \epsilon_1\epsilon_4) & 1 - 2\epsilon_1^2 - 2\epsilon_2^2
\end{bmatrix},
$$

and the inverse is

$$
\epsilon_4 = \tfrac{1}{2}\sqrt{1 + r_{11} + r_{22} + r_{33}},\quad
\epsilon_1 = \frac{r_{32} - r_{23}}{4\epsilon_4},\quad
\epsilon_2 = \frac{r_{13} - r_{31}}{4\epsilon_4},\quad
\epsilon_3 = \frac{r_{21} - r_{12}}{4\epsilon_4}.
$$

Euler parameters have **no singularity**: the only trouble is $\epsilon_4 \to 0$ (a 180° rotation), and there the other elements of the matrix can be used to compute the parameters instead. That is why they are popular for interpolating and storing orientations.

### 8.9 Taught and predefined orientations

In practice, users often don't type orientations at all. They **teach** them by jogging the robot to the pose and recording it, or they use a few **predefined** orientations (for example, the gripper pointing straight down) stored in the system.

### 8.10 Comparison

| Representation | Numbers | Singular cases | Typical use |
| --- | --- | --- | --- |
| Rotation matrix | 9 (3 DOF) | None | Computation, composition |
| Fixed or Euler angles | 3 | Two axes aligned (gimbal lock) | Human input and display |
| Angle-axis | 3 or 4 | Axis undefined at 0° | Single-rotation descriptions |
| Euler parameters | 4 (unit norm) | None | Interpolation, storage |

## 9. Free vectors

A **free vector** (velocity, force, moment) is defined only by magnitude and direction, not by a location. Changing its description between frames uses **only the rotation**; the origin offset is irrelevant:

$$
{}^{A}V = {}^{A}_{B}R\,{}^{B}V .
$$

Positions are **bound** vectors and need the full transform; free vectors need only $R$. Applying a $4\times4$ transform to a velocity is a common mistake.

## 10. Computational considerations

- A rotation multiplied by a vector costs 9 multiplications and 6 additions; a $3\times3$ matrix product costs 27 multiplications and 18 additions.
- The order of evaluation changes the cost. To map one vector through a chain, ${}^{A}_{B}R\,{}^{B}_{C}R\,{}^{C}_{D}R\,{}^{D}P$, multiplying the matrices first costs more than applying them to the vector one at a time. But to map **many** vectors through the same chain, compute ${}^{A}_{D}R$ once and reuse it.
- Store and invert transforms through their structure (§6.2), not with a general $4\times4$ inverse.

## 11. Common mistakes

> **Common mistake:** confusing ${}^{A}_{B}R$ with ${}^{B}_{A}R$. Check by reading the columns: the columns of ${}^{A}_{B}R$ must be $\{B\}$'s axes expressed in $\{A\}$.

> **Common mistake:** premultiplying for moving-axis rotations. Fixed axes premultiply; moving (body) axes postmultiply.

> **Common mistake:** using $\tan^{-1}$ instead of $\operatorname{Atan2}$, which puts angles in the wrong quadrant half the time.

## 12. Key equations at a glance

| Idea | Equation |
| --- | --- |
| Rotation inverse | ${}^{B}_{A}R = {}^{A}_{B}R^{T}$ |
| General mapping | ${}^{A}P = {}^{A}_{B}R\,{}^{B}P + {}^{A}P_{BORG}$ |
| Compound transform | ${}^{A}_{C}T = {}^{A}_{B}T\,{}^{B}_{C}T$ |
| Transform inverse | $R \to R^{T}$, $P \to -R^{T}P$ |
| X-Y-Z fixed = Z-Y-X Euler | $R_Z(\alpha)R_Y(\beta)R_X(\gamma)$ |
| Angle-axis angle | $\cos\theta = (r_{11}+r_{22}+r_{33}-1)/2$ |
| Euler parameters | $\epsilon_4 = \cos(\theta/2)$, unit norm |
| Free vector | ${}^{A}V = {}^{A}_{B}R\,{}^{B}V$ |

Source: book Ch. 2, §2.1–2.10, and Appendix B.
