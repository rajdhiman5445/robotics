---
title: "Stage 8: TF2, URDF and RViz"
description: Coordinate frames with tf2 (static and dynamic broadcasters, listeners, the CLI tools), describing a two-link arm in URDF, and visualizing it in RViz with robot_state_publisher and your own joint-state publisher.
order: 8
tags:
  - ros2
  - robotics
  - tf2
  - urdf
  - rviz
---

## 1. Frames everywhere

A robot is full of coordinate frames: the world, the robot's base, each link of an arm, each sensor. A laser scanner reports points in **its own** frame; the planner needs them in the **map** frame. Keeping track of how all these frames relate over time is the job of **tf2**.

This is chapter 2 of Craig, [spatial descriptions and transformations](/courses/Robotics/Craig%20Robotics%20Guide/spatial-descriptions-and-transformations/), turned into infrastructure. In Craig's notation, tf2 stores transforms ${}^{A}_{B}T$ between parent frame $A$ and child frame $B$, chains them along the tree, and answers "where is frame $B$ relative to frame $C$, at time $t$?".

Key facts:

- The frames form a **tree**: every frame has exactly one parent (except the root), so there is exactly one path between any two frames.
- Transforms are published on two topics: `/tf` for **dynamic** transforms that change (a moving joint, the robot in the world) and `/tf_static` for **static** ones that never change (where a camera is bolted on).
- Every transform is **timestamped**, and tf2 keeps a short history (10 s by default), so you can ask where a frame was when a sensor reading was taken.

Install the extra tools used in this stage:

```bash
sudo apt install ros-jazzy-tf2-tools ros-jazzy-joint-state-publisher-gui ros-jazzy-xacro liburdfdom-tools
```

## 2. tf2 from the command line

Publish a static transform: a camera 0.3 m in front of a robot's base and 0.2 m up, pitched down by 0.5 rad.

```bash
ros2 run tf2_ros static_transform_publisher \
  --x 0.3 --y 0 --z 0.2 --roll 0 --pitch 0.5 --yaw 0 \
  --frame-id base_link --child-frame-id camera
```

Query it from another terminal:

```bash
ros2 run tf2_ros tf2_echo base_link camera
```

`tf2_echo` prints the translation, the rotation (as a quaternion and as roll-pitch-yaw) and the 4×4 matrix: exactly the homogeneous transform ${}^{\text{base}}_{\text{camera}}T$.

See the whole tree:

```bash
ros2 run tf2_tools view_frames
```

This listens for 5 seconds and writes a PDF (`frames_<date>.pdf`) with the frame tree, who publishes each transform, and at what rate. It's the first thing to check when "a transform is missing".

## 3. Rotations as quaternions

tf2 messages store rotations as **unit quaternions** $(x, y, z, w)$: four numbers, no singularities, cheap to compose. For a planar robot, only the rotation about $z$ (yaw, $\psi$) matters, and the conversion is simple:

$$
q = \left(0,\; 0,\; \sin\tfrac{\psi}{2},\; \cos\tfrac{\psi}{2}\right),
\qquad
\psi = 2\operatorname{atan2}(q_z, q_w).
$$

For general rotations, use a library rather than writing the formulas yourself. `scipy.spatial.transform.Rotation` works well (`sudo apt install python3-scipy`).

## 4. A dynamic broadcaster: turtles in the world

Turn each turtle's pose into a transform `world → turtleN`. Create `my_robot/my_robot/turtle_tf_broadcaster.py`:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from geometry_msgs.msg import TransformStamped
from tf2_ros import TransformBroadcaster
from turtlesim.msg import Pose


class TurtleTfBroadcaster(Node):
    def __init__(self):
        super().__init__('turtle_tf_broadcaster')
        self.turtle = self.declare_parameter('turtle_name', 'turtle1').value
        self.broadcaster = TransformBroadcaster(self)
        self.create_subscription(Pose, f'/{self.turtle}/pose', self.on_pose, 10)

    def on_pose(self, msg):
        t = TransformStamped()
        t.header.stamp = self.get_clock().now().to_msg()
        t.header.frame_id = 'world'                 # parent
        t.child_frame_id = self.turtle              # child
        t.transform.translation.x = msg.x
        t.transform.translation.y = msg.y
        t.transform.rotation.z = math.sin(msg.theta / 2.0)
        t.transform.rotation.w = math.cos(msg.theta / 2.0)
        self.broadcaster.sendTransform(t)


def main(args=None):
    rclpy.init(args=args)
    node = TurtleTfBroadcaster()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

(`declare_parameter` returns the parameter, so `.value` reads it in one line.)

Add `<depend>tf2_ros</depend>` to `package.xml`, register the executable, rebuild, and run one broadcaster per turtle:

```bash
ros2 run my_robot turtle_tf_broadcaster --ros-args -p turtle_name:=turtle1
ros2 service call /spawn turtlesim/srv/Spawn "{x: 2.0, y: 2.0, theta: 0.0, name: 'turtle2'}"
ros2 run my_robot turtle_tf_broadcaster --ros-args -p turtle_name:=turtle2 -r __node:=tf_turtle2
ros2 run tf2_ros tf2_echo turtle1 turtle2      # where is turtle2, seen from turtle1?
```

Drive turtle1 around: `tf2_echo` shows turtle2's position **in turtle1's frame**, which changes even though turtle2 doesn't move.

## 5. A listener: looking up transforms in code

Create `my_robot/my_robot/turtle_relative.py`, which reports where turtle2 is relative to turtle1, as a distance and a bearing:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from rclpy.time import Time
from tf2_ros import TransformException
from tf2_ros.buffer import Buffer
from tf2_ros.transform_listener import TransformListener


class TurtleRelative(Node):
    def __init__(self):
        super().__init__('turtle_relative')
        self.tf_buffer = Buffer()                               # stores received transforms
        self.tf_listener = TransformListener(self.tf_buffer, self)   # fills the buffer
        self.create_timer(1.0, self.on_timer)

    def on_timer(self):
        try:
            # the pose of 'turtle2' expressed in the frame 'turtle1'; Time() = latest available
            t = self.tf_buffer.lookup_transform('turtle1', 'turtle2', Time())
        except TransformException as ex:
            self.get_logger().info(f'transform not available yet: {ex}')
            return
        x, y = t.transform.translation.x, t.transform.translation.y
        self.get_logger().info(f'turtle2 is {math.hypot(x, y):.2f} m away, '
                               f'{math.degrees(math.atan2(y, x)):.0f} deg to the left')


def main(args=None):
    rclpy.init(args=args)
    node = TurtleRelative()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

The argument order trips everyone up: `lookup_transform(target_frame, source_frame, time)` returns the transform that maps points **from the source frame into the target frame**. Equivalently, it is the pose of the source frame expressed in the target frame: ${}^{\text{target}}_{\text{source}}T$.

The `TransformException` handling isn't optional. Right after start-up the buffer is empty, and a frame may never appear if its broadcaster isn't running.

## 6. Describing a robot: URDF

**URDF** (Unified Robot Description Format) is an XML file describing a robot as **links** (rigid bodies) connected by **joints**. The same file drives visualization, the TF tree, simulation and motion planning.

Here is the two-link planar arm from Stage 5 ($l_1 = 1.0$ m, $l_2 = 0.8$ m), with both joints rotating about $z$ so the arm moves in the horizontal plane. Save it as `my_robot/urdf/two_link_arm.urdf`:

```xml
<?xml version="1.0"?>
<robot name="two_link_arm">

  <material name="grey"><color rgba="0.5 0.5 0.5 1.0"/></material>
  <material name="blue"><color rgba="0.2 0.4 0.8 1.0"/></material>
  <material name="orange"><color rgba="0.9 0.5 0.1 1.0"/></material>

  <!-- the fixed base, a short cylinder standing on the ground -->
  <link name="base_link">
    <visual>
      <origin xyz="0 0 0.025" rpy="0 0 0"/>
      <geometry><cylinder radius="0.12" length="0.05"/></geometry>
      <material name="grey"/>
    </visual>
  </link>

  <!-- link 1: 1.0 m long, along its own x axis -->
  <link name="link1">
    <visual>
      <origin xyz="0.5 0 0" rpy="0 0 0"/>
      <geometry><box size="1.0 0.06 0.04"/></geometry>
      <material name="blue"/>
    </visual>
  </link>

  <joint name="joint1" type="revolute">
    <parent link="base_link"/>
    <child link="link1"/>
    <origin xyz="0 0 0.07" rpy="0 0 0"/>
    <axis xyz="0 0 1"/>
    <limit lower="-3.1416" upper="3.1416" effort="10.0" velocity="2.0"/>
  </joint>

  <!-- link 2: 0.8 m long -->
  <link name="link2">
    <visual>
      <origin xyz="0.4 0 0" rpy="0 0 0"/>
      <geometry><box size="0.8 0.05 0.03"/></geometry>
      <material name="orange"/>
    </visual>
  </link>

  <joint name="joint2" type="revolute">
    <parent link="link1"/>
    <child link="link2"/>
    <origin xyz="1.0 0 0.04" rpy="0 0 0"/>
    <axis xyz="0 0 1"/>
    <limit lower="-3.0" upper="3.0" effort="10.0" velocity="2.0"/>
  </joint>

  <!-- the tool point at the end of link 2: a frame with no motion of its own -->
  <link name="tool"/>

  <joint name="tool_joint" type="fixed">
    <parent link="link2"/>
    <child link="tool"/>
    <origin xyz="0.8 0 0" rpy="0 0 0"/>
  </joint>

</robot>
```

Reading it:

| Element | Meaning |
| --- | --- |
| `<link>` | A rigid body and its frame. `<visual>` gives the shape to draw; its `<origin>` places the shape **within** the link's frame (here, the box is centred halfway along the link) |
| `<joint type="revolute">` | A rotating joint with limits. Others: `continuous` (no limits), `prismatic` (sliding), `fixed` |
| `<parent>`, `<child>` | The joint connects these links; the links and joints form a tree |
| joint `<origin>` | Where the child's frame sits in the parent's frame **when the joint is at zero** |
| `<axis>` | The rotation axis, in the joint frame |

So `joint2`'s origin `xyz="1.0 0 0.04"` puts the elbow at the end of link 1 (raised slightly so the boxes don't overlap). This is the same idea as Craig's link transforms ([manipulator kinematics](/courses/Robotics/Craig%20Robotics%20Guide/manipulator-kinematics/)), but URDF lets you place each joint frame freely instead of following the Denavit–Hartenberg convention.

A visual-only URDF is enough for RViz. For simulation (Stage 9), each link also needs `<collision>` and `<inertial>` elements.

Check the file before using it:

```bash
check_urdf ~/ros2_ws/src/my_robot/urdf/two_link_arm.urdf
```

It should report the robot name and the tree: `base_link`, then `link1`, `link2` and `tool`, each a child of the previous one.

## 7. Showing the arm in RViz

Three nodes work together:

- **joint_state_publisher_gui** shows sliders and publishes the joint angles on `/joint_states` (`sensor_msgs/msg/JointState`).
- **robot_state_publisher** reads the URDF (the `robot_description` parameter) and the joint states, computes forward kinematics, and publishes every link frame to `/tf` and `/tf_static`. It also republishes the URDF on the `/robot_description` topic.
- **RViz** draws the robot and the frames.

Install the URDF and an `rviz/` folder by adding two lines to `data_files` in `setup.py`:

```python
        (os.path.join('share', package_name, 'urdf'), glob('urdf/*.urdf')),
        (os.path.join('share', package_name, 'rviz'), glob('rviz/*.rviz')),
```

Add to `package.xml`:

```xml
  <exec_depend>robot_state_publisher</exec_depend>
  <exec_depend>joint_state_publisher_gui</exec_depend>
  <exec_depend>rviz2</exec_depend>
  <depend>sensor_msgs</depend>
```

Create `my_robot/launch/arm_display.launch.py`:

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
    rviz_config = os.path.join(share, 'rviz', 'arm.rviz')
    rviz_args = ['-d', rviz_config] if os.path.exists(rviz_config) else []

    return LaunchDescription([
        DeclareLaunchArgument('gui', default_value='true',
                              description='Start the joint sliders'),
        Node(package='robot_state_publisher', executable='robot_state_publisher',
             parameters=[{'robot_description': robot_description}]),
        Node(package='joint_state_publisher_gui', executable='joint_state_publisher_gui',
             condition=IfCondition(LaunchConfiguration('gui'))),
        Node(package='rviz2', executable='rviz2', arguments=rviz_args),
    ])
```

Rebuild and launch:

```bash
cd ~/ros2_ws && colcon build --symlink-install --packages-select my_robot
source install/setup.bash
ros2 launch my_robot arm_display.launch.py
```

RViz opens empty the first time. Set it up once:

1. In **Global Options**, set **Fixed Frame** to `base_link`.
2. **Add → RobotModel**, and set its **Description Topic** to `/robot_description`.
3. **Add → TF**, to see the frame axes (red = x, green = y, blue = z).
4. **File → Save Config As** `~/ros2_ws/src/my_robot/rviz/arm.rviz`, then rebuild so it's installed. From then on, the launch file loads it automatically.

Move the sliders: the arm moves, and RViz updates the frames. Now check the TF tree against the maths:

```bash
ros2 run tf2_ros tf2_echo base_link tool
```

With the sliders at `joint1 = 0.5` and `joint2 = 0.8` rad, the translation should be about `[1.092, 1.250, 0.110]`. The x and y values match the forward-kinematics formula from Stage 5 (the 0.110 m is the height of the joints above the base). `robot_state_publisher` is doing Craig's forward kinematics for you, for any robot described in URDF.

## 8. Publishing joint states from code

The sliders are for testing; in a real system a driver or controller publishes `/joint_states`. Create `my_robot/my_robot/arm_wave.py`, which makes the arm move smoothly:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from sensor_msgs.msg import JointState


class ArmWave(Node):
    def __init__(self):
        super().__init__('arm_wave')
        self.pub = self.create_publisher(JointState, 'joint_states', 10)
        self.start = self.get_clock().now()
        self.create_timer(0.02, self.on_timer)                  # 50 Hz

    def on_timer(self):
        t = (self.get_clock().now() - self.start).nanoseconds * 1e-9
        msg = JointState()
        msg.header.stamp = self.get_clock().now().to_msg()
        msg.name = ['joint1', 'joint2']                         # must match the URDF joint names
        msg.position = [0.8 * math.sin(0.5 * t), 1.2 * math.sin(1.3 * t)]
        self.pub.publish(msg)


def main(args=None):
    rclpy.init(args=args)
    node = ArmWave()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Register it, rebuild, then run the display **without** the sliders (two publishers on `/joint_states` would fight):

```bash
ros2 launch my_robot arm_display.launch.py gui:=false
ros2 run my_robot arm_wave
```

## 9. Xacro, briefly

Real robots have many similar links, and plain URDF gets repetitive. **Xacro** adds variables, maths and macros to URDF:

```xml
<robot xmlns:xacro="http://www.ros.org/wiki/xacro" name="two_link_arm">
  <xacro:property name="l1" value="1.0"/>
  <origin xyz="${l1} 0 0.04" rpy="0 0 0"/>
</robot>
```

A launch file expands it at start-up:

```python
from launch.substitutions import Command
from launch_ros.parameter_descriptions import ParameterValue

robot_description = ParameterValue(Command(['xacro ', xacro_path]), value_type=str)
```

Most robot packages you'll download ship their description as xacro files.

## 10. Exercises

**1.** Make turtle2 **follow turtle1 using tf2**: in a timer, look up the transform from `turtle2` to `turtle1` (turtle1's pose in turtle2's frame) and turn it into a velocity command for turtle2: forward speed proportional to the distance, turn rate proportional to the bearing.

<details>
<summary>Solution</summary>

In turtle2's own frame, the bearing to the target is simply `atan2(y, x)`: no angle wrapping or subtraction of the heading needed. That simplification is why controllers often work in the robot's frame.

```python
    def on_timer(self):
        try:
            t = self.tf_buffer.lookup_transform('turtle2', 'turtle1', Time())
        except TransformException:
            return
        x, y = t.transform.translation.x, t.transform.translation.y
        cmd = Twist()
        if math.hypot(x, y) > 0.8:
            cmd.linear.x = min(0.8 * math.hypot(x, y), 2.0)
            cmd.angular.z = 3.0 * math.atan2(y, x)
        self.cmd_pub.publish(cmd)
```

With a publisher to `/turtle2/cmd_vel` created in `__init__`.

</details>

**2.** Add a static camera frame to the arm: a `camera` link on a fixed joint, 0.5 m above the base and looking down at the workspace (pitch $\pi/2$). Check it with `tf2_echo base_link camera` and in RViz.

<details>
<summary>Solution</summary>

```xml
  <link name="camera"/>
  <joint name="camera_joint" type="fixed">
    <parent link="base_link"/>
    <child link="camera"/>
    <origin xyz="0.8 0 0.5" rpy="0 1.5708 0"/>
  </joint>
```

`robot_state_publisher` publishes fixed joints on `/tf_static`. A positive pitch rotates the camera's x axis (its viewing direction, by the usual convention for camera bodies) downward.

</details>

**3.** Write a node that listens to tf2 and logs the tool position in `base_link` every second, along with the position predicted by `forward()` from `my_robot.kinematics`, using the joint angles from `/joint_states`. Run it with `arm_wave`. Do they agree?

<details>
<summary>Solution</summary>

They agree in x and y to within the small timing difference between the joint-state message and the transform lookup. Subscribe to `JointState` and store `msg.position`; in the timer, look up `('base_link', 'tool')` and compare with `forward(q[0], q[1])`. Using the joint-state message's stamp for the lookup (`Time.from_msg(js.header.stamp)`) removes the timing difference, which is exactly what timestamped transforms are for.

</details>

## 11. Common bugs

> **Common bug:** RViz shows "No transform from [link1] to [base_link]" and the robot is white. Nothing is publishing `/joint_states`, so robot_state_publisher can't compute the moving joints. Start the sliders or your publisher.

> **Common bug:** `lookup_transform` raises "frame does not exist". Check the exact frame names with `view_frames`; names are case-sensitive and have no leading slash.

> **Common bug:** a lookup fails with an **extrapolation** error ("would require extrapolation into the future"). You asked for a time newer than the latest transform. Use `Time()` for the latest, or wait with `lookup_transform(..., timeout=Duration(seconds=0.1))`.

> **Common bug:** the robot jumps between two poses. Two nodes publish `/joint_states` at the same time.

## 12. Cheat sheet

| Task | Code or command |
| --- | --- |
| Static transform (CLI) | `ros2 run tf2_ros static_transform_publisher --x .. --yaw .. --frame-id A --child-frame-id B` |
| Inspect | `ros2 run tf2_ros tf2_echo A B`, `ros2 run tf2_tools view_frames` |
| Broadcast | `TransformBroadcaster(self).sendTransform(TransformStamped)` |
| Static broadcast | `StaticTransformBroadcaster(self)` (from `tf2_ros`) |
| Listen | `Buffer()`, `TransformListener(buffer, self)`, `buffer.lookup_transform(target, source, Time())` |
| Yaw to quaternion | `z = sin(yaw / 2)`, `w = cos(yaw / 2)` |
| Robot description | URDF: `<link>`, `<joint type=revolute/continuous/prismatic/fixed>` |
| Check URDF | `check_urdf file.urdf` |
| Visualize | `robot_state_publisher` + `/joint_states` + `rviz2` (Fixed Frame, RobotModel, TF) |

**Next:** [Stage 9: Simulation with Gazebo](/courses/Robotics/ROS/ROS2%20Coding%20Path/simulation-with-gazebo/).
