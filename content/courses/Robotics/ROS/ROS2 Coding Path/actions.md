---
title: "Stage 6: Actions"
description: Write an action client for turtlesim's rotation action and your own DriveDistance action server with feedback, goal validation, cancellation and a timeout, using a multi-threaded executor.
order: 6
tags:
  - ros2
  - robotics
  - rclpy
  - actions
---

## 1. Why actions

A service call is fine for something quick. For "drive 2 metres" or "move the arm to this pose", which take seconds, you want more:

- **Feedback** while it runs ("1.2 m to go").
- **Cancellation** ("stop, something's in the way").
- A **result** at the end, with a final status: *succeeded*, *aborted* (the server gave up) or *canceled*.
- The caller should **not block** while waiting.

An action is built from topics and services underneath, but rclpy hides that. The life of a goal:

```text
client                     server
  | --- send goal ------------> |  goal callback: accept or reject
  | <-- accepted / rejected --- |
  |                             |  execute callback starts
  | <-- feedback -------------- |  (repeated)
  | --- cancel request -------> |  cancel callback: accept or reject   (optional)
  | <-- result + status ------- |  succeeded, aborted or canceled
```

Navigation (Nav2) and manipulation (MoveIt) expose their main functions as actions, so this pattern is worth learning well.

## 2. An action client: rotating the turtle

turtlesim provides the action `/turtle1/rotate_absolute` (`turtlesim/action/RotateAbsolute`: goal `theta`, result `delta`, feedback `remaining`). Create `my_robot/my_robot/rotate_client.py`:

```python
import math
import sys

import rclpy
from rclpy.node import Node
from rclpy.action import ActionClient
from turtlesim.action import RotateAbsolute


class RotateClient(Node):
    def __init__(self):
        super().__init__('rotate_client')
        self.client = ActionClient(self, RotateAbsolute, '/turtle1/rotate_absolute')
        self.done = False

    def send(self, theta):
        self.get_logger().info('waiting for the action server ...')
        self.client.wait_for_server()
        goal = RotateAbsolute.Goal(theta=theta)
        future = self.client.send_goal_async(goal, feedback_callback=self.on_feedback)
        future.add_done_callback(self.on_goal_response)        # returns immediately

    def on_goal_response(self, future):
        goal_handle = future.result()
        if not goal_handle.accepted:
            self.get_logger().warn('goal rejected')
            self.done = True
            return
        self.get_logger().info('goal accepted')
        goal_handle.get_result_async().add_done_callback(self.on_result)

    def on_feedback(self, feedback_msg):
        self.get_logger().info(f'remaining: {feedback_msg.feedback.remaining:.3f} rad')

    def on_result(self, future):
        wrapped = future.result()           # contains .status and .result
        self.get_logger().info(f'finished with status {wrapped.status}, '
                               f'rotated by {wrapped.result.delta:.3f} rad')
        self.done = True


def main(args=None):
    rclpy.init(args=args)
    node = RotateClient()
    degrees = float(sys.argv[1]) if len(sys.argv) > 1 else 90.0
    node.send(math.radians(degrees))
    while rclpy.ok() and not node.done:
        rclpy.spin_once(node)
    node.destroy_node()
    rclpy.try_shutdown()
```

Register it, rebuild, and run `ros2 run my_robot rotate_client 180` with turtlesim open.

Three asynchronous steps chain together through futures and callbacks:

1. `send_goal_async` returns a future that completes when the server **accepts or rejects** the goal.
2. `get_result_async` on the accepted goal handle returns a future that completes with the **result**.
3. Feedback arrives through `feedback_callback` in between.

`main` spins with `spin_once` until the result arrives, then exits. The status codes come from `action_msgs/msg/GoalStatus`: 4 means succeeded, 5 canceled, 6 aborted.

## 3. An action server: DriveDistance

Now the other side, using the `DriveDistance` action from Stage 5: drive the turtle straight for a given distance, reporting the distance remaining.

### 3.1 The threading problem

The execute callback runs for seconds, but it needs **fresh pose messages** the whole time. With the default single-threaded executor, the pose subscription callback can't run while the execute callback is busy, so the pose would never update and the loop would never end.

The fix is a **multi-threaded executor** plus a **reentrant callback group**, which lets the pose callback run in another thread while the action executes. Stage 10 covers executors in depth; for now, follow the pattern.

### 3.2 The server

Create `my_robot/my_robot/drive_distance_server.py`:

```python
import math
import time

import rclpy
from rclpy.node import Node
from rclpy.action import ActionServer, CancelResponse, GoalResponse
from rclpy.callback_groups import ReentrantCallbackGroup
from rclpy.executors import MultiThreadedExecutor, ExternalShutdownException
from geometry_msgs.msg import Twist
from turtlesim.msg import Pose
from my_robot_interfaces.action import DriveDistance


class DriveDistanceServer(Node):
    def __init__(self):
        super().__init__('drive_distance_server')
        group = ReentrantCallbackGroup()        # lets these callbacks run in parallel
        self.pose = None
        self.create_subscription(Pose, '/turtle1/pose', self.on_pose, 10, callback_group=group)
        self.cmd_pub = self.create_publisher(Twist, '/turtle1/cmd_vel', 10)
        self.server = ActionServer(
            self, DriveDistance, 'drive_distance',
            execute_callback=self.execute,
            goal_callback=self.on_goal,
            cancel_callback=self.on_cancel,
            callback_group=group)

    def on_pose(self, msg):
        self.pose = msg

    def on_goal(self, goal_request):
        """Decide whether to accept a goal, before any work starts."""
        if goal_request.distance <= 0.0 or goal_request.speed <= 0.0:
            self.get_logger().warn('rejected: distance and speed must be positive')
            return GoalResponse.REJECT
        if self.pose is None:
            self.get_logger().warn('rejected: no pose received yet')
            return GoalResponse.REJECT
        return GoalResponse.ACCEPT

    def on_cancel(self, goal_handle):
        self.get_logger().info('cancel requested')
        return CancelResponse.ACCEPT

    def execute(self, goal_handle):
        goal = goal_handle.request
        self.get_logger().info(f'driving {goal.distance:.2f} m at {goal.speed:.2f} m/s')
        start_x, start_y = self.pose.x, self.pose.y
        # give up if it takes much longer than expected (for example, stuck at a wall)
        deadline = time.monotonic() + 2.0 * goal.distance / goal.speed + 2.0
        feedback = DriveDistance.Feedback()
        result = DriveDistance.Result()
        forward = Twist()
        forward.linear.x = goal.speed

        while rclpy.ok():
            travelled = math.hypot(self.pose.x - start_x, self.pose.y - start_y)
            result.travelled = travelled
            if goal_handle.is_cancel_requested:
                self.cmd_pub.publish(Twist())          # stop
                goal_handle.canceled()
                self.get_logger().info(f'canceled after {travelled:.2f} m')
                return result
            if travelled >= goal.distance:
                break
            if time.monotonic() > deadline:
                self.cmd_pub.publish(Twist())
                goal_handle.abort()
                self.get_logger().warn(f'aborted: stuck after {travelled:.2f} m')
                return result
            self.cmd_pub.publish(forward)
            feedback.remaining = goal.distance - travelled
            goal_handle.publish_feedback(feedback)
            time.sleep(0.05)                           # 20 Hz loop

        self.cmd_pub.publish(Twist())
        goal_handle.succeed()
        self.get_logger().info(f'done: {result.travelled:.2f} m')
        return result


def main(args=None):
    rclpy.init(args=args)
    node = DriveDistanceServer()
    executor = MultiThreadedExecutor()
    executor.add_node(node)
    try:
        executor.spin()
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

What to notice:

- **Validate in `on_goal`**, before any work starts. A rejected goal never reaches `execute`.
- The execute callback must end by calling **exactly one** of `succeed()`, `abort()` or `canceled()`, and then return a `Result`.
- **Always stop the robot** on every exit path. A crashed or cancelled action that leaves the motors running is a real hazard.
- **Timeouts:** turtlesim clamps the turtle at the walls, so without the deadline a goal that drives into a wall would never finish.
- The overshoot is small but real: the loop checks the distance 20 times a second, so it stops up to about `speed × 0.05` metres late. Real controllers slow down near the goal.

### 3.3 Try it from the command line

```bash
ros2 run my_robot drive_distance_server
ros2 action list -t
ros2 action send_goal /drive_distance my_robot_interfaces/action/DriveDistance "{distance: 2.0, speed: 1.0}" --feedback
```

Expected: a stream of feedback messages with `remaining` falling from about 2.0 towards 0, then `Result: travelled: 2.0...` and `Goal finished with status: SUCCEEDED`. Try `distance: -1.0` (rejected) and a long distance towards a wall (aborted after the timeout). Pressing Ctrl+C in the `send_goal` terminal sends a cancel request.

## 4. Exercises

**1.** Write a client for `drive_distance` that sends a 5 m goal and **cancels it after 1.5 seconds**. Hint: the accepted goal handle has `cancel_goal_async()`; use a one-shot timer.

<details>
<summary>Solution</summary>

```python
import rclpy
from rclpy.node import Node
from rclpy.action import ActionClient
from my_robot_interfaces.action import DriveDistance


class CancelDemo(Node):
    def __init__(self):
        super().__init__('cancel_demo')
        self.client = ActionClient(self, DriveDistance, 'drive_distance')
        self.goal_handle = None
        self.done = False

    def start(self):
        self.client.wait_for_server()
        future = self.client.send_goal_async(DriveDistance.Goal(distance=5.0, speed=1.0))
        future.add_done_callback(self.on_accepted)

    def on_accepted(self, future):
        self.goal_handle = future.result()
        if not self.goal_handle.accepted:
            self.done = True
            return
        self.goal_handle.get_result_async().add_done_callback(self.on_result)
        self.cancel_timer = self.create_timer(1.5, self.cancel)

    def cancel(self):
        self.cancel_timer.cancel()               # one shot
        self.get_logger().info('cancelling')
        self.goal_handle.cancel_goal_async()

    def on_result(self, future):
        r = future.result()
        self.get_logger().info(f'status {r.status}, travelled {r.result.travelled:.2f} m')
        self.done = True


def main():
    rclpy.init()
    node = CancelDemo()
    node.start()
    while rclpy.ok() and not node.done:
        rclpy.spin_once(node)
    node.destroy_node()
    rclpy.try_shutdown()
```

Expect status 5 (canceled) and about 1.5 m travelled.

</details>

**2.** Make the server slow down near the goal: command a speed proportional to the remaining distance, with a minimum of 0.1 m/s and a maximum of the requested speed. What happens to the overshoot?

<details>
<summary>Solution</summary>

Replace the fixed `forward` command inside the loop:

```python
            remaining = goal.distance - travelled
            forward.linear.x = max(0.1, min(goal.speed, 2.0 * remaining))
```

The final error shrinks to about `0.1 × 0.05 = 0.005` m, because the robot arrives slowly. Increase the deadline margin, since the slow final approach takes longer.

</details>

**3.** By default, an action server accepts a new goal while another is still executing, and both execute loops would command the same turtle. Make the server **abort the old goal** when a new one is accepted (as turtlesim's rotation action does).

<details>
<summary>Solution</summary>

Keep a reference to the active goal handle. In `execute`, register the new goal as active; in the loop, stop if a newer goal has replaced this one.

```python
        # in __init__:
        self.active_goal = None

    def execute(self, goal_handle):
        self.active_goal = goal_handle
        ...
        while rclpy.ok():
            if self.active_goal is not goal_handle:      # pre-empted by a newer goal
                goal_handle.abort()
                return result
            ...
```

Real servers usually do this in a `handle_accepted_callback`, which ActionServer calls when a goal is accepted, before it executes. Both approaches work for one robot.

</details>

## 5. Common bugs

> **Common bug:** the execute callback runs but the pose never changes, and the goal never finishes. The node is spun with a single-threaded executor, or the subscription isn't in a reentrant callback group (§3.1).

> **Common bug:** `goal_handle.succeed()` is not called, and the client receives status **aborted** with a warning. Every exit path must set a final state.

> **Common bug:** `send_goal_async` seems to do nothing. The client never spins after sending, so its callbacks never run.

> **Common bug:** importing the action type fails. The action file isn't listed in `rosidl_generate_interfaces`, or `action_msgs` is missing from the interfaces package's `package.xml`.

## 6. Cheat sheet

| Task | Code |
| --- | --- |
| Client | `ActionClient(node, Type, 'name')`, `wait_for_server()` |
| Send | `send_goal_async(Type.Goal(...), feedback_callback=f)` |
| Result | `goal_handle.get_result_async()`; `future.result().result` and `.status` |
| Cancel from client | `goal_handle.cancel_goal_async()` |
| Server | `ActionServer(node, Type, 'name', execute_callback=..., goal_callback=..., cancel_callback=...)` |
| Accept or reject | return `GoalResponse.ACCEPT` / `REJECT`, `CancelResponse.ACCEPT` / `REJECT` |
| In execute | `goal_handle.publish_feedback(fb)`, `is_cancel_requested`, then `succeed()` / `abort()` / `canceled()` and return a `Result` |
| Long callbacks | `MultiThreadedExecutor` + `ReentrantCallbackGroup` |
| CLI | `ros2 action send_goal /name pkg/action/Type "{...}" --feedback` |

**Next:** [Stage 7: Launch files and configuration](/courses/Robotics/ROS/ROS2%20Coding%20Path/launch-files/).
