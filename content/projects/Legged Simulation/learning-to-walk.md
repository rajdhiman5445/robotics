---
title: "Stage 8: Learning to Walk"
description: Throwing away the hand-written gait and letting reinforcement learning find one - a training environment built on the same sensors, PPO from scratch in PyTorch, 3 million steps on a CPU, and an honest comparison of the learned gait with the ripple gait.
order: 8
tags:
  - mujoco
  - robotics
  - legged
---

## 1. A different way to get a gait

Stages 3 to 7 built walking from understanding: kinematics, the support polygon, a gait timetable, feedback for heading and level. **Reinforcement learning** (RL) skips all of that. A neural network, the **policy**, maps what the robot senses to 15 servo targets, and it starts out random. It tries, and gets a **reward** for doing well. Over millions of tries, it changes to collect more reward.

Nothing in this stage tells the robot about legs, phases or stability. It has to find out that lifting legs in some rhythm moves it forward.

This stage builds on the [reinforcement learning notes](/courses/Artificial%20Intelligence/RL/Reinforcement_Learning/) (states, actions, rewards, returns, value functions, TD errors) and [PyTorch fundamentals](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/pytorch-fundamentals/) (modules, autograd, optimizers). It writes the algorithm, **PPO**, from scratch in about 180 lines, so nothing is hidden in a library.

## 2. The environment

An RL environment has two methods: `reset()` starts an episode and returns the first observation, and `step(action)` applies an action and returns the next observation, the reward, and whether the episode is over.

Three design choices decide what the policy can learn.

**What it senses.** Only what the real robot has, through `Pentapod`'s hardware methods: the direction of gravity from the accelerometer, the gyro, the heading (the integrated gyro, as in Stage 6), the 15 targets it sent last time, and a **clock**, the sine and cosine of a 0.8 s cycle, which gives it a beat to keep time with. That's 24 numbers.

**What it does.** 15 numbers between -1 and 1, each moving one servo up to 0.5 rad (29°) from the standing pose. Starting from a sensible pose, rather than from zero angles, saves a lot of training.

**What it's paid for.** Every 20 ms:

$$
r = e^{-\left(\frac{v_x - 0.2}{0.1}\right)^2} + 0.2 - 2\lvert v_y\rvert - \psi^2 - 0.5\lvert\dot\psi\rvert - (\phi^2 + \theta^2) - 0.002\sum\tau^2 - 0.05\sum(\Delta a)^2
$$

In words: walk along $x$ at 0.2 m/s, get a little for every step it stays up, and pay for drifting sideways, turning away from the start heading, tilting, effort, and jerky commands. The reward may use the simulator's truth (the true speed and heading), because it is only needed during training: the real robot never computes it.

Episodes last 10 s, and end early if the body tilts past 40° or drops below 5 cm. Each episode, the body masses change by up to ±10% and the servo trims are drawn again, so the policy can't depend on one exact robot.

Create `walk_env.py`:

```python
"""A walking task for reinforcement learning: the same Pentapod, plus a reward.

Every 20 ms the policy gets what the real robot could sense (its IMU, its heading from the
gyro, the targets it sent last time, and a clock) and sends 15 servo targets. The reward pays
for walking along +x at TARGET_SPEED and charges for sideways drift, turning, tilting, effort
and jerky commands.
"""
import numpy as np

from build_model import build
from kinematics import angles_from_feet, neutral_feet
from pentapod import CONTROL_DT, Pentapod

STEPS_PER_EPISODE = 500                 # 10 s
CLOCK_PERIOD = 0.8                      # s: a metronome the policy can keep time with
ACTION_SCALE = 0.5                      # rad: how far from the neutral pose an action of 1 goes
TARGET_SPEED = 0.2                      # m/s
NEUTRAL = angles_from_feet(neutral_feet()).ravel()


class Senses:
    """What the policy sees: 24 numbers, all available on the real robot.

    Which way is down (from the accelerometer), the gyro, the heading (the gyro, integrated:
    Stage 6's heading estimate), the targets it sent last time, and a clock.
    """

    size = 24

    def __init__(self):
        self.heading = 0.0
        self.steps = 0
        self.last_action = np.zeros(15)

    def observe(self, robot):
        gyro, accel = robot.read_imu()
        self.heading += gyro[2] * CONTROL_DT
        down = -accel / np.linalg.norm(accel)      # standing still, the accelerometer feels "up"
        phase = 2 * np.pi * self.steps * CONTROL_DT / CLOCK_PERIOD
        return np.concatenate([down, gyro, [self.heading], self.last_action,
                               [np.sin(phase), np.cos(phase)]])

    def acted(self, action):
        self.last_action = action
        self.steps += 1


class WalkEnv:
    obs_size, action_size = Senses.size, 15

    def __init__(self, seed=0, randomize=True):
        self.model = build().compile()
        self.rng = np.random.default_rng(seed)
        self.randomize = randomize
        self.base_mass = self.model.body_mass.copy()

    def reset(self):
        if self.randomize:          # every episode a slightly different robot: masses +-10 %
            scale = self.rng.uniform(0.9, 1.1, len(self.base_mass))
            self.model.body_mass[:] = self.base_mass * scale
        self.robot = Pentapod(self.model, start_angles=NEUTRAL.reshape(5, 3),
                              seed=int(self.rng.integers(1 << 30)), trim_error=self.randomize)
        self.senses = Senses()
        return self.senses.observe(self.robot)

    def step(self, action):
        action = np.clip(action, -1.0, 1.0)
        robot = self.robot
        robot.set_targets((NEUTRAL + ACTION_SCALE * action).reshape(5, 3))
        robot.step()
        last_action = self.senses.last_action
        self.senses.acted(action)

        # The reward may use the simulator's truth: it is only needed during training.
        # Progress is measured along the world's x axis, the direction the robot started in:
        # walking "forward" in its own frame while slowly turning would earn nothing extra.
        vx, vy = robot.data.qvel[0], robot.data.qvel[1]
        roll, pitch, yaw = robot.true_rpy()
        torque = robot.joint_torques()
        reward = (np.exp(-((vx - TARGET_SPEED) / 0.1) ** 2)                # walk at the target
                  + 0.2                                                   # stay up
                  - 2.0 * abs(vy)                                         # not sideways
                  - 1.0 * yaw ** 2 - 0.5 * abs(robot.data.qvel[5])        # keep the heading
                  - 1.0 * (roll ** 2 + pitch ** 2)                        # keep level
                  - 0.002 * np.sum(torque ** 2)                           # effort
                  - 0.05 * np.sum((action - last_action) ** 2))           # smooth
        R = robot.data.xmat[robot.model.body("body").id].reshape(3, 3)
        fell = R[2, 2] < np.cos(np.radians(40)) or robot.data.qpos[2] < 0.05
        done = fell or self.senses.steps >= STEPS_PER_EPISODE
        return self.senses.observe(robot), reward, done, {"fell": fell, "speed": vx}
```

## 3. PPO

**Proximal Policy Optimization** repeats three steps.

**1. Collect experience.** Run the current policy in 16 environments at once (8 processes, 2 each) for 256 steps: 4096 steps of experience. The policy is **stochastic**: it outputs a mean action, and the action taken is drawn from a normal distribution around it. That noise is how it explores.

**2. Score each action.** A second network, the **critic**, learns the value $V(s)$: the reward to expect from state $s$ on. The **advantage** says how much better an action did than the critic expected. PPO uses **generalized advantage estimation** (GAE), a weighted sum of TD errors:

$$
\delta_t = r_t + \gamma V(s_{t+1}) - V(s_t), \qquad A_t = \delta_t + \gamma\lambda A_{t+1},
$$

with $\gamma = 0.99$ and $\lambda = 0.95$. At a fall, $V(s_{t+1}) = 0$: nothing more is coming. When an episode merely runs out of time, the robot was still walking, so the value of its last state is used instead.

**3. Improve the policy, carefully.** Make actions with positive advantage more likely and the others less likely. With $\rho$ the ratio of the new policy's probability for an action to the old one's, PPO maximizes

$$
L = \mathbb{E}\left[\min\left(\rho A,\ \operatorname{clip}(\rho, 1 - \epsilon, 1 + \epsilon)\,A\right)\right],
$$

with $\epsilon = 0.2$. The clip removes any gain from changing an action's probability by more than 20% in one update, so the policy improves in small, safe steps instead of jumping on a lucky batch. Ten passes over the batch, in minibatches, then back to step 1.

One more detail: the observations have very different scales (a gyro reading near 0.01, a clock between -1 and 1), so `RunningNorm` scales each to mean 0 and standard deviation 1, with statistics gathered as training goes. The same scaling must be used when the policy runs later, so it's saved with the network.

Create `ppo.py`:

```python
"""Proximal Policy Optimization (PPO) in PyTorch, with environments in worker processes."""
import multiprocessing as mp

import numpy as np
import torch
from torch import nn


# ---------- many environments at once, in other processes ----------
def _worker(remote, make_env, seeds):
    envs = [make_env(s) for s in seeds]
    while True:
        command, data = remote.recv()
        if command == "reset":
            remote.send(np.array([env.reset() for env in envs]))
        elif command == "step":
            results = []
            for env, action in zip(envs, data):
                obs, reward, done, info = env.step(action)
                if done:
                    info["final_obs"] = obs
                    obs = env.reset()
                results.append((obs, reward, done, info))
            remote.send(results)
        elif command == "close":
            break


class VecEnv:
    """n_workers processes, each stepping envs_per_worker environments in turn."""

    def __init__(self, make_env, n_workers=8, envs_per_worker=2, seed=0):
        self.remotes, self.processes = [], []
        for w in range(n_workers):
            parent, child = mp.Pipe()
            seeds = [seed + w * envs_per_worker + k for k in range(envs_per_worker)]
            p = mp.Process(target=_worker, args=(child, make_env, seeds), daemon=True)
            p.start()
            self.remotes.append(parent)
            self.processes.append(p)
        self.envs_per_worker = envs_per_worker

    def reset(self):
        for r in self.remotes:
            r.send(("reset", None))
        return np.concatenate([r.recv() for r in self.remotes])

    def step(self, actions):
        k = self.envs_per_worker
        for i, r in enumerate(self.remotes):
            r.send(("step", actions[i * k:(i + 1) * k]))
        results = [x for r in self.remotes for x in r.recv()]
        obs, rewards, dones, infos = zip(*results)
        return np.array(obs), np.array(rewards), np.array(dones), infos

    def close(self):
        for r in self.remotes:
            r.send(("close", None))


# ---------- the networks ----------
class RunningNorm:
    """Scale observations to mean 0, std 1, with statistics gathered as training goes."""

    def __init__(self, size):
        self.mean, self.var, self.count = np.zeros(size), np.ones(size), 1e-4

    def update(self, x):
        batch_mean, batch_var, n = x.mean(axis=0), x.var(axis=0), len(x)
        delta, total = batch_mean - self.mean, self.count + n
        self.mean = self.mean + delta * n / total
        self.var = (self.var * self.count + batch_var * n
                    + delta ** 2 * self.count * n / total) / total
        self.count = total

    def __call__(self, x):
        return np.clip((x - self.mean) / np.sqrt(self.var + 1e-8), -5, 5)


def mlp(n_in, n_out, hidden=64):
    return nn.Sequential(nn.Linear(n_in, hidden), nn.Tanh(), nn.Linear(hidden, hidden), nn.Tanh(),
                         nn.Linear(hidden, n_out))


class ActorCritic(nn.Module):
    def __init__(self, obs_size, action_size):
        super().__init__()
        self.actor = mlp(obs_size, action_size)         # the policy: mean action
        self.critic = mlp(obs_size, 1)                  # the value function V(s)
        self.log_std = nn.Parameter(torch.full((action_size,), -0.5))   # exploration noise

    def distribution(self, obs):
        return torch.distributions.Normal(self.actor(obs), self.log_std.exp())


# ---------- the algorithm ----------
def ppo(make_env, obs_size, action_size, total_steps, n_workers=8, envs_per_worker=2,
        horizon=256, epochs=10, minibatch=4096, gamma=0.99, lam=0.95, clip=0.2, lr=3e-4,
        seed=0, log=print):
    torch.manual_seed(seed)
    envs = VecEnv(make_env, n_workers, envs_per_worker, seed)
    n_envs = n_workers * envs_per_worker
    net = ActorCritic(obs_size, action_size)
    optimizer = torch.optim.Adam(net.parameters(), lr=lr)
    norm = RunningNorm(obs_size)
    obs = envs.reset()
    history, episode_return = [], np.zeros(n_envs)
    finished_returns, finished_speeds, finished_falls = [], [], []
    speeds = [[] for _ in range(n_envs)]

    steps = 0
    while steps < total_steps:
        # 1. Collect experience with the current policy
        buf = {k: [] for k in ("obs", "act", "logp", "rew", "ended", "val", "next_val")}
        for _ in range(horizon):
            norm.update(obs)
            o = torch.as_tensor(norm(obs), dtype=torch.float32)
            with torch.no_grad():
                dist = net.distribution(o)
                action = dist.sample()
                value = net.critic(o).squeeze(-1)
            next_obs, reward, done, infos = envs.step(action.numpy())
            # The value of what comes next: zero after a fall; if the episode only ran out of
            # time, the robot was still walking, so use the value of its last observation
            final = np.array([info.get("final_obs", nob) for info, nob in zip(infos, next_obs)])
            fell = np.array([info["fell"] for info in infos])
            with torch.no_grad():
                nv = net.critic(torch.as_tensor(norm(final), dtype=torch.float32)).squeeze(-1)
            buf["obs"].append(o)
            buf["act"].append(action)
            buf["logp"].append(dist.log_prob(action).sum(-1))
            buf["rew"].append(torch.as_tensor(reward, dtype=torch.float32))
            buf["ended"].append(torch.as_tensor(done, dtype=torch.float32))
            buf["val"].append(value)
            buf["next_val"].append(nv * torch.as_tensor(~fell, dtype=torch.float32))
            episode_return += reward
            for i, info in enumerate(infos):
                speeds[i].append(info["speed"])
                if done[i]:
                    finished_returns.append(episode_return[i])
                    finished_speeds.append(np.mean(speeds[i]))
                    finished_falls.append(info["fell"])
                    episode_return[i], speeds[i] = 0.0, []
            obs = next_obs
        steps += horizon * n_envs
        b = {k: torch.stack(v) for k, v in buf.items()}            # shape (horizon, n_envs)

        # 2. Advantages with GAE: how much better each action did than the critic expected
        adv = torch.zeros_like(b["rew"])
        running = torch.zeros(n_envs)
        for t in reversed(range(horizon)):
            delta = b["rew"][t] + gamma * b["next_val"][t] - b["val"][t]     # TD error
            running = delta + gamma * lam * running * (1.0 - b["ended"][t])  # stop at episode ends
            adv[t] = running
        returns = adv + b["val"]                    # targets for the critic

        # 3. Improve the policy, a little at a time (the clip keeps each step small)
        flat = {k: v.reshape(-1, *v.shape[2:]) for k, v in b.items()}
        flat_adv, flat_ret = adv.reshape(-1), returns.reshape(-1)
        n = len(flat_adv)
        for _ in range(epochs):
            for idx in torch.randperm(n).split(minibatch):
                a = flat_adv[idx]
                a = (a - a.mean()) / (a.std() + 1e-8)
                dist = net.distribution(flat["obs"][idx])
                logp = dist.log_prob(flat["act"][idx]).sum(-1)
                ratio = torch.exp(logp - flat["logp"][idx])
                policy_loss = -torch.min(ratio * a, ratio.clamp(1 - clip, 1 + clip) * a).mean()
                value = net.critic(flat["obs"][idx]).squeeze(-1)
                value_loss = ((value - flat_ret[idx]) ** 2).mean()
                loss = policy_loss + 0.5 * value_loss
                optimizer.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 0.5)
                optimizer.step()

        if finished_returns:
            history.append((steps, np.mean(finished_returns), np.mean(finished_speeds),
                            np.mean(finished_falls)))
            log(f"{steps:9d} steps: return {history[-1][1]:7.1f}, speed {history[-1][2]:.3f} m/s,"
                f" falls {history[-1][3]:.0%}")
            finished_returns, finished_speeds, finished_falls = [], [], []
    envs.close()
    return net, norm, history
```

## 4. Training

`train_walk.py` trains for a given number of steps and saves the policy and the learning curve:

```python
"""Train a walking policy for the pentapod with PPO, from nothing."""
import sys
import time

import matplotlib.pyplot as plt
import numpy as np
import torch

from ppo import ppo
from walk_env import WalkEnv


def plot_training(history):
    steps, returns, speeds, falls = np.array(history).T
    fig, (left, right) = plt.subplots(1, 2, figsize=(12, 4.2))
    left.plot(steps / 1e6, returns)
    left.set(xlabel="million steps", ylabel="return per episode", title="Learning to walk")
    right.plot(steps / 1e6, speeds, label="forward speed (m/s)")
    right.plot(steps / 1e6, falls, label="episodes ending in a fall")
    right.set(xlabel="million steps")
    right.legend()
    plt.tight_layout()
    plt.show()


def make_env(seed):
    return WalkEnv(seed=seed)


if __name__ == "__main__":
    total = int(float(sys.argv[1])) if len(sys.argv) > 1 else 5_000_000
    start = time.time()
    net, norm, history = ppo(make_env, WalkEnv.obs_size, WalkEnv.action_size, total)
    print(f"trained {total} steps in {(time.time() - start) / 60:.1f} min")
    torch.save({"net": net.state_dict(), "mean": norm.mean, "var": norm.var}, "walk_policy.pt")
    np.save("training_history.npy", np.array(history))

    plot_training(history)
```

```bash
python train_walk.py 3e6
```

On an 8-core laptop CPU, 3 million steps (about 17 hours of the robot's time) took 31 minutes. Every update, it prints the average over the episodes that ended:

```text
   200704 steps: return  -447.0, speed 0.081 m/s, falls 0%
   401408 steps: return  -297.3, speed 0.157 m/s, falls 0%
   602112 steps: return  -128.5, speed 0.156 m/s, falls 0%
   802816 steps: return   -16.5, speed 0.142 m/s, falls 0%
  1003520 steps: return    76.3, speed 0.174 m/s, falls 0%
  1200128 steps: return   174.7, speed 0.190 m/s, falls 0%
  1601536 steps: return   204.1, speed 0.187 m/s, falls 0%
  2002944 steps: return   251.9, speed 0.193 m/s, falls 0%
  2600960 steps: return   324.3, speed 0.198 m/s, falls 0%
  3002368 steps: return   359.9, speed 0.195 m/s, falls 0%
trained 3000000 steps in 30.7 min
```

![Two plots against million steps. Left, the return per episode climbs from about -600 to 360, quickly at first and then slowly. Right, the forward speed rises to 0.16 m/s by half a million steps, dips to 0.12 around 0.7 million, then settles near the 0.2 target; the line for episodes ending in a fall stays at zero.](./learning-curve.png)

To draw the curve again without training, `plot_training.py`:

```python
"""Plot the learning curve again from the saved history, without training."""
import numpy as np

from train_walk import plot_training

plot_training(np.load("training_history.npy"))
```

The return keeps rising long after the speed has reached its target: the policy is then working on the other terms, walking straighter, more level and with less effort. The dip in speed around 0.7 million steps is the same trade seen early: it gave up some speed while it learned to stop turning, and found the speed again later.

Training is random: with a different seed, your curve, and the gait you get, will differ.

## 5. Watching it walk

`learned_walk.py` runs the trained policy as an ordinary controller, through the same sensors, with no exploration noise:

```python
"""Run the trained policy on the pentapod, through its sensors, and measure how it walks."""
import numpy as np
import torch

from ppo import ActorCritic
from pentapod import CONTROL_DT, Pentapod
from walk_env import ACTION_SCALE, NEUTRAL, Senses, WalkEnv


class LearnedWalker:
    """The trained policy as a controller: sense, normalise, act."""

    def __init__(self, path="walk_policy.pt"):
        saved = torch.load(path, weights_only=False)
        self.net = ActorCritic(WalkEnv.obs_size, WalkEnv.action_size)
        self.net.load_state_dict(saved["net"])
        self.mean, self.std = saved["mean"], np.sqrt(saved["var"] + 1e-8)
        self.senses = Senses()

    def __call__(self, robot):
        obs = np.clip((self.senses.observe(robot) - self.mean) / self.std, -5, 5)
        with torch.no_grad():                          # no exploration noise: the mean action
            action = self.net.actor(torch.as_tensor(obs, dtype=torch.float32)).numpy()
        action = np.clip(action, -1, 1)
        self.senses.acted(action)
        robot.set_targets((NEUTRAL + ACTION_SCALE * action).reshape(5, 3))


if __name__ == "__main__":
    robot = Pentapod(start_angles=NEUTRAL.reshape(5, 3))
    walker = LearnedWalker()
    mass = robot.model.body_subtreemass[1]
    start = robot.true_position()
    touches, tilts, heights = [], [], []
    for _ in range(round(10 / CONTROL_DT)):
        walker(robot)
        robot.step()
        touches.append(robot.read_feet())
        tilts.append(np.degrees(np.abs(robot.true_rpy()[:2])).max())
        heights.append(robot.true_position()[2])
    moved = robot.true_position() - start
    touches = np.array(touches)
    print(f"moved {moved[:2].round(2)} m in 10 s: {moved[0] / 10:.3f} m/s forward;"
          f" heading {np.degrees(robot.true_rpy()[2]):+.0f} deg")
    print(f"cost of transport {robot.energy / (mass * 9.81 * moved[0]):.2f}")
    print(f"feet on the ground on average {touches.sum(axis=1).mean():.2f};"
          f" time with fewer than 3 down {np.mean(touches.sum(axis=1) < 3):.0%};"
          f" all off the ground {np.mean(touches.sum(axis=1) == 0):.0%}")
    print(f"tilt mean {np.mean(tilts):.1f} deg, worst {np.max(tilts):.1f} deg;"
          f" body height {np.mean(heights):.3f} m")
    print("fraction of time each foot is down:", touches.mean(axis=0).round(2))
```

```text
moved [ 2.24 -0.09] m in 10 s: 0.224 m/s forward; heading +11 deg
cost of transport 2.89
feet on the ground on average 2.00; time with fewer than 3 down 60%; all off the ground 22%
tilt mean 7.8 deg, worst 11.4 deg; body height 0.104 m
fraction of time each foot is down: [0.38 0.44 0.38 0.32 0.49]
```

It walks, straight and slightly faster than asked. But look at the feet: on average two are down, and for 22% of the time **none are**. The policy didn't find a wave or ripple gait. It **bounds**: it pushes off with several legs at once and lands, with the body rocking 8° on average. In the viewer (`run(robot, LearnedWalker(), 10, view=True)`), it looks like scurrying, not walking. Nothing in the reward said "keep three feet down", and bounding is a perfectly good way to collect it.

## 6. Learned against hand-written

`compare_learned.py` runs both on the same robot at the same speed: the ripple gait with its gyro heading hold, and the learned policy. On flat ground, then with a 25 N shove from the side for 0.2 s, then across Stage 7's blocks:

```python
"""The learned gait against the hand-written ripple gait, at the same speed, on the same robot."""
import numpy as np

from build_model import build
from gait import Gait
from kinematics import angles_from_feet
from learned_walk import LearnedWalker
from pentapod import CONTROL_DT, Pentapod
from steering import HeadingHold, calibrate_gyro
from walk_env import NEUTRAL, TARGET_SPEED


def ripple_walker(robot):
    gait = Gait("ripple", period=0.8)
    hold = HeadingHold(calibrate_gyro(robot))

    def control(robot):
        omega = hold.update(robot, 0.0)
        robot.set_targets(angles_from_feet(gait.update(CONTROL_DT, v=(TARGET_SPEED, 0),
                                                       omega=omega)))
    return control


def learned_walker(robot):
    calibrate_gyro(robot)              # stand for the same 2 s, so both start alike
    return LearnedWalker()


def trial(make_walker, terrain, push=False, seconds=10):
    model = build(blocks=40).compile() if terrain == "blocks" else None
    robot = Pentapod(model, start_angles=NEUTRAL.reshape(5, 3))
    control = make_walker(robot)
    mass = robot.model.body_subtreemass[1]
    start, energy0 = robot.true_position(), robot.energy
    feet, tilts = [], []
    for k in range(round(seconds / CONTROL_DT)):
        if push:                       # a 25 N shove from the side, for 0.2 s, after 4 s
            robot.push([0, 25.0, 0] if 200 <= k < 210 else [0, 0, 0])
        control(robot)
        robot.step()
        feet.append(robot.read_feet().sum())
        tilts.append(np.degrees(np.abs(robot.true_rpy()[:2])).max())
        if tilts[-1] > 40:
            break
    moved = robot.true_position() - start
    cot = (robot.energy - energy0) / (mass * 9.81 * max(moved[0], 1e-3))
    fell = tilts[-1] > 40
    return (f"x {moved[0]:5.2f} m, y {moved[1]:+5.2f} m, heading"
            f" {np.degrees(robot.true_rpy()[2]):+4.0f} deg, cost {cot:5.2f}, feet down"
            f" {np.mean(feet):.2f}, worst tilt {max(tilts):4.1f} deg" + (", FELL" if fell else ""))


if __name__ == "__main__":
    for terrain, push in [("flat", False), ("flat", True), ("blocks", False)]:
        label = terrain + (", pushed" if push else "")
        for name, walker in [("ripple gait", ripple_walker), ("learned", learned_walker)]:
            print(f"{label:13s} {name:11s}: {trial(walker, terrain, push)}")
```

```text
flat          ripple gait: x  2.10 m, y -0.03 m, heading   -0 deg, cost  0.97, feet down 3.09, worst tilt  1.3 deg
flat          learned    : x  2.25 m, y -0.10 m, heading  +11 deg, cost  2.86, feet down 2.00, worst tilt 11.8 deg
flat, pushed  ripple gait: x  2.07 m, y +0.38 m, heading   +0 deg, cost  1.03, feet down 3.04, worst tilt 13.2 deg
flat, pushed  learned    : x  2.12 m, y +0.18 m, heading   +9 deg, cost  3.05, feet down 1.91, worst tilt 39.7 deg
blocks        ripple gait: x  1.30 m, y +0.07 m, heading   +0 deg, cost  2.38, feet down 2.97, worst tilt 10.8 deg
blocks        learned    : x  0.98 m, y +0.11 m, heading  +15 deg, cost  6.48, feet down 2.26, worst tilt 13.7 deg
```

| | Ripple gait (Stages 5–6) | Learned (this stage) |
| --- | --- | --- |
| Speed on flat ground | 0.21 m/s | 0.22 m/s |
| Cost of transport | 0.97 | 2.86, three times as much |
| Body rocking | 1.3° at worst | 12° at worst |
| Pushed | Slides 38 cm, tilts 13° | Slides 18 cm, but tips to 40°: nearly over |
| Blocks (never seen in training) | 1.30 m | 0.98 m |
| Heading | Held by the gyro | Drifts 10–15° |
| Time to make | Seven stages of thinking | 31 minutes of computing |

On this robot, at this amount of training, the hand-written gait wins nearly everywhere. That isn't a verdict on RL, which is how many of today's best legged robots walk. It's what RL needs to get there:

- **A reward that says what you want.** "Walk at 0.2 m/s" doesn't say "with three feet down" or "cheaply". Rewards for energy, foot contact and smoothness, tuned with care, are a large part of real projects.
- **Training on what it will meet.** The policy never saw blocks or pushes. Adding them to training, with random terrain and random shoves every episode, is how learned gaits become the robust ones.
- **More compute.** Research policies train on billions of steps, on GPUs running thousands of simulated robots at once.

## 7. What went wrong the first time

Two earlier versions of this stage failed, and both failures are worth knowing.

**Version 1 trained on the simulator's truth**: the policy saw the body's true orientation and velocity. In training it reached 0.69 m/s with a wild bounding gait. Run through `Pentapod`'s noisy sensors instead, it turned 125° in 10 s and its cost of transport was 12. A policy is only as good as what it will really see: **train on the sensors you'll have**.

**Version 2 used the sensors, but had no heading in its observations**, and only a small charge for turning. In training it walked at 0.19 m/s with no falls, and looked done. Run for 10 s, it moved $(0.66, -1.38)$ m, ending 137° from where it started. Without a sense of heading it couldn't tell that it was slowly turning, and the reward didn't mind enough. Adding the integrated gyro to the observations and charging for $\psi^2$ fixed it. Watch what the policy does, not just the training numbers.

## 8. Exercises

**1.** The learned gait never saw a heavier body, weaker servos or a slippery floor. Try both gaits on each.

<details>
<summary>Solution</summary>

```python
"""Change the robot in ways the policy never saw in training. Which gait copes?"""
import numpy as np

import build_model
from compare_learned import learned_walker, ripple_walker
from pentapod import CONTROL_DT, Pentapod
from walk_env import NEUTRAL


def model_for(change):
    build_model.STALL_TORQUE, build_model.BACK_EMF = 1.0, 1.0 / 7.0
    if change == "weaker servos":                 # 30 % less torque: a cheaper servo, or 5 V
        build_model.STALL_TORQUE, build_model.BACK_EMF = 0.7, 0.7 / 7.0
    model = build_model.build().compile()
    if change == "weaker servos":
        model.dof_damping[6:] = build_model.BACK_EMF + build_model.FRICTION_DAMPING
    if change == "200 g payload":                 # a battery pack strapped on top
        model.body_mass[model.body("body").id] += 0.2
    if change == "slippery floor":                # friction 0.4 instead of 1: MuJoCo uses
        model.geom_friction[:, 0] = 0.4           # the larger of the two, so change them all
    return model


for change in ["none", "200 g payload", "weaker servos", "slippery floor"]:
    for name, make_walker in [("ripple gait", ripple_walker), ("learned", learned_walker)]:
        robot = Pentapod(model_for(change), start_angles=NEUTRAL.reshape(5, 3))
        control = make_walker(robot)
        start, worst = robot.true_position(), 0.0
        for _ in range(round(10 / CONTROL_DT)):
            control(robot)
            robot.step()
            worst = max(worst, np.degrees(np.abs(robot.true_rpy()[:2])).max())
        moved = robot.true_position() - start
        print(f"{change:15s} {name:11s}: x {moved[0]:4.2f} m, heading"
              f" {np.degrees(robot.true_rpy()[2]):+4.0f} deg, worst tilt {worst:4.1f} deg")
```

```text
none            ripple gait: x 2.10 m, heading   -0 deg, worst tilt  1.3 deg
none            learned    : x 2.25 m, heading  +11 deg, worst tilt 11.8 deg
200 g payload   ripple gait: x 2.09 m, heading   -0 deg, worst tilt  1.3 deg
200 g payload   learned    : x 2.14 m, heading   +7 deg, worst tilt 11.7 deg
weaker servos   ripple gait: x 2.08 m, heading   -0 deg, worst tilt  1.7 deg
weaker servos   learned    : x 1.86 m, heading   +6 deg, worst tilt 11.1 deg
slippery floor  ripple gait: x 2.16 m, heading   -0 deg, worst tilt  0.9 deg
slippery floor  learned    : x 2.07 m, heading  +14 deg, worst tilt 10.9 deg
```

Both cope with all three. The ripple gait barely notices: its feet go where IK puts them, whatever the servos or the floor. The learned gait slows by 17% with weaker servos, because bounding needs strong pushes. The ±10% mass randomization in training is probably why the payload barely matters to it. Note the slippery-floor trick: MuJoCo uses the larger friction of the two touching geoms, so lowering only the floor's friction changes nothing.

</details>

**2.** Run the policy with its exploration noise on (sample from `net.distribution(obs)` instead of using `net.actor(obs)`). Is it worse?

<details>
<summary>Solution</summary>

In `LearnedWalker.__call__`, replace the action line with `action = self.net.distribution(torch.as_tensor(obs, dtype=torch.float32)).sample().numpy()`. The noise is learned: it starts at a standard deviation of $e^{-0.5} \approx 0.6$, and this policy ended with about 0.23 on average (`net.log_std.exp()`), so 0.12 rad of random jitter on every servo, every 20 ms. Running it for 10 s:

```text
mean action : moved 2.24 m, heading +11 deg, worst tilt 11.4 deg, cost of transport 2.89
with noise  : moved 1.94 m, heading +10 deg, worst tilt 11.4 deg, cost of transport 3.29
```

It still walks, since it was trained with that noise, but 13% less far for 14% more energy. The noise is for exploring; for using the policy, take the mean.

</details>

**Things to try** (each needs a 30-minute training run; not tested here):

- Add a reward for keeping at least three feet down, using `read_feet()`, and see whether it finds a ripple-like gait.
- Put 40 random blocks in every training episode (`build(blocks=40, seed=...)` in `reset`), then rerun the comparison.
- Train with random pushes, and compare the pushed result.
- Give the policy the gait's phase instead of a free-running clock, or start from the ripple gait and learn only corrections to it ("residual" learning).

## 9. Common bugs

| Symptom | Cause |
| --- | --- |
| The return goes up, but the robot doesn't walk | The reward pays for something else, like standing: watch it |
| It learns in training, fails in evaluation | Different observations (truth vs sensors), or a missing normalization |
| Training does nothing | Actions too small or too large; observations not normalized |
| It walks, but turns slowly | It can't sense its heading, or turning isn't charged enough |
| Training is slow | One environment: use the worker processes |
| `pickle` errors from the worker processes | `make_env` must be a top-level function, not a lambda |

## 10. Cheat sheet

| Idea | Formula or code |
| --- | --- |
| Environment | `reset()` returns obs; `step(a)` returns obs, reward, done, info |
| TD error | $\delta_t = r_t + \gamma V(s_{t+1}) - V(s_t)$ |
| GAE | $A_t = \delta_t + \gamma\lambda A_{t+1}$, reset at episode ends |
| PPO objective | $\min(\rho A, \operatorname{clip}(\rho, 1 \pm \epsilon) A)$ |
| Train | `python train_walk.py 3e6` |
| Use | `run(robot, LearnedWalker(), 10, view=True)` |

**Next:** [Stage 9: From simulation to a real pentapod](/projects/Legged%20Simulation/from-sim-to-real/).
