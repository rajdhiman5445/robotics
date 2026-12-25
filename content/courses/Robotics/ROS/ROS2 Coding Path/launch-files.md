---
title: "Stage 7: Launch Files and Configuration"
description: Start whole systems with Python launch files - arguments, parameters from YAML, namespaces, remapping, conditions, including other launch files, respawning and shutdown - and install them properly.
order: 7
tags:
  - ros2
  - robotics
  - launch
---

## 1. Why launch files

By now a demo needs four or five terminals: turtlesim, a controller, a tracker, each with its own `--ros-args`. A **launch file** starts all of them with one command, with their parameters, names, namespaces and remappings written down in one place:

```bash
ros2 launch my_robot turtle_demo.launch.py side_length:=3.0
```

ROS 2 supports launch files in **Python**, **XML** and **YAML**. Python is the most flexible and the most common in examples, so this stage uses it; §7 shows the XML equivalent.

## 2. Installing launch and config files

`ros2 launch` finds files in the package's **install** space, not in `src/`, so they must be installed by `setup.py`. Edit `my_robot/setup.py`:

```python
import os
from glob import glob

from setuptools import find_packages, setup

package_name = 'my_robot'

setup(
    name=package_name,
    version='0.0.1',
    packages=find_packages(exclude=['test']),
    data_files=[
        ('share/ament_index/resource_index/packages', ['resource/' + package_name]),
        ('share/' + package_name, ['package.xml']),
        (os.path.join('share', package_name, 'launch'), glob('launch/*.launch.py')),
        (os.path.join('share', package_name, 'config'), glob('config/*.yaml')),
    ],
    install_requires=['setuptools'],
    zip_safe=True,
    maintainer='you',
    maintainer_email='you@example.com',
    description='Nodes for the ROS 2 Coding Path',
    license='Apache-2.0',
    tests_require=['pytest'],
    entry_points={
        'console_scripts': [
            'hello_node = my_robot.hello_node:main',
            'square_driver = my_robot.square_driver:main',
            'pose_logger = my_robot.pose_logger:main',
            'go_to_goal = my_robot.go_to_goal:main',
            'distance_tracker = my_robot.distance_tracker:main',
            'turtle_artist = my_robot.turtle_artist:main',
            'ik_service = my_robot.ik_service:main',
            'rotate_client = my_robot.rotate_client:main',
            'drive_distance_server = my_robot.drive_distance_server:main',
        ],
    },
)
```

The two new `data_files` lines copy (or, with `--symlink-install`, link) every `launch/*.launch.py` and `config/*.yaml` file into `install/my_robot/share/my_robot/`. Create the folders `my_robot/launch/` and `my_robot/config/`, and add to `package.xml`:

```xml
  <exec_depend>ros2launch</exec_depend>
```

> **Rebuild after adding a new launch or config file**, even with `--symlink-install`: the link for a new file is only created at build time. Edits to existing files then take effect without rebuilding.

## 3. A first launch file

`my_robot/config/turtle_demo.yaml`:

```yaml
distance_tracker:
  ros__parameters:
    report_period: 0.5

square_driver:
  ros__parameters:
    speed: 1.5
    turn_rate: 1.5
```

`my_robot/launch/turtle_demo.launch.py`:

```python
import os

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    config = os.path.join(get_package_share_directory('my_robot'), 'config', 'turtle_demo.yaml')
    side_length = LaunchConfiguration('side_length')

    return LaunchDescription([
        DeclareLaunchArgument('side_length', default_value='2.0',
                              description='Side of the square in metres (write it as a float)'),

        Node(package='turtlesim', executable='turtlesim_node', name='sim'),

        Node(package='my_robot', executable='distance_tracker',
             parameters=[config], output='screen'),

        Node(package='my_robot', executable='square_driver',
             parameters=[config, {'side_length': side_length}],
             output='screen'),
    ])
```

(This uses the `side_length`, `speed` and `turn_rate` parameters that Stage 4 asked you to add to `square_driver`.)

Build and launch:

```bash
cd ~/ros2_ws && colcon build --symlink-install --packages-select my_robot
source install/setup.bash
ros2 launch my_robot turtle_demo.launch.py
ros2 launch my_robot turtle_demo.launch.py side_length:=3.5
ros2 launch my_robot turtle_demo.launch.py --show-args     # list the arguments
```

Ctrl+C stops every node the launch file started.

The building blocks:

- `generate_launch_description()` is the function `ros2 launch` calls. It returns a `LaunchDescription`: a list of **actions** to perform.
- `Node(...)` is the launch version of `ros2 run`. Its options map onto `--ros-args`: `name`, `namespace`, `parameters`, `remappings`, `arguments`.
- `parameters=` takes a list of YAML file paths and dictionaries. Later entries override earlier ones, so the dictionary's `side_length` overrides any value in the file.
- `output='screen'` shows the node's log in the launch terminal (logs always go to `~/.ros/log/` too).
- `DeclareLaunchArgument` and `LaunchConfiguration` give you command-line arguments. A `LaunchConfiguration` is a **substitution**: a value filled in when the launch runs, not a Python string you can manipulate directly.

## 4. Namespaces and remapping: two robots

A **namespace** prefixes every relative name in a node, so identical nodes can run side by side. `my_robot/launch/two_turtles.launch.py`:

```python
from launch import LaunchDescription
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        Node(package='turtlesim', executable='turtlesim_node', namespace='robot1', name='sim'),
        Node(package='turtlesim', executable='turtlesim_node', namespace='robot2', name='sim'),
        # mimic copies the motion of one turtle onto another
        Node(package='turtlesim', executable='mimic', name='mimic',
             remappings=[('/input/pose', '/robot1/turtle1/pose'),
                         ('/output/cmd_vel', '/robot2/turtle1/cmd_vel')]),
    ])
```

Launch it, then drive the first turtle:

```bash
ros2 launch my_robot two_turtles.launch.py
ros2 run turtlesim turtle_teleop_key --ros-args -r __ns:=/robot1
```

Both turtles move together: `ros2 topic list` shows `/robot1/turtle1/cmd_vel`, `/robot2/turtle1/cmd_vel` and so on.

> **Key idea: relative and absolute names.** A name without a leading slash (`turtle1/cmd_vel`) is **relative** and gets the namespace prepended. A name with a leading slash (`/turtle1/cmd_vel`) is **absolute** and ignores namespaces. turtlesim uses relative names, which is why namespacing works. The nodes written in Stages 3–6 use absolute names for clarity; **in reusable nodes, prefer relative names**, so they can be namespaced and remapped freely.

To put several nodes in one namespace without repeating it, group them:

```python
from launch.actions import GroupAction
from launch_ros.actions import PushRosNamespace

GroupAction([
    PushRosNamespace('robot3'),
    Node(package='turtlesim', executable='turtlesim_node', name='sim'),
    Node(package='my_robot', executable='pose_logger'),
])
```

## 5. More launch features

### 5.1 Including other launch files

Big systems are built from smaller launch files. `my_robot/launch/everything.launch.py`:

```python
import os

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource


def generate_launch_description():
    launch_dir = os.path.join(get_package_share_directory('my_robot'), 'launch')
    return LaunchDescription([
        IncludeLaunchDescription(
            PythonLaunchDescriptionSource(os.path.join(launch_dir, 'turtle_demo.launch.py')),
            launch_arguments={'side_length': '3.0'}.items()),
    ])
```

Launch arguments are always passed as **strings**.

### 5.2 Conditions

Start a node only when an argument is true:

```python
from launch.conditions import IfCondition

DeclareLaunchArgument('log_pose', default_value='false'),
Node(package='my_robot', executable='pose_logger',
     condition=IfCondition(LaunchConfiguration('log_pose'))),
```

`ros2 launch my_robot turtle_demo.launch.py log_pose:=true` then includes the logger. `UnlessCondition` is the opposite.

### 5.3 Respawning, delays and shutdown

```python
from launch.actions import Shutdown, TimerAction

# restart the tracker 2 s after it crashes
Node(package='my_robot', executable='distance_tracker', respawn=True, respawn_delay=2.0),

# shut the whole launch down when the simulator window is closed
Node(package='turtlesim', executable='turtlesim_node', name='sim', on_exit=Shutdown()),

# start a node 3 s after launch begins
TimerAction(period=3.0, actions=[Node(package='my_robot', executable='go_to_goal')]),
```

Use delays sparingly: a node that needs something should **wait for it** (`wait_for_service`, wait for the first message), not rely on start-up timing.

## 6. Debugging launch files

| Symptom | Check |
| --- | --- |
| `file 'x.launch.py' was not found in the share directory` | The file isn't installed: check `data_files` and **rebuild** |
| A node's parameters aren't applied | The YAML key must match the node's **final** name, after `name=` in the launch file |
| `expected 'Type.DOUBLE' got 'Type.INTEGER'` | You passed `side_length:=3`; write `3.0` |
| A node dies silently | Add `output='screen'`; read `~/.ros/log/latest/` |
| Topic names don't line up | `ros2 node info /node` shows the names after remapping and namespacing |

`ros2 launch my_robot turtle_demo.launch.py --print` prints what the launch file would do, without running it.

## 7. The same launch file in XML

XML launch files are shorter for simple cases. `my_robot/launch/turtle_demo.launch.xml`, equivalent to §3 (install it by extending the `glob` to `launch/*.launch.*`):

```xml
<launch>
  <arg name="side_length" default="2.0" description="Side of the square in metres"/>

  <node pkg="turtlesim" exec="turtlesim_node" name="sim"/>

  <node pkg="my_robot" exec="distance_tracker" output="screen">
    <param from="$(find-pkg-share my_robot)/config/turtle_demo.yaml"/>
  </node>

  <node pkg="my_robot" exec="square_driver" output="screen">
    <param from="$(find-pkg-share my_robot)/config/turtle_demo.yaml"/>
    <param name="side_length" value="$(var side_length)"/>
  </node>
</launch>
```

Python is the better choice when the launch logic needs loops, computed values or reading files (for example, loading a robot description in Stage 8).

## 8. Exercises

**1.** Write `follow.launch.py` that starts turtlesim and runs `go_to_goal` with goal (2.0, 9.0) taken from two launch arguments, `goal_x` and `goal_y`. (Requires the `go_to_goal` parameters from Stage 4, exercise 2.)

<details>
<summary>Solution</summary>

```python
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        DeclareLaunchArgument('goal_x', default_value='2.0'),
        DeclareLaunchArgument('goal_y', default_value='9.0'),
        Node(package='turtlesim', executable='turtlesim_node', name='sim'),
        Node(package='my_robot', executable='go_to_goal', output='screen',
             parameters=[{'goal_x': LaunchConfiguration('goal_x'),
                          'goal_y': LaunchConfiguration('goal_y')}]),
    ])
```

</details>

**2.** Launch two independent turtlesim windows in namespaces `robot1` and `robot2`, each with its own `distance_tracker`. What must change in `distance_tracker` for this to work?

<details>
<summary>Solution</summary>

`distance_tracker` builds **absolute** topic names (`f'/{turtle}/pose'`), so a namespace has no effect on them, and both trackers would watch the same topics. Drop the leading slashes (`f'{turtle}/pose'`, `f'{turtle}/status'`) to make them relative. Then:

```python
Node(package='turtlesim', executable='turtlesim_node', namespace='robot1', name='sim'),
Node(package='my_robot', executable='distance_tracker', namespace='robot1'),
Node(package='turtlesim', executable='turtlesim_node', namespace='robot2', name='sim'),
Node(package='my_robot', executable='distance_tracker', namespace='robot2'),
```

Its private reset service (`~/reset`) becomes `/robot1/distance_tracker/reset`, and so on.

</details>

**3.** Add a `use_square` launch argument to `turtle_demo.launch.py`: when true, run `square_driver`; when false, run `turtle_teleop_key` instead. Why is a teleop node awkward to start from a launch file?

<details>
<summary>Solution</summary>

Use `IfCondition` on one node and `UnlessCondition` on the other. The teleop node reads the keyboard, and a launch file doesn't give a node its own terminal, so it can't receive keypresses. Start it in a separate terminal (or give it its own terminal window with `prefix='xterm -e'`, if xterm is installed).

</details>

## 9. Cheat sheet

| Task | Code |
| --- | --- |
| Run | `ros2 launch pkg file.launch.py arg:=value` |
| Entry point | `def generate_launch_description(): return LaunchDescription([...])` |
| A node | `Node(package=, executable=, name=, namespace=, parameters=[...], remappings=[(a, b)], output='screen')` |
| Argument | `DeclareLaunchArgument('x', default_value='1.0')`, then `LaunchConfiguration('x')` |
| Package share path | `get_package_share_directory('pkg')` |
| Include | `IncludeLaunchDescription(PythonLaunchDescriptionSource(path), launch_arguments={...}.items())` |
| Group in a namespace | `GroupAction([PushRosNamespace('ns'), ...])` |
| Conditions | `condition=IfCondition(LaunchConfiguration('flag'))` |
| Robustness | `respawn=True`, `on_exit=Shutdown()` |
| Install | `data_files` entries for `launch/` and `config/` in `setup.py` |

**Next:** [Stage 8: TF2, URDF and RViz](/courses/Robotics/ROS/ROS2%20Coding%20Path/tf2-urdf-and-rviz/).
