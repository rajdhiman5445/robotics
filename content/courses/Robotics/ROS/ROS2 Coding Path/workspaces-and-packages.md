---
title: "Stage 2: Workspaces, Packages and Your First Node"
description: Create a colcon workspace and a Python package, write a node with a timer and logging, build it, run it, and understand package.xml, setup.py, overlays and rosdep.
order: 2
tags:
  - ros2
  - robotics
  - rclpy
  - colcon
---

## 1. The pieces

- A **package** is the unit of ROS 2 software: a folder with code, a `package.xml` describing it, and build instructions. You install, share and depend on packages.
- A **workspace** is a folder containing packages in `src/`. You build all of them together with **colcon**.
- **ament** is the build system underneath. A package is either `ament_python` (pure Python) or `ament_cmake` (C++, or message definitions).

This path uses one workspace, `~/ros2_ws`, with two packages built up over the stages:

| Package | Type | Contents |
| --- | --- | --- |
| `my_robot` | `ament_python` | All the Python nodes, launch files, config and the robot model |
| `my_robot_interfaces` | `ament_cmake` | Custom message, service and action definitions (Stage 5) |

## 2. Create the workspace and a package

```bash
mkdir -p ~/ros2_ws/src
cd ~/ros2_ws/src
ros2 pkg create my_robot --build-type ament_python --license Apache-2.0 \
  --dependencies rclpy --node-name hello_node
```

This generates:

```text
ros2_ws/
  src/
    my_robot/
      package.xml          metadata and dependencies
      setup.py             how to install the Python code and register executables
      setup.cfg            tells setuptools where to put the executables
      resource/my_robot    an empty marker file so ROS can find the package
      my_robot/            the Python module: put your nodes here
        __init__.py
        hello_node.py
      test/                style and licence checks run by `colcon test`
```

Note the two `my_robot` folders: the outer one is the **package**, the inner one is the **Python module** inside it.

## 3. Your first node

Replace the generated `my_robot/my_robot/hello_node.py` with:

```python
import rclpy
from rclpy.node import Node
from rclpy.executors import ExternalShutdownException


class HelloNode(Node):
    def __init__(self):
        super().__init__('hello_node')              # the node's name in the ROS graph
        self.count = 0
        self.timer = self.create_timer(1.0, self.on_timer)   # call on_timer every 1.0 s
        self.get_logger().info('hello_node started')

    def on_timer(self):
        self.count += 1
        self.get_logger().info(f'tick {self.count}')


def main(args=None):
    rclpy.init(args=args)                           # start the ROS client library
    node = HelloNode()
    try:
        rclpy.spin(node)                            # process callbacks until shutdown
    except (KeyboardInterrupt, ExternalShutdownException):
        pass                                        # Ctrl+C: exit quietly
    finally:
        node.destroy_node()
        rclpy.try_shutdown()


if __name__ == '__main__':
    main()
```

Every node in this path follows the same anatomy:

1. A class that subclasses `Node` and creates everything it needs in `__init__`: timers, publishers, subscribers, services.
2. **Callbacks**, methods that ROS calls when something happens (a timer fires, a message arrives).
3. A `main` that initializes ROS, creates the node, and **spins**: waits for events and runs the matching callbacks.

> **Key idea:** a ROS node is **event-driven**. You never write a `while True` loop that polls for data. You register callbacks and let `spin` call them. A callback that blocks (for example with a long `time.sleep`) stops every other callback of that node from running.

## 4. Register the executable

`ros2 pkg create --node-name` already added the entry point to `setup.py`. Check it:

```python
entry_points={
    'console_scripts': [
        'hello_node = my_robot.hello_node:main',
    ],
},
```

Read it as: the executable `hello_node` runs the function `main` in the module `my_robot.hello_node`. **Every new node needs a line here**, and you'll add many in later stages.

## 5. Build, source, run

```bash
cd ~/ros2_ws                      # always build from the workspace root
colcon build --symlink-install
source install/setup.bash
ros2 run my_robot hello_node
```

Expected output, one line per second:

```text
[INFO] [1767000000.123456789] [hello_node]: hello_node started
[INFO] [1767000001.124000000] [hello_node]: tick 1
[INFO] [1767000002.124000000] [hello_node]: tick 2
```

What each step does:

- `colcon build` builds every package in `src/` and creates `build/`, `install/` and `log/` folders next to `src/`.
- `--symlink-install` links your Python files into `install/` instead of copying them, so **edits to existing Python files take effect without rebuilding**. You must still rebuild after adding a new executable to `setup.py`, or new files to install (launch files, config, URDF).
- `source install/setup.bash` adds the workspace's packages to the current shell. **Do it in every new terminal**, after the ROS installation itself is sourced.

On Ubuntu 24.04 the build may print a `SetuptoolsDeprecationWarning` about `setup.py install`. It's harmless.

### 5.1 Underlays and overlays

Sourcing `/opt/ros/jazzy/setup.bash` gives you the installed ROS packages: the **underlay**. Sourcing `~/ros2_ws/install/setup.bash` adds your workspace on top: an **overlay**. If both contain a package with the same name, the overlay wins. That's how you can patch an installed package by building your own copy.

Two rules avoid most "package not found" confusion:

1. Build in a terminal where only the underlay is sourced, not the overlay you're building.
2. Source the overlay in a **new** terminal to use it.

## 6. package.xml and dependencies

```xml
<?xml version="1.0"?>
<package format="3">
  <name>my_robot</name>
  <version>0.0.1</version>
  <description>Nodes for the ROS 2 Coding Path</description>
  <maintainer email="you@example.com">you</maintainer>
  <license>Apache-2.0</license>

  <depend>rclpy</depend>

  <test_depend>ament_copyright</test_depend>
  <test_depend>ament_flake8</test_depend>
  <test_depend>ament_pep257</test_depend>
  <test_depend>python3-pytest</test_depend>

  <export>
    <build_type>ament_python</build_type>
  </export>
</package>
```

Whenever your code imports another ROS package, add it here: `<depend>geometry_msgs</depend>`, `<depend>turtlesim</depend>`, and so on. colcon uses these to **build packages in the right order**, and **rosdep** uses them to install missing dependencies:

```bash
cd ~/ros2_ws
rosdep install --from-paths src --ignore-src -y
```

That command reads every `package.xml` in `src/` and installs the system packages they need with `apt`. It's the standard first step after cloning someone else's workspace.

> **Python libraries:** Ubuntu 24.04 blocks `pip install` into the system Python. Prefer the apt package (`sudo apt install python3-numpy`), declared in `package.xml` as `<exec_depend>python3-numpy</exec_depend>` so rosdep can install it.

## 7. Useful colcon options

| Command | What it does |
| --- | --- |
| `colcon build --packages-select my_robot` | Build only that package (faster) |
| `colcon build --packages-up-to my_robot` | Build it and everything it depends on |
| `colcon build --symlink-install` | Link Python and data files instead of copying them |
| `colcon test --packages-select my_robot` and `colcon test-result --verbose` | Run the package's tests and show failures |
| `rm -rf build install log` | Start completely clean (fixes many strange build problems) |

## 8. Exercises

**1.** Make `hello_node` stop by itself after 5 ticks. Look up how a node can end its own spin.

<details>
<summary>Solution</summary>

Cancel the timer and shut ROS down from inside the callback. `rclpy.spin` then exits, which the `except ExternalShutdownException` branch in `main` already handles.

```python
    def on_timer(self):
        self.count += 1
        self.get_logger().info(f'tick {self.count}')
        if self.count >= 5:
            self.timer.cancel()
            self.get_logger().info('done')
            rclpy.shutdown()
```

</details>

**2.** Add a second executable, `goodbye_node`, in a new file `goodbye_node.py`, that logs a warning every 2 seconds (`self.get_logger().warn(...)`). What do you have to change besides writing the file?

<details>
<summary>Solution</summary>

Add `'goodbye_node = my_robot.goodbye_node:main',` to `console_scripts` in `setup.py`, then **rebuild** (new executables are created at build time, even with `--symlink-install`) and re-source before `ros2 run my_robot goodbye_node`.

</details>

**3.** Run two copies of `hello_node` at the same time. What does `ros2 node list` show, and how do you give the second one a different name without changing the code?

<details>
<summary>Solution</summary>

Both appear as `/hello_node`, and ROS warns that nodes share a name, which breaks tools like `ros2 param`. Rename at launch: `ros2 run my_robot hello_node --ros-args -r __node:=hello_2`.

</details>

## 9. Common bugs

> **Common bug:** `Package 'my_robot' not found`. You didn't source `install/setup.bash` in this terminal, or the build failed. Run `source ~/ros2_ws/install/setup.bash`.

> **Common bug:** `No executable found`. The entry point is missing or misspelled in `setup.py`, or you didn't rebuild after adding it.

> **Common bug:** an edit has no effect. You built without `--symlink-install`, so `install/` still holds the old copy. Rebuild.

> **Common bug:** building from inside `src/` creates a second `build/install/log` set in the wrong place. Always run `colcon build` from the workspace root.

## 10. Cheat sheet

| Task | Command or code |
| --- | --- |
| New Python package | `ros2 pkg create NAME --build-type ament_python --dependencies rclpy` |
| Build | `cd ~/ros2_ws && colcon build --symlink-install` |
| Use the workspace | `source ~/ros2_ws/install/setup.bash` |
| Install dependencies | `rosdep install --from-paths src --ignore-src -y` |
| Node skeleton | subclass `Node`; `rclpy.init()`, `rclpy.spin(node)`, `rclpy.try_shutdown()` |
| Timer | `self.create_timer(period_s, callback)` |
| Log | `self.get_logger().info(...)`, `.warn`, `.error`, `.debug` |
| Register an executable | `'name = my_robot.module:main'` in `setup.py` |

**Next:** [Stage 3: Topics: publishers and subscribers](/courses/Robotics/ROS/ROS2%20Coding%20Path/topics-publishers-and-subscribers/).
