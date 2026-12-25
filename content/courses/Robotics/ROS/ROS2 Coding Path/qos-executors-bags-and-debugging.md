---
title: "Stage 10: QoS, Executors, Bags and Debugging"
description: Quality-of-service settings and why topics silently fail to connect, executors and callback groups (and the service-call deadlock), recording and replaying data with ros2 bag and reading bags into Python, and the everyday debugging toolkit.
order: 10
tags:
  - ros2
  - robotics
  - qos
  - rosbag
  - debugging
---

## 1. What this stage is for

Stages 1–9 got things working. This stage is about the four topics that explain most of the confusing behaviour in real ROS 2 systems:

1. **QoS:** a publisher and subscriber on the same topic that never connect.
2. **Executors:** a node that freezes, or callbacks that don't run when you expect.
3. **Bags:** recording real data so you can replay, debug and analyse it offline.
4. **Debugging tools:** finding out quickly what the system is actually doing.

## 2. Quality of service (QoS)

### 2.1 The settings

Every publisher and subscriber has a **QoS profile**. The number `10` you've been passing to `create_publisher` is shorthand for the default profile with a queue depth of 10. The main settings:

| Policy | Options | Meaning |
| --- | --- | --- |
| **Reliability** | `RELIABLE` (default), `BEST_EFFORT` | Retransmit lost messages, or accept losses for lower latency |
| **Durability** | `VOLATILE` (default), `TRANSIENT_LOCAL` | Late-joining subscribers get nothing, or get the last messages the publisher kept |
| **History** | `KEEP_LAST` (default), `KEEP_ALL` | Keep the newest `depth` messages, or everything (memory permitting) |
| **Depth** | an integer | The queue size for `KEEP_LAST` |

Typical choices:

| Data | Profile | Why |
| --- | --- | --- |
| Commands, state, most topics | Default (reliable, volatile, depth 10) | Every message matters a little; latency is fine |
| High-rate sensor streams (camera, lidar, IMU) | `qos_profile_sensor_data` (best effort, depth 5) | A late image is useless; never block for a retransmission |
| Data published once that newcomers need (a map, the robot description) | Reliable + `TRANSIENT_LOCAL`, depth 1 | Acts like ROS 1's "latched" topics |

### 2.2 Incompatible QoS: the silent failure

A subscriber only connects to a publisher whose QoS **offers at least what the subscriber requests**. The classic case: a sensor driver publishes best-effort, and your subscriber (default) requests reliable. They **never connect**, and your callback never runs.

See it from the command line, with two terminals:

```bash
ros2 topic pub --qos-reliability best_effort /chatter std_msgs/msg/String "{data: hello}"
ros2 topic echo --qos-reliability reliable /chatter
```

The echo receives nothing, and ROS logs a warning about an incompatible QoS policy (reliability). Change the echo to `best_effort` and messages arrive. The compatibility rules:

| Publisher offers | Subscriber requests | Connects? |
| --- | --- | --- |
| Reliable | Reliable or best effort | Yes |
| Best effort | Best effort | Yes |
| Best effort | **Reliable** | **No** |
| Transient local | Volatile or transient local | Yes |
| Volatile | **Transient local** | **No** |

When a topic "doesn't work", check both sides' QoS:

```bash
ros2 topic info /chatter --verbose
```

### 2.3 QoS in code

```python
from rclpy.qos import (QoSProfile, ReliabilityPolicy, DurabilityPolicy, HistoryPolicy,
                       qos_profile_sensor_data)
from sensor_msgs.msg import LaserScan
from std_msgs.msg import String

# subscribe to a sensor with the sensor-data profile (best effort, small queue)
self.create_subscription(LaserScan, 'scan', self.on_scan, qos_profile_sensor_data)

# publish a "latched" message that late subscribers still receive
latched = QoSProfile(depth=1,
                     reliability=ReliabilityPolicy.RELIABLE,
                     durability=DurabilityPolicy.TRANSIENT_LOCAL,
                     history=HistoryPolicy.KEEP_LAST)
self.info_pub = self.create_publisher(String, 'robot_info', latched)
self.info_pub.publish(String(data='two_link_arm v1'))
```

A subscriber that starts later still receives `robot_info`, **if it also requests transient local**:

```bash
ros2 topic echo --qos-durability transient_local --qos-reliability reliable /robot_info
```

This is how `robot_state_publisher` publishes `/robot_description`, which is why RViz in Stage 8 got the URDF even though it started later.

> **Rule of thumb:** when subscribing to a topic from someone else's driver, use `qos_profile_sensor_data` for sensor streams. A best-effort subscriber connects to both reliable and best-effort publishers.

## 3. Executors and callback groups

### 3.1 How callbacks are scheduled

`rclpy.spin(node)` creates a **single-threaded executor**: it waits for events (a timer due, a message arrived, a service request) and runs the matching callbacks **one at a time**. That's simple and safe: no two callbacks of the node run simultaneously, so there are no data races. Its consequence: **a slow callback delays all the others**.

| Executor | Behaviour |
| --- | --- |
| `SingleThreadedExecutor` (default) | One callback at a time |
| `MultiThreadedExecutor` | Several callbacks in parallel threads, subject to callback groups |

**Callback groups** control which callbacks may run in parallel under a multi-threaded executor:

| Group | Rule |
| --- | --- |
| `MutuallyExclusiveCallbackGroup` (each node has a default one) | Callbacks in the group never overlap with each other |
| `ReentrantCallbackGroup` | Callbacks in the group may overlap, even with themselves |

Callbacks in **different** groups may always run in parallel.

### 3.2 The service-call deadlock

The most common executor bug: a callback makes a **blocking** service call. Create `my_robot/my_robot/deadlock_demo.py`:

```python
import rclpy
from rclpy.node import Node
from std_srvs.srv import Trigger


class DeadlockDemo(Node):
    def __init__(self):
        super().__init__('deadlock_demo')
        self.create_service(Trigger, 'ping', self.on_ping)
        self.client = self.create_client(Trigger, 'ping')
        self.create_timer(2.0, self.on_timer)

    def on_ping(self, request, response):
        response.success = True
        response.message = 'pong'
        return response

    def on_timer(self):
        self.get_logger().info('calling ping ...')
        result = self.client.call(Trigger.Request())        # blocks until the response arrives
        self.get_logger().info(f'got {result.message}')


def main():
    rclpy.init()
    node = DeadlockDemo()
    rclpy.spin(node)
```

Run it: it logs `calling ping ...` once and then **hangs forever**. The executor's single thread is inside `on_timer`, waiting for a response that only `on_ping` can produce, and `on_ping` can't run until `on_timer` returns.

(The service is in the same node to keep the demo short. The same deadlock happens when the service is in another process: the **response** still has to be processed by this node's executor.)

Three fixes, in order of preference:

1. **Don't block:** `self.client.call_async(req).add_done_callback(self.on_response)` (Stage 4, §4.1).
2. **Separate the callbacks and add threads:** put the client (and here, the service too) in their own callback groups and spin with a multi-threaded executor, so they can be processed while the timer callback waits.
3. **Move the blocking logic out of callbacks** (into `main`, for a sequential script, as in Stage 4's `turtle_artist`).

Fix 2 in code:

```python
from rclpy.callback_groups import MutuallyExclusiveCallbackGroup
from rclpy.executors import MultiThreadedExecutor

    # in __init__, replacing the two lines that create the service and the client:
        self.create_service(Trigger, 'ping', self.on_ping,
                            callback_group=MutuallyExclusiveCallbackGroup())
        self.client = self.create_client(Trigger, 'ping',
                                         callback_group=MutuallyExclusiveCallbackGroup())

def main():
    rclpy.init()
    node = DeadlockDemo()
    executor = MultiThreadedExecutor()
    executor.add_node(node)
    executor.spin()
```

Now the timer callback (in the node's default group), the service callback and the client's response handling (each in its own group) can run in parallel, and the blocking `call` returns. Had the service stayed in the default group, it would still be blocked behind the timer callback: **all callbacks in one mutually exclusive group take turns**, even with a multi-threaded executor.

### 3.3 Threads mean shared data

With a multi-threaded executor, two callbacks can touch the same attribute at once. Assigning one attribute (`self.pose = msg`) is safe in Python. Read-modify-write sequences across several attributes aren't: protect them with a `threading.Lock`, or keep such callbacks in one mutually exclusive group.

## 4. Recording and replaying with ros2 bag

A **bag** records messages from chosen topics to a file, with their timestamps, so you can replay them later. This makes debugging reproducible, and it's how you collect datasets (for example, for the [ML Coding Path](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/)).

```bash
# record two topics while driving turtlesim around; Ctrl+C to stop
ros2 bag record -o turtle_run /turtle1/pose /turtle1/cmd_vel

ros2 bag info turtle_run          # duration, message counts, topics and types
ros2 bag play turtle_run          # republish the recorded messages with original timing
ros2 bag play turtle_run --rate 2.0 --loop
```

`-a` records all topics (convenient, but bags grow fast with images). In Jazzy, bags use the **MCAP** format by default: a single `.mcap` file plus a `metadata.yaml`, in a folder.

Replay is powerful: restart turtlesim with the turtle at its starting position, play the bag, and the recorded `cmd_vel` messages drive the turtle along the same path. Play only some topics with `--topics /turtle1/cmd_vel`, and rename them on playback with `--remap /turtle1/cmd_vel:=/turtle2/cmd_vel`.

> **Simulated time and bags:** `ros2 bag play --clock` publishes `/clock` from the bag's timestamps, so nodes run with `use_sim_time:=true` see the recorded time, as in Stage 9.

### 4.1 Reading a bag in Python

The `rosbag2_py` API reads bags directly, without replaying them. This script loads the pose messages into a pandas DataFrame and plots the path (install `python3-pandas` and `python3-matplotlib` with apt):

```python
import matplotlib.pyplot as plt
import pandas as pd
import rosbag2_py
from rclpy.serialization import deserialize_message
from rosidl_runtime_py.utilities import get_message


def read_topic(bag_path, topic):
    reader = rosbag2_py.SequentialReader()
    reader.open(rosbag2_py.StorageOptions(uri=bag_path, storage_id='mcap'),
                rosbag2_py.ConverterOptions(input_serialization_format='cdr',
                                            output_serialization_format='cdr'))
    types = {t.name: t.type for t in reader.get_all_topics_and_types()}
    msg_type = get_message(types[topic])
    reader.set_filter(rosbag2_py.StorageFilter(topics=[topic]))
    rows = []
    while reader.has_next():
        _, data, t_ns = reader.read_next()
        msg = deserialize_message(data, msg_type)
        rows.append({'t': t_ns * 1e-9, 'x': msg.x, 'y': msg.y, 'theta': msg.theta})
    return pd.DataFrame(rows)


df = read_topic('turtle_run', '/turtle1/pose')
df['t'] -= df['t'].iloc[0]
print(df.describe())
df.plot(x='x', y='y', legend=False, title='Recorded turtle path')
plt.axis('equal')
plt.show()
```

Run it with your ROS environment sourced (`python3 read_bag.py`). The rows hold the **recording** time of each message; for data with headers, the header stamp is usually the better time to use.

## 5. The debugging toolkit

| Question | Tool |
| --- | --- |
| What's running and how is it connected? | `ros2 node list`, `rqt_graph` |
| What does this node publish, subscribe and offer? | `ros2 node info /node` |
| Is data flowing, and how fast? | `ros2 topic echo`, `ros2 topic hz`, `ros2 topic bw` |
| Why don't these two nodes connect? | `ros2 topic info /t --verbose` (QoS and endpoints) |
| What are its parameters? | `ros2 param dump /node` |
| What's the transform tree? | `ros2 run tf2_tools view_frames`, `tf2_echo` |
| Is my installation healthy? | `ros2 doctor --report` |
| What did every node log? | `rqt_console`, and the files in `~/.ros/log/` |
| Plot a value live | `rqt_plot /turtle1/pose/x` or PlotJuggler (`ros-jazzy-plotjuggler-ros`) |

Logging levels are set per node at start-up:

```bash
ros2 run my_robot go_to_goal --ros-args --log-level debug
ros2 run my_robot go_to_goal --ros-args --log-level go_to_goal:=debug   # only this logger
```

Python debugging works as usual: `breakpoint()` in a callback stops the node there, in the terminal where you ran it with `ros2 run` (not from a launch file, which doesn't give the node a terminal).

Network and discovery problems:

| Symptom | Likely cause |
| --- | --- |
| Nodes on the same machine don't see each other | Different `ROS_DOMAIN_ID` values in the two terminals |
| You see other people's nodes on a shared network | Set your own `ROS_DOMAIN_ID`, or `ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST` to stay on your machine |
| Nodes across two machines don't connect | Firewall blocking DDS's UDP multicast, or different domain IDs |
| `ros2` commands show stale nodes | The ROS 2 daemon caches the graph: `ros2 daemon stop` and retry |

## 6. Exercises

**1.** Write a node that publishes a counter on `/sensor_counter` with `qos_profile_sensor_data`, and another that subscribes with the default QoS. Confirm the subscriber receives nothing, find the reason with `ros2 topic info --verbose`, and fix the subscriber.

<details>
<summary>Solution</summary>

The publisher offers best effort and the default subscriber requests reliable, so they're incompatible. `ros2 topic info /sensor_counter --verbose` shows `Reliability: BEST_EFFORT` for the publisher and `RELIABLE` for the subscription. Fix: subscribe with `qos_profile_sensor_data` too (or any best-effort profile).

</details>

**2.** In `go_to_goal`, add `time.sleep(0.5)` inside the pose callback. What happens to the control loop, and why? Then put the pose subscription and the timer in different mutually exclusive callback groups and spin with a `MultiThreadedExecutor`. What changes?

<details>
<summary>Solution</summary>

With one thread, every pose callback blocks the executor for 0.5 s, so the 20 Hz timer runs at most twice a second and the turtle oscillates or overshoots. With two groups and a multi-threaded executor, the timer runs on time again in another thread, although the pose it uses is now up to 0.5 s old: still worse than not sleeping. The real fix is not to block in callbacks.

</details>

**3.** Record a bag of `/turtle1/pose` while `square_driver` (open loop) drives three laps, and another while the closed-loop corner follower from Stage 3, exercise 2, drives three laps. Use the reader in §4.1 to plot both paths on one figure.

<details>
<summary>Solution</summary>

Record each run into its own folder (`-o open_loop`, `-o closed_loop`), then:

```python
a = read_topic('open_loop', '/turtle1/pose')
b = read_topic('closed_loop', '/turtle1/pose')
ax = a.plot(x='x', y='y', label='open loop')
b.plot(x='x', y='y', label='closed loop', ax=ax)
plt.axis('equal')
plt.show()
```

The open-loop square drifts lap after lap; the closed-loop path repeats.

</details>

## 7. Cheat sheet

| Task | Code or command |
| --- | --- |
| Sensor QoS | `qos_profile_sensor_data` |
| Latched topic | `QoSProfile(depth=1, durability=DurabilityPolicy.TRANSIENT_LOCAL)` |
| Inspect QoS | `ros2 topic info /t --verbose` |
| CLI QoS | `--qos-reliability best_effort`, `--qos-durability transient_local` |
| Parallel callbacks | `MultiThreadedExecutor` + callback groups |
| Avoid deadlock | `call_async` + done callback; never block inside a callback |
| Record, inspect, play | `ros2 bag record -o NAME /t1 /t2`, `ros2 bag info NAME`, `ros2 bag play NAME` |
| Read a bag in Python | `rosbag2_py.SequentialReader`, `deserialize_message`, `get_message` |
| Log level | `--ros-args --log-level debug` |
| Health check | `ros2 doctor --report` |
| Isolate your nodes | `ROS_DOMAIN_ID`, `ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST` |

**Next:** [Stage 11: A tour of ros2_control, Nav2 and MoveIt](/courses/Robotics/ROS/ROS2%20Coding%20Path/control-navigation-and-manipulation/).
