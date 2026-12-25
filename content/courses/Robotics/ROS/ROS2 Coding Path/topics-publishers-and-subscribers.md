---
title: "Stage 3: Topics: Publishers and Subscribers"
description: Write nodes that publish velocity commands and subscribe to robot pose, combine both in a closed-loop controller, and learn message construction, queue sizes and timing.
order: 3
tags:
  - ros2
  - robotics
  - rclpy
  - topics
---

## 1. The plan

Topics are the backbone of every ROS system. In this stage you'll write three nodes for turtlesim:

| Node | Publishes | Subscribes | Idea |
| --- | --- | --- | --- |
| `square_driver` | `/turtle1/cmd_vel` | | Open-loop: drive a square by timing |
| `pose_logger` | | `/turtle1/pose` | Read the robot's state and compute distance travelled |
| `go_to_goal` | `/turtle1/cmd_vel` | `/turtle1/pose` | Closed-loop: steer to a target using feedback |

First, add the packages these nodes import to `my_robot/package.xml`, under `<depend>rclpy</depend>`:

```xml
  <depend>geometry_msgs</depend>
  <depend>turtlesim</depend>
```

## 2. A publisher: driving a square

Create `my_robot/my_robot/square_driver.py`:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from geometry_msgs.msg import Twist


class SquareDriver(Node):
    """Drive a square open-loop: go straight for a while, turn 90 degrees, repeat."""

    def __init__(self):
        super().__init__('square_driver')
        self.side_length = 2.0      # metres
        self.speed = 1.0            # m/s
        self.turn_rate = 1.0        # rad/s

        # create_publisher(message type, topic name, queue depth)
        self.cmd_pub = self.create_publisher(Twist, '/turtle1/cmd_vel', 10)
        self.state = 'forward'
        self.state_start = self.get_clock().now()
        self.timer = self.create_timer(0.1, self.on_timer)      # 10 Hz control loop

    def elapsed(self):
        return (self.get_clock().now() - self.state_start).nanoseconds * 1e-9

    def on_timer(self):
        msg = Twist()
        if self.state == 'forward':
            msg.linear.x = self.speed
            if self.elapsed() >= self.side_length / self.speed:
                self.switch_to('turn')
        else:
            msg.angular.z = self.turn_rate
            if self.elapsed() >= (math.pi / 2) / self.turn_rate:
                self.switch_to('forward')
        self.cmd_pub.publish(msg)

    def switch_to(self, state):
        self.state = state
        self.state_start = self.get_clock().now()
        self.get_logger().info(f'-> {state}')


def main(args=None):
    rclpy.init(args=args)
    node = SquareDriver()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Register it in `setup.py`, under `console_scripts`:

```python
'square_driver = my_robot.square_driver:main',
```

Build and run (turtlesim must be running in another terminal):

```bash
cd ~/ros2_ws && colcon build --symlink-install --packages-select my_robot
source install/setup.bash
ros2 run my_robot square_driver
```

The turtle draws a square, but after a few laps the square starts to **drift**: small timing errors in each turn add up, and the node never checks where the turtle actually is. This is **open-loop** control. Fixing it needs feedback, which means subscribing.

### 2.1 What the code shows

- **Messages are plain Python objects.** Create one with `Twist()`; every field starts at zero; set the fields you need.
- **A timer drives the publishing rate.** Control loops typically run at 10–100 Hz.
- **The queue depth (10)** is how many outgoing messages are buffered if subscribers can't keep up. For commands and sensor data, only the latest message usually matters, so a small depth is right.
- **Use the node's clock** (`self.get_clock().now()`), not `time.time()`. In simulation the node's clock can follow simulated time (Stage 9), and your code keeps working unchanged.

## 3. A subscriber: reading the pose

Create `my_robot/my_robot/pose_logger.py`:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from turtlesim.msg import Pose


class PoseLogger(Node):
    def __init__(self):
        super().__init__('pose_logger')
        self.last = None
        self.distance = 0.0
        # create_subscription(message type, topic name, callback, queue depth)
        self.create_subscription(Pose, '/turtle1/pose', self.on_pose, 10)

    def on_pose(self, msg: Pose):
        if self.last is not None:
            self.distance += math.hypot(msg.x - self.last.x, msg.y - self.last.y)
        self.last = msg
        # the pose arrives about 60 times a second, so only log once per second
        self.get_logger().info(
            f'x={msg.x:.2f} y={msg.y:.2f} theta={math.degrees(msg.theta):6.1f} deg  '
            f'distance={self.distance:.2f} m',
            throttle_duration_sec=1.0)


def main(args=None):
    rclpy.init(args=args)
    node = PoseLogger()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Register it (`'pose_logger = my_robot.pose_logger:main',`), rebuild, and run it alongside `square_driver`. Each side of the square adds about 2 m to the distance.

The callback receives the message as its argument. **Keep callbacks short**: do the computation, store the result, return. Heavy processing in a callback delays every other callback in the node.

`throttle_duration_sec` is a handy logging option for high-rate callbacks. There's also `once=True` (log only the first time) and `skip_first=True`.

## 4. Closing the loop: go to a goal

A **closed-loop** controller compares where the robot is with where it should be, and commands motion to reduce the difference. Here's a simple proportional controller for a robot that drives forward and turns (a **unicycle** model, like turtlesim and most wheeled robots):

$$
\rho = \sqrt{(x_g - x)^2 + (y_g - y)^2},
\qquad
\alpha = \operatorname{wrap}\left(\operatorname{atan2}(y_g - y,\; x_g - x) - \theta\right),
$$

$$
v = k_\rho \, \rho,
\qquad
\omega = k_\alpha \, \alpha .
$$

$\rho$ is the distance to the goal and $\alpha$ the heading error, wrapped into $[-\pi, \pi]$ so the robot turns the short way round.

Create `my_robot/my_robot/go_to_goal.py`:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from geometry_msgs.msg import Twist
from turtlesim.msg import Pose


def wrap_angle(a):
    """Wrap an angle to [-pi, pi]."""
    return math.atan2(math.sin(a), math.cos(a))


class GoToGoal(Node):
    def __init__(self):
        super().__init__('go_to_goal')
        self.goal = (8.0, 8.0)
        self.k_rho, self.k_alpha = 1.0, 4.0
        self.max_speed = 2.0
        self.tolerance = 0.05
        self.pose = None
        self.cmd_pub = self.create_publisher(Twist, '/turtle1/cmd_vel', 10)
        self.create_subscription(Pose, '/turtle1/pose', self.on_pose, 10)
        self.create_timer(0.05, self.control_step)              # 20 Hz

    def on_pose(self, msg):
        self.pose = msg                     # just store it; the timer does the work

    def control_step(self):
        if self.pose is None:
            return                          # no pose received yet
        dx, dy = self.goal[0] - self.pose.x, self.goal[1] - self.pose.y
        rho = math.hypot(dx, dy)
        cmd = Twist()
        if rho > self.tolerance:
            alpha = wrap_angle(math.atan2(dy, dx) - self.pose.theta)
            # drive slowly while facing the wrong way, so the robot turns first
            cmd.linear.x = min(self.k_rho * rho, self.max_speed) * max(math.cos(alpha), 0.0)
            cmd.angular.z = self.k_alpha * alpha
        else:
            self.get_logger().info('goal reached', once=True)
        self.cmd_pub.publish(cmd)


def main(args=None):
    rclpy.init(args=args)
    node = GoToGoal()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Register it, rebuild and run it with a fresh turtlesim. The turtle turns towards (8, 8), drives there, and stops.

The design pattern matters more than the controller: **the subscriber callback only stores the latest message, and a timer runs the control law at a fixed rate**. That separates "how often data arrives" from "how often we act", and it's how most real controllers are structured.

The factor $\max(\cos\alpha, 0)$ is a small practical trick: the robot doesn't drive forward while facing away from the goal.

## 5. Inspect what you built

With `go_to_goal` running:

```bash
ros2 topic info /turtle1/cmd_vel --verbose   # who publishes and subscribes, with QoS settings
ros2 topic echo /turtle1/cmd_vel              # watch the commands shrink as the turtle arrives
rqt_graph                                     # see go_to_goal connected to turtlesim
```

## 6. Exercises

**1.** Make turtle2 **follow** turtle1. Spawn `turtle2` with `ros2 service call /spawn ...`, then write a `follower` node that subscribes to both `/turtle1/pose` and `/turtle2/pose` and publishes to `/turtle2/cmd_vel`, using `go_to_goal`'s control law with turtle1's position as the moving goal. Stop when closer than 1 m.

<details>
<summary>Solution</summary>

Two subscriptions store the two poses; the timer computes the command. Remember to register the executable and rebuild.

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from geometry_msgs.msg import Twist
from turtlesim.msg import Pose


class Follower(Node):
    def __init__(self):
        super().__init__('follower')
        self.leader = None
        self.me = None
        self.create_subscription(Pose, '/turtle1/pose', lambda m: setattr(self, 'leader', m), 10)
        self.create_subscription(Pose, '/turtle2/pose', lambda m: setattr(self, 'me', m), 10)
        self.cmd_pub = self.create_publisher(Twist, '/turtle2/cmd_vel', 10)
        self.create_timer(0.05, self.step)

    def step(self):
        if self.leader is None or self.me is None:
            return
        dx, dy = self.leader.x - self.me.x, self.leader.y - self.me.y
        rho = math.hypot(dx, dy)
        cmd = Twist()
        if rho > 1.0:
            alpha = math.atan2(math.sin(math.atan2(dy, dx) - self.me.theta),
                               math.cos(math.atan2(dy, dx) - self.me.theta))
            cmd.linear.x = min(1.0 * rho, 2.0) * max(math.cos(alpha), 0.0)
            cmd.angular.z = 4.0 * alpha
        self.cmd_pub.publish(cmd)


def main(args=None):
    rclpy.init(args=args)
    node = Follower()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Drive turtle1 with `turtle_teleop_key` and turtle2 chases it.

</details>

**2.** Turn `go_to_goal` into a closed-loop square driver: give it a list of four corners and move to the next corner each time one is reached. Compare the result after several laps with the open-loop `square_driver`.

<details>
<summary>Solution</summary>

Replace the single goal with a list and an index; when $\rho$ is within tolerance, advance the index modulo 4. The closed-loop square stays exactly on its corners lap after lap, because every lap corrects the error left by the last.

```python
        self.corners = [(3.0, 3.0), (8.0, 3.0), (8.0, 8.0), (3.0, 8.0)]
        self.index = 0
        # in control_step, replace self.goal with self.corners[self.index], and in the
        # "else" branch (goal reached):
        #     self.index = (self.index + 1) % len(self.corners)
```

</details>

**3.** Write a node that subscribes to `/turtle1/pose` and **publishes** a `std_msgs/msg/Float64` on `/turtle1/distance_travelled` once a second. Check it with `ros2 topic echo`.

<details>
<summary>Solution</summary>

Add `<depend>std_msgs</depend>` to `package.xml`. Accumulate the distance in the pose callback (as `pose_logger` does), and publish it from a 1 Hz timer:

```python
from std_msgs.msg import Float64
# in __init__:
self.dist_pub = self.create_publisher(Float64, '/turtle1/distance_travelled', 10)
self.create_timer(1.0, self.publish_distance)
# method:
def publish_distance(self):
    self.dist_pub.publish(Float64(data=self.distance))
```

Messages accept their fields as keyword arguments, as in `Float64(data=...)`.

</details>

## 7. Common bugs

> **Common bug:** nothing happens and there's no error. The topic name is misspelled (`/turtle1/cmd_vell`), so you're publishing to a topic no one listens to. `ros2 topic info /your/topic` shows publisher and subscriber counts.

> **Common bug:** `ModuleNotFoundError: No module named 'turtlesim'` or `geometry_msgs`. The dependency is missing from `package.xml`, or your shell isn't sourced.

> **Common bug:** the subscriber callback never runs. You forgot to spin, or the node is stuck in a blocking call inside another callback.

> **Common bug:** using the pose before any has arrived (`AttributeError: 'NoneType' object has no attribute 'x'`). Always check `if self.pose is None: return`.

## 8. Cheat sheet

| Task | Code |
| --- | --- |
| Publisher | `self.pub = self.create_publisher(Type, 'topic', 10)` |
| Publish | `self.pub.publish(msg)` |
| Subscriber | `self.create_subscription(Type, 'topic', self.callback, 10)` |
| Build a message | `msg = Twist(); msg.linear.x = 1.0` or `Float64(data=1.0)` |
| Current time | `self.get_clock().now()`, `.to_msg()` for a header stamp |
| Elapsed seconds | `(now - start).nanoseconds * 1e-9` |
| Throttled log | `self.get_logger().info(text, throttle_duration_sec=1.0)` |
| Controller pattern | store the latest message in the callback, act in a timer |

**Next:** [Stage 4: Services and parameters](/courses/Robotics/ROS/ROS2%20Coding%20Path/services-and-parameters/).
