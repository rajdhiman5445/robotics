---
title: ROS 2 Coding Path
description: A hands-on route through ROS 2 Jazzy in Python, from the command line and first nodes to TF, URDF, Gazebo, ros2_control, Nav2, MoveIt and a final arm project.
order: 0
tags:
  - ros2
  - robotics
  - roadmap
---

## 1. What this is

A practical path for learning to **build robot software with ROS 2**, in Python. It starts with the command line and a toy simulator, builds up one workspace of your own nodes stage by stage, and ends with a two-link arm that tracks a moving target in RViz.

It targets **ROS 2 Jazzy Jalisco** (the long-term-support release for Ubuntu 24.04, supported until 2029), with Gazebo Harmonic for simulation. Your earlier [ROS 1 notes](/courses/Robotics/ROS/Ros_intro/) use Noetic; Stage 1 has a table of what changed.

Each stage has:

- **Code to type and run**, building on the previous stages.
- What you should **expect to see** when it works.
- **Exercises** with hidden solutions.
- **Common bugs** and a **cheat sheet**.
- Links to the [Craig robotics guide](/courses/Robotics/Craig%20Robotics%20Guide/) where the theory comes from: frames, kinematics, trajectories.

> **About the code:** the nodes were written for Jazzy and checked carefully against its APIs, but they weren't run on a ROS installation for this site. The exceptions are the kinematics module and its tests (Stage 5) and the arm's URDF (Stage 8), which were checked in plain Python. If a command or API has changed, the official documentation at docs.ros.org (Jazzy) is the reference, and the error messages ROS prints are usually precise.

## 2. Setup on Fedora with distrobox

ROS 2 Jazzy is packaged for Ubuntu 24.04. On Fedora, the easiest route is the same one your Noetic setup uses: an Ubuntu container with **distrobox**, which shares your home folder, display and devices, so GUI tools like RViz and Gazebo work.

### 2.1 Create the container

```bash
distrobox create --name ros2-jazzy --image docker.io/library/ubuntu:24.04
distrobox enter ros2-jazzy
```

Your prompt changes to show you're inside. Everything below runs **inside** the container.

### 2.2 Install ROS 2 Jazzy

These steps follow the official "Ubuntu (deb packages)" installation guide for Jazzy. Check it if any step fails, as the repository set-up occasionally changes.

```bash
# locale and basic tools
sudo apt update && sudo apt install -y locales software-properties-common curl
sudo locale-gen en_US en_US.UTF-8
sudo update-locale LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8
export LANG=en_US.UTF-8
sudo add-apt-repository -y universe

# add the ROS 2 apt repository (the ros2-apt-source package sets up the key and the source)
export ROS_APT_SOURCE_VERSION=$(curl -s https://api.github.com/repos/ros-infrastructure/ros-apt-source/releases/latest | grep -F "tag_name" | awk -F\" '{print $4}')
curl -L -o /tmp/ros2-apt-source.deb "https://github.com/ros-infrastructure/ros-apt-source/releases/download/${ROS_APT_SOURCE_VERSION}/ros2-apt-source_${ROS_APT_SOURCE_VERSION}.$(. /etc/os-release && echo $VERSION_CODENAME)_all.deb"
sudo dpkg -i /tmp/ros2-apt-source.deb

# install ROS 2 (desktop: includes RViz, rqt and the demos) and the developer tools
sudo apt update && sudo apt upgrade -y
sudo apt install -y ros-jazzy-desktop ros-dev-tools

# set up rosdep, which installs package dependencies
sudo rosdep init
rosdep update
```

### 2.3 Source ROS automatically, safely

distrobox shares your **home folder** with Fedora and with your `ros-noetic` container, so they all read the same `~/.bashrc`. Source each ROS version only when its setup file exists:

```bash
cat >> ~/.bashrc <<'EOF'
# ROS 2 Jazzy, only inside the ros2-jazzy container
if [ -f /opt/ros/jazzy/setup.bash ]; then
    source /opt/ros/jazzy/setup.bash
    [ -f ~/ros2_ws/install/setup.bash ] && source ~/ros2_ws/install/setup.bash
fi
EOF
```

The Noetic container has no `/opt/ros/jazzy`, and the Jazzy container has no `/opt/ros/noetic`, so neither version leaks into the other. **Never source ROS 1 and ROS 2 in the same shell.** If your existing Noetic line in `~/.bashrc` isn't guarded the same way, guard it too.

Open a new terminal, `distrobox enter ros2-jazzy`, and check the installation:

```bash
ros2 doctor --report | head -20
ros2 run demo_nodes_py talker        # in a second terminal: ros2 run demo_nodes_py listener
```

The listener should print the talker's messages: two nodes talking through ROS 2.

### 2.4 Editor

VS Code works well. Install it **inside** the container, so it sees the ROS Python packages (`distrobox-export --app code` then adds it to Fedora's app menu), and start it from a sourced terminal with `code ~/ros2_ws`, so it inherits the ROS environment. Add the Python extension, and the ROS extension if you like.

## 3. The stages

| # | Stage | You will learn to | Time |
| --- | --- | --- | --- |
| 1 | [Concepts and the command line](/courses/Robotics/ROS/ROS2%20Coding%20Path/concepts-and-cli/) | Explore nodes, topics, services, actions and parameters with turtlesim | 2–3 h |
| 2 | [Workspaces, packages and your first node](/courses/Robotics/ROS/ROS2%20Coding%20Path/workspaces-and-packages/) | Create a workspace and package; write, build and run a node | 2 h |
| 3 | [Topics: publishers and subscribers](/courses/Robotics/ROS/ROS2%20Coding%20Path/topics-publishers-and-subscribers/) | Publish commands, read state, close the loop | 3 h |
| 4 | [Services and parameters](/courses/Robotics/ROS/ROS2%20Coding%20Path/services-and-parameters/) | Write servers and asynchronous clients; configure nodes | 3 h |
| 5 | [Custom interfaces](/courses/Robotics/ROS/ROS2%20Coding%20Path/custom-interfaces/) | Define messages, services and actions; test algorithms separately | 2–3 h |
| 6 | [Actions](/courses/Robotics/ROS/ROS2%20Coding%20Path/actions/) | Write action clients and servers with feedback and cancellation | 3 h |
| 7 | [Launch files and configuration](/courses/Robotics/ROS/ROS2%20Coding%20Path/launch-files/) | Start whole systems with arguments, YAML, namespaces and remapping | 2–3 h |
| 8 | [TF2, URDF and RViz](/courses/Robotics/ROS/ROS2%20Coding%20Path/tf2-urdf-and-rviz/) | Work with frames; describe and visualize a robot arm | 3–4 h |
| 9 | [Simulation with Gazebo](/courses/Robotics/ROS/ROS2%20Coding%20Path/simulation-with-gazebo/) | Bridge Gazebo and ROS, use simulated time, control a simulated robot | 3–4 h |
| 10 | [QoS, executors, bags and debugging](/courses/Robotics/ROS/ROS2%20Coding%20Path/qos-executors-bags-and-debugging/) | Fix silent failures, avoid deadlocks, record and analyse data | 3 h |
| 11 | [ros2_control, Nav2 and MoveIt](/courses/Robotics/ROS/ROS2%20Coding%20Path/control-navigation-and-manipulation/) | Get started with the frameworks real robots use | 3–4 h |
| 12 | [Final project](/courses/Robotics/ROS/ROS2%20Coding%20Path/final-project/) | Build a target-tracking arm from everything above | 3 h + extensions |

The times are rough estimates for reading, typing the code and doing the exercises.

## 4. How the stages fit together

- **Stages 1–2** are the foundation: the vocabulary, and the build-source-run cycle you'll repeat hundreds of times.
- **Stages 3–7** are the core communication patterns (topics, services, parameters, actions) and how to launch them together. Almost all ROS code is made of these.
- **Stages 8–9** connect software to robots: frames, robot models, simulation.
- **Stage 10** is the one that saves debugging time later.
- **Stages 11–12** point outward to the big frameworks, and pull everything together in a project.

Everything is built in one workspace, `~/ros2_ws`, with two packages: `my_robot` (all Python nodes, launch files, config and the robot model) and `my_robot_interfaces` (custom message types). Commit `~/ros2_ws/src` to git as you go, and you'll end with a small but real ROS 2 code base.

## 5. How to study with it

1. **Type the code** rather than pasting it, and run it after each step.
2. **Inspect before you code**: run `ros2 node info`, `ros2 topic echo` and `rqt_graph` constantly. Seeing the system is half of ROS.
3. **Break things on purpose**: misspell a topic, mismatch a QoS setting, forget to source the workspace. Learn what each mistake looks like.
4. **Do the exercises** before opening the solutions.
5. **Read the linked theory** (Craig) when a stage touches frames, kinematics or trajectories.

**Start:** [Stage 1: Concepts and the command line](/courses/Robotics/ROS/ROS2%20Coding%20Path/concepts-and-cli/).
