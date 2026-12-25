---
title: "Stage 12: ML Projects in Practice"
description: Reproducibility, project layout, configs and experiment logs, a complete worked mini-project (learning a robot arm's inverse kinematics), an end-to-end checklist and project ideas.
order: 12
tags:
  - machine-learning
  - python
  - pytorch
  - projects
  - robotics
---

## 1. From notebooks to projects

Stages 1–11 taught the tools. This stage is about using them on a real project without getting lost: making results reproducible, organizing code, tracking experiments, and following a checklist from problem to deployed model. It ends with a complete mini-project and a list of project ideas.

## 2. Reproducibility

If you can't reproduce a result, you can't tell whether a change helped. Set every random seed at the start of every script:

```python
import os
import random
import numpy as np
import torch

def set_seed(seed=0):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)                     # also seeds CUDA devices
    os.environ["PYTHONHASHSEED"] = str(seed)

set_seed(0)
a = torch.randn(3)
set_seed(0)
b = torch.randn(3)
print("same random numbers after re-seeding:", torch.equal(a, b))
```

Output:

```text
same random numbers after re-seeding: True
```

Also:

- Pass `random_state=` to every scikit-learn splitter and model that accepts it.
- Record library versions: `pip freeze > requirements.txt`.
- On GPU, exact reproducibility also needs `torch.use_deterministic_algorithms(True)`, which can be slower. Small run-to-run differences on GPU are normal.
- **Run important comparisons with 3–5 different seeds** and report the mean and spread. A single run can mislead.

## 3. Project layout

Notebooks are great for exploring, but a project that grows needs plain Python files. A simple, widely used layout:

```text
my-project/
  README.md             what it does, how to run it, results
  requirements.txt      pinned library versions
  configs/
    baseline.yaml       hyperparameters for one experiment
  data/
    raw/                original data, never edited by hand
    processed/          produced by code from raw/
  notebooks/
    01-explore.ipynb    exploration and plots
  src/
    data.py             loading, cleaning, splitting, Dataset classes
    models.py           model definitions
    train.py            training loop; reads a config, writes a run folder
    evaluate.py         metrics and plots for a saved model
  runs/
    2026-12-25_baseline/  config copy, metrics, checkpoint, plots
```

The rules behind it:

- **Raw data is read-only.** Every processing step is code, so it can be rerun.
- **One config per experiment.** Hyperparameters live in a file or dictionary, not scattered through the code.
- **Every run writes to its own folder**, with a copy of its config, so any result can be traced back to the exact settings that produced it.
- Put the project in **git** from day one. Don't commit large data or checkpoints.

## 4. A minimal experiment tracker

Dedicated tools exist (MLflow, Weights & Biases, TensorBoard), but a CSV file of runs takes 15 lines and goes a long way:

```python
import csv
import json
import time
from pathlib import Path

def log_run(config, metrics, path="runs/log.csv"):
    """Append one experiment (its config and results) as a row of a CSV file."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    row = {"time": time.strftime("%Y-%m-%d %H:%M:%S"), "config": json.dumps(config, sort_keys=True), **metrics}
    new_file = not Path(path).exists()
    with open(path, "a", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(row))
        if new_file:
            writer.writeheader()
        writer.writerow(row)

Path("runs/log.csv").unlink(missing_ok=True)       # start fresh for this demo
log_run({"model": "ridge", "alpha": 1.0}, {"val_mae": 0.21})
log_run({"model": "mlp", "hidden": 64}, {"val_mae": 0.19})
print(Path("runs/log.csv").read_text())
```

Output:

```text
time,config,val_mae
2026-12-25 19:00:20,"{""alpha"": 1.0, ""model"": ""ridge""}",0.21
2026-12-25 19:00:20,"{""hidden"": 64, ""model"": ""mlp""}",0.19
```

Load it later with `pd.read_csv("runs/log.csv")` and sort by the metric to see what worked.

## 5. Worked mini-project: learning inverse kinematics

Here is a complete project in the robotics domain, following the checklist in §6. It connects to the [Craig robotics guide](/courses/Robotics/Craig%20Robotics%20Guide/inverse-manipulator-kinematics/).

**Problem.** A planar two-link arm with link lengths $l_1 = 1$ and $l_2 = 0.8$ has forward kinematics

$$
x = l_1\cos\theta_1 + l_2\cos(\theta_1 + \theta_2),
\qquad
y = l_1\sin\theta_1 + l_2\sin(\theta_1 + \theta_2).
$$

We want the reverse: given a target $(x, y)$, find the joint angles. An analytic solution exists for this arm, but for complex robots a learned model is sometimes used instead, so this is a realistic exercise with a known answer to check against.

### 5.1 Data

Forward kinematics is easy, so we can generate as much data as we like: sample joint angles, compute positions. We restrict $\theta_2$ to $(0, \pi)$ (the "elbow-up" family), because otherwise two different joint configurations reach the same point, and a regression model would average them into a wrong answer.

```python
import torch.nn as nn

L1, L2 = 1.0, 0.8

def forward_kinematics(theta):
    t1, t2 = theta[:, 0], theta[:, 1]
    return np.stack([L1 * np.cos(t1) + L2 * np.cos(t1 + t2),
                     L1 * np.sin(t1) + L2 * np.sin(t1 + t2)], axis=1)

set_seed(0)
rng = np.random.default_rng(0)
theta = np.column_stack([rng.uniform(-np.pi, np.pi, 20_000),
                         rng.uniform(0.05, np.pi - 0.05, 20_000)]).astype(np.float32)
pos = forward_kinematics(theta).astype(np.float32)
print("positions:", pos.shape, " joint angles:", theta.shape)
```

Output:

```text
positions: (20000, 2)  joint angles: (20000, 2)
```

### 5.2 Targets: an important design decision

The angle $\theta_1$ wraps around: $-\pi$ and $\pi$ are the same angle, but numerically far apart. A model predicting $\theta_1$ directly would be punished for "errors" of $2\pi$. The fix is to predict $(\cos\theta_1, \sin\theta_1)$ and recover the angle with `atan2`. Thinking about representations like this matters more than tuning the network.

```python
def encode(theta):
    return np.column_stack([np.cos(theta[:, 0]), np.sin(theta[:, 0]), theta[:, 1]]).astype(np.float32)

def decode(out):
    return np.column_stack([np.arctan2(out[:, 1], out[:, 0]), out[:, 2]])

targets = encode(theta)
n_train, n_val = 16_000, 2_000
X_tr, X_va, X_te = pos[:n_train], pos[n_train:n_train + n_val], pos[n_train + n_val:]
T_tr, T_va, T_te = targets[:n_train], targets[n_train:n_train + n_val], targets[n_train + n_val:]
theta_te = theta[n_train + n_val:]
print(X_tr.shape, X_va.shape, X_te.shape)
```

Output:

```text
(16000, 2) (2000, 2) (2000, 2)
```

### 5.3 Baseline

The right metric is the **position error**: run the predicted angles through forward kinematics and measure how far the end effector lands from the target.

```python
from sklearn.linear_model import LinearRegression

def position_error(pred_out, X):
    reached = forward_kinematics(decode(pred_out))
    return np.linalg.norm(reached - X, axis=1)

baseline = LinearRegression().fit(X_tr, T_tr)
err = position_error(baseline.predict(X_te), X_te)
print(f"linear baseline: mean position error {err.mean():.3f}  (arm reach is {L1 + L2})")
```

Output:

```text
linear baseline: mean position error 0.524  (arm reach is 1.8)
```

### 5.4 Model and training

The Stage 9 recipe: an MLP, mini-batches, AdamW, a cosine schedule, and keeping the best weights by validation error.

```python
from torch.utils.data import TensorDataset, DataLoader

config = {"hidden": 128, "layers": 3, "lr": 3e-3, "epochs": 60, "batch": 256}

def make_model(hidden, layers):
    mods, n_in = [], 2
    for _ in range(layers):
        mods += [nn.Linear(n_in, hidden), nn.ReLU()]
        n_in = hidden
    return nn.Sequential(*mods, nn.Linear(n_in, 3))

def predict(model, X):
    model.eval()
    with torch.no_grad():
        return model(torch.from_numpy(X)).numpy()

set_seed(0)
model = make_model(config["hidden"], config["layers"])
opt = torch.optim.AdamW(model.parameters(), lr=config["lr"])
sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=config["epochs"])
loader = DataLoader(TensorDataset(torch.from_numpy(X_tr), torch.from_numpy(T_tr)),
                    batch_size=config["batch"], shuffle=True)
loss_fn = nn.MSELoss()

best_err, best_state = float("inf"), None
for epoch in range(1, config["epochs"] + 1):
    model.train()
    for xb, tb in loader:
        loss = loss_fn(model(xb), tb)
        opt.zero_grad(); loss.backward(); opt.step()
    sched.step()
    val_err = position_error(predict(model, X_va), X_va).mean()
    if val_err < best_err:
        best_err, best_state = val_err, {k: v.clone() for k, v in model.state_dict().items()}
    if epoch % 15 == 0:
        print(f"epoch {epoch:2d}  val mean position error {val_err:.4f}")
model.load_state_dict(best_state)
```

Output:

```text
epoch 15  val mean position error 0.0218
epoch 30  val mean position error 0.0135
epoch 45  val mean position error 0.0110
epoch 60  val mean position error 0.0096
```

### 5.5 Evaluation and error analysis

```python
test_err = position_error(predict(model, X_te), X_te)
print(f"test position error: mean {test_err.mean():.4f}, 95th percentile {np.percentile(test_err, 95):.4f}, "
      f"max {test_err.max():.4f}")
log_run(config, {"val_err": round(float(best_err), 4), "test_err": round(float(test_err.mean()), 4)})

# where are the errors largest? bin by distance from the base
r = np.linalg.norm(X_te, axis=1)
bins = np.linspace(r.min(), r.max(), 6)
which = np.digitize(r, bins[1:-1])
for b in range(5):
    m = which == b
    print(f"reach {bins[b]:.2f}-{bins[b + 1]:.2f}: mean error {test_err[m].mean():.4f}  ({m.sum()} points)")
```

Output:

```text
test position error: mean 0.0090, 95th percentile 0.0210, max 0.0435
reach 0.21-0.52: mean error 0.0065  (315 points)
reach 0.52-0.84: mean error 0.0071  (293 points)
reach 0.84-1.16: mean error 0.0081  (289 points)
reach 1.16-1.48: mean error 0.0076  (366 points)
reach 1.48-1.80: mean error 0.0119  (737 points)
```

The model is about 50 times more accurate than the linear baseline (mean error 0.009 against 0.52, on an arm with a reach of 1.8). The error analysis shows **where** it struggles: the outermost ring, near full reach, has clearly the largest errors. There the arm is almost stretched out ($\theta_2 \to 0$), a **singular** configuration where the Jacobian loses rank and small changes in position need large changes in joint angles, exactly as kinematics theory predicts. Points there are also over-represented (737 of 2000), because many joint configurations land near the outer edge. Error analysis like this turns a single average score into knowledge about the problem, and suggests what to try next: more training data or a loss weighting near the boundary.

### 5.6 Check against the analytic answer

```python
def analytic_ik(X):
    x, y = X[:, 0], X[:, 1]
    c2 = (x ** 2 + y ** 2 - L1 ** 2 - L2 ** 2) / (2 * L1 * L2)
    t2 = np.arccos(np.clip(c2, -1, 1))                   # elbow-up: theta2 in (0, pi)
    t1 = np.arctan2(y, x) - np.arctan2(L2 * np.sin(t2), L1 + L2 * np.cos(t2))
    return np.column_stack([t1, t2])

exact_err = np.linalg.norm(forward_kinematics(analytic_ik(X_te)) - X_te, axis=1)
print(f"analytic IK position error: {exact_err.mean():.2e}")
```

Output:

```text
analytic IK position error: 7.37e-08
```

The analytic solution is exact (errors around $10^{-7}$ are float32 rounding). **When a reliable formula exists, use it.** Learned models earn their place when the formula doesn't exist or is too slow: complex mechanisms, flexible links, or a camera image as the input instead of $(x, y)$.

## 6. The project checklist

1. **Frame the problem.** What decision will the model support? What's the input, the output, and the metric that matches the real cost of mistakes (Stage 5)? What accuracy is needed to be useful?
2. **Get the data and look at it** (Stage 2). Plot it. Check for missing values, duplicates, label errors and leakage.
3. **Split before anything else.** By time for time series, by group for grouped data (Stage 5). Lock the test set away.
4. **Baseline.** A dummy model, then a simple model (linear or logistic). Every later model must beat these.
5. **Iterate on features and models** with cross-validation or a validation set, logging every run (§4).
6. **Error analysis.** Look at the worst predictions. Are they mislabelled, ambiguous, or a pattern the model can't see? This tells you what to try next, better than blind tuning.
7. **Tune** the best one or two candidates (Stage 5).
8. **Final test** on the locked test set, once. Report it with its uncertainty.
9. **Save** the full pipeline (preprocessing plus model), its config and the library versions.
10. **Monitor after deployment.** Data drifts (Stage 11's drift example); performance degrades. Retrain when it does.

## 7. Project ideas

Pick one, apply the checklist, and write a README with your results. Datasets marked "bundled" ship with scikit-learn; the others need a download.

| Project | Data | Main stages used |
| --- | --- | --- |
| Predict house prices, with error analysis by region | California housing (`fetch_california_housing`, a one-time download) | 2, 3, 5, 6 |
| Diagnose tumours with a tuned threshold for high recall | Breast cancer (bundled) | 5, 6 |
| Segment wines without labels, then check clusters against the labels | Wine (bundled) | 7 |
| Classify handwritten digits: MLP versus CNN versus SVM | Digits (bundled) | 6, 9, 10 |
| Learn the IK of a 3-link planar arm (now redundant: which solution should it learn?) | Generated by your own forward kinematics | 8, 9, §5 |
| Learn a pendulum's dynamics from simulated trajectories and roll out predictions | Simulate with NumPy | 9, 11 |
| Detect faults in simulated motor-current signals | Simulate normal and faulty signals | 7 (Isolation Forest), 11 |
| Recognize human activities from phone accelerometer data | UCI HAR dataset (download) | 6, 11 |
| Classify images of your own objects with transfer learning | Your own photos in class folders | 10 |

## 8. Where to go next

- **More data and models:** Kaggle competitions and their public notebooks are excellent practice for the full checklist.
- **Gradient boosting libraries:** XGBoost and LightGBM, for tabular data.
- **Bigger deep learning:** `torchvision` for images, transformers (the Hugging Face `transformers` library) for text and sequences.
- **Reinforcement learning** for robot control: Gymnasium environments with PyTorch.
- **Theory:** the [For Exams](/courses/Machine%20Learning/For%20Exams/Introduction_to_Machine_Learning/) notes, and the Géron book in the course folder for a long-form treatment.

**Back to:** [the ML Coding Path overview](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/).
