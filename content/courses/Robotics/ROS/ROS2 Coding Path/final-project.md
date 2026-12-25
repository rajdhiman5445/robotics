---
title: "Stage 12: Final Project - a Target-Tracking Arm"
description: Put the whole path together - a two-link arm that tracks a moving target using inverse kinematics, joint-speed limits, markers in RViz, parameters, launch files and tests - plus good practices for ROS 2 projects and ideas for what to build next.
order: 12
tags:
  - ros2
  - robotics
  - project
  - kinematics
---

## 1. The project

Build a system in which the two-link arm from Stage 8 **follows a moving target** with its tool:

```text
 target_circle ---- /target_point (PointStamped) ----> arm_ik ---- /joint_states ----> robot_state_publisher ---> /tf
                                                         |                                                      |
                                                         +---- /target_marker (Marker) ------------------> RViz <+
```

| Node | Job | Uses |
| --- | --- | --- |
| `target_circle` | Publishes a target moving around a circle | Timers, parameters (Stages 2, 4) |
| `arm_ik` | Converts each target into joint angles and moves the joints there at limited speed | Subscriptions, publishers, parameters, the tested kinematics module (Stages 3–5) |
| `robot_state_publisher` | Joint angles to TF frames | Stage 8 |
| RViz | Shows the arm, its frames and a marker at the target (green if reachable, red if not) | Stage 8 |

Everything is started by one launch file (Stage 7). It reuses `my_robot/kinematics.py` from Stage 5 and the URDF from Stage 8, and connects to Craig's [inverse kinematics](/courses/Robotics/Craig%20Robotics%20Guide/inverse-manipulator-kinematics/) chapter.

Try building it yourself from the description first. The sections below are a reference solution.

## 2. The IK node

Create `my_robot/my_robot/arm_ik.py`:

```python
import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from geometry_msgs.msg import PointStamped
from sensor_msgs.msg import JointState
from visualization_msgs.msg import Marker

from my_robot.kinematics import inverse


class ArmIk(Node):
    """Track target points with the tool of a two-link arm, at limited joint speed."""

    def __init__(self):
        super().__init__('arm_ik')
        self.declare_parameter('l1', 1.0)
        self.declare_parameter('l2', 0.8)
        self.declare_parameter('elbow_up', True)
        self.declare_parameter('max_joint_speed', 1.5)        # rad/s
        self.declare_parameter('rate', 50.0)                  # Hz
        self.joint_names = ['joint1', 'joint2']
        self.q = [0.0, 0.0]                  # current joint angles
        self.q_target = [0.0, 0.0]           # where the joints are heading

        self.joint_pub = self.create_publisher(JointState, 'joint_states', 10)
        self.marker_pub = self.create_publisher(Marker, 'target_marker', 10)
        self.create_subscription(PointStamped, 'target_point', self.on_target, 10)
        self.dt = 1.0 / self.get_parameter('rate').value
        self.create_timer(self.dt, self.step)

    def on_target(self, msg):
        if msg.header.frame_id not in ('', 'base_link'):
            self.get_logger().warn(f'targets must be in base_link, got {msg.header.frame_id}',
                                   throttle_duration_sec=2.0)
            return
        solution = inverse(msg.point.x, msg.point.y,
                           self.get_parameter('l1').value,
                           self.get_parameter('l2').value,
                           self.get_parameter('elbow_up').value)
        reachable = solution is not None
        if reachable:
            self.q_target = list(solution)
        else:
            self.get_logger().info('target out of reach', throttle_duration_sec=2.0)
        self.publish_marker(msg, reachable)

    def step(self):
        """Move each joint towards its target, no faster than max_joint_speed."""
        max_step = self.get_parameter('max_joint_speed').value * self.dt
        for i in range(2):
            error = self.q_target[i] - self.q[i]
            self.q[i] += max(-max_step, min(max_step, error))
        js = JointState()
        js.header.stamp = self.get_clock().now().to_msg()
        js.name = self.joint_names
        js.position = list(self.q)
        self.joint_pub.publish(js)

    def publish_marker(self, target, reachable):
        m = Marker()
        m.header.frame_id = 'base_link'
        m.header.stamp = self.get_clock().now().to_msg()
        m.ns, m.id = 'target', 0
        m.type, m.action = Marker.SPHERE, Marker.ADD
        m.pose.position.x = target.point.x
        m.pose.position.y = target.point.y
        m.pose.position.z = 0.11                     # the tool's height above the base
        m.pose.orientation.w = 1.0
        m.scale.x = m.scale.y = m.scale.z = 0.08
        m.color.a = 1.0
        if reachable:
            m.color.g = 1.0
        else:
            m.color.r = 1.0
        self.marker_pub.publish(m)


def main(args=None):
    rclpy.init(args=args)
    node = ArmIk()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Design choices worth noticing:

- **The maths lives in the tested `kinematics` module**; the node only converts messages and manages timing.
- **The target and the motion are decoupled.** Targets can arrive at any rate (or stop arriving); the timer moves the joints smoothly at a fixed rate and a limited speed. This is the Stage 3 controller pattern again.
- **Unreachable targets are handled, not ignored:** the arm keeps its last valid target, the marker turns red, and the log message is throttled so it doesn't flood the console.
- **Frames are checked.** A target in another frame would be silently wrong; exercise 3 transforms it properly instead.

## 3. A moving target

Create `my_robot/my_robot/target_circle.py`:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from geometry_msgs.msg import PointStamped


class TargetCircle(Node):
    def __init__(self):
        super().__init__('target_circle')
        self.declare_parameter('center_x', 1.0)
        self.declare_parameter('center_y', 0.0)
        self.declare_parameter('radius', 0.5)
        self.declare_parameter('period', 8.0)        # seconds per lap
        self.pub = self.create_publisher(PointStamped, 'target_point', 10)
        self.start = self.get_clock().now()
        self.create_timer(0.1, self.on_timer)

    def on_timer(self):
        t = (self.get_clock().now() - self.start).nanoseconds * 1e-9
        angle = 2.0 * math.pi * t / self.get_parameter('period').value
        r = self.get_parameter('radius').value
        msg = PointStamped()
        msg.header.stamp = self.get_clock().now().to_msg()
        msg.header.frame_id = 'base_link'
        msg.point.x = self.get_parameter('center_x').value + r * math.cos(angle)
        msg.point.y = self.get_parameter('center_y').value + r * math.sin(angle)
        self.pub.publish(msg)


def main(args=None):
    rclpy.init(args=args)
    node = TargetCircle()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

With the defaults, the circle spans distances from 0.5 m to 1.5 m from the base, all inside the arm's reachable ring (0.2 m to 1.8 m).

## 4. Launch file and wiring

Register both executables in `setup.py`:

```python
            'arm_ik = my_robot.arm_ik:main',
            'target_circle = my_robot.target_circle:main',
```

Add `<depend>visualization_msgs</depend>` to `package.xml`. Then create `my_robot/launch/arm_ik_demo.launch.py`:

```python
import os

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.conditions import IfCondition
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    share = get_package_share_directory('my_robot')
    with open(os.path.join(share, 'urdf', 'two_link_arm.urdf')) as f:
        robot_description = f.read()
    rviz_config = os.path.join(share, 'rviz', 'arm_ik.rviz')
    rviz_args = ['-d', rviz_config] if os.path.exists(rviz_config) else []

    return LaunchDescription([
        DeclareLaunchArgument('circle', default_value='true',
                              description='Publish a moving target automatically'),
        DeclareLaunchArgument('radius', default_value='0.5'),
        Node(package='robot_state_publisher', executable='robot_state_publisher',
             parameters=[{'robot_description': robot_description}]),
        Node(package='my_robot', executable='arm_ik', output='screen',
             parameters=[{'max_joint_speed': 1.5}]),
        Node(package='my_robot', executable='target_circle',
             parameters=[{'radius': LaunchConfiguration('radius')}],
             condition=IfCondition(LaunchConfiguration('circle'))),
        Node(package='rviz2', executable='rviz2', arguments=rviz_args),
    ])
```

Build and run:

```bash
cd ~/ros2_ws && colcon build --symlink-install
source install/setup.bash
ros2 launch my_robot arm_ik_demo.launch.py
```

In RViz, set the fixed frame to `base_link` and add **RobotModel** (description topic `/robot_description`), **TF** and **Marker** (topic `/target_marker`). Save the configuration as `~/ros2_ws/src/my_robot/rviz/arm_ik.rviz` and rebuild, so it loads automatically next time.

The arm's tool follows the green sphere around the circle. Things to try while it runs:

```bash
# a circle that leaves the workspace: the marker turns red on the far side
ros2 launch my_robot arm_ik_demo.launch.py radius:=0.9

# switch to the other IK solution while it runs: the elbow flips over
ros2 param set /arm_ik elbow_up false

# slow joints: the tool lags behind the target
ros2 param set /arm_ik max_joint_speed 0.3

# without the circle, send targets by hand
ros2 launch my_robot arm_ik_demo.launch.py circle:=false
ros2 topic pub --once /target_point geometry_msgs/msg/PointStamped \
  "{header: {frame_id: base_link}, point: {x: 0.3, y: 1.2, z: 0.0}}"
```

The `radius:=0.9` circle reaches 1.9 m from the base on its far side, beyond the 1.8 m reach, and comes within 0.1 m of the base on its near side, inside the 0.2 m hole the arm can't reach either. So the marker turns red twice per lap. Note that the `radius` launch argument must be written as a float (`0.9`, not `1`): the parameter was declared as a float.

## 5. Testing the system

The kinematics are covered by the Stage 5 unit tests. Check the system as a whole from the command line:

```bash
ros2 topic hz /joint_states                      # about 50 Hz
ros2 run tf2_ros tf2_echo base_link tool         # follows the circle
rqt_graph                                        # matches the diagram in section 1
ros2 bag record -o tracking /target_point /joint_states /tf
```

With the bag, you can measure tracking error offline: for each target, compute the tool position from the recorded joint angles with `forward()` and compare. That is the reader from Stage 10 plus a few lines of pandas.

## 6. Exercises

**1.** Click targets in RViz: RViz's **Publish Point** tool publishes a `PointStamped` on `/clicked_point` when you click on a displayed object. Remap the IK node's input to it. What limits where you can click?

<details>
<summary>Solution</summary>

Add `remappings=[('target_point', '/clicked_point')]` to the `arm_ik` node (and run with `circle:=false`). The tool picks a point on a rendered surface, so you can only click on something drawn: the arm, the marker or the grid. Clicked points carry the RViz fixed frame (`base_link` here), so the frame check passes.

</details>

**2.** Add a service `~/home` (type `std_srvs/srv/Trigger`) to `arm_ik` that sends the arm to joint angles (0, 0) and ignores new targets until another service `~/resume` is called.

<details>
<summary>Solution</summary>

Add a `self.paused` flag. `~/home` sets `self.q_target = [0.0, 0.0]` and `self.paused = True`; `~/resume` sets `self.paused = False`; `on_target` returns early while paused. Both callbacks fill in `response.success` and return the response (Stage 4).

</details>

**3.** Accept targets in **any** frame: create a tf2 `Buffer` and `TransformListener` in `arm_ik` (Stage 8), and transform incoming points into `base_link` before solving the IK. Test it with a static frame published by `static_transform_publisher`.

<details>
<summary>Solution</summary>

Importing `tf2_geometry_msgs` registers the conversions that let a tf2 buffer transform geometry messages directly:

```python
import tf2_geometry_msgs  # noqa: F401  (registers PointStamped transforms)
from tf2_ros import TransformException
from tf2_ros.buffer import Buffer
from tf2_ros.transform_listener import TransformListener

# in __init__:
self.tf_buffer = Buffer()
self.tf_listener = TransformListener(self.tf_buffer, self)

# at the start of on_target, replacing the frame check:
try:
    msg = self.tf_buffer.transform(msg, 'base_link')
except TransformException as ex:
    self.get_logger().warn(f'cannot transform target: {ex}')
    return
```

Add `<depend>tf2_geometry_msgs</depend>` to `package.xml`. Test:

```bash
ros2 run tf2_ros static_transform_publisher --x 1.0 --frame-id base_link --child-frame-id table
ros2 topic pub --once /target_point geometry_msgs/msg/PointStamped \
  "{header: {frame_id: table}, point: {x: 0.2, y: 0.5}}"
```

The tool goes to (1.2, 0.5) in `base_link`.

</details>

**4.** Drive the arm through ros2_control instead: replace the `/joint_states` publisher with a client that sends one-point trajectories to the `joint_trajectory_controller` from Stage 11. What changes in the system diagram?

<details>
<summary>Solution</summary>

`arm_ik` stops publishing `/joint_states`; the controller's `joint_state_broadcaster` publishes them instead, from the (mock or simulated) hardware state. `arm_ik` sends short trajectories (for example, the new target reached in 0.2 s) on each update, or uses the controller's `~/joint_trajectory` topic for streaming commands. The speed limiting moves into the trajectory timing, and the same node would then work unchanged with Gazebo or a real arm.

</details>

## 7. Good practice for ROS 2 projects

- **Keep algorithms in plain Python modules** with unit tests; keep nodes thin.
- **Use relative topic names** and parameters, so nodes can be namespaced, remapped and reused.
- **Use the node clock and timestamp your messages**, so the same code works with simulated time and bags.
- **Handle the unhappy paths:** missing data, unreachable goals, timeouts, cancellations. Stop the robot on every exit path.
- **One launch file per use case**, with arguments instead of copies; parameters in YAML under `config/`.
- **Declare every dependency in `package.xml`**, so `rosdep install` sets the workspace up on a new machine.
- **Record bags** when something odd happens. A reproducible problem is half solved.
- **Put the workspace's `src/` folder in git**, never `build/`, `install/` or `log/`.

## 8. What to build next

| Project | Builds on |
| --- | --- |
| Make the arm draw a shape (a square, your initials) with straight Cartesian lines | Stage 11 exercise 1, this project |
| A 3-link planar arm with an extra joint (redundant: choose the solution that keeps the elbow away from obstacles) | Stages 5, 8, this project |
| Add `<inertial>` and `<collision>` to the arm and run it in Gazebo through `gz_ros2_control` | Stages 9, 11 |
| A wall-following or obstacle-avoiding robot using a simulated lidar (`sensor_msgs/msg/LaserScan`) | Stages 9, 10 |
| Map a Gazebo world with `slam_toolbox` and navigate it with Nav2 | Stage 11 |
| Wrap a PyTorch model from the [ML Coding Path](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/) in a node: learned IK, or classifying data recorded in bags | ML Stages 9 and 12, Stage 10 here |
| Run your nodes on a real robot kit (TurtleBot, a low-cost arm) | Everything |

**Back to:** [the ROS 2 Coding Path overview](/courses/Robotics/ROS/ROS2%20Coding%20Path/).
