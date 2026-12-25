---
title: "Stage 1: ROS 2 Concepts and the Command Line"
description: Nodes, topics, services, actions and parameters explored hands-on with turtlesim and the ros2 command-line tool, plus what changed if you know ROS 1.
order: 1
tags:
  - ros2
  - robotics
  - turtlesim
---

## 1. What ROS 2 is

ROS 2 isn't an operating system: it's a set of libraries and tools for building robot software as many small programs that talk to each other. A typical robot runs dozens of them: a camera driver, a localization program, a planner, a motor controller. ROS 2 gives you:

- A **communication layer**: programs find each other on the network and exchange typed messages.
- **Build tools** for packaging and compiling that code.
- **Tools** for inspecting, recording, replaying and visualizing what's happening.
- A large ecosystem of ready-made packages: navigation, manipulation, simulation, drivers.

This stage introduces the core vocabulary using **turtlesim**, a tiny 2-D "robot" simulator, and the `ros2` command-line tool. You'll write no code yet: the point is to see each concept working before you build it yourself.

## 2. The core concepts

| Concept | What it is | Pattern | Example |
| --- | --- | --- | --- |
| **Node** | One program (process or part of one) with one job | | A camera driver |
| **Topic** | A named stream of messages | Many-to-many, one-way, continuous | `/camera/image`, `/cmd_vel` |
| **Message** | A typed data structure sent on a topic | | `geometry_msgs/msg/Twist` |
| **Service** | A named request and its reply | One request, one response | "spawn a robot", "reset the counter" |
| **Action** | A long-running goal with feedback, which can be cancelled | Goal, feedback stream, result | "drive 2 m", "move the arm to this pose" |
| **Parameter** | A named setting stored in a node | Read and changed at run time | `max_speed`, `camera_fps` |

How to choose between them:

- Data that flows continuously (sensor readings, velocity commands, robot state): a **topic**.
- A quick question with an answer (compute something, switch a mode): a **service**.
- A task that takes time and should report progress or be cancellable: an **action**.
- A configuration value: a **parameter**.

There is no central server. Nodes discover each other automatically over the network using **DDS**, the middleware underneath ROS 2. Nodes on the same network with the same `ROS_DOMAIN_ID` (default 0) can see each other.

## 3. Turtlesim: your first nodes

Open a terminal in your ROS 2 environment (see the [overview](/courses/Robotics/ROS/ROS2%20Coding%20Path/) for setup) and start the simulator:

```bash
ros2 run turtlesim turtlesim_node
```

`ros2 run <package> <executable>` starts one node from an installed package. A window with a turtle appears. In a **second** terminal, start a keyboard controller:

```bash
ros2 run turtlesim turtle_teleop_key
```

With that terminal focused, the arrow keys drive the turtle. Two nodes are now talking: the teleop node publishes velocity commands, and the simulator subscribes to them.

Keep both running and open a third terminal for the rest of this stage.

## 4. Inspecting nodes

```bash
ros2 node list
```

Expected output:

```text
/teleop_turtle
/turtlesim
```

Ask a node what it publishes, subscribes to and offers:

```bash
ros2 node info /turtlesim
```

The output lists its subscribers (including `/turtle1/cmd_vel`), publishers (including `/turtle1/pose`), service servers (such as `/spawn`, `/clear`, `/turtle1/set_pen`), parameters, and action servers (`/turtle1/rotate_absolute`). That one command gives you a node's whole interface.

To see the whole system as a graph, run `rqt_graph`: it draws nodes as ovals and topics as arrows between them.

## 5. Topics

### 5.1 Listing and inspecting

```bash
ros2 topic list -t          # -t also shows each topic's message type
ros2 topic info /turtle1/cmd_vel
ros2 topic echo /turtle1/pose
```

`echo` prints every message as it arrives. Drive the turtle and watch `x`, `y` and `theta` change. Stop it with Ctrl+C.

Other useful topic commands:

```bash
ros2 topic hz /turtle1/pose     # how often messages arrive (turtlesim: about 62 Hz)
ros2 topic bw /turtle1/pose     # bandwidth used
```

### 5.2 Message types

Every topic carries exactly one message type. Look inside one:

```bash
ros2 interface show geometry_msgs/msg/Twist
```

Expected output (comments trimmed):

```text
Vector3  linear
	float64 x
	float64 y
	float64 z
Vector3  angular
	float64 x
	float64 y
	float64 z
```

A `Twist` is a velocity: `linear` in metres per second, `angular` in radians per second. For a robot moving in a plane, only `linear.x` (forward) and `angular.z` (turning) matter.

Type names have three parts: **package / kind / Name**, for example `geometry_msgs/msg/Twist`, `std_srvs/srv/Trigger` or `turtlesim/action/RotateAbsolute`.

### 5.3 Publishing from the command line

Make the turtle drive in a circle by publishing velocity commands yourself:

```bash
ros2 topic pub --rate 1 /turtle1/cmd_vel geometry_msgs/msg/Twist \
  "{linear: {x: 2.0, y: 0.0, z: 0.0}, angular: {x: 0.0, y: 0.0, z: 1.8}}"
```

The message is written in YAML. Fields you leave out are zero, so `"{linear: {x: 2.0}, angular: {z: 1.8}}"` does the same. `--rate 1` repeats it once a second; `--once` sends one message.

Notice that turtlesim **stops the turtle about a second after the last command**. Most real robot drivers do the same, as a safety feature: if the controller crashes, the robot stops.

## 6. Services

```bash
ros2 service list -t
ros2 interface show turtlesim/srv/Spawn
```

`Spawn` has request fields above the `---` line and response fields below it:

```text
float32 x
float32 y
float32 theta
string name # Optional.  A unique name will be created and returned if this is empty
---
string name
```

Call it to create a second turtle:

```bash
ros2 service call /spawn turtlesim/srv/Spawn "{x: 2.0, y: 2.0, theta: 0.2, name: 'turtle2'}"
```

The call blocks until the response arrives, then prints it (`name='turtle2'`). The new turtle brings its own topics: run `ros2 topic list` again and you'll see `/turtle2/cmd_vel` and `/turtle2/pose`.

Two more to try:

```bash
ros2 service call /turtle1/set_pen turtlesim/srv/SetPen "{r: 255, g: 0, b: 0, width: 4, 'off': 0}"
ros2 service call /clear std_srvs/srv/Empty
```

(`off` is quoted because YAML reads a bare `off` as the boolean false.)

## 7. Parameters

```bash
ros2 param list /turtlesim
ros2 param get /turtlesim background_r
ros2 param set /turtlesim background_r 150
```

The background turns red immediately, because turtlesim reacts to parameter changes. Save and restore a node's parameters:

```bash
ros2 param dump /turtlesim > turtlesim_params.yaml
ros2 run turtlesim turtlesim_node --ros-args --params-file turtlesim_params.yaml
```

Parameters belong to **nodes**: there's no global parameter server as in ROS 1.

## 8. Actions

```bash
ros2 action list -t
ros2 interface show turtlesim/action/RotateAbsolute
```

An action definition has three parts separated by `---`: **goal**, **result** and **feedback**:

```text
# The desired heading in radians
float32 theta
---
# The angular displacement in radians to the starting position
float32 delta
---
# The remaining rotation in radians
float32 remaining
```

Send a goal and watch the feedback stream in:

```bash
ros2 action send_goal /turtle1/rotate_absolute turtlesim/action/RotateAbsolute "{theta: 1.57}" --feedback
```

The turtle turns to face up ($\pi/2$ radians), the terminal prints the `remaining` angle as it goes, and finally the result. The teleop node uses this same action: its letter keys around F (`G`, `B`, `V`, `C`, `D`, `E`, `R`, `T`) each send a rotation goal, and `F` cancels one. If you send a new goal while one is still running, turtlesim **aborts** the first: an action server decides what to do with competing goals.

## 9. Remapping and naming

Any node's names can be changed at launch without touching its code, using `--ros-args`:

```bash
# run a second simulator under a different node name, in a namespace
ros2 run turtlesim turtlesim_node --ros-args -r __node:=sim2 -r __ns:=/robot2

# make a teleop node drive turtle2 instead of turtle1, by remapping its topic
ros2 run turtlesim turtle_teleop_key --ros-args -r /turtle1/cmd_vel:=/turtle2/cmd_vel
```

| Option | Meaning |
| --- | --- |
| `-r old:=new` | Remap a topic, service or action name |
| `-r __node:=name` | Rename the node |
| `-r __ns:=/ns` | Put the node, and its relative names, in a namespace |
| `-p name:=value` | Set a parameter |
| `--params-file file.yaml` | Load parameters from a file |
| `--log-level debug` | Show more log messages |

Remapping is how you reuse the same node for several robots, or connect nodes written by different people that chose different topic names.

## 10. If you know ROS 1

Your existing [ROS 1 notes](/courses/Robotics/ROS/Ros_intro/) use Noetic. The ideas carry over; the main differences are:

| ROS 1 (Noetic) | ROS 2 (Jazzy) |
| --- | --- |
| `roscore` must run first | No master: nodes discover each other through DDS |
| `ROS_MASTER_URI` | `ROS_DOMAIN_ID` (0–101) separates groups of nodes |
| `rospy` | `rclpy` (and `rclcpp` for C++) |
| `catkin_make`, `catkin build` | `colcon build` |
| `source devel/setup.bash` | `source install/setup.bash` |
| `rosrun pkg node` | `ros2 run pkg executable` |
| `rostopic`, `rosservice`, `rosnode`, `rosparam`, `rosmsg` | `ros2 topic`, `ros2 service`, `ros2 node`, `ros2 param`, `ros2 interface` |
| `roslaunch` with XML files | `ros2 launch` with Python, XML or YAML files |
| Global parameter server | Parameters belong to individual nodes |
| `actionlib` (a separate library) | Actions are built in |
| Nodelets | Components |
| Fixed TCP-based transport | DDS with configurable QoS (reliability, durability, history) |
| `rosbag` (`.bag` files) | `ros2 bag` (MCAP files by default) |
| Python 2 and 3 | Python 3 only |

The `ros1_bridge` package can connect a ROS 1 system to a ROS 2 system while you migrate.

## 11. Exercises

**1.** With turtlesim running, publish a velocity command that makes the turtle drive a circle of radius 2 (hint: for a circle, radius = linear speed ÷ angular speed).

<details>
<summary>Solution</summary>

Any pair with `linear.x / angular.z = 2` works, for example 2.0 and 1.0.

```bash
ros2 topic pub --rate 1 /turtle1/cmd_vel geometry_msgs/msg/Twist "{linear: {x: 2.0}, angular: {z: 1.0}}"
```

</details>

**2.** Spawn `turtle2`, then start a second teleop node that drives it, using remapping. Rename the second teleop node too, so the two teleop nodes have different names.

<details>
<summary>Solution</summary>

Two nodes with the same name cause confusing behaviour, so rename the second one.

```bash
ros2 service call /spawn turtlesim/srv/Spawn "{x: 3.0, y: 3.0, theta: 0.0, name: 'turtle2'}"
ros2 run turtlesim turtle_teleop_key --ros-args -r __node:=teleop2 -r /turtle1/cmd_vel:=/turtle2/cmd_vel
```

</details>

**3.** Find out, using only `ros2` commands, what message type `/turtle1/pose` uses and what fields it has. How fast is it published?

<details>
<summary>Solution</summary>

```bash
ros2 topic info /turtle1/pose            # Type: turtlesim/msg/Pose
ros2 interface show turtlesim/msg/Pose   # x, y, theta, linear_velocity, angular_velocity
ros2 topic hz /turtle1/pose
```

</details>

**4.** Use services to make the turtle draw a dashed line: turn the pen off, drive a little, turn it on, drive a little, and so on. Which service and field turn the pen off?

<details>
<summary>Solution</summary>

`/turtle1/set_pen` with `off: 1` lifts the pen and `off: 0` puts it down. Alternate these calls with short `ros2 topic pub --once` velocity commands. In Stage 4 you'll automate exactly this kind of sequence in Python.

</details>

## 12. Cheat sheet

| Task | Command |
| --- | --- |
| Run a node | `ros2 run <pkg> <executable>` |
| List nodes, inspect one | `ros2 node list`, `ros2 node info /name` |
| List topics with types | `ros2 topic list -t` |
| Watch, rate, info | `ros2 topic echo /t`, `ros2 topic hz /t`, `ros2 topic info /t` |
| Publish | `ros2 topic pub --once /t <type> "<yaml>"` |
| Show a type | `ros2 interface show <type>` |
| Services | `ros2 service list -t`, `ros2 service call /s <type> "<yaml>"` |
| Parameters | `ros2 param list`, `get`, `set`, `dump` |
| Actions | `ros2 action list -t`, `ros2 action send_goal /a <type> "<yaml>" --feedback` |
| Remap, rename, set parameter | `--ros-args -r old:=new -r __node:=n -p p:=v` |
| See the graph | `rqt_graph` |

**Next:** [Stage 2: Workspaces, packages and your first node](/courses/Robotics/ROS/ROS2%20Coding%20Path/workspaces-and-packages/).
