---
title: "Stage 6: Obstacle Avoidance"
description: Building a room with obstacles in code, how ultrasonic rangefinders work and fail, a reactive state machine that wanders without hitting anything, and what reactive control can't do.
order: 6
tags:
  - mujoco
  - robotics
  - sensors
---

## 1. A room to drive in

So far the rover has had an empty floor. Now it gets a 4 m × 4 m walled room with furniture: boxes for a cabinet, a long box and a bench, cylinders for a bin, a table leg and a plant pot. Building it in code, rather than in XML, makes it easy to vary the layout, start pose and objects. MuJoCo's **`MjSpec`** API loads the rover's XML into an editable model, adds geoms, and compiles the result.

Create `worlds.py`. It also draws the room in matplotlib, and lists what the chassis is touching, to count collisions:

```python
"""Build worlds around the rover: a walled room with furniture-like obstacles."""
import matplotlib.patches as patches
import mujoco
import numpy as np

ROOM = 4.0                 # the room is ROOM x ROOM metres, centred on the origin
WALL_HEIGHT = 0.25
GREY = [0.55, 0.53, 0.50, 1]

# Obstacles as ("box", x, y, half_x, half_y) or ("cylinder", x, y, radius)
DEFAULT_OBSTACLES = [
    ("box", -0.9, 0.9, 0.35, 0.2),      # a low cabinet
    ("box", 0.8, -0.2, 0.15, 0.6),      # a long box
    ("box", -0.6, -1.1, 0.5, 0.12),     # a bench
    ("cylinder", 0.2, 1.1, 0.15),       # a bin
    ("cylinder", -1.2, -0.2, 0.12),     # a table leg
    ("cylinder", 1.3, 1.2, 0.2),        # a plant pot
]


def make_room(obstacles=DEFAULT_OBSTACLES, start=(0.0, 0.0, 0.0), red_ball=None,
              xml_path="rover.xml"):
    """Return a compiled MjModel: the rover at `start` (x, y, yaw) in a walled room.

    red_ball: optional (x, y) position of a red ball for the camera stage.
    """
    spec = mujoco.MjSpec.from_file(xml_path)
    world = spec.worldbody
    half, t = ROOM / 2, 0.05
    for name, pos, size in [
        ("wall_n", [0, half + t, WALL_HEIGHT / 2], [half + 2 * t, t, WALL_HEIGHT / 2]),
        ("wall_s", [0, -half - t, WALL_HEIGHT / 2], [half + 2 * t, t, WALL_HEIGHT / 2]),
        ("wall_e", [half + t, 0, WALL_HEIGHT / 2], [t, half, WALL_HEIGHT / 2]),
        ("wall_w", [-half - t, 0, WALL_HEIGHT / 2], [t, half, WALL_HEIGHT / 2]),
    ]:
        world.add_geom(name=name, type=mujoco.mjtGeom.mjGEOM_BOX, pos=pos, size=size,
                       rgba=[0.75, 0.72, 0.68, 1])
    for i, obs in enumerate(obstacles):
        if obs[0] == "box":
            _, x, y, hx, hy = obs
            world.add_geom(name=f"obstacle_{i}", type=mujoco.mjtGeom.mjGEOM_BOX,
                           pos=[x, y, 0.1], size=[hx, hy, 0.1], rgba=GREY)
        else:
            _, x, y, r = obs
            world.add_geom(name=f"obstacle_{i}", type=mujoco.mjtGeom.mjGEOM_CYLINDER,
                           pos=[x, y, 0.1], size=[r, 0.1, 0], rgba=GREY)
    if red_ball is not None:
        world.add_geom(name="red_ball", type=mujoco.mjtGeom.mjGEOM_SPHERE,
                       pos=[red_ball[0], red_ball[1], 0.06], size=[0.06, 0, 0],
                       rgba=[0.9, 0.1, 0.1, 1])
    x, y, yaw = start
    chassis = spec.body("chassis")
    chassis.pos = [x, y, chassis.pos[2]]
    chassis.quat = [np.cos(yaw / 2), 0, 0, np.sin(yaw / 2)]
    return spec.compile()


def draw_room(ax, obstacles=DEFAULT_OBSTACLES):
    """Draw the room's walls and obstacles on a matplotlib axis, seen from above."""
    half = ROOM / 2
    ax.add_patch(patches.Rectangle((-half, -half), ROOM, ROOM, fill=False,
                                   edgecolor="#B0A294", lw=3))
    for obs in obstacles:
        if obs[0] == "box":
            _, x, y, hx, hy = obs
            ax.add_patch(patches.Rectangle((x - hx, y - hy), 2 * hx, 2 * hy,
                                           color="#8a847c", alpha=0.6))
        else:
            _, x, y, r = obs
            ax.add_patch(patches.Circle((x, y), r, color="#8a847c", alpha=0.6))
    ax.set(xlim=(-half - 0.1, half + 0.1), ylim=(-half - 0.1, half + 0.1), aspect="equal",
           xlabel="x (m)", ylabel="y (m)")


def collisions(model, data):
    """Names of world geoms the rover's chassis is touching right now."""
    chassis = model.body("chassis").id
    hits = set()
    for c in data.contact[:data.ncon]:
        b1, b2 = model.geom_bodyid[c.geom1], model.geom_bodyid[c.geom2]
        for mine, other in [(b1, c.geom2), (b2, c.geom1)]:
            name = model.geom(other).name
            if mine == chassis and name != "floor":
                hits.add(name)
    return hits
```

To take a picture of the room like the one on the overview page, `screenshot.py` places a free camera above it:

```python
"""Save pictures of the rover in its room using offscreen rendering (no window needed)."""
import matplotlib.pyplot as plt
import mujoco

from rover import Rover
from worlds import make_room

rover = Rover(model=make_room(start=(-1.2, -1.6, 0.6), red_ball=(0.9, 1.6)))
renderer = mujoco.Renderer(rover.model, height=720, width=1280)

camera = mujoco.MjvCamera()               # a free camera we can place anywhere
camera.lookat[:] = [0.0, 0.0, 0.0]
camera.distance = 5.2
camera.elevation = -55                    # degrees: looking down
camera.azimuth = 120
renderer.update_scene(rover.data, camera=camera)
overview = renderer.render()

camera.lookat[:] = rover.true_pose()[0], rover.true_pose()[1], 0.05
camera.distance = 0.6
camera.elevation = -25
camera.azimuth = 200
renderer.update_scene(rover.data, camera=camera)
closeup = renderer.render()

plt.imsave("room-overview.png", overview)
plt.imsave("rover-closeup.png", closeup)
print("saved", overview.shape, closeup.shape)
```

## 2. How an ultrasonic sensor sees

An HC-SR04 sends a short burst of 40 kHz sound and times the echo. With the speed of sound $c \approx 343$ m/s and the round-trip time $t$:

$$
d = \frac{c\, t}{2}.
$$

It's cheap and works in the dark, but it has quirks that shape how you use it:

- **A wide beam.** The sound spreads in a cone of about 30°. You learn that something is at distance $d$ *somewhere in the cone*, not exactly where. Our simulated sonar takes the nearest of three rays across the beam.
- **Missed echoes.** Sound hitting a surface at a shallow angle bounces away like light off a mirror, and soft materials absorb it. The sensor then reports nothing, or a later echo from further away. Ours misses 2% of readings at random.
- **Slow.** Each ping takes up to about 25 ms to come back from 4 m, and several sensors pinging at once can hear each other's echoes, so real robots fire them in turn.
- **Range limits.** About 2 cm to 4 m.

So one reading means little; a robot should filter its readings and never trust a single "all clear".

## 3. A reactive state machine

**Reactive** control maps what the sensors say *right now* directly to motion, with no map and no plan. Our avoider has three states:

| State | Does | Leaves when |
| --- | --- | --- |
| **cruise** | Drive forward at 0.25 m/s, steering gently away from a side wall closer than 35 cm | Front closer than 30 cm, or a side closer than 21 cm: **turn**. Anything closer than 12 cm: **backup** |
| **turn** | Spin on the spot toward the more open side | The front is clear beyond 55 cm and both sides beyond 30 cm, plus a random extra moment of turning: **cruise** |
| **backup** | Reverse slowly for 0.5 s | Time's up: **turn** |

Three details make it work:

- **Hysteresis**: it starts turning at 30 cm but only stops at 55 cm. With a single threshold, it would flicker between states at the boundary.
- **Filtering missed echoes**: each reading is compared with a filtered value that can only rise slowly (by 0.2 m per step) but drops immediately. One missed echo can't make a wall vanish; a real approach registers at once.
- **A random extra turn.** The first version of this avoider didn't have it, and the rover simply followed the walls round the room forever: steering away from the side wall kept it parallel to the wall. Turning on a little further, by a random amount, sends it back across the room.

Create `avoidance.py`:

```python
"""A reactive obstacle avoider: a small state machine driven by the three sonars."""
import numpy as np


class ObstacleAvoider:
    CRUISE, TURN, BACKUP = "cruise", "turn", "backup"

    def __init__(self, cruise_speed=0.25, stop_distance=0.30, clear_distance=0.55,
                 side_distance=0.35, backup_distance=0.12, rng=None):
        self.cruise_speed = cruise_speed
        self.stop_distance = stop_distance      # start turning when the front is this close
        self.clear_distance = clear_distance    # stop turning when the front is this clear
        self.side_distance = side_distance      # steer away from walls closer than this
        self.backup_distance = backup_distance
        self.rng = rng or np.random.default_rng(0)
        self.state = self.CRUISE
        self.turn_direction = 1.0
        self.timer = 0
        self.filtered = np.full(3, 4.0)

    def command(self, sonars):
        """sonars = (front, left, right) in metres. Returns (v, omega)."""
        # A missed echo reads as inf. Clip it, and use the minimum of the new reading and a
        # slowly rising filtered value, so one missed echo can't hide a wall.
        readings = np.minimum(np.nan_to_num(sonars, posinf=4.0), 4.0)
        self.filtered = np.minimum(readings, self.filtered + 0.2)
        front, left, right = self.filtered
        nearest = min(front, left, right)

        if self.state == self.CRUISE:
            if nearest < self.backup_distance:
                self.state, self.timer = self.BACKUP, 25          # 0.5 s
            elif front < self.stop_distance or min(left, right) < 0.7 * self.stop_distance:
                self.state = self.TURN
                # turn toward the more open side; break ties randomly so we don't get stuck
                self.turn_direction = 1.0 if left > right else -1.0
                if abs(left - right) < 0.05:
                    self.turn_direction = self.rng.choice([-1.0, 1.0])
            else:
                # gently steer away from whichever side is closer
                push = (max(0, self.side_distance - left) - max(0, self.side_distance - right))
                return self.cruise_speed, -4.0 * push

        if self.state == self.BACKUP:
            self.timer -= 1
            if self.timer <= 0:
                self.state = self.TURN
            return -0.15, 0.0

        # TURN: spin in place until the way ahead is clear, then keep turning for a random
        # extra moment, so the rover heads off in a new direction instead of hugging the wall
        if self.timer > 0:
            self.timer -= 1
            if self.timer == 0:
                self.state = self.CRUISE
        elif front > self.clear_distance and min(left, right) > self.stop_distance:
            self.timer = int(self.rng.integers(1, 40))      # 0.02 to 0.8 s more
        return 0.0, 1.5 * self.turn_direction
```

## 4. Let it wander

`wander.py` lets the rover loose for two minutes, with only its sonars:

```python
"""Let the rover wander the room for two minutes using only its sonars."""
import matplotlib.pyplot as plt
import numpy as np

from avoidance import ObstacleAvoider
from control import VelocityController
from rover import Rover, run
from worlds import collisions, draw_room, make_room

rover = Rover(model=make_room(start=(-1.2, -1.6, 0.6)))
avoider = ObstacleAvoider()
velocity = VelocityController()
path, bumps, states = [], set(), []


def controller(r):
    v, omega = avoider.command(r.read_sonars())
    velocity.update(r, v, omega)
    path.append(r.true_pose())
    states.append(avoider.state)
    hit = collisions(r.model, r.data)
    if hit:
        bumps.add((round(r.time), tuple(sorted(hit))))


run(rover, controller, duration=120.0)
path = np.array(path)
distance = np.sum(np.hypot(*np.diff(path[:, :2], axis=0).T))
counts = {s: states.count(s) / len(states) for s in ("cruise", "turn", "backup")}
print(f"drove {distance:.1f} m in {rover.time:.0f} s;"
      f" time in each state: " + ", ".join(f"{k} {100 * v:.0f}%" for k, v in counts.items()))
print(f"collisions (second, what): {sorted(bumps) if bumps else 'none'}")

fig, ax = plt.subplots(figsize=(7, 7))
draw_room(ax)
ax.plot(path[:, 0], path[:, 1], color="#6fa8dc", lw=1.5)
ax.plot(*path[0, :2], "o", color="#7bc47f", ms=12, label="start")
ax.legend(loc="upper right")
plt.show()
```

```text
drove 25.6 m in 120 s; time in each state: cruise 85%, turn 15%, backup 0%
collisions (second, what): none
```

![Top view of the room: grey obstacles, and the rover's path as a blue line crossing the room in long straight runs, turning away from walls and furniture without touching them.](./wander-path.png)

Over 25 m without touching anything, and it never needed to back up. Run it with `view=True` in `run(...)` to watch it: the sonar rays are drawn as yellow lines.

## 5. What reactive control can't do

Wandering safely is useful (a robot vacuum's first behaviour is exactly this), but notice what's missing:

- **It can't go anywhere in particular.** There's no goal.
- **It forgets.** It visits the same places again and again, and never knows when it has seen the whole room.
- **It finds ways out only by chance.** In a space with one narrow exit, nothing tells it where the exit is; it leaves when a random heading happens to point there.
- **Its view is narrow.** Three beams cover the front; anything beside or behind the rover is invisible, and a thin object can sit between the beams.

Remembering what the sonars saw, in a **map**, fixes the second and third problems and helps with the fourth. That's Stage 7. Planning through the map fixes the first: Stage 8.

## 6. Exercises

**1.** Remove the random extra turn (make the timer always 1 step) and let the rover wander for five minutes. Count how many 25 cm squares of the room it visits, with and without the random turn.

<details>
<summary>Solution</summary>

In `avoidance.py`, change `self.timer = int(self.rng.integers(1, 40))` to `self.timer = 1`. To count coverage, record the true positions in the controller and count distinct grid squares:

```python
cells = len(set(map(tuple, np.floor(np.array(positions) / 0.25).astype(int))))
```

In five minutes, the rover visits 130 of the room's 256 squares with the random turn, and only 66 without: it keeps going round the edges.

</details>

**2.** Combine Stage 5's goal-seeking with the avoider: steer for a goal on the far side of the room, but let the avoider take over whenever something is closer than 35 cm. Does the rover get there?

<details>
<summary>Solution</summary>

```python
"""Head for a goal across the room, handing over to the obstacle avoider when something is close."""
import numpy as np

from avoidance import ObstacleAvoider
from control import VelocityController
from navigation import go_to_goal
from odometry import Odometry, calibrate_gyro
from rover import Rover, run
from worlds import collisions, make_room

START, GOAL = (-1.5, -1.6, 0.0), (1.5, 1.6)
rover = Rover(model=make_room(start=START))
odometry = Odometry(*START, gyro_weight=1.0, gyro_bias=calibrate_gyro(rover))
avoider, velocity = ObstacleAvoider(), VelocityController()
t0, bumps = rover.time, set()


def controller(r):
    gyro_z, _ = r.read_imu()
    pose = odometry.update(r.read_encoders(), gyro_z)
    sonars = r.read_sonars()
    v, omega, distance = go_to_goal(pose, GOAL, v_max=0.25)
    if avoider.state != avoider.CRUISE or min(sonars) < 0.35:
        v, omega = avoider.command(sonars)     # something close: let the avoider drive
    velocity.update(r, v, omega)
    bumps.update(collisions(r.model, r.data))
    return distance < 0.1


run(rover, controller, duration=120.0)
gap = np.hypot(*(rover.true_pose()[:2] - GOAL))
print(f"stopped after {rover.time - t0:.1f} s, {gap:.2f} m from the goal;"
      f" collisions: {sorted(bumps) or 'none'}")
```

```text
stopped after 31.4 s, 0.09 m from the goal; collisions: none
```

It works in this room. The hand-over rule (let the avoider finish whatever it started, and only return to the goal while cruising in the open) is a simple version of the **bug algorithms**. It isn't guaranteed to work: put the goal behind a long wall, and the rover can bounce between "head for the goal" and "avoid the wall" forever. That's the case for planning on a map.

</details>

**3.** Build a trap: a U-shaped enclosure of three boxes, open toward the rover, with the rover starting just outside facing into it. Does the avoider escape, and does the random turn help?

<details>
<summary>Solution</summary>

Pass your own obstacle list to `make_room` and `draw_room`, for example a U open to the left, 0.5 m wide and 1 m deep:

```python
TRAP = [("box", 0.5, 0.3, 0.5, 0.05), ("box", 0.5, -0.3, 0.5, 0.05),
        ("box", 1.05, 0.0, 0.05, 0.35)]
model = make_room(obstacles=TRAP, start=(-0.5, 0.0, 0.0))
```

Record when the true position first goes deeper than x = 0.2 (inside) and when it comes back out past x = -0.1. Over five seeds, the rover always drives in, turns round at the back and leaves: after 11 to 22 s with the random turn, and after about 10 s every time without it. A simple U isn't a trap for this avoider, because spinning until the front is clear turns it right round. The random turn even slows the escape: it sometimes points the rover at a side wall again.

So randomness is a trade: it spreads the rover across open rooms (exercise 1) and costs a little in tight spaces. Reactive behaviours are full of such trade-offs, which is a reason to give the robot a map.

</details>

## 7. Common bugs

| Symptom | Cause |
| --- | --- |
| Rover drives into a wall every now and then | A missed echo read as "clear"; filter the readings |
| Rover twitches between turning and driving | No hysteresis: the start and stop thresholds are the same |
| Rover circles the room along the walls | Side-steering keeps it parallel; add randomness or a goal |
| Rover hits a thin table leg | It was between the beams. More beams, or a map |
| Sonar sees the rover itself | A ray starting inside one of its own shapes (MuJoCo's rangefinder ignores only the site's own body) |
| Obstacles in the picture but not in the physics | Added with `contype="0"` or to the wrong body |

## 8. Cheat sheet

| Task | Code or formula |
| --- | --- |
| Sonar distance | $d = ct/2$ |
| Edit a model in code | `spec = mujoco.MjSpec.from_file("rover.xml")`, `spec.worldbody.add_geom(...)`, `spec.compile()` |
| A box / a cylinder | `type=mujoco.mjtGeom.mjGEOM_BOX, size=[hx, hy, hz]` / `mjGEOM_CYLINDER, size=[r, half_height, 0]` |
| Start pose | `spec.body("chassis").pos`, `.quat = [cos(yaw/2), 0, 0, sin(yaw/2)]` |
| Contacts | `data.contact[:data.ncon]`, with `.geom1`, `.geom2` |
| Our room | `Rover(model=make_room(start=(x, y, yaw)))` |
| Wander | `velocity.update(r, *ObstacleAvoider().command(r.read_sonars()))` |

**Next:** [Stage 7: Mapping](/projects/Rover%20Simulation/mapping/).
