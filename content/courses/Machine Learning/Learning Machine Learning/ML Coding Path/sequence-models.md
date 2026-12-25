---
title: "Stage 11: Sequence Models (RNNs and LSTMs)"
description: Forecasting a time series with PyTorch - sliding windows, chronological splits, naive baselines, an MLP, RNN, LSTM and GRU, multi-step forecasts, and a sequence-classification exercise.
order: 11
tags:
  - machine-learning
  - python
  - pytorch
  - deep-learning
  - rnn
  - time-series
---

## 1. Data with an order

Sensor readings, joint angles, audio and text are **sequences**: the order of the values carries information. This stage uses a time series to teach the coding patterns that apply to all of them:

- Turning a long series into training examples with **sliding windows**.
- Splitting **by time**, never randomly.
- Beating a **naive baseline** before celebrating.
- Recurrent layers (`nn.RNN`, `nn.LSTM`, `nn.GRU`) and their tensor shapes.

Theory background: [deep networks, CNNs and RNNs](/courses/Machine%20Learning/For%20Exams/Deep_Neural_Networks_CNNs_and_RNNs/).

## 2. A synthetic signal

Imagine a sensor that records a daily cycle plus a faster vibration, a slow drift and noise:

```python
import numpy as np
import torch
import torch.nn as nn
import matplotlib.pyplot as plt

rng = np.random.default_rng(0)
t = np.arange(3000)
series = (np.sin(2 * np.pi * t / 50)            # slow cycle, period 50 steps
          + 0.5 * np.sin(2 * np.pi * t / 13)    # faster cycle, period 13
          + 0.0005 * t                          # slow drift
          + 0.2 * rng.normal(size=t.size)).astype(np.float32)

fig, ax = plt.subplots(figsize=(8, 2.5))
ax.plot(t[:300], series[:300])
ax.set(xlabel="time step", title="First 300 steps")
plt.show()
print(series.shape)
```

Output:

```text
(3000,)
```

## 3. Splitting by time and scaling

The future must never leak into training, so split **chronologically**: first 70% for training, next 15% for validation, last 15% for testing. Then scale using **training statistics only**.

```python
n = len(series)
train_end, val_end = int(0.7 * n), int(0.85 * n)
mu, sd = series[:train_end].mean(), series[:train_end].std()
scaled = (series - mu) / sd

def make_windows(s, window, horizon=1):
    """Inputs: `window` past values. Target: the value `horizon` steps after the window."""
    X, y = [], []
    for i in range(len(s) - window - horizon + 1):
        X.append(s[i:i + window])
        y.append(s[i + window + horizon - 1])
    return np.array(X), np.array(y)

WINDOW = 30
def windows_for(start, end):
    # include the WINDOW values before `start`, so the first target is the first value of the split
    return make_windows(scaled[max(0, start - WINDOW):end], WINDOW)

X_train, y_train = windows_for(0, train_end)
X_val, y_val = windows_for(train_end, val_end)
X_test, y_test = windows_for(val_end, n)
print(X_train.shape, X_val.shape, X_test.shape)
```

Output:

```text
(2070, 30) (450, 30) (450, 30)
```

Each row of `X_train` is 30 consecutive values; the matching `y_train` is the value that comes next. Look at a tiny example to be sure:

```python
Xs, ys = make_windows(np.arange(8), window=3)
for a, b in zip(Xs, ys):
    print(a, "->", b)
```

Output:

```text
[0 1 2] -> 3
[1 2 3] -> 4
[2 3 4] -> 5
[3 4 5] -> 6
[4 5 6] -> 7
```

## 4. Baselines first

Any model must beat these two simple forecasts to be worth anything:

```python
def mae(a, b):
    return float(np.mean(np.abs(a - b)))

last_value = X_test[:, -1]                      # tomorrow = today
print("naive (last value) test MAE:", round(mae(last_value, y_test), 4))

from sklearn.linear_model import Ridge
lin = Ridge(alpha=1.0).fit(X_train, y_train)    # a linear model on the window
print("linear on window   test MAE:", round(mae(lin.predict(X_test), y_test), 4))
```

Output:

```text
naive (last value) test MAE: 0.3084
linear on window   test MAE: 0.2172
```

These numbers are in **scaled** units; multiply by `sd` to get the original units. A linear model on lagged values (an autoregressive model) is already strong for smooth periodic signals. Remember it when the neural network results come in.

## 5. Recurrent layers and their shapes

A recurrent layer reads a sequence one step at a time, updating a **hidden state** $h_t$ that summarizes everything seen so far:

$$
h_t = \tanh\left(W_x x_t + W_h h_{t-1} + b\right).
$$

**LSTMs** and **GRUs** add gates that control what to remember and forget, which makes long sequences much easier to learn than with the plain RNN.

```python
lstm = nn.LSTM(input_size=1, hidden_size=32, num_layers=1, batch_first=True)
x = torch.randn(16, 30, 1)                      # (batch, time steps, features per step)
out, (h_n, c_n) = lstm(x)
print("out:", tuple(out.shape), " h_n:", tuple(h_n.shape), " c_n:", tuple(c_n.shape))
print("last time step of out equals h_n:", torch.allclose(out[:, -1], h_n[0]))
```

Output:

```text
out: (16, 30, 32)  h_n: (1, 16, 32)  c_n: (1, 16, 32)
last time step of out equals h_n: True
```

| Tensor | Shape (with `batch_first=True`) | Meaning |
| --- | --- | --- |
| input | `(batch, seq_len, input_size)` | One feature vector per time step |
| `out` | `(batch, seq_len, hidden_size)` | The hidden state at **every** step |
| `h_n` | `(num_layers, batch, hidden_size)` | The **final** hidden state of each layer |
| `c_n` (LSTM only) | `(num_layers, batch, hidden_size)` | The final cell state |

> **Common bug:** forgetting `batch_first=True`. The default layout is `(seq_len, batch, features)`, and a batch-first tensor is silently read the wrong way round.

## 6. Training MLP, RNN, LSTM and GRU forecasters

All four models take a window of shape `(batch, 30, 1)` and predict one number.

```python
from torch.utils.data import TensorDataset, DataLoader

def to_loader(X, y, shuffle):
    ds = TensorDataset(torch.from_numpy(X).float().unsqueeze(-1),   # (N, 30, 1)
                       torch.from_numpy(y).float())
    return DataLoader(ds, batch_size=64, shuffle=shuffle)

train_loader = to_loader(X_train, y_train, shuffle=True)  # shuffling windows is fine: each is self-contained
val_loader = to_loader(X_val, y_val, shuffle=False)
test_loader = to_loader(X_test, y_test, shuffle=False)

class RecurrentForecaster(nn.Module):
    def __init__(self, cell="lstm", hidden=32):
        super().__init__()
        rnn_cls = {"rnn": nn.RNN, "lstm": nn.LSTM, "gru": nn.GRU}[cell]
        self.rnn = rnn_cls(input_size=1, hidden_size=hidden, batch_first=True)
        self.out = nn.Linear(hidden, 1)

    def forward(self, x):
        seq_out, _ = self.rnn(x)
        return self.out(seq_out[:, -1]).squeeze(-1)      # use the last time step

class MLPForecaster(nn.Module):
    def __init__(self, window=WINDOW, hidden=64):
        super().__init__()
        self.net = nn.Sequential(nn.Flatten(), nn.Linear(window, hidden), nn.ReLU(), nn.Linear(hidden, 1))

    def forward(self, x):
        return self.net(x).squeeze(-1)

def evaluate(model, loader):
    model.eval()
    with torch.no_grad():
        errs = [torch.abs(model(xb) - yb) for xb, yb in loader]
    return torch.cat(errs).mean().item()

def train_forecaster(model, train_loader, val_loader, epochs=30, lr=3e-3):
    opt = torch.optim.Adam(model.parameters(), lr=lr)
    loss_fn = nn.MSELoss()
    best, best_state = float("inf"), None
    for epoch in range(epochs):
        model.train()
        for xb, yb in train_loader:
            loss = loss_fn(model(xb), yb)
            opt.zero_grad()
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)   # guards against exploding gradients
            opt.step()
        val_mae = evaluate(model, val_loader)
        if val_mae < best:
            best, best_state = val_mae, {k: v.clone() for k, v in model.state_dict().items()}
    model.load_state_dict(best_state)
    return best

results = {}
for name, make in [("MLP", MLPForecaster), ("RNN", lambda: RecurrentForecaster("rnn")),
                   ("LSTM", lambda: RecurrentForecaster("lstm")), ("GRU", lambda: RecurrentForecaster("gru"))]:
    torch.manual_seed(0)
    model = make()
    val_mae = train_forecaster(model, train_loader, val_loader)
    results[name] = model
    print(f"{name:5s} val MAE {val_mae:.4f}   test MAE {evaluate(model, test_loader):.4f}")
```

Output:

```text
MLP   val MAE 0.2098   test MAE 0.2210
RNN   val MAE 0.2271   test MAE 0.2411
LSTM  val MAE 0.2196   test MAE 0.2405
GRU   val MAE 0.2153   test MAE 0.2345
```

`clip_grad_norm_` rescales the gradients whenever their total size exceeds `max_norm`. Recurrent networks multiply by the same weights at every step, so their gradients can explode; clipping is standard practice for them.

Now compare with the baselines in §4. Every model beats the naive forecast (0.308), but **none of the neural networks beats the plain linear model** (0.217), and the recurrent ones are slightly worse than the MLP. Two reasons:

- **The noise floor.** The added noise has a standard deviation of 0.2, which is 0.23 in scaled units, and the mean absolute value of such noise is about 0.18. No model can predict the noise, so every model here is already close to the best possible score.
- **Drift and extrapolation.** Because of the slow upward drift, the test period reaches values (up to 3.2 in scaled units) that never occurred in training (maximum 2.6). Linear models extrapolate naturally; neural networks with saturating units such as the LSTM's `tanh` handle unseen ranges poorly. This is also why every model scores worse on test than on validation. The standard fix is to model **differences** (`s[t] - s[t-1]`) or remove the trend before training.

**Neural sequence models pay off with long-range structure, many input features, or many related series**, not on a single clean periodic signal. Always run the baselines.

## 7. Forecasting several steps ahead

To forecast 50 steps into the future, feed each prediction back in as the newest input. This is **autoregressive** (recursive) forecasting:

```python
def forecast(model, history, steps):
    model.eval()
    window = list(history[-WINDOW:])
    preds = []
    with torch.no_grad():
        for _ in range(steps):
            x = torch.tensor(window[-WINDOW:], dtype=torch.float32).reshape(1, WINDOW, 1)
            nxt = model(x).item()
            preds.append(nxt)
            window.append(nxt)                  # the prediction becomes an input
    return np.array(preds)

start = val_end                                 # forecast from the start of the test period
preds = forecast(results["LSTM"], scaled[:start], steps=50)
truth = scaled[start:start + 50]
for h in [1, 10, 25, 50]:
    print(f"horizon {h:2d}: MAE so far {mae(preds[:h], truth[:h]):.3f}")

fig, ax = plt.subplots(figsize=(8, 3))
ax.plot(range(start - 100, start + 50), scaled[start - 100:start + 50], color="gray", label="actual")
ax.plot(range(start, start + 50), preds, label="LSTM 50-step forecast")
ax.axvline(start, ls="--", color="k")
ax.legend()
plt.show()
```

Output:

```text
horizon  1: MAE so far 0.093
horizon 10: MAE so far 0.175
horizon 25: MAE so far 0.737
horizon 50: MAE so far 0.694
```

Errors grow quickly with the horizon (from about 0.09 for one step to about 0.7 over 25 or more steps), because each step's error becomes part of the next step's input and the errors compound. The forecast is also smooth: the model predicts the expected value and can't know the future noise. The alternative is a **direct** strategy: train a model whose output is all 50 future values at once (`nn.Linear(hidden, 50)`).

## 8. Exercises

**1.** Rerun the LSTM with windows of 10 and 60 steps (rebuild the windows and loaders). How does the window length change the test MAE? Remember that the slow cycle has a period of 50.

<details>
<summary>Solution</summary>

A 10-step window is clearly worse (it sees only a fifth of the slow cycle); 30 and 60 steps perform about the same, so the extra context beyond 30 steps adds little here. Rebuilding everything from a function keeps this tidy.

```python
def loaders_for_window(w):
    def split(start, end, shuffle):
        return to_loader(*make_windows(scaled[max(0, start - w):end], w), shuffle=shuffle)
    return split(0, train_end, True), split(train_end, val_end, False), split(val_end, n, False)

for w in [10, 30, 60]:
    tl, vl, te = loaders_for_window(w)
    torch.manual_seed(0)
    m = RecurrentForecaster("lstm")
    train_forecaster(m, tl, vl, epochs=20)
    print(f"window {w}: test MAE {evaluate(m, te):.4f}")
```

</details>

**2.** Sequence **classification**: generate 1000 short noisy signals of length 40 that are either a sine wave or a square wave with a random period and phase, and train a GRU to tell them apart. Report the test accuracy.

<details>
<summary>Solution</summary>

The only changes from forecasting are the targets (class indices) and the loss (`CrossEntropyLoss` on 2 logits). The GRU separates the two shapes perfectly (test accuracy 1.0) even with the noise; try raising the noise level to make the task harder.

```python
rng = np.random.default_rng(1)
def make_signal(kind):
    period = rng.uniform(8, 20)
    phase = rng.uniform(0, 2 * np.pi)
    s = np.sin(2 * np.pi * np.arange(40) / period + phase)
    if kind == 1:
        s = np.sign(s)                          # square wave
    return (s + 0.3 * rng.normal(size=40)).astype(np.float32)

labels = rng.integers(0, 2, 1000)
signals = np.stack([make_signal(k) for k in labels])
Xs = torch.from_numpy(signals).unsqueeze(-1)    # (1000, 40, 1)
ys = torch.from_numpy(labels).long()

class GRUClassifier(nn.Module):
    def __init__(self):
        super().__init__()
        self.gru = nn.GRU(1, 32, batch_first=True)
        self.head = nn.Linear(32, 2)
    def forward(self, x):
        _, h = self.gru(x)
        return self.head(h[-1])                 # final hidden state of the last layer

torch.manual_seed(0)
clf = GRUClassifier()
opt = torch.optim.Adam(clf.parameters(), lr=3e-3)
loader = DataLoader(TensorDataset(Xs[:800], ys[:800]), batch_size=64, shuffle=True)
for epoch in range(20):
    for xb, yb in loader:
        loss = nn.functional.cross_entropy(clf(xb), yb)
        opt.zero_grad(); loss.backward(); opt.step()
clf.eval()
with torch.no_grad():
    acc = (clf(Xs[800:]).argmax(1) == ys[800:]).float().mean().item()
print("test accuracy:", round(acc, 3))
```

</details>

**3.** Make the LSTM forecaster use **two input features** per time step: the signal and a "time of cycle" feature, $\sin(2\pi t / 50)$. What has to change in the model and data shapes?

<details>
<summary>Solution</summary>

Each window becomes `(30, 2)` instead of `(30, 1)`, and the LSTM's `input_size` becomes 2. Everything else (the loop, the loss, the head) stays the same.

```python
phase_feat = np.sin(2 * np.pi * t / 50).astype(np.float32)
both = np.stack([scaled, phase_feat], axis=1)            # (3000, 2)

def windows2(start, end, window=30):
    seg = both[max(0, start - window):end]
    X = np.stack([seg[i:i + window] for i in range(len(seg) - window)])
    y = seg[window:, 0]                                   # predict the signal only
    return torch.from_numpy(X), torch.from_numpy(y)

Xtr2, ytr2 = windows2(0, train_end)
print("input batch shape:", tuple(Xtr2[:64].shape))
lstm2 = nn.LSTM(input_size=2, hidden_size=32, batch_first=True)
out, _ = lstm2(Xtr2[:64])
print("LSTM output shape:", tuple(out.shape))
```

</details>

## 9. Cheat sheet

| Task | Code |
| --- | --- |
| Split time series | by index: `s[:train_end]`, `s[train_end:val_end]`, ... |
| Scale | with training mean and std only |
| Windows | inputs `s[i:i+W]`, target `s[i+W]` |
| Recurrent layer | `nn.LSTM(input_size, hidden_size, batch_first=True)` |
| Input shape | `(batch, seq_len, features)` |
| Use the last step | `out[:, -1]` or `h_n[-1]` |
| Gradient clipping | `nn.utils.clip_grad_norm_(model.parameters(), 1.0)` |
| Multi-step forecast | feed predictions back in (recursive), or predict all steps at once (direct) |
| Baselines | last value; linear model on the window |

**Next:** [Stage 12: ML projects in practice](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/ml-projects-in-practice/).
