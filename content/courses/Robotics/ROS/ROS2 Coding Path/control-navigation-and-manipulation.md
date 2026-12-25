---
title: "Stage 11: A Tour of ros2_control, Nav2 and MoveIt"
description: The three big frameworks you'll build on - ros2_control for hardware and controllers (with the two-link arm on mock hardware and a trajectory action client), Nav2 for mobile-robot navigation with its Python commander, and MoveIt 2 for arm motion planning.
order: 11
tags:
  - ros2
  - robotics
  - ros2_control
  - nav2
  - moveit
---

## 1. Standing on the shoulders of frameworks

So far you've written controllers by hand: `go_to_goal`, `drive_distance_server`, `arm_wave`. Real robots use three large frameworks instead, and most of your future ROS 2 work will be configuring and commanding them rather than replacing them:

| Framework | Does | Talks to you through |
| --- | --- | --- |
| **ros2_control** | Runs real-time control loops between controllers and hardware (or a simulator) | Topics and actions of its controllers, e.g. `FollowJointTrajectory` |
| **Nav2** | Localization, path planning and obstacle avoidance for mobile robots | The `NavigateToPose` action, and a Python commander |
| **MoveIt 2** | Motion planning for arms: collision-free paths, inverse kinematics, grasping | RViz plugin, actions, and Python and C++ APIs |

Each is big enough for its own course. This stage gives you the mental model, the key commands, and a working first contact with each, so the official tutorials make sense when you go deeper.

> **Note:** these frameworks evolve quickly. Package names and launch files below are those used with Jazzy; if one has moved, the framework's own documentation (control.ros.org, docs.nav2.org, moveit.picknik.ai) has the current version.

## 2. ros2_control

### 2.1 The architecture

```text
  controllers (joint_trajectory_controller, diff_drive_controller, ...)
        |  write commands to "command interfaces", read "state interfaces"
  controller_manager  (runs the loop: read -> update controllers -> write, e.g. at 100 Hz)
        |
  hardware interface  (a plugin: your motor driver, Gazebo, or mock hardware)
```

- A **hardware interface** is a plugin that talks to the motors and sensors. It exposes **command interfaces** (for example, joint position or velocity commands) and **state interfaces** (measured position, velocity, effort). Hardware plugins are written in C++; everything else here can be configured or used from Python.
- **Controllers** are plugins too. You rarely write one: the `ros2_controllers` package provides `joint_state_broadcaster` (publishes `/joint_states`), `joint_trajectory_controller` (follows timed trajectories), `diff_drive_controller` (turns `cmd_vel` into wheel speeds and publishes odometry), `forward_command_controller` and more.
- The **controller manager** loads, starts and stops controllers, and runs the read–update–write loop.

The big payoff: **the same controllers run against a simulator or the real robot**. Only the hardware plugin changes: `mock_components/GenericSystem` for testing, `gz_ros2_control` for Gazebo, the vendor's driver for real hardware.

### 2.2 The two-link arm on mock hardware

Install:

```bash
sudo apt install ros-jazzy-ros2-control ros-jazzy-ros2-controllers
```

Add a `<ros2_control>` block to a copy of the arm's URDF, `my_robot/urdf/two_link_arm_control.urdf` (everything from Stage 8, plus this before `</robot>`):

```xml
  <ros2_control name="TwoLinkArm" type="system">
    <hardware>
      <!-- mock hardware: commands are copied straight to states, no real motors -->
      <plugin>mock_components/GenericSystem</plugin>
    </hardware>
    <joint name="joint1">
      <command_interface name="position"/>
      <state_interface name="position">
        <param name="initial_value">0.0</param>
      </state_interface>
      <state_interface name="velocity"/>
    </joint>
    <joint name="joint2">
      <command_interface name="position"/>
      <state_interface name="position">
        <param name="initial_value">0.0</param>
      </state_interface>
      <state_interface name="velocity"/>
    </joint>
  </ros2_control>
```

The controller configuration, `my_robot/config/arm_controllers.yaml`:

```yaml
controller_manager:
  ros__parameters:
    update_rate: 100            # Hz

    joint_state_broadcaster:
      type: joint_state_broadcaster/JointStateBroadcaster

    joint_trajectory_controller:
      type: joint_trajectory_controller/JointTrajectoryController

joint_trajectory_controller:
  ros__parameters:
    joints:
      - joint1
      - joint2
    command_interfaces:
      - position
    state_interfaces:
      - position
      - velocity
```

And a launch file, `my_robot/launch/arm_control.launch.py`:

```python
import os

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch_ros.actions import Node


def generate_launch_description():
    share = get_package_share_directory('my_robot')
    with open(os.path.join(share, 'urdf', 'two_link_arm_control.urdf')) as f:
        robot_description = f.read()
    controllers = os.path.join(share, 'config', 'arm_controllers.yaml')

    return LaunchDescription([
        # publishes /robot_description, which the controller manager reads
        Node(package='robot_state_publisher', executable='robot_state_publisher',
             parameters=[{'robot_description': robot_description}]),
        Node(package='controller_manager', executable='ros2_control_node',
             parameters=[controllers], output='screen'),
        Node(package='controller_manager', executable='spawner',
             arguments=['joint_state_broadcaster']),
        Node(package='controller_manager', executable='spawner',
             arguments=['joint_trajectory_controller']),
        Node(package='rviz2', executable='rviz2',
             arguments=['-d', os.path.join(share, 'rviz', 'arm.rviz')]),
    ])
```

Rebuild, launch, and inspect:

```bash
ros2 launch my_robot arm_control.launch.py
ros2 control list_controllers              # both should be "active"
ros2 control list_hardware_interfaces      # joint1/position [claimed] ...
```

`joint_state_broadcaster` now publishes `/joint_states` (replacing the sliders and `arm_wave` from Stage 8), so the arm appears in RViz. It doesn't move yet, because nothing has sent a trajectory.

### 2.3 Commanding a trajectory

`joint_trajectory_controller` offers the action `/joint_trajectory_controller/follow_joint_trajectory`, of type `control_msgs/action/FollowJointTrajectory`. A trajectory is a list of **waypoints**, each with joint positions and the time at which to reach them; the controller interpolates smoothly between them, using the polynomial splines from Craig's [trajectory generation](/courses/Robotics/Craig%20Robotics%20Guide/trajectory-generation/) chapter.

Create `my_robot/my_robot/arm_trajectory_client.py`:

```python
import rclpy
from rclpy.node import Node
from rclpy.action import ActionClient
from builtin_interfaces.msg import Duration
from control_msgs.action import FollowJointTrajectory
from trajectory_msgs.msg import JointTrajectoryPoint

from my_robot.kinematics import inverse


class ArmTrajectoryClient(Node):
    def __init__(self):
        super().__init__('arm_trajectory_client')
        self.client = ActionClient(self, FollowJointTrajectory,
                                   '/joint_trajectory_controller/follow_joint_trajectory')
        self.done = False

    def send(self, targets, seconds_per_point=2):
        goal = FollowJointTrajectory.Goal()
        goal.trajectory.joint_names = ['joint1', 'joint2']
        for i, (x, y) in enumerate(targets, start=1):
            q = inverse(x, y)                                   # tool position -> joint angles
            if q is None:
                self.get_logger().warn(f'skipping unreachable point ({x}, {y})')
                continue
            goal.trajectory.points.append(JointTrajectoryPoint(
                positions=list(q),
                time_from_start=Duration(sec=i * seconds_per_point)))
        self.client.wait_for_server()
        self.client.send_goal_async(goal).add_done_callback(self.on_accepted)

    def on_accepted(self, future):
        handle = future.result()
        if not handle.accepted:
            self.get_logger().error('trajectory rejected')
            self.done = True
            return
        handle.get_result_async().add_done_callback(self.on_result)

    def on_result(self, future):
        self.get_logger().info(f'finished, error code {future.result().result.error_code}')
        self.done = True


def main():
    rclpy.init()
    node = ArmTrajectoryClient()
    # visit the corners of a square in front of the arm with the tool
    node.send([(1.2, -0.4), (1.2, 0.4), (0.6, 0.4), (0.6, -0.4), (1.2, -0.4)])
    while rclpy.ok() and not node.done:
        rclpy.spin_once(node)
    node.destroy_node()
    rclpy.try_shutdown()
```

Add `<depend>control_msgs</depend>`, `<depend>trajectory_msgs</depend>` and `<depend>builtin_interfaces</depend>` to `package.xml`, register the executable, rebuild, and run it: the arm moves through the square's corners in RViz. Error code 0 means success.

Notice the joints follow smooth curves **in joint space**, so the tool moves along **curved** paths between the corners, not straight lines. Straight-line tool motion needs many intermediate points (or MoveIt's Cartesian planning): exactly the joint-space versus Cartesian-space distinction from Craig's trajectory chapter.

## 3. Nav2: navigation for mobile robots

### 3.1 What it does

Given a map and a goal pose, Nav2 makes a mobile robot get there safely:

| Component | Job |
| --- | --- |
| **Map server** and **AMCL** | Load a map; estimate where the robot is on it from lidar scans (localization) |
| **Costmaps** | Grids marking obstacles and keep-out zones, from the map and live sensor data |
| **Planner** | A global path from start to goal (e.g. A* or Smac planners) |
| **Controller** | Follows the path while avoiding obstacles, producing `cmd_vel` (e.g. DWB, MPPI, Regulated Pure Pursuit) |
| **Behaviour trees** | Coordinate it all, including recovery behaviours when the robot gets stuck |

Your [Path Planning notes](/courses/Robotics/Path%20Planning/) describe the algorithms inside the planner. Nav2 needs a robot that publishes `odom → base_link` TF, a lidar `/scan`, and accepts `cmd_vel`: exactly the interface the Stage 9 Gazebo vehicle had.

### 3.2 Try it in simulation

```bash
sudo apt install ros-jazzy-navigation2 ros-jazzy-nav2-bringup ros-jazzy-nav2-minimal-tb3-sim
ros2 launch nav2_bringup tb3_simulation_launch.py headless:=False
```

This starts Gazebo with a TurtleBot3 in a sample world, Nav2, and RViz. In RViz: click **2D Pose Estimate** and drag where the robot is, then **Nav2 Goal** and drag where it should go. Watch the global path (planner), the local trajectory (controller) and the costmaps update.

### 3.3 Commanding Nav2 from Python

The **Simple Commander API** wraps Nav2's actions in plain Python calls:

```python
import rclpy
from geometry_msgs.msg import PoseStamped
from nav2_simple_commander.robot_navigator import BasicNavigator, TaskResult


def make_pose(nav, x, y):
    pose = PoseStamped()
    pose.header.frame_id = 'map'
    pose.header.stamp = nav.get_clock().now().to_msg()
    pose.pose.position.x = x
    pose.pose.position.y = y
    pose.pose.orientation.w = 1.0
    return pose


def main():
    rclpy.init()
    nav = BasicNavigator()
    nav.setInitialPose(make_pose(nav, -2.0, -0.5))     # where the robot starts in the sample world
    nav.waitUntilNav2Active()

    nav.goThroughPoses([make_pose(nav, 0.5, 1.5), make_pose(nav, 1.8, 0.0)])
    while not nav.isTaskComplete():
        feedback = nav.getFeedback()
        if feedback:
            print(f'distance remaining: {feedback.distance_remaining:.2f} m', end='\r')

    print('\nresult:', 'succeeded' if nav.getResult() == TaskResult.SUCCEEDED else 'failed')
    rclpy.shutdown()


if __name__ == '__main__':
    main()
```

The poses here are examples: check the initial pose against where the robot actually spawns, and pick goals in free space on your map (RViz shows coordinates as you move the mouse with the **2D Pose Estimate** or **Nav2 Goal** tool). Mapping a new environment uses **SLAM** (`slam_toolbox`): drive around, save the map, and Nav2 localizes on it afterwards.

## 4. MoveIt 2: motion planning for arms

### 4.1 What it does

MoveIt plans collision-free arm motions: give it a target pose for the gripper, and it solves inverse kinematics, plans a joint path around obstacles, time-parameterizes it, and sends it to a `joint_trajectory_controller` (the ros2_control controller from §2). It needs:

- The robot's URDF, plus an **SRDF** (semantic description: planning groups such as "arm" and "gripper", named poses like "home", which link pairs can never collide).
- Kinematics and planner configuration.

The **MoveIt Setup Assistant** generates all this configuration from a URDF, as a `<robot>_moveit_config` package.

### 4.2 Try it

```bash
sudo apt install ros-jazzy-moveit
ros2 launch moveit_resources_panda_moveit_config demo.launch.py
```

This opens RViz with a Franka Panda arm and the **MotionPlanning** panel. Drag the interactive marker at the gripper to a new pose, click **Plan**, then **Execute**. Add a box to the scene (the **Scene Objects** tab) and plan again: the path now avoids it.

From code, MoveIt offers a C++ API (`MoveGroupInterface`), a Python API (`moveit_py`) and plain ROS actions. The official MoveIt tutorials walk through each, starting from a pick-and-place example.

## 5. Where these fit together

```text
 your mission logic (Python): "go to the shelf, pick the box"
        |                              |
      Nav2  (NavigateToPose)        MoveIt  (plan + execute)
        |                              |
   diff_drive_controller     joint_trajectory_controller
        \_____________ ros2_control _____________/
                         |
           hardware interface (Gazebo or the real robot)
```

## 6. Exercises

**1.** Change the trajectory client to make the tool draw a **straight** line from (1.2, -0.4) to (1.2, 0.4): generate 20 intermediate points along the line, convert each with `inverse`, and space them 0.2 s apart. Compare the path with the corner-to-corner version.

<details>
<summary>Solution</summary>

Many closely spaced Cartesian points make the joint-space interpolation between them negligible, so the tool follows the line. `Duration` needs whole seconds plus nanoseconds:

```python
import numpy as np

points = [(1.2, y) for y in np.linspace(-0.4, 0.4, 21)]
for i, (x, y) in enumerate(points, start=1):
    t = 0.2 * i
    goal.trajectory.points.append(JointTrajectoryPoint(
        positions=list(inverse(x, y)),
        time_from_start=Duration(sec=int(t), nanosec=int((t % 1) * 1e9))))
```

</details>

**2.** While the arm moves, run `ros2 control list_controllers` and then deactivate the trajectory controller with `ros2 control set_controller_state joint_trajectory_controller inactive`. What happens to the motion and to the action? Reactivate it afterwards.

<details>
<summary>Solution</summary>

The controller stops commanding the joints, so the arm stops where it is, and the action ends without success. `ros2 control set_controller_state joint_trajectory_controller active` reactivates it. Switching controllers at run time like this is how robots change between, say, trajectory control and teleoperation.

</details>

**3.** Using the Simple Commander, make the TurtleBot patrol: loop forever over three poses with `goToPose`, waiting for each to complete, and stop cleanly on Ctrl+C with `nav.cancelTask()`.

<details>
<summary>Solution</summary>

Wrap the loop in `try ... except KeyboardInterrupt: nav.cancelTask()`, and inside it call `nav.goToPose(p)` followed by a `while not nav.isTaskComplete(): pass` wait for each pose in turn.

</details>

## 7. Cheat sheet

| Task | Command or code |
| --- | --- |
| Install control | `sudo apt install ros-jazzy-ros2-control ros-jazzy-ros2-controllers` |
| Controllers | `ros2 control list_controllers`, `list_hardware_interfaces`, `set_controller_state NAME active` |
| Start a controller from launch | `Node(package='controller_manager', executable='spawner', arguments=['NAME'])` |
| Hardware in URDF | `<ros2_control>` block with `<hardware><plugin>` and joint interfaces |
| Send a trajectory | `control_msgs/action/FollowJointTrajectory` to `/<controller>/follow_joint_trajectory` |
| Nav2 demo | `ros2 launch nav2_bringup tb3_simulation_launch.py` |
| Nav2 from Python | `BasicNavigator`: `setInitialPose`, `goToPose`, `isTaskComplete`, `getResult` |
| MoveIt demo | `ros2 launch moveit_resources_panda_moveit_config demo.launch.py` |

**Next:** [Stage 12: Final project](/courses/Robotics/ROS/ROS2%20Coding%20Path/final-project/).
