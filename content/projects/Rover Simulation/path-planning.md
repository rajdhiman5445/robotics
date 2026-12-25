---
title: "Stage 8: Path Planning and Exploration"
description: Planning on an occupancy grid - configuration space and inflation, A* search, following a path with pure pursuit - and the autonomous explorer that maps an unknown room with frontier exploration and stops when it is done.
order: 8
tags:
  - mujoco
  - robotics
  - planning
---

## 1. From a map to a route

With a map, the rover can stop reacting and start **planning**: find a route to a goal that avoids every known obstacle, then drive it. Three pieces:

1. **A cost map**: which cells the rover's centre may be in.
2. **A search**: the shortest route through the allowed cells (A\*).
3. **A path follower**: steering along that route (pure pursuit).

Then the capstone: the **explorer**, which uses all of this on a map it is still building, choosing its own goals until the whole room is known.

## 2. Configuration space

The rover isn't a point: its chassis reaches 16 cm from the axle centre (to the back corners). Rather than checking the whole body against obstacles at every step of a search, planners use a trick: **grow every obstacle by the robot's radius**, and then treat the robot as a point. The set of positions where the point may go is the **configuration space** (C-space). Growing the obstacles is called **inflation**.

We inflate by the rover's radius plus a 5 cm margin, 0.21 m in all. The margin covers pose drift, and the rear corners swinging out when the rover turns on the spot (exercise 3 tells the story of how that margin was chosen). Two more rules:

- **Unknown cells are blocked.** Planning through space you haven't seen is how robots drive into things.
- **A caution cost**: cells within 30 cm of an obstacle cost extra, so routes keep their distance where there's room to.

## 3. A\* search

Think of the grid as a graph: each free cell is a node, linked to its 8 neighbours with a cost of 1 (straight) or $\sqrt 2$ (diagonal), plus the caution cost. The cheapest route is a shortest-path problem.

**Dijkstra's algorithm** expands cells in order of their cost so far, $g$, like a ripple spreading out from the start, until the ripple reaches the goal. **A\*** expands cells in order of

$$
f(n) = g(n) + h(n),
$$

where $h(n)$ is a guess of the remaining cost. With $h$ = the straight-line distance to the goal, which can never overestimate the true remaining cost (it's **admissible**), A\* still finds the cheapest path, but it expands cells toward the goal first and skips most of the rest. With $h = 0$, it is Dijkstra.

To find the nearest **unexplored** area, the explorer uses plain **breadth-first search** instead: spread out from the rover cell by cell, and stop at the first cell that qualifies. That finds the nearest target and the path to it in one pass.

## 4. Pure pursuit

A grid path is a staircase of cell centres; driving it point by point would be jerky. **Pure pursuit** steers toward a point on the path a **lookahead** distance ahead (25 cm here), along the circular arc that passes through it. If that point is at distance $L$ and at angle $\alpha$ from the rover's heading, the arc's curvature is

$$
\kappa = \frac{2\sin\alpha}{L}, \qquad \omega = v\,\kappa.
$$

A longer lookahead gives smoother driving but cuts corners more; a shorter one tracks closely but wobbles. If the target is more than 60° off, the follower turns on the spot first.

## 5. The code

Create `planning.py`:

```python
"""Path planning on an occupancy grid: inflation, A*, frontiers, and pure pursuit."""
import heapq
from collections import deque

import numpy as np

from odometry import wrap_angle

ROVER_RADIUS = 0.16      # m: the axle centre to the farthest corner of the chassis
NEIGHBOURS = [(-1, 0, 1.0), (1, 0, 1.0), (0, -1, 1.0), (0, 1, 1.0),
              (-1, -1, 1.414), (-1, 1, 1.414), (1, -1, 1.414), (1, 1, 1.414)]


def dilate(mask, radius_cells):
    """Grow every True cell of `mask` into a disc of the given radius (in cells)."""
    n = int(np.ceil(radius_cells))
    padded = np.pad(mask, n)                # a border of False, so shifts don't wrap around
    out = np.zeros_like(padded)
    for dr in range(-n, n + 1):
        for dc in range(-n, n + 1):
            if dr * dr + dc * dc <= radius_cells ** 2:
                out |= np.roll(np.roll(padded, dr, axis=0), dc, axis=1)
    return out[n:n + mask.shape[0], n:n + mask.shape[1]]


def costmap(grid, inflate=ROVER_RADIUS + 0.05, caution=0.30):
    """Turn an OccupancyGrid into (blocked, extra_cost) arrays for the planner.

    blocked: cells the rover's centre must not enter (obstacles grown by the rover's size)
             and cells we know nothing about yet.
    extra_cost: a penalty near obstacles, so paths keep a little distance when they can.
    """
    p = grid.probability()
    occupied = p > 0.7
    unknown = (p >= 0.3) & (p <= 0.7)
    blocked = dilate(occupied, inflate / grid.res) | unknown
    near = dilate(occupied, caution / grid.res)
    extra_cost = np.where(near, 3.0, 0.0)
    return blocked, extra_cost


def astar(blocked, extra_cost, start, goal):
    """Shortest path of cells from start to goal (both (row, col)), or None."""
    if blocked[goal]:
        return None
    n_rows, n_cols = blocked.shape

    def h(cell):                                   # straight-line distance: never overestimates
        return np.hypot(cell[0] - goal[0], cell[1] - goal[1])
    open_heap = [(h(start), 0.0, start)]
    came_from = {start: None}
    best = {start: 0.0}
    while open_heap:
        _, g, cell = heapq.heappop(open_heap)
        if cell == goal:
            path = []
            while cell is not None:
                path.append(cell)
                cell = came_from[cell]
            return path[::-1]
        if g > best[cell]:
            continue                               # a stale heap entry; a better one was found
        for dr, dc, step in NEIGHBOURS:
            nxt = (cell[0] + dr, cell[1] + dc)
            if not (0 <= nxt[0] < n_rows and 0 <= nxt[1] < n_cols) or blocked[nxt]:
                continue
            g2 = g + step + extra_cost[nxt]
            if g2 < best.get(nxt, np.inf):
                best[nxt] = g2
                came_from[nxt] = cell
                heapq.heappush(open_heap, (g2 + h(nxt), g2, nxt))
    return None


def frontier_cells(grid):
    """Free cells that touch an unknown cell: the edge of what we've explored."""
    p = grid.probability()
    free = p < 0.3
    unknown = (p >= 0.3) & (p <= 0.7)
    touches_unknown = dilate(unknown, 1.0)
    return free & touches_unknown


def nearest_frontier_path(blocked, frontiers, start, min_distance_cells=6):
    """Breadth-first search out from `start` through unblocked cells; return the path to the
    first frontier cell at least `min_distance_cells` away, or None if there is none."""
    n_rows, n_cols = blocked.shape
    came_from = {start: None}
    queue = deque([(start, 0)])
    while queue:
        cell, depth = queue.popleft()
        if frontiers[cell] and depth >= min_distance_cells:
            path = []
            while cell is not None:
                path.append(cell)
                cell = came_from[cell]
            return path[::-1]
        for dr, dc, _ in NEIGHBOURS:
            nxt = (cell[0] + dr, cell[1] + dc)
            if (0 <= nxt[0] < n_rows and 0 <= nxt[1] < n_cols and nxt not in came_from
                    and not blocked[nxt]):
                came_from[nxt] = cell
                queue.append((nxt, depth + 1))
    return None


def free_start(blocked, cell, max_radius=6):
    """The rover's own cell can look blocked (inflation, map noise): find the closest free one."""
    if not blocked[cell]:
        return cell
    for radius in range(1, max_radius + 1):
        for dr in range(-radius, radius + 1):
            for dc in range(-radius, radius + 1):
                c = (cell[0] + dr, cell[1] + dc)
                if 0 <= c[0] < blocked.shape[0] and 0 <= c[1] < blocked.shape[1] \
                        and not blocked[c]:
                    return c
    return None


class PurePursuit:
    """Follow a list of (x, y) points by steering toward a point `lookahead` metres ahead."""

    def __init__(self, path, lookahead=0.25, speed=0.2, goal_tolerance=0.08):
        self.path = np.asarray(path, dtype=float)
        self.lookahead, self.speed, self.tolerance = lookahead, speed, goal_tolerance
        self.index = 0                      # how far along the path we have got

    @property
    def done(self):
        return self.index >= len(self.path) - 1 and self._last_distance < self.tolerance

    def command(self, pose):
        position = pose[:2]
        distances = np.hypot(*(self.path - position).T)
        # move our place along the path forward to the closest point (never backward)
        self.index = max(self.index, int(np.argmin(distances[self.index:])) + self.index)
        self._last_distance = distances[-1]
        # the target: the first point beyond the lookahead distance, else the path's end
        ahead = np.nonzero(distances[self.index:] > self.lookahead)[0]
        target = self.path[self.index + ahead[0]] if len(ahead) else self.path[-1]

        alpha = wrap_angle(np.arctan2(target[1] - pose[1], target[0] - pose[0]) - pose[2])
        if abs(alpha) > np.radians(60):            # facing the wrong way: turn on the spot
            return 0.0, 1.5 * np.sign(alpha)
        distance = np.hypot(*(target - position))
        curvature = 2 * np.sin(alpha) / max(distance, 1e-3)    # the arc that hits the target
        v = self.speed * min(1.0, self._last_distance / 0.2)   # slow down at the very end
        return v, v * curvature
```

## 6. Plan a route

`plan_route.py` first wanders for three minutes to make a map (using the true pose, as if someone handed us a good map), then plans from one corner of the room to the opposite one, and drives the plan with odometry from a fresh start:

```python
"""Plan a route across a mapped room with A*, then drive it with pure pursuit."""
import matplotlib.pyplot as plt
import numpy as np

from avoidance import ObstacleAvoider
from control import VelocityController
from mapping import OccupancyGrid
from odometry import Odometry, calibrate_gyro
from planning import PurePursuit, astar, costmap
from rover import Rover, run
from worlds import collisions, draw_room, make_room

START, GOAL = (-1.5, -1.6, 0.0), (1.5, 1.6)

# 1. Get a map: drive around for 3 minutes with the true pose, as if someone handed us a map
rover = Rover(model=make_room(start=START), seed=1)
grid = OccupancyGrid()
avoider, velocity = ObstacleAvoider(), VelocityController()


def mapper(r):
    sonars = r.read_sonars()
    grid.update(r.true_pose(), sonars)
    velocity.update(r, *avoider.command(sonars))


run(rover, mapper, duration=180.0)

# 2. Plan on that map
blocked, extra_cost = costmap(grid)
start_cell, goal_cell = grid.to_cell(START[:2]), grid.to_cell(GOAL)
cells = astar(blocked, extra_cost, start_cell, goal_cell)
waypoints = np.array([grid.to_world(r, c) for r, c in cells])
length = np.sum(np.hypot(*np.diff(waypoints, axis=0).T))
print(f"A* path: {len(cells)} cells, {length:.2f} m (straight line {np.hypot(3.0, 3.2):.2f} m)")

# 3. Drive it from a fresh start, using odometry
rover = Rover(model=make_room(start=START), seed=2)
odometry = Odometry(*START, gyro_weight=1.0, gyro_bias=calibrate_gyro(rover))
follower, velocity = PurePursuit(waypoints), VelocityController()
driven, bumps = [], set()


def controller(r):
    gyro_z, _ = r.read_imu()
    pose = odometry.update(r.read_encoders(), gyro_z)
    velocity.update(r, *follower.command(pose))
    driven.append(r.true_pose())
    bumps.update(collisions(r.model, r.data))
    return follower.done


run(rover, controller, duration=60.0)
driven = np.array(driven)
print(f"arrived after {len(driven) * 0.02:.1f} s, {100 * np.hypot(*(driven[-1, :2] - GOAL)):.1f} cm"
      f" from the goal; collisions: {sorted(bumps) or 'none'}")

fig, ax = plt.subplots(figsize=(7.5, 7.5))
shown = np.where(blocked, 0.55, 1.0)                 # blocked cells grey, free cells white
ax.imshow(shown, origin="lower", extent=grid.extent(), cmap="gray", vmin=0, vmax=1)
draw_room(ax)
ax.grid(False)
ax.plot(waypoints[:, 0], waypoints[:, 1], color="#D1B99D", lw=3, label="A* path")
ax.plot(driven[:, 0], driven[:, 1], "--", color="#6fa8dc", lw=2, label="driven (true)")
ax.plot(*START[:2], "o", color="#7bc47f", ms=12, label="start")
ax.plot(*GOAL, "o", color="#e06c5a", ms=12, label="goal")
ax.legend(loc="lower right")
plt.show()
```

```text
A* path: 101 cells, 5.62 m (straight line 4.39 m)
arrived after 28.5 s, 3.1 cm from the goal; collisions: none
```

![The cost map: white free cells, grey blocked cells (grown obstacles and unexplored areas, including most of the top-left of the room). A gold A* path winds from the start at the bottom left, up past the table leg, between the cabinet and the long box, to the goal at the top right; the dashed driven path follows it closely with rounded corners.](./astar-route.png)

The grey area is everything the rover's centre must avoid: the grown obstacles and every cell the three-minute wander never saw (most of the top-left corner). The path threads the gap between the cabinet and the long box, and the driven path rounds off the staircase's corners. It arrives 3 cm from the goal, which is within the follower's tolerance.

## 7. The autonomous explorer

Now the rover gets no map and no goal. It has to decide for itself where to go next. The classic answer is **frontier exploration** (Yamauchi, 1997):

- A **frontier** is a free cell next to an unknown one: the edge of what you've mapped.
- Drive to the nearest frontier. Arriving there, the sonars see into the unknown, the map grows, and the frontier moves.
- Repeat until no reachable frontier is left. Then the room is mapped.

The explorer runs as a small state machine:

| Mode | Does | Next |
| --- | --- | --- |
| **spin** | Turns once on the spot to see all around before moving | explore |
| **explore** | Every 2 s, or when the current path is done: find the nearest frontier with breadth-first search, follow the path with pure pursuit | backup if a sonar reads under 12 cm; done if no frontier is reachable |
| **backup** | Reverses for 0.5 s: a safety net under the planner, for things the map missed | explore, with a fresh plan |
| **done** | Stops | |

Through all of it, odometry and the map update every 20 ms. Create `explore.py`:

```python
"""The autonomous explorer: map an unknown room on its own, then stop.

Loop: update odometry and the map -> pick the nearest frontier -> plan a path to it ->
follow the path for a while -> replan. When no reachable frontier is left, the room is done.
"""
import sys

import matplotlib.pyplot as plt
import numpy as np

from control import VelocityController
from mapping import OccupancyGrid
from odometry import Odometry, calibrate_gyro
from planning import PurePursuit, costmap, free_start, frontier_cells, nearest_frontier_path
from rover import CONTROL_DT, Rover, run
from worlds import collisions, draw_room, make_room

START = (-1.2, -1.6, 0.6)
REPLAN_EVERY = 2.0          # seconds
VIEW = "--view" in sys.argv


class Explorer:
    def __init__(self, rover, start_pose):
        self.grid = OccupancyGrid()
        self.odometry = Odometry(*start_pose, gyro_weight=1.0, gyro_bias=calibrate_gyro(rover))
        self.velocity = VelocityController()
        self.follower = None
        self.mode = "spin"              # spin -> explore -> (backup -> explore) -> done
        self.timer = round(2 * np.pi / 1.0 / CONTROL_DT)     # one full turn at 1 rad/s
        self.next_plan = 0.0
        self.plans = 0

    def plan(self, now):
        blocked, _ = costmap(self.grid)
        start = free_start(blocked, self.grid.to_cell(self.odometry.pose[:2]))
        path = None if start is None else nearest_frontier_path(
            blocked, frontier_cells(self.grid), start)
        self.next_plan = now + REPLAN_EVERY
        self.plans += 1
        if path is None:
            self.mode, self.follower = "done", None
        else:
            self.follower = PurePursuit([self.grid.to_world(r, c) for r, c in path])

    def __call__(self, r):
        gyro_z, _ = r.read_imu()
        pose = self.odometry.update(r.read_encoders(), gyro_z)
        sonars = r.read_sonars()
        self.grid.update(pose, sonars)

        if self.mode == "spin":                     # look all around before moving
            v, omega = 0.0, 1.0
            self.timer -= 1
            if self.timer <= 0:
                self.mode = "explore"
        elif self.mode == "backup":                 # something the map missed is too close
            v, omega = -0.1, 0.0
            self.timer -= 1
            if self.timer <= 0:
                self.mode, self.next_plan = "explore", 0.0
        elif self.mode == "explore":
            if min(sonars) < 0.12:                  # a safety net under the planner
                self.mode, self.timer = "backup", 25
                v, omega = 0.0, 0.0
            else:
                if r.time >= self.next_plan or self.follower is None or self.follower.done:
                    self.plan(r.time)
                v, omega = (0.0, 0.0) if self.follower is None else self.follower.command(pose)
        else:
            v, omega = 0.0, 0.0
        self.velocity.update(r, v, omega)
        return self.mode == "done"


def main():
    rover = Rover(model=make_room(start=START))
    explorer = Explorer(rover, START)
    t0 = rover.time
    path, bumps, snapshots = [], set(), {}

    def controller(r):
        finished = explorer(r)
        path.append(r.true_pose())
        bumps.update(collisions(r.model, r.data))
        elapsed = round(r.time - t0, 2)
        if elapsed in (20.0, 50.0):
            snapshots[elapsed] = (explorer.grid.probability(), len(path))
        return finished

    run(rover, controller, duration=600.0, view=VIEW)
    path = np.array(path)
    p = explorer.grid.probability()
    inside = np.zeros_like(p, dtype=bool)
    inside[4:-4, 4:-4] = True                           # the cells inside the room's walls
    known = inside & ((p < 0.3) | (p > 0.7))
    error = np.hypot(*(explorer.odometry.pose[:2] - rover.true_pose()[:2]))
    print(f"finished: {explorer.mode} after {rover.time - t0:.0f} s and {explorer.plans} plans")
    print(f"drove {np.sum(np.hypot(*np.diff(path[:, :2], axis=0).T)):.1f} m;"
          f" {known.sum() / inside.sum():.0%} of the room's cells are known")
    print(f"odometry error at the end: {100 * error:.1f} cm;"
          f" collisions: {sorted(bumps) or 'none'}")

    snapshots["end"] = (p, len(path))
    fig, axes = plt.subplots(1, 3, figsize=(18, 6.5))
    for ax, (when, (prob, n)) in zip(axes, snapshots.items()):
        ax.imshow(prob, origin="lower", extent=explorer.grid.extent(), cmap="gray_r",
                  vmin=0, vmax=1)
        draw_room(ax)
        for patch in ax.patches:
            patch.set_fill(False)
            patch.set_edgecolor("#e06c5a")
            patch.set_linewidth(1.2)
        ax.plot(path[:n, 0], path[:n, 1], color="#6fa8dc", lw=1.5)
        ax.plot(*path[n - 1, :2], "o", color="#6fa8dc", ms=10)
        ax.grid(False)
        done = f"done, after {rover.time - t0:.0f} s"
        ax.set_title(f"after {when:.0f} s" if when != "end" else done)
    plt.tight_layout()
    plt.show()


if __name__ == "__main__":
    main()
```

```bash
python explore.py            # headless, prints the results and plots the maps
python explore.py --view     # watch it in the viewer, in real time
```

```text
finished: done after 92 s and 48 plans
drove 14.8 m; 95% of the room's cells are known
odometry error at the end: 11.8 cm; collisions: none
```

![Three maps of the room as it was being explored. After 20 s, only the area around the start in the bottom left is known and the rest is grey. After 50 s, most of the room is mapped, with the path looping around the obstacles. At the end, after 92 s, the whole room is white and black with sharp obstacle edges, and the path covers every part of it.](./exploration.png)

In a minute and a half, with nothing but encoders, a gyro and three sonars, the rover mapped 95% of an unknown room, without touching anything, and decided by itself that it was done. That is the "Mini Autonomous Explorer" of your rover project.

How robust is it? From four different start poses and noise seeds, it finished in 89 to 118 s with 95–98% of the room mapped. Three runs were clean; one grazed the end of the bench for a moment while turning on the spot. Exercise 3 is about that.

## 8. Exercises

**1.** Measure what A\*'s heuristic buys you, and what the caution cost costs. On the same map, run A\* and Dijkstra, with and without the caution cost, and compare the path length and the number of cells each search expands.

<details>
<summary>Solution</summary>

```python
"""How much does A*'s heuristic save? And what does the caution cost do to the path?"""
import heapq

import numpy as np

from avoidance import ObstacleAvoider
from control import VelocityController
from mapping import OccupancyGrid
from planning import NEIGHBOURS, costmap
from rover import Rover, run
from worlds import make_room


def search(blocked, extra_cost, start, goal, use_heuristic=True):
    """A* (or Dijkstra, without the heuristic). Returns (path length in cells, cells expanded)."""
    def h(cell):
        return np.hypot(cell[0] - goal[0], cell[1] - goal[1]) if use_heuristic else 0.0
    heap, best, expanded = [(h(start), 0.0, start)], {start: 0.0}, 0
    length = {start: 0.0}                       # geometric length, without the caution cost
    while heap:
        _, g, cell = heapq.heappop(heap)
        if g > best[cell]:
            continue
        expanded += 1
        if cell == goal:
            return length[cell], expanded
        for dr, dc, step in NEIGHBOURS:
            nxt = (cell[0] + dr, cell[1] + dc)
            if not (0 <= nxt[0] < blocked.shape[0] and 0 <= nxt[1] < blocked.shape[1]):
                continue
            if blocked[nxt]:
                continue
            g2 = g + step + extra_cost[nxt]
            if g2 < best.get(nxt, np.inf):
                best[nxt] = g2
                length[nxt] = length[cell] + step
                heapq.heappush(heap, (g2 + h(nxt), g2, nxt))
    return None, expanded


rover = Rover(model=make_room(start=(-1.5, -1.6, 0.0)), seed=1)      # same map as plan_route.py
grid, avoider, velocity = OccupancyGrid(), ObstacleAvoider(), VelocityController()


def mapper(r):
    sonars = r.read_sonars()
    grid.update(r.true_pose(), sonars)
    velocity.update(r, *avoider.command(sonars))


run(rover, mapper, duration=180.0)
blocked, extra_cost = costmap(grid)
start, goal = grid.to_cell((-1.5, -1.6)), grid.to_cell((1.5, 1.6))
no_caution = np.zeros_like(extra_cost)
for label, costs in (("with caution cost", extra_cost), ("no caution cost", no_caution)):
    for use_h in (True, False):
        length, expanded = search(blocked, costs, start, goal, use_h)
        name = "A*" if use_h else "Dijkstra"
        print(f"{label:17s} {name:8s}: path {length * grid.res:.2f} m, expanded {expanded} cells")
```

```text
with caution cost A*      : path 5.62 m, expanded 2703 cells
with caution cost Dijkstra: path 5.62 m, expanded 2748 cells
no caution cost   A*      : path 4.69 m, expanded 821 cells
no caution cost   Dijkstra: path 4.69 m, expanded 2733 cells
```

Both searches always find the same path: A\* is just as optimal. Without the caution cost, the heuristic saves 70% of the work (821 cells against 2733). With it, the saving almost vanishes: the heuristic only estimates distance, and the true costs are much higher because of the penalties, so the estimate is weak and A\* explores nearly as widely as Dijkstra. The caution cost also makes the path 20% longer (5.62 m against 4.69 m), as the price of staying away from obstacles. Both are design choices, and now you can measure them.

</details>

**2.** When exploring is done, make the rover go home: plan with A\* from where it thinks it is back to its start, and drive there. How close does it get?

<details>
<summary>Solution</summary>

```python
"""Explore the room, then plan back to the start with A* and drive home."""
import numpy as np

from explore import START, Explorer
from planning import PurePursuit, astar, costmap, free_start
from rover import Rover, run
from worlds import collisions, make_room

rover = Rover(model=make_room(start=START))
explorer = Explorer(rover, START)                  # includes 5 s of gyro calibration
t_start, bumps = rover.time, set()


def explore(r):
    bumps.update(collisions(r.model, r.data))
    return explorer(r)


run(rover, explore, duration=600.0)
print(f"explored in {rover.time - t_start:.0f} s; true position {rover.true_pose()[:2].round(2)}")

# Plan home on the finished map, from where the rover thinks it is
blocked, extra_cost = costmap(explorer.grid)
here = free_start(blocked, explorer.grid.to_cell(explorer.odometry.pose[:2]))
home = free_start(blocked, explorer.grid.to_cell(START[:2]))
cells = astar(blocked, extra_cost, here, home)
follower = PurePursuit([explorer.grid.to_world(r, c) for r, c in cells])


def go_home(r):
    gyro_z, _ = r.read_imu()
    pose = explorer.odometry.update(r.read_encoders(), gyro_z)
    explorer.grid.update(pose, r.read_sonars())
    explorer.velocity.update(r, *follower.command(pose))
    bumps.update(collisions(r.model, r.data))
    return follower.done


t0 = rover.time
run(rover, go_home, duration=120.0)
gap = np.hypot(*(rover.true_pose()[:2] - np.array(START[:2])))
print(f"home after {rover.time - t0:.1f} s: {100 * gap:.0f} cm from the true start;"
      f" collisions: {sorted(bumps) or 'none'}")
```

```text
explored in 92 s; true position [ 1.44 -0.6 ]
home after 17.1 s: 13 cm from the true start; collisions: none
```

It drives home in 17 s, without touching anything, and stops 13 cm from where it really started. That's the odometry drift (11.8 cm at the end of exploring) showing up: the rover went exactly where it *thinks* the start is. Only an outside reference, like recognising the map around the start (SLAM), could close that gap.

</details>

**3.** While building the explorer, an earlier version with a 3 cm margin on the inflation grazed the bench while turning on the spot beside it. Raising the margin to 5 cm fixed that run, but one run in four still grazes. Why does turning on the spot touch things when driving past them doesn't, and how could the explorer avoid it without a bigger margin everywhere?

<details>
<summary>Solution</summary>

The rover's axle is at the front of its chassis, so its rear sweeps a circle of 16 cm radius when it spins, and the sonars only look forward: nothing watches the back while it swings. Driving forward, the rear follows the front's path, which the sonars did check. The planner's inflation already assumes a 16 cm radius, but the map is uncertain near obstacle edges (sonar arcs, pose drift), so a thin, uncertain obstacle edge within that circle gets hit.

Better than inflating everything: **check before spinning**. Before turning on the spot, look at the map in a circle of about 0.2 m around the rover; if any cell there is occupied or unknown, first reverse or drive forward a little until the circle is clear. Real robots do this (and some add bump switches or a rear sensor). A bigger margin everywhere works too, but closes narrow passages.

</details>

**4.** Put the explorer in a different room: move the obstacles, or add more. Does it still finish? Where does it struggle?

<details>
<summary>Solution</summary>

Pass a new list of obstacles to `make_room(obstacles=...)` in `main()` (and to `draw_room` for the plot). Things to watch for: passages narrower than about 0.45 m are closed by the inflation (0.21 m on each side), so rooms behind them are never explored; thin obstacles between sonar beams may only be seen late; and long runs mean more odometry drift, so the map smears (Stage 7) and frontiers can appear inside walls that were mapped twice. Every one of these is a real-world problem too, and each has a known fix: better sensors, smarter safety checks, SLAM.

</details>

## 9. Common bugs

| Symptom | Cause |
| --- | --- |
| A\* says there's no path | The start or goal cell is blocked, often the rover's own cell after inflation (`free_start` fixes this) |
| The path hugs obstacles | No inflation, or inflation smaller than the robot's radius |
| A\* returns a path that isn't the shortest | The heuristic overestimates, or stale heap entries aren't skipped |
| Rover wobbles along the path | Lookahead too short for the speed |
| Rover cuts corners into obstacles | Lookahead too long, or too little inflation |
| Explorer stops with grey areas left | They're behind a gap narrower than twice the inflation, or the frontier cells are blocked |
| Explorer keeps going back and forth | Replanning picks a different nearest frontier each time; add a minimum distance or stick with a target |
| Obstacles show up on the opposite edge of the map | Shifting with `np.roll` wraps around; pad the array first |

## 10. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Inflation | Grow obstacles by robot radius + margin; plan for a point |
| A\* | Expand in order of $f = g + h$; $h$ admissible (Euclidean) |
| Grid moves | 8 neighbours, cost 1 or $\sqrt2$ |
| Pure pursuit | $\kappa = 2\sin\alpha/L$, $\omega = v\kappa$ |
| Frontier | A free cell next to an unknown cell |
| Plan | `blocked, extra = costmap(grid)`, `astar(blocked, extra, start_cell, goal_cell)` |
| Follow | `PurePursuit(points).command(pose)` gives `(v, omega)` |
| Explore | `python explore.py --view` |

**Next:** [Stage 9: Camera: find the red ball](/projects/Rover%20Simulation/camera-find-red-object/).
