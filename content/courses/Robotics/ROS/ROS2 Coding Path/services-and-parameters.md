---
title: "Stage 4: Services and Parameters"
description: Write a service server and asynchronous service clients, make nodes configurable with declared, validated and live-updated parameters, and load parameters from YAML.
order: 4
tags:
  - ros2
  - robotics
  - rclpy
  - services
  - parameters
---

## 1. The plan

| Node | Teaches |
| --- | --- |
| `distance_tracker` | A **service server** (`reset`), plus **parameters** that are validated and can change while running |
| `turtle_artist` | A **service client** that calls turtlesim's services in sequence |

Add to `package.xml`:

```xml
  <depend>std_srvs</depend>
  <depend>std_msgs</depend>
  <depend>rcl_interfaces</depend>
```

## 2. Parameters

### 2.1 Declare, then read

A node must **declare** each parameter, with a default value, before using it. The default also fixes the parameter's **type**.

```python
self.declare_parameter('side_length', 2.0)      # a float parameter, default 2.0
self.declare_parameter('turtle_name', 'turtle1')
side = self.get_parameter('side_length').value
name = self.get_parameter('turtle_name').value
```

Set them from the command line, without changing code:

```bash
ros2 run my_robot square_driver --ros-args -p side_length:=3.0 -p speed:=1.5
```

> **Exercise right now:** change `square_driver` from Stage 3 to declare and read `side_length`, `speed` and `turn_rate` as parameters, instead of hard-coding them. You'll use them from a YAML file in Stage 7.

### 2.2 Types are strict

Because `side_length` was declared with the float `2.0`, this fails:

```bash
ros2 param set /square_driver side_length 3
```

Expected output:

```text
Setting parameter failed: Wrong parameter type, expected 'Type.DOUBLE' got 'Type.INTEGER'
```

Write `3.0`. This is a frequent surprise when moving from ROS 1, where parameters were untyped.

### 2.3 Descriptors: documentation and limits

A **descriptor** documents a parameter and can constrain it. Tools like `ros2 param describe` and `rqt_reconfigure` show this information.

```python
from rcl_interfaces.msg import ParameterDescriptor, FloatingPointRange

self.declare_parameter(
    'report_period', 1.0,
    ParameterDescriptor(
        description='Seconds between distance reports',
        floating_point_range=[FloatingPointRange(from_value=0.1, to_value=10.0, step=0.0)]))
```

Setting `report_period` outside 0.1–10.0 is now rejected automatically. Use `ParameterDescriptor(read_only=True)` for settings that must not change after start-up.

## 3. A service server: distance_tracker

Services use **request-response** types. `std_srvs/srv/Trigger` has an empty request and a response with `success` (bool) and `message` (string): ideal for "do this action now" commands.

Create `my_robot/my_robot/distance_tracker.py`:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from rcl_interfaces.msg import ParameterDescriptor, FloatingPointRange
from std_msgs.msg import Float64
from std_srvs.srv import Trigger
from turtlesim.msg import Pose


class DistanceTracker(Node):
    def __init__(self):
        super().__init__('distance_tracker')
        self.declare_parameter('turtle_name', 'turtle1',
                               ParameterDescriptor(read_only=True))
        self.declare_parameter(
            'report_period', 1.0,
            ParameterDescriptor(description='Seconds between distance reports',
                                floating_point_range=[FloatingPointRange(from_value=0.1, to_value=10.0)]))

        turtle = self.get_parameter('turtle_name').value
        self.distance = 0.0
        self.last = None
        self.create_subscription(Pose, f'/{turtle}/pose', self.on_pose, 10)
        self.dist_pub = self.create_publisher(Float64, f'/{turtle}/distance', 10)

        # '~/reset' is a private name: it expands to /distance_tracker/reset
        self.create_service(Trigger, '~/reset', self.on_reset)

        self.timer = self.create_timer(self.get_parameter('report_period').value, self.report)
        # react to parameter changes made while the node is running
        self.add_post_set_parameters_callback(self.on_params_set)

    def on_pose(self, msg):
        if self.last is not None:
            self.distance += math.hypot(msg.x - self.last.x, msg.y - self.last.y)
        self.last = msg

    def report(self):
        self.dist_pub.publish(Float64(data=self.distance))

    def on_reset(self, request, response):
        old = self.distance
        self.distance = 0.0
        response.success = True
        response.message = f'reset from {old:.2f} m'
        self.get_logger().info(response.message)
        return response                         # a service callback must return the response

    def on_params_set(self, params):
        for p in params:
            if p.name == 'report_period':
                self.timer.cancel()
                self.destroy_timer(self.timer)
                self.timer = self.create_timer(p.value, self.report)
                self.get_logger().info(f'now reporting every {p.value} s')


def main(args=None):
    rclpy.init(args=args)
    node = DistanceTracker()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Register it, rebuild, and try it with turtlesim and a teleop running:

```bash
ros2 run my_robot distance_tracker
ros2 topic echo /turtle1/distance                      # in another terminal; drive around
ros2 service call /distance_tracker/reset std_srvs/srv/Trigger
ros2 param set /distance_tracker report_period 0.2    # reports speed up immediately
ros2 param set /distance_tracker report_period 50.0   # rejected: outside the range
ros2 param describe /distance_tracker report_period
```

### 3.1 Validating parameter changes yourself

The range in the descriptor handles simple limits. For any other rule, register a **validation** callback with `add_on_set_parameters_callback`. It runs **before** the change is applied, and can reject it:

```python
from rcl_interfaces.msg import SetParametersResult

        # in __init__:
        self.add_on_set_parameters_callback(self.validate_params)

    def validate_params(self, params):
        for p in params:
            if p.name == 'report_period' and p.value > 5.0 and self.distance > 100.0:
                return SetParametersResult(successful=False,
                                           reason='keep reports frequent on long runs')
        return SetParametersResult(successful=True)
```

The split is: `add_on_set_parameters_callback` **validates** (accept or reject, no side effects), and `add_post_set_parameters_callback` **reacts** after a change is accepted.

## 4. Service clients: turtle_artist

A client sends a request and **waits for a future** that completes when the response arrives. Create `my_robot/my_robot/turtle_artist.py`:

```python
import math

import rclpy
from rclpy.node import Node
from std_srvs.srv import Empty
from turtlesim.srv import Spawn, SetPen, TeleportAbsolute


class TurtleArtist(Node):
    def __init__(self):
        super().__init__('turtle_artist')
        self.spawn_cli = self.create_client(Spawn, '/spawn')
        self.clear_cli = self.create_client(Empty, '/clear')
        for cli in (self.spawn_cli, self.clear_cli):
            while not cli.wait_for_service(timeout_sec=1.0):
                self.get_logger().info(f'waiting for {cli.srv_name} ...')

    def call(self, client, request):
        """Send a request and block until its response arrives (only safe outside callbacks)."""
        future = client.call_async(request)
        rclpy.spin_until_future_complete(self, future)
        return future.result()

    def spawn(self, x, y, theta, name):
        req = Spawn.Request(x=x, y=y, theta=theta, name=name)
        return self.call(self.spawn_cli, req).name

    def set_pen(self, turtle, r, g, b, width=3, off=False):
        cli = self.create_client(SetPen, f'/{turtle}/set_pen')
        cli.wait_for_service()
        self.call(cli, SetPen.Request(r=r, g=g, b=b, width=width, off=int(off)))

    def teleport(self, turtle, x, y, theta=0.0):
        cli = self.create_client(TeleportAbsolute, f'/{turtle}/teleport_absolute')
        cli.wait_for_service()
        self.call(cli, TeleportAbsolute.Request(x=x, y=y, theta=theta))


def main(args=None):
    rclpy.init(args=args)
    artist = TurtleArtist()
    # draw a hexagon with a new turtle, by teleporting between the corners
    name = artist.spawn(7.5, 5.5, 0.0, 'painter')
    artist.set_pen(name, 0, 200, 255, width=5)
    for k in range(1, 7):
        angle = k * math.pi / 3
        artist.teleport(name, 5.5 + 2.0 * math.cos(angle), 5.5 + 2.0 * math.sin(angle))
    artist.get_logger().info(f'{name} drew a hexagon')
    artist.destroy_node()
    rclpy.try_shutdown()
```

Run it once with turtlesim open: a new turtle draws a hexagon. Running it a second time fails. Turtle names must be unique, so turtlesim logs an error and returns an empty name, and the script then crashes when it builds a service name from that empty name. Real code should check each response before using it: here, `if not name: ...`.

### 4.1 Why `call_async` and not a blocking call

rclpy also has a blocking `client.call(request)`. Called from **inside a callback** of a node spun by the default single-threaded executor, it **deadlocks**: the executor is busy running your callback, so it can never process the response your callback is waiting for.

| Where you are | How to call a service |
| --- | --- |
| In `main`, or a script, outside any callback | `call_async` + `rclpy.spin_until_future_complete`, as above |
| Inside a callback | `future = client.call_async(req)` then `future.add_done_callback(self.on_response)`, and handle the result in `on_response` |

Stage 10 explains executors and callback groups, which give a third option.

The callback form looks like this:

```python
    def some_callback(self):
        future = self.spawn_cli.call_async(Spawn.Request(x=2.0, y=2.0, name='t3'))
        future.add_done_callback(self.on_spawned)      # returns immediately

    def on_spawned(self, future):
        self.get_logger().info(f'spawned {future.result().name}')
```

## 5. Parameters from a YAML file

Collect parameters in a file, `my_robot/config/tracker.yaml`:

```yaml
distance_tracker:          # node name
  ros__parameters:         # this exact key, with two underscores
    report_period: 0.5
    turtle_name: turtle1
```

Load it at start-up:

```bash
ros2 run my_robot distance_tracker --ros-args --params-file ~/ros2_ws/src/my_robot/config/tracker.yaml
```

Using `/**:` instead of a node name applies the parameters to every node that reads the file. Stage 7 installs config files properly and loads them from launch files.

## 6. Exercises

**1.** Add a `~/get_distance` service to `distance_tracker` that returns the current distance without resetting it. Which standard service type could you use, and what's awkward about it?

<details>
<summary>Solution</summary>

`std_srvs/srv/Trigger` works, with the number put into the `message` string, but a number inside a string is awkward for clients to use. The clean solution is a custom service type with a `float64 distance` response field. That's exactly what Stage 5 is about.

```python
self.create_service(Trigger, '~/get_distance', self.on_get)

def on_get(self, request, response):
    response.success = True
    response.message = f'{self.distance:.3f}'
    return response
```

</details>

**2.** Give `go_to_goal` (Stage 3) parameters `goal_x`, `goal_y`, `k_rho`, `k_alpha` and `max_speed`, and make changes to `goal_x` and `goal_y` take effect while it's running. Send the turtle to three places using only `ros2 param set`.

<details>
<summary>Solution</summary>

Declare all five in `__init__`, read them inside `control_step` with `self.get_parameter(...).value` (cheap enough to do at 20 Hz), and nothing else is needed: each control step uses the latest values.

```bash
ros2 param set /go_to_goal goal_x 2.0
ros2 param set /go_to_goal goal_y 9.0
```

Note that the two calls are separate, so the turtle briefly heads to (2.0, old y). To change both atomically, use a service or topic carrying both values, or `ros2 param load` with a YAML file.

</details>

**3.** Write a node with a 2-second timer that spawns a turtle at a random position on every tick, using the done-callback pattern from §4.1, and logs each new turtle's name. Stop after five turtles.

<details>
<summary>Solution</summary>

```python
import random

import rclpy
from rclpy.node import Node
from turtlesim.srv import Spawn


class Spawner(Node):
    def __init__(self):
        super().__init__('spawner')
        self.cli = self.create_client(Spawn, '/spawn')
        self.count = 0
        self.timer = self.create_timer(2.0, self.on_timer)

    def on_timer(self):
        if self.count >= 5:
            self.timer.cancel()
            return
        if not self.cli.service_is_ready():
            self.get_logger().warn('spawn service not available yet')
            return
        req = Spawn.Request(x=random.uniform(1, 10), y=random.uniform(1, 10),
                            theta=random.uniform(-3.14, 3.14))
        self.cli.call_async(req).add_done_callback(self.on_spawned)
        self.count += 1

    def on_spawned(self, future):
        self.get_logger().info(f'spawned {future.result().name}')


def main(args=None):
    rclpy.init(args=args)
    node = Spawner()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

</details>

## 7. Common bugs

> **Common bug:** the program hangs forever on a service call. Either the server isn't running (always `wait_for_service` first), or you made a blocking call inside a callback (§4.1).

> **Common bug:** `ParameterNotDeclaredException`. You called `get_parameter` before `declare_parameter`, or misspelled the name.

> **Common bug:** the YAML file loads but values don't change. The top-level key must match the node's name exactly (after any remapping), and the second level must be `ros__parameters`.

> **Common bug:** a service callback that forgets `return response` makes the client receive nothing useful, and rclpy logs an error.

## 8. Cheat sheet

| Task | Code |
| --- | --- |
| Declare and read | `self.declare_parameter('p', 1.0)`, `self.get_parameter('p').value` |
| Describe or limit | `ParameterDescriptor(description=..., read_only=..., floating_point_range=[...])` |
| Validate changes | `self.add_on_set_parameters_callback(f)` returning `SetParametersResult` |
| React to changes | `self.add_post_set_parameters_callback(f)` |
| Service server | `self.create_service(Type, 'name', self.cb)`; `cb(request, response)` returns `response` |
| Private name | `'~/name'` becomes `/node_name/name` |
| Client | `cli = self.create_client(Type, 'name')`; `cli.wait_for_service()` |
| Call outside callbacks | `rclpy.spin_until_future_complete(node, cli.call_async(req))` |
| Call inside callbacks | `cli.call_async(req).add_done_callback(self.on_done)` |
| YAML | `node_name: {ros__parameters: {...}}`, loaded with `--params-file` |

**Next:** [Stage 5: Custom messages, services and actions](/courses/Robotics/ROS/ROS2%20Coding%20Path/custom-interfaces/).
