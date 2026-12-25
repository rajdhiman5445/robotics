---
title: "Stage 7: Mapping"
description: An occupancy grid map built from sonar readings - probabilities in log-odds, an inverse sensor model for a wide beam, tuning it against the truth - and what pose drift does to a map.
order: 7
tags:
  - mujoco
  - robotics
  - mapping
---

## 1. Remembering what you've seen

Stage 6's avoider forgot every reading the moment it was used. A **map** keeps them. The simplest map that copes well with noisy sensors is an **occupancy grid**: divide the floor into small square cells, and for each cell keep the probability that something is in it.

Our grid covers 4.4 m × 4.4 m (the room plus a margin) in cells of 5 cm: 88 × 88 cells. Every cell starts at probability 0.5, meaning "no idea". Each sonar reading then nudges cells towards **free** (the sound passed through them) or **occupied** (the echo came from there).

## 2. Log-odds

Combining many uncertain readings is a job for Bayes' rule. Assuming each reading is independent given the true map, the update for one cell becomes a simple **sum** if you store the probability as its **log-odds**:

$$
\ell = \ln \frac{p}{1 - p}, \qquad p = 1 - \frac{1}{1 + e^{\ell}}.
$$

$\ell = 0$ is $p = 0.5$; positive means probably occupied, negative probably free. Each reading adds an amount from the **inverse sensor model**: what the reading says about each cell.

$$
\ell_{\text{cell}} \leftarrow \ell_{\text{cell}} + \begin{cases}
\ell_{\text{occ}} & \text{if the echo came from this cell,} \\
\ell_{\text{free}} & \text{if the beam passed through it,} \\
0 & \text{otherwise.}
\end{cases}
$$

We use $\ell_{\text{free}} = -0.4$ and $\ell_{\text{occ}} = +0.4$, and clamp $\ell$ to $[-5, 5]$ ($p$ between 0.007 and 0.993), so the map never becomes so sure that it can't change its mind when something moves. A cell counts as occupied above $p = 0.7$ and free below 0.3.

## 3. A model for a wide beam

A sonar reading of distance $d$ says: *something* is at about distance $d$, somewhere across the beam's width, and nothing is closer, anywhere across the beam. So for each reading:

- every cell along all three rays of the beam, up to just short of $d$, gets $\ell_{\text{free}}$;
- the cells at distance $d$ along each of the three rays (an arc) get $\ell_{\text{occ}}$;
- readings beyond 2 m are only used for free space (far echoes are less trustworthy), and a missed echo adds free space up to 2 m.

Only one of the arc's cells holds the real obstacle, so the arc smears it sideways. The smear is corrected by later readings from other angles, which pass through the wrongly marked cells and mark them free. How strongly to mark the arc is a tuning choice, and it matters: exercise 1 measures it.

Create `mapping.py`:

```python
"""An occupancy grid map built from sonar readings, using log-odds."""
import numpy as np

SONAR_ANGLES = np.radians([0.0, 30.0, -30.0])      # front, left, right, relative to heading
SONAR_OFFSETS = np.array([[0.07, 0.0], [0.06, 0.05], [0.06, -0.05]])   # mount points (m)
BEAM = np.radians([-10.0, 0.0, 10.0])               # rays across each sonar's beam


class OccupancyGrid:
    def __init__(self, size=4.4, resolution=0.05, origin=(-2.2, -2.2), max_range=2.0,
                 l_occ=0.4, l_free=-0.4, l_max=5.0):
        self.res = resolution
        self.origin = np.asarray(origin, dtype=float)       # world (x, y) of cell (0, 0)'s corner
        self.n = int(round(size / resolution))
        self.log_odds = np.zeros((self.n, self.n))          # indexed [row = y, col = x]
        self.max_range = max_range                          # trust readings only up to here
        self.l_occ, self.l_free, self.l_max = l_occ, l_free, l_max

    def to_cell(self, xy):
        """World (x, y) -> integer (row, col). Works on arrays of points too."""
        ij = np.floor((np.asarray(xy) - self.origin) / self.res).astype(int)
        if ij.ndim == 1:                        # a single point: plain ints, usable as dict keys
            return int(ij[1]), int(ij[0])
        return ij[..., 1], ij[..., 0]

    def to_world(self, row, col):
        """Centre of cell (row, col) in world coordinates."""
        return self.origin + (np.array([col, row]) + 0.5) * self.res

    def inside(self, row, col):
        return (row >= 0) & (row < self.n) & (col >= 0) & (col < self.n)

    def update_beam(self, start, angle, distance):
        """One sonar reading: the echo came from somewhere on an arc `distance` away across the
        beam, and everything closer than that, inside the beam, is free."""
        hit = distance <= self.max_range
        length = min(distance, self.max_range)
        free, occupied = set(), set()
        for ray in angle + BEAM:
            direction = np.array([np.cos(ray), np.sin(ray)])
            # cells the beam passed through: sample every half cell, stop short of the echo
            steps = np.arange(0.0, max(length - self.res, 0.0), self.res / 2)
            rows, cols = self.to_cell(start + np.outer(steps, direction))
            keep = self.inside(rows, cols)
            free.update(zip(rows[keep], cols[keep]))
            if hit:
                r, c = self.to_cell(start + distance * direction)
                if self.inside(r, c):
                    occupied.add((r, c))
        for r, c in free - occupied:
            self.log_odds[r, c] += self.l_free
        for r, c in occupied:
            self.log_odds[r, c] += self.l_occ
        np.clip(self.log_odds, -self.l_max, self.l_max, out=self.log_odds)

    def update(self, pose, sonars):
        """Add one set of sonar readings (front, left, right) taken at `pose` (x, y, theta)."""
        x, y, theta = pose
        c, s = np.cos(theta), np.sin(theta)
        for (ox, oy), rel, d in zip(SONAR_OFFSETS, SONAR_ANGLES, sonars):
            start = np.array([x + c * ox - s * oy, y + s * ox + c * oy])
            self.update_beam(start, theta + rel, d)

    def probability(self):
        """P(occupied) for every cell: 0.5 means unknown."""
        return 1.0 - 1.0 / (1.0 + np.exp(self.log_odds))

    def extent(self):
        """For plt.imshow(..., extent=grid.extent(), origin='lower')."""
        x0, y0 = self.origin
        return [x0, x0 + self.n * self.res, y0, y0 + self.n * self.res]
```

## 4. Build a map

`build_map.py` wanders for five minutes, as in Stage 6, and builds two maps from the same sonar readings: one using the pose from odometry, as the real rover would, and one using the true pose, to see the sensor model's own errors separately.

```python
"""Wander for five minutes and build an occupancy grid map from the sonars and odometry."""
import matplotlib.pyplot as plt
import numpy as np

from avoidance import ObstacleAvoider
from control import VelocityController
from mapping import OccupancyGrid
from odometry import Odometry, calibrate_gyro
from rover import Rover, run
from worlds import draw_room, make_room

START = (-1.2, -1.6, 0.6)
rover = Rover(model=make_room(start=START))
bias = calibrate_gyro(rover)
odometry = Odometry(*START, gyro_weight=1.0, gyro_bias=bias)   # we know where we put it down
avoider = ObstacleAvoider()
velocity = VelocityController()
grid = OccupancyGrid()                      # built from the odometry estimate
truth_grid = OccupancyGrid()                # built from the true pose, for comparison


def controller(r):
    gyro_z, _ = r.read_imu()
    pose = odometry.update(r.read_encoders(), gyro_z)
    sonars = r.read_sonars()
    grid.update(pose, sonars)
    truth_grid.update(r.true_pose(), sonars)
    velocity.update(r, *avoider.command(sonars))


run(rover, controller, duration=300.0)
error = np.hypot(*(odometry.pose[:2] - rover.true_pose()[:2]))
print(f"odometry error after {rover.time:.0f} s: {100 * error:.1f} cm")
for name, g in [("true pose", truth_grid), ("odometry", grid)]:
    p = g.probability()
    print(f"map from {name:9s}: {np.mean(p > 0.7):.1%} occupied, {np.mean(p < 0.3):.1%} free,"
          f" {np.mean((p >= 0.3) & (p <= 0.7)):.1%} unknown")

fig, axes = plt.subplots(1, 2, figsize=(14, 7))
for ax, g, title in [(axes[0], truth_grid, "(a) using the true pose"),
                     (axes[1], grid, "(b) using odometry")]:
    ax.imshow(g.probability(), origin="lower", extent=g.extent(), cmap="gray_r", vmin=0, vmax=1)
    draw_room(ax)
    for patch in ax.patches:             # outline the true obstacles instead of filling them
        patch.set_fill(False)
        patch.set_edgecolor("#e06c5a")
        patch.set_linewidth(1.5)
    ax.grid(False)
    ax.set_title(title)
plt.tight_layout()
plt.show()
```

```text
odometry error after 305 s: 13.5 cm
map from true pose: 8.7% occupied, 89.5% free, 1.8% unknown
map from odometry : 8.4% occupied, 88.3% free, 3.2% unknown
```

![Two occupancy grids of the room side by side, black for occupied and white for free, with the true obstacles outlined in red. Left, built from the true pose: walls and obstacle edges line up closely with the outlines. Right, built from odometry: the same shapes, but rotated and shifted a little, with doubled walls in the corners.](./map-true-vs-odometry.png)

**Map (a)**, with perfect poses, shows what the sensor model can do. The walls and obstacle edges are sharp and in the right places. The insides of obstacles stay grey (the sonar can't see inside), and a few faint streaks are leftovers of the arcs.

**Map (b)** is what the rover itself would build. Everything is recognisable, but walls are doubled and obstacles are shifted, because the pose estimate drifted by up to 13.5 cm and a few degrees over five minutes, and each reading was placed using the pose at that moment. A wall seen early and seen again late ends up in two places.

That's the central problem of mobile robotics: **mapping needs a good pose, and a good pose needs a map** to correct the drift. Solving both together is **SLAM** (simultaneous localization and mapping): when the rover sees a wall it has already mapped, it corrects its pose to make the two agree. It's beyond this project, but it's the natural next step, and ROS 2 has ready-made SLAM packages (`slam_toolbox`) for exactly this kind of robot, used with a lidar rather than three sonars.

## 5. Exercises

**1.** Compare three sensor models on the same recorded drive: the beam with $\ell_{\text{occ}} = 0.4$, the beam with $\ell_{\text{occ}} = 0.85$, and a single ray. Score each map against the true room: count "phantom" occupied cells, more than one cell away from any real obstacle, and the unknown fraction.

<details>
<summary>Solution</summary>

Recording the poses and readings once and replaying them into each map makes the comparison fair: every map sees exactly the same data.

```python
"""Compare sensor-model settings: record one drive, map it several ways, score against the truth."""
import numpy as np

import mapping
from avoidance import ObstacleAvoider
from control import VelocityController
from mapping import OccupancyGrid
from planning import dilate
from rover import Rover, run
from worlds import DEFAULT_OBSTACLES, ROOM, make_room


def true_occupancy(grid, obstacles=DEFAULT_OBSTACLES):
    """True where a cell's centre is inside an obstacle or outside the room."""
    rows, cols = np.indices((grid.n, grid.n))
    x = grid.origin[0] + (cols + 0.5) * grid.res        # cell centres in world coordinates
    y = grid.origin[1] + (rows + 0.5) * grid.res
    occupied = (np.abs(x) > ROOM / 2) | (np.abs(y) > ROOM / 2)
    for obs in obstacles:
        if obs[0] == "box":
            _, ox, oy, hx, hy = obs
            occupied |= (np.abs(x - ox) <= hx) & (np.abs(y - oy) <= hy)
        else:
            _, ox, oy, r = obs
            occupied |= np.hypot(x - ox, y - oy) <= r
    return occupied


# 1. Record three minutes of wandering: true poses and sonar readings
rover = Rover(model=make_room(start=(-1.2, -1.6, 0.6)))
avoider, velocity, log = ObstacleAvoider(), VelocityController(), []


def record(r):
    sonars = r.read_sonars()
    log.append((r.true_pose(), sonars))
    velocity.update(r, *avoider.command(sonars))


run(rover, record, 180.0)

# 2. Build maps from the same log with different settings, and score them
for name, beam, l_occ in [("3 rays, l_occ 0.4", [-10, 0, 10], 0.4),
                          ("3 rays, l_occ 0.85", [-10, 0, 10], 0.85),
                          ("1 ray,  l_occ 0.4", [0], 0.4)]:
    mapping.BEAM = np.radians(beam)
    grid = OccupancyGrid(l_occ=l_occ)
    for pose, sonars in log:
        grid.update(pose, sonars)
    p = grid.probability()
    truth = true_occupancy(grid)
    false_occupied = np.sum((p > 0.7) & ~dilate(truth, 1.5))   # more than a cell from anything
    unknown = np.mean((p >= 0.3) & (p <= 0.7))
    print(f"{name}: {false_occupied:3d} phantom occupied cells, {unknown:.1%} unknown")
```

```text
3 rays, l_occ 0.4:  33 phantom occupied cells, 6.3% unknown
3 rays, l_occ 0.85: 128 phantom occupied cells, 6.1% unknown
1 ray,  l_occ 0.4: 105 phantom occupied cells, 20.4% unknown
```

A strong arc ($\ell_{\text{occ}} = 0.85$) marks the wrong cells of each arc too firmly for later readings to clear: four times as many phantoms. A single ray sees much less (20% unknown against 6%), and its occupied marks are often misplaced, because the real echo came from the edge of the beam while the ray points down its centre. Measuring against ground truth, as here, is the only reliable way to tune a sensor model.

</details>

**2.** Why clamp the log-odds at ±5? Think of what happens without a clamp when someone moves a chair the rover has already seen a hundred times.

<details>
<summary>Solution</summary>

Without a clamp, a hundred "occupied" readings give $\ell = 40$ and it takes another hundred "free" readings to bring the cell back to unknown, let alone free. The map becomes stubborn and can't follow changes. With a clamp at 5, about thirteen free readings undo the most confident "occupied" cell. The clamp trades a little certainty for the ability to change.

</details>

**3.** Make the grid finer: 2.5 cm cells (`resolution=0.025`). Does the map get better? What does it cost?

<details>
<summary>Solution</summary>

`OccupancyGrid(size=4.4, resolution=0.025)` has 176 × 176 = 30,976 cells, four times as many. Running exercise 1's comparison with both sizes on the same recorded drive:

- Obstacle edges found: 97% with 5 cm cells, 96% with 2.5 cm. No better.
- Phantom occupied area: down from the equivalent of 33 coarse cells to about 1. The arcs' smear almost disappears.
- Unknown area: up from 6% to 13.5%. Each fine cell gets fewer readings, so more of them never reach a decision.
- Time: 7.0 s instead of 5.2 s to process the three minutes of readings, and Stage 8's planner has four times as many cells to search.

So a finer grid is cleaner but patchier and slower. With the sonar's 1–2 cm of noise, its wide beam and the pose drift, 5 cm cells are a sensible compromise for this rover: choose the cell size from the sensor and the robot's size, not as small as possible.

</details>

## 6. Common bugs

| Symptom | Cause |
| --- | --- |
| The map is mirrored or rotated 90° | Rows and columns swapped: rows are y, columns are x, and `imshow` needs `origin="lower"` |
| Obstacles appear but never free space | Free cells not updated along the beam, or the hit cell also marked free |
| The whole map slowly turns grey or black | Missing clamp, or free and occupied updates unbalanced |
| Thin streaks fan out from obstacles | The arc marked too strongly; lower $\ell_{\text{occ}}$ |
| Map looks fine but shifted | The sonar mounting offsets or angles not applied |
| `IndexError` near the edges | Readings landing outside the grid not filtered |

## 7. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Log-odds | $\ell = \ln\frac{p}{1-p}$, $p = 1 - \frac{1}{1+e^{\ell}}$ |
| Update | $\ell \mathrel{+}= \ell_{\text{occ}}$ at the echo, $\ell_{\text{free}}$ along the beam |
| Our values | $\ell_{\text{occ}} = 0.4$, $\ell_{\text{free}} = -0.4$, clamp $\pm 5$, cells 5 cm, trust 2 m |
| World to cell | `grid.to_cell((x, y))` gives `(row, col)` |
| Cell to world | `grid.to_world(row, col)` gives the cell centre |
| Show it | `plt.imshow(grid.probability(), origin="lower", extent=grid.extent(), cmap="gray_r")` |

**Next:** [Stage 8: Path planning and exploration](/projects/Rover%20Simulation/path-planning/).
