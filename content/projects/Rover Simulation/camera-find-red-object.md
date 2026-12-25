---
title: "Stage 9: Camera - Find the Red Ball"
description: Images as arrays, finding a coloured object by thresholding, the pinhole camera model, and visual servoing - steering by what the camera sees - combined with the sonars so the rover gets there without hitting anything.
order: 9
tags:
  - mujoco
  - robotics
  - vision
---

## 1. A camera is a sensor that returns an array

`rover.read_camera()` returns what the front camera sees as a NumPy array of shape (120, 160, 3): 120 rows, 160 columns, and three colour channels (red, green, blue), each from 0 to 255. That's the resolution of a cheap robot camera (like an ESP32-CAM at its lowest setting), and small images are fast to process.

Everything in this stage is array arithmetic on that image, with no vision library. The same ideas carry over directly to OpenCV, which you'd use on the real rover.

## 2. Finding red by thresholding

The simplest way to find an object is by its **colour**. A pixel counts as "red" if its red channel is bright and clearly stronger than both green and blue:

$$
R > 90, \qquad R > 2G, \qquad R > 2B.
$$

Comparing channels with each other, rather than with fixed values, makes the test work in shadow and in light: a dark red pixel and a bright one both have red much larger than green. The result is a **mask**, a True/False array the size of the image.

From the mask, two numbers are enough to steer by:

- **Where**: the mean column of the red pixels, scaled to $x \in [-1, 1]$ from the left edge to the right.
- **How big**: the fraction of the image that is red. It grows as the rover gets closer.

A real camera adds problems this simulation doesn't have much of: lighting that changes colour, motion blur, auto-exposure, and other red things in the room. The usual first fix is to threshold in **HSV** colour space (hue, saturation, value), where "red" is a range of hue whatever the brightness; OpenCV's `cv2.cvtColor` and `cv2.inRange` do it in two lines.

Create `vision.py`:

```python
"""Find a red object in a camera image by colour thresholding."""
import numpy as np


def red_mask(image):
    """True where a pixel is clearly red: much more red than green or blue."""
    rgb = image.astype(np.int32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (r > 90) & (r > 2 * g) & (r > 2 * b)


def find_red(image, min_pixels=4):
    """Return (x, size) of the red blob, or None.

    x: horizontal position from -1 (left edge) to +1 (right edge).
    size: the fraction of the image the blob covers, which grows as we get closer.
    """
    mask = red_mask(image)
    count = mask.sum()
    if count < min_pixels:
        return None
    columns = np.nonzero(mask)[1]
    width = image.shape[1]
    x = (columns.mean() - (width - 1) / 2) / ((width - 1) / 2)
    return x, count / mask.size
```

## 3. The pinhole camera

A simple model links pixels to the world. A camera with vertical field of view $\phi$ and an image $H$ pixels tall has a **focal length**, in pixels, of

$$
f = \frac{H/2}{\tan(\phi/2)}.
$$

An object of real width $D$ at distance $d$ appears $w = f D / d$ pixels wide, so

$$
d = \frac{f\, D}{w}.
$$

Our camera has $\phi = 60°$ and $H = 120$, so $f \approx 104$ pixels: a 12 cm ball 1 m away is about 12 pixels across. Exercise 1 uses this to measure distance with the camera.

## 4. Visual servoing

**Visual servoing** means steering directly by what the camera sees, without first working out positions in the world:

$$
\omega = -k\, x, \qquad v = v_{\max}\left(1 - \frac{s}{s_{\text{stop}}}\right)\left(1 - \lvert x \rvert\right),
$$

where $x$ is the ball's horizontal position in the image and $s$ its size. Turn toward it; drive forward when it's roughly centred; slow down as it grows; stop when it fills 10% of the image. A P controller again, this time on an image coordinate.

`seek_ball.py` puts a red ball in the far corner of the room and combines this with Stage 6's avoider in a three-state machine: **wander** (the avoider) until the ball is seen, **approach** (visual servoing) until it's close, then **arrived**. If the ball is lost from view, it goes back to wandering.

One lesson from building it: the first version used pure visual servoing in the approach, and the rover drove straight into the plant pot beside the ball and stayed there, wheels turning, for half a minute. The camera only sees the ball; it doesn't know about the pot. The fix is to keep the side sonars in the loop while approaching, steering away from anything close on either side. (Not the front sonar: it would see the ball itself.)

```python
"""Wander the room until the camera sees the red ball, then drive up to it and stop."""
import matplotlib.pyplot as plt
import numpy as np

from avoidance import ObstacleAvoider
from control import VelocityController
from rover import Rover, run
from vision import find_red, red_mask
from worlds import collisions, draw_room, make_room

BALL = (1.5, 1.6)
STOP_SIZE = 0.10            # stop when the ball fills 10% of the image

rover = Rover(model=make_room(start=(-1.4, -1.5, 0.0), red_ball=BALL))
avoider, velocity = ObstacleAvoider(), VelocityController()
state = {"mode": "wander", "path": [], "seen_at": None, "frames": {}, "lost": 0, "bumps": set()}


def controller(r):
    image = r.read_camera()
    blob = find_red(image)
    sonars = r.read_sonars()
    mode = state["mode"]
    if mode == "wander":
        v, omega = avoider.command(sonars)
        if blob is not None:
            state["mode"], state["seen_at"] = "approach", r.time
            state["frames"]["first sight"] = image
    elif mode == "approach":
        if blob is None:                       # lost it: go back to wandering
            state["mode"] = "wander"
            state["lost"] += 1
            v, omega = 0.0, 0.0
        else:
            x, size = blob
            omega = -2.0 * x                   # ball on the right (x > 0): turn right
            v = 0.2 * max(0.0, 1 - size / STOP_SIZE) * max(0.0, 1 - abs(x))
            # The side sonars still guard us: steer away from anything close on either side.
            # (Not the front one: the ball itself is in front.)
            left, right = np.minimum(sonars[1:], 4.0)
            omega -= 6.0 * (max(0.0, 0.25 - left) - max(0.0, 0.25 - right))
            if size >= STOP_SIZE:
                state["mode"] = "arrived"
                state["frames"]["arrived"] = image
    else:
        v, omega = 0.0, 0.0
    velocity.update(r, v, omega)
    state["path"].append(r.true_pose())
    state["bumps"].update(collisions(r.model, r.data))
    return state["mode"] == "arrived"


run(rover, controller, duration=180.0)
path = np.array(state["path"])
gap = np.hypot(*(path[-1, :2] - BALL))
print(f"first saw the ball after {state['seen_at']:.1f} s, lost sight of it {state['lost']} times;"
      f" finished '{state['mode']}' at {rover.time:.1f} s")
print(f"rover centre ends {gap:.2f} m from the ball's centre; collisions:"
      f" {sorted(state['bumps']) or 'none'}")

fig, axes = plt.subplots(1, 3, figsize=(18, 5.5),
                         gridspec_kw={"width_ratios": [1.3, 1.3, 1]})
for ax, (title, frame) in zip(axes[:2], state["frames"].items()):
    ax.imshow(frame)
    ys, xs = np.nonzero(red_mask(frame))            # box around the detected red pixels
    ax.add_patch(plt.Rectangle((xs.min() - 1, ys.min() - 1), np.ptp(xs) + 2, np.ptp(ys) + 2,
                               fill=False, edgecolor="#D1B99D", lw=2.5))
    ax.set_title(f"camera: {title}")
    ax.axis("off")
draw_room(axes[2])
axes[2].plot(path[:, 0], path[:, 1], color="#6fa8dc", lw=1.5)
axes[2].plot(*BALL, "o", color="#e06c5a", ms=10)
axes[2].plot(*path[0, :2], "o", color="#7bc47f", ms=10)
axes[2].set_title("path (top view)")
plt.tight_layout()
plt.show()
```

```text
first saw the ball after 12.9 s, lost sight of it 0 times; finished 'arrived' at 37.4 s
rover centre ends 0.33 m from the ball's centre; collisions: none
```

![Three panels. Left: the camera's view at first sight, a wall and floor with a tiny red blob at the far left edge, boxed. Middle: the camera's view on arrival, a large red ball filling the centre, boxed. Right: the top view of the room, the rover's path running along the bottom wall, turning up the right side, and ending just below the red ball in the top-right corner.](./find-red-ball.png)

The rover wandered along the bottom of the room, caught a few red pixels at the edge of the image after 12.9 s, turned to it, and drove up the right side of the room past the plant pot, stopping with the ball filling the middle of the image.

## 5. Exercises

**1.** Use the pinhole model to estimate the distance to the ball from its width in pixels. Put the ball at known distances straight ahead and compare. Where does the estimate break down?

<details>
<summary>Solution</summary>

```python
"""Estimate the distance to the ball from its size in the image (pinhole camera model)."""
import numpy as np

from rover import Rover
from vision import red_mask
from worlds import make_room

BALL_DIAMETER = 0.12          # m
HEIGHT = 120                  # image rows
FOCAL = (HEIGHT / 2) / np.tan(np.radians(60) / 2)     # focal length in pixels, from fovy = 60 deg
print(f"focal length {FOCAL:.1f} px")

for distance in (0.4, 0.8, 1.5, 2.5):
    # the rover faces the ball along x; its camera is 7 cm in front of the axle
    rover = Rover(model=make_room(obstacles=[], start=(-1.0, 0.0, 0.0),
                                  red_ball=(-1.0 + 0.07 + distance, 0.0)), noise=False)
    mask = red_mask(rover.read_camera())
    columns = np.nonzero(mask.any(axis=0))[0]
    width_px = columns.max() - columns.min() + 1        # the blob's width in pixels
    estimate = FOCAL * BALL_DIAMETER / width_px
    print(f"true {distance:.2f} m: ball {width_px:3d} px wide, estimate {estimate:.2f} m")
```

```text
focal length 103.9 px
true 0.40 m: ball  31 px wide, estimate 0.40 m
true 0.80 m: ball  16 px wide, estimate 0.78 m
true 1.50 m: ball   8 px wide, estimate 1.56 m
true 2.50 m: ball   4 px wide, estimate 3.12 m
```

Close up it's very good. Far away, the ball is only a few pixels wide, and one pixel more or less changes the estimate by 25%: at 2.5 m it reads 3.12 m. The error grows with the square of the distance, so cameras measure near things well and far things badly. That's why robots often combine a camera (what and which direction) with a rangefinder (how far).

</details>

**2.** Put a second red object in the room, for example a red box. What does the rover do? How could the detector tell the ball from the box?

<details>
<summary>Solution</summary>

Add a geom in `make_room` (or with `spec.worldbody.add_geom` after loading) with the ball's `rgba`. The detector merges every red pixel into one blob, so with both in view, $x$ is the average of the two and the rover heads between them; with one in view, it goes to whichever it saw first.

To tell them apart, split the mask into **connected components** (`scipy.ndimage.label`, or `cv2.connectedComponentsWithStats`) and look at each blob's **shape**: a ball's blob is about as tall as it is wide and fills about $\pi/4$ (79%) of its bounding box; a box's blob fills nearly all of its box. Then steer for the roundest blob. Shape, size and position checks like these are the step between colour thresholding and learned object detectors.

</details>

**3.** Without the side-sonar guard, the rover got stuck against the plant pot. Can you think of a way for it to notice it's stuck, using only its own sensors?

<details>
<summary>Solution</summary>

Compare what the motors are asked to do with what the rover actually does. If the wheels are being driven forward but the encoders show they're barely turning (stalled), or they turn but the gyro and the camera show no change (slipping), the rover is stuck. A simple version: if the commanded speed has been above 0.1 m/s for a second, but the wheel speeds measured by the encoders stay below a quarter of it, switch to backing up and turning. Stall detection like this is a standard safety feature on real robots; it also protects the motors from overheating.

</details>

## 6. Common bugs

| Symptom | Cause |
| --- | --- |
| Nothing is ever detected | The image is (rows, columns, channels) and uint8; comparisons like `r > 2 * g` overflow unless converted to int first |
| Detection flickers on and off | Too few pixels at a distance; lower the minimum, or keep the last sighting for a moment |
| The rover turns away from the ball | The sign of $x$: columns grow to the right, and turning right is negative $\omega$ |
| The sonar rays show up in the camera image | Turn off `mjVIS_RANGEFINDER` in the scene options (`read_camera` does this) |
| Works in the sim, fails under real lights | Fixed RGB thresholds; use HSV, and test under the real lighting |
| Rover stops far short or crashes into the ball | Stop size tuned for a different ball size or camera |

## 7. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Image | `img = rover.read_camera()`: shape (120, 160, 3), uint8 |
| Red mask | $R > 90$, $R > 2G$, $R > 2B$ (as int) |
| Blob position | `cols = np.nonzero(mask)[1]`, $x = (\bar c - (W-1)/2)/((W-1)/2)$ |
| Focal length | $f = (H/2)/\tan(\phi/2)$ |
| Distance from size | $d = fD/w$ |
| Visual servoing | $\omega = -kx$, $v$ shrinking with size and $\lvert x\rvert$ |

**Next:** [Stage 10: Self-balancing robot](/projects/Rover%20Simulation/self-balancing-robot/).
