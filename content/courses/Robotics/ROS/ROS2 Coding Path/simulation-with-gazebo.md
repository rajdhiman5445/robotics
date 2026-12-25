---
title: "Stage 9: Simulation with Gazebo"
description: Run Gazebo Harmonic with ROS 2 Jazzy, connect them with ros_gz_bridge, use simulated time, drive a simulated differential-drive robot closed-loop from odometry, and add your own robot.
order: 9
tags:
  - ros2
  - robotics
  - gazebo
  - simulation
---

## 1. Why simulate

turtlesim is a toy: no physics, no sensors. **Gazebo** simulates rigid-body physics, sensors (cameras, lidars, IMUs) and plugins that act like real robot drivers. The same ROS nodes can then drive the simulated robot or the real one, because both speak the same topics.

ROS 2 Jazzy pairs with **Gazebo Harmonic** (the modern Gazebo, formerly "Ignition"; not the old "Gazebo Classic"). They are separate programs with separate message systems, connected by a **bridge**.

```text
  your ROS 2 nodes  <-- ROS 2 topics -->  ros_gz_bridge  <-- Gazebo topics -->  Gazebo
```

Install the integration packages (they bring Gazebo Harmonic with them):

```bash
sudo apt install ros-jazzy-ros-gz ros-jazzy-ros-gz-sim-demos
```

> **Note:** the exact topic names created by the demo launch files below can differ slightly between package versions. When something doesn't connect, `ros2 topic list` and `gz topic -l` show the real names.

## 2. Starting Gazebo

```bash
ros2 launch ros_gz_sim gz_sim.launch.py gz_args:="-r shapes.sdf"
```

`gz_args` is passed to Gazebo itself: `shapes.sdf` is a sample world that ships with Gazebo, and `-r` starts the simulation running instead of paused. Other useful options: `-s` runs the server only (no GUI, useful without a display or for faster-than-real-time runs) and `empty.sdf` is a blank world.

Gazebo has its own command-line tool, similar to `ros2`:

```bash
gz topic -l                     # list Gazebo topics
gz topic -e -t /clock           # echo one
gz model --list                 # models in the world
```

If the window stays black inside distrobox, try software rendering: `export LIBGL_ALWAYS_SOFTWARE=1` before launching. It's slower but reliable.

**Worlds and models** are described in **SDF** (Simulation Description Format), Gazebo's XML format. SDF can describe a whole world (lighting, ground, physics settings, many models), while URDF describes one robot. Gazebo can load URDF and converts it to SDF internally.

## 3. A differential-drive robot

The demos package includes a world with two simple differential-drive vehicles, already bridged to ROS:

```bash
ros2 launch ros_gz_sim_demos diff_drive.launch.py
```

Find the bridged topics, then drive the blue vehicle:

```bash
ros2 topic list | grep vehicle
ros2 topic pub --rate 10 /model/vehicle_blue/cmd_vel geometry_msgs/msg/Twist \
  "{linear: {x: 1.0}, angular: {z: 0.5}}"
ros2 topic echo /model/vehicle_blue/odometry --field pose.pose.position
```

Two things work just like turtlesim: velocity commands go in as a `Twist`, and the robot's state comes out, here as a **`nav_msgs/msg/Odometry`** message (position, orientation as a quaternion, and velocities). Odometry is the standard way mobile robots report their own motion estimate in ROS.

## 4. The bridge

`ros_gz_bridge` translates messages between the two systems, topic by topic. Each bridged topic is written as:

```text
TOPIC@ROS_TYPE@GZ_TYPE     both directions
TOPIC@ROS_TYPE[GZ_TYPE     Gazebo to ROS only
TOPIC@ROS_TYPE]GZ_TYPE     ROS to Gazebo only
```

For example, bridging the simulation clock and a velocity command by hand:

```bash
ros2 run ros_gz_bridge parameter_bridge \
  /clock@rosgraph_msgs/msg/Clock[gz.msgs.Clock \
  /model/vehicle_blue/cmd_vel@geometry_msgs/msg/Twist]gz.msgs.Twist
```

For more than a couple of topics, use a YAML file. `my_robot/config/bridge.yaml`:

```yaml
- ros_topic_name: "/clock"
  gz_topic_name: "/clock"
  ros_type_name: "rosgraph_msgs/msg/Clock"
  gz_type_name: "gz.msgs.Clock"
  direction: GZ_TO_ROS

- ros_topic_name: "/cmd_vel"
  gz_topic_name: "/model/vehicle_blue/cmd_vel"
  ros_type_name: "geometry_msgs/msg/Twist"
  gz_type_name: "gz.msgs.Twist"
  direction: ROS_TO_GZ

- ros_topic_name: "/odom"
  gz_topic_name: "/model/vehicle_blue/odometry"
  ros_type_name: "nav_msgs/msg/Odometry"
  gz_type_name: "gz.msgs.Odometry"
  direction: GZ_TO_ROS
```

```bash
ros2 run ros_gz_bridge parameter_bridge --ros-args -p config_file:=$HOME/ros2_ws/src/my_robot/config/bridge.yaml
```

The YAML also **renames** topics: on the ROS side the vehicle now uses the conventional `/cmd_vel` and `/odom`, so nodes written for "a robot" work without knowing it's called `vehicle_blue`.

The ROS message types and the matching Gazebo types are listed in the `ros_gz_bridge` README. The common ones are `Twist`, `Odometry`, `LaserScan`, `Image`, `Imu`, `JointState`, `Clock` and `TFMessage`.

## 5. Simulated time

Gazebo can run slower or faster than real time, or be paused. ROS nodes must then use **simulation time** instead of the wall clock:

1. Bridge `/clock` from Gazebo (as in the YAML above).
2. Set the parameter **`use_sim_time: true`** on every node.

Every node supports `use_sim_time` automatically; you don't declare it. With it set, `self.get_clock().now()` returns simulation time, timers tick in simulation time, and tf2 uses it too. This is why the earlier stages used the node clock and never `time.time()`: code written that way works unchanged in simulation.

```bash
ros2 run my_robot hello_node --ros-args -p use_sim_time:=true
```

Pause the simulation in the Gazebo GUI and the ticks stop.

## 6. Closed-loop control from odometry

Port the Stage 3 `go_to_goal` controller to the simulated robot. The differences: the pose comes from `Odometry`, and the heading must be extracted from a quaternion. Create `my_robot/my_robot/odom_go_to_goal.py`:

```python
import math

import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException
from geometry_msgs.msg import Twist
from nav_msgs.msg import Odometry


def yaw_from_quaternion(q):
    """Heading (rotation about z) of a quaternion."""
    return math.atan2(2.0 * (q.w * q.z + q.x * q.y), 1.0 - 2.0 * (q.y * q.y + q.z * q.z))


def wrap_angle(a):
    return math.atan2(math.sin(a), math.cos(a))


class OdomGoToGoal(Node):
    def __init__(self):
        super().__init__('odom_go_to_goal')
        self.declare_parameter('goal_x', 3.0)
        self.declare_parameter('goal_y', 2.0)
        self.declare_parameter('max_speed', 1.0)
        self.declare_parameter('tolerance', 0.1)
        self.pose = None
        self.cmd_pub = self.create_publisher(Twist, 'cmd_vel', 10)       # relative names
        self.create_subscription(Odometry, 'odom', self.on_odom, 10)
        self.create_timer(0.05, self.control_step)

    def on_odom(self, msg):
        p = msg.pose.pose
        self.pose = (p.position.x, p.position.y, yaw_from_quaternion(p.orientation))

    def control_step(self):
        if self.pose is None:
            return
        x, y, yaw = self.pose
        gx = self.get_parameter('goal_x').value
        gy = self.get_parameter('goal_y').value
        dx, dy = gx - x, gy - y
        rho = math.hypot(dx, dy)
        cmd = Twist()
        if rho > self.get_parameter('tolerance').value:
            alpha = wrap_angle(math.atan2(dy, dx) - yaw)
            speed = min(0.8 * rho, self.get_parameter('max_speed').value)
            cmd.linear.x = speed * max(math.cos(alpha), 0.0)
            cmd.angular.z = 2.0 * alpha
        self.cmd_pub.publish(cmd)


def main(args=None):
    rclpy.init(args=args)
    node = OdomGoToGoal()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
```

Add `<depend>nav_msgs</depend>` to `package.xml`, register the executable and rebuild. With the diff-drive demo and the YAML bridge from §4 running:

```bash
ros2 run my_robot odom_go_to_goal --ros-args -p use_sim_time:=true -p goal_x:=4.0 -p goal_y:=-2.0
```

The vehicle turns and drives to the goal. Compared with turtlesim, the motion now has inertia and wheel dynamics, so the gains that worked in Stage 3 may cause oscillation: lower `k_alpha` (here 2.0) if the robot wobbles around its heading.

Note the **relative** topic names `cmd_vel` and `odom`: the same node can drive any robot by remapping, for example `-r cmd_vel:=/model/vehicle_green/cmd_vel`.

## 7. One launch file for the whole simulation

`my_robot/launch/sim_go_to_goal.launch.py` starts the demo world, the bridge and the controller together:

```python
import os

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch_ros.actions import Node


def generate_launch_description():
    gz_launch = os.path.join(get_package_share_directory('ros_gz_sim'), 'launch', 'gz_sim.launch.py')
    bridge_config = os.path.join(get_package_share_directory('my_robot'), 'config', 'bridge.yaml')

    return LaunchDescription([
        IncludeLaunchDescription(
            PythonLaunchDescriptionSource(gz_launch),
            launch_arguments={'gz_args': '-r diff_drive.sdf'}.items()),
        Node(package='ros_gz_bridge', executable='parameter_bridge',
             parameters=[{'config_file': bridge_config}]),
        Node(package='my_robot', executable='odom_go_to_goal', output='screen',
             parameters=[{'use_sim_time': True, 'goal_x': 4.0, 'goal_y': -2.0}]),
    ])
```

`diff_drive.sdf` is one of Gazebo's example worlds, the one the demo loads. Gazebo finds worlds by name in its own install and in the folders listed in the `GZ_SIM_RESOURCE_PATH` environment variable. For your own worlds, install them in your package (for example under `worlds/`) and pass the full path in `gz_args`.

## 8. Your own robot in Gazebo

To simulate the two-link arm from Stage 8 (or any URDF robot), three things are needed:

1. **Physics properties.** Every moving link needs `<inertial>` (mass and inertia matrix) and `<collision>` (a simple shape for contacts), in addition to `<visual>`. Without them, Gazebo ignores the link or the robot behaves wildly.
2. **Spawning.** With Gazebo and `robot_state_publisher` running, insert the robot from the `/robot_description` topic:

   ```bash
   ros2 run ros_gz_sim create -topic robot_description -name two_link_arm
   ```

3. **Actuation and state.** A robot's joints only move if something drives them. For a quick start, Gazebo's own plugins (`JointPositionController`, `JointStatePublisher`) can be added to the model and bridged. The standard and more realistic route is **`ros2_control`**, introduced in Stage 11, which uses the same controller code for simulation and hardware.

For mobile robots, Gazebo's `DiffDrive` system plugin (used by the demo vehicles) turns `cmd_vel` into wheel motion and publishes odometry, and sensor systems produce lidar, camera and IMU data. Reading the demo world `diff_drive.sdf` is the best way to learn how these plugins are declared.

## 9. Exercises

**1.** Bridge the green vehicle too, with its own namespace: make the YAML bridge map `/model/vehicle_green/cmd_vel` and `/model/vehicle_green/odometry` to `/green/cmd_vel` and `/green/odom`, then run a second `odom_go_to_goal` in the `green` namespace with a different goal.

<details>
<summary>Solution</summary>

Add two more entries to `bridge.yaml` with `ros_topic_name: "/green/cmd_vel"` and `"/green/odom"`, and the matching `gz_topic_name`s. Because the node uses relative names, a namespace is enough:

```bash
ros2 run my_robot odom_go_to_goal --ros-args -r __ns:=/green \
  -p use_sim_time:=true -p goal_x:=-3.0 -p goal_y:=3.0
```

</details>

**2.** Make `odom_go_to_goal` visit a list of waypoints in a loop (as in Stage 3, exercise 2) and record a bag of `/odom` while it runs (`ros2 bag record /odom`, covered in Stage 10). Plot the path afterwards.

<details>
<summary>Solution</summary>

Keep a list of waypoints and an index; advance the index when the goal is within tolerance. For plotting, Stage 10 shows how to read the bag into Python; a quick alternative is `ros2 topic echo /odom --csv > odom.csv` while it runs, then load the CSV with pandas.

</details>

**3.** Publish the vehicle's odometry as a TF transform `odom → base` (a dynamic broadcaster, as in Stage 8, fed by `Odometry` messages), and view both the TF and the `/odom` topic in RViz with the fixed frame set to `odom`.

<details>
<summary>Solution</summary>

Copy `turtle_tf_broadcaster`, subscribe to `Odometry` instead of `Pose`, and copy `msg.pose.pose.position` into the translation and `msg.pose.pose.orientation` straight into the rotation (it's already a quaternion). Use `msg.header.stamp` as the transform's stamp, so the TF matches the data's time. In RViz, add a **TF** display and an **Odometry** display on `/odom`.

</details>

## 10. Common bugs

> **Common bug:** the robot doesn't move and nothing complains. The bridge isn't running, the topic direction is wrong (`[` versus `]`), or the Gazebo topic name differs. Compare `gz topic -l` with your bridge configuration.

> **Common bug:** timers don't fire, or transforms are "in the future". Some nodes use simulation time and others wall time. Set `use_sim_time: true` on **all** nodes, and make sure `/clock` is bridged.

> **Common bug:** the simulation is paused. Gazebo starts paused unless you pass `-r` (or press play in the GUI), so nothing moves and simulation time stays at zero.

## 11. Cheat sheet

| Task | Command or code |
| --- | --- |
| Install | `sudo apt install ros-jazzy-ros-gz` |
| Start Gazebo | `ros2 launch ros_gz_sim gz_sim.launch.py gz_args:="-r world.sdf"` (`-s` for headless) |
| Gazebo topics | `gz topic -l`, `gz topic -e -t /topic` |
| Bridge one topic | `ros2 run ros_gz_bridge parameter_bridge /t@ros/msg/Type[gz.msgs.Type` |
| Bridge from YAML | `parameter_bridge --ros-args -p config_file:=bridge.yaml` |
| Simulated time | bridge `/clock`, and `use_sim_time: true` on every node |
| Spawn a URDF robot | `ros2 run ros_gz_sim create -topic robot_description -name NAME` |
| Heading from odometry | `atan2(2(wz + xy), 1 - 2(y² + z²))` |

**Next:** [Stage 10: QoS, executors, bags and debugging](/courses/Robotics/ROS/ROS2%20Coding%20Path/qos-executors-bags-and-debugging/).
