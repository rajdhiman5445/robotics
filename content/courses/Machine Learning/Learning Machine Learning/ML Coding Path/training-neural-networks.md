---
title: "Stage 9: Training Neural Networks Properly"
description: Datasets and DataLoaders, a reusable training loop with validation, optimizers, learning-rate schedules, dropout, batch normalization, weight decay, early stopping, checkpoints and a debugging checklist.
order: 9
tags:
  - machine-learning
  - python
  - pytorch
  - deep-learning
---

## 1. From toy loops to a real training setup

Stage 8's loops pushed the whole dataset through the model at once and never checked validation performance. Real training needs:

- **Mini-batches**, served by a `DataLoader`.
- A **validation set** checked every epoch, to catch overfitting.
- **Regularization** (dropout, weight decay) and **early stopping**.
- Sensible **optimizers** and **learning-rate schedules**.

We'll build all of this on the **digits** dataset (1797 images of $8 \times 8$ pixels, ten classes), which ships with scikit-learn, so everything runs offline in seconds.

Theory background: [backpropagation and training](/courses/Machine%20Learning/For%20Exams/Backpropagation_and_Neural_Network_Training/) and [deep networks](/courses/Machine%20Learning/For%20Exams/Deep_Neural_Networks_CNNs_and_RNNs/).

## 2. Data: Dataset and DataLoader

```python
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import TensorDataset, DataLoader
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

torch.manual_seed(0)
digits = load_digits()
X = digits.data.astype(np.float32) / 16.0         # pixel values 0..16 -> 0..1
y = digits.target.astype(np.int64)

X_trval, X_test, y_trval, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)
X_train, X_val, y_train, y_val = train_test_split(X_trval, y_trval, test_size=0.2,
                                                  stratify=y_trval, random_state=0)

train_ds = TensorDataset(torch.from_numpy(X_train), torch.from_numpy(y_train))
val_ds = TensorDataset(torch.from_numpy(X_val), torch.from_numpy(y_val))
test_ds = TensorDataset(torch.from_numpy(X_test), torch.from_numpy(y_test))

train_loader = DataLoader(train_ds, batch_size=64, shuffle=True)    # reshuffle every epoch
val_loader = DataLoader(val_ds, batch_size=256)
test_loader = DataLoader(test_ds, batch_size=256)

xb, yb = next(iter(train_loader))
print(len(train_ds), len(val_ds), len(test_ds), "| one batch:", xb.shape, yb.shape)
```

Output:

```text
1149 288 360 | one batch: torch.Size([64, 64]) torch.Size([64])
```

- A **Dataset** answers two questions: how many examples (`len`), and what is example `i` (`ds[i]`).
- A **DataLoader** batches and shuffles a Dataset. Shuffle the training data only.

For data that doesn't fit in memory (folders of images, log files), write your own Dataset class:

```python
from torch.utils.data import Dataset

class ArrayDataset(Dataset):
    """Same as TensorDataset, written out to show the interface."""
    def __init__(self, X, y, transform=None):
        self.X, self.y, self.transform = X, y, transform

    def __len__(self):
        return len(self.X)

    def __getitem__(self, i):
        x = torch.from_numpy(self.X[i])
        if self.transform:
            x = self.transform(x)          # e.g. random noise for augmentation
        return x, torch.tensor(self.y[i])

ds = ArrayDataset(X_train, y_train)
print(len(ds), ds[0][0].shape, ds[0][1])
```

Output:

```text
1149 torch.Size([64]) tensor(8)
```

`__getitem__` is where you'd load an image from disk or apply random augmentation, one example at a time.

## 3. A reusable training loop

Write these two functions once and reuse them for every model in the rest of this path:

```python
def run_epoch(model, loader, loss_fn, optimizer=None):
    """One pass over loader. Trains if an optimizer is given, otherwise evaluates."""
    training = optimizer is not None
    model.train(training)                          # sets dropout / batchnorm mode
    total_loss, correct, count = 0.0, 0, 0
    with torch.set_grad_enabled(training):
        for xb, yb in loader:
            logits = model(xb)
            loss = loss_fn(logits, yb)
            if training:
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
            total_loss += loss.item() * len(yb)
            correct += (logits.argmax(dim=1) == yb).sum().item()
            count += len(yb)
    return total_loss / count, correct / count


def fit(model, train_loader, val_loader, optimizer, epochs, scheduler=None,
        patience=None, verbose_every=10):
    loss_fn = nn.CrossEntropyLoss()
    history = {"train_loss": [], "val_loss": [], "val_acc": []}
    best_val, best_state, bad_epochs = float("inf"), None, 0
    for epoch in range(1, epochs + 1):
        tr_loss, _ = run_epoch(model, train_loader, loss_fn, optimizer)
        va_loss, va_acc = run_epoch(model, val_loader, loss_fn)
        if scheduler is not None:
            scheduler.step()
        history["train_loss"].append(tr_loss)
        history["val_loss"].append(va_loss)
        history["val_acc"].append(va_acc)
        if verbose_every and epoch % verbose_every == 0:
            print(f"epoch {epoch:3d}  train loss {tr_loss:.3f}  val loss {va_loss:.3f}  val acc {va_acc:.3f}")
        if va_loss < best_val:                     # remember the best weights
            best_val, bad_epochs = va_loss, 0
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
        else:
            bad_epochs += 1
            if patience is not None and bad_epochs >= patience:
                print(f"early stop at epoch {epoch} (best val loss {best_val:.3f})")
                break
    model.load_state_dict(best_state)              # restore the best epoch
    return history
```

Three design choices worth copying:

- **One function for training and evaluation**, so they compute metrics identically.
- `model.train(training)` switches dropout and batch norm into the right mode automatically.
- The loop keeps a copy of the **best** weights by validation loss and restores them at the end, so a model that overfits late isn't the one you keep.

## 4. A first MLP

```python
def make_mlp(hidden=128, dropout=0.0, batchnorm=False):
    layers, n_in = [], 64
    for _ in range(2):
        layers.append(nn.Linear(n_in, hidden))
        if batchnorm:
            layers.append(nn.BatchNorm1d(hidden))
        layers.append(nn.ReLU())
        if dropout:
            layers.append(nn.Dropout(dropout))
        n_in = hidden
    layers.append(nn.Linear(n_in, 10))
    return nn.Sequential(*layers)

torch.manual_seed(0)
model = make_mlp()
opt = torch.optim.Adam(model.parameters(), lr=1e-3)
hist = fit(model, train_loader, val_loader, opt, epochs=40)
```

Output:

```text
epoch  10  train loss 0.153  val loss 0.210  val acc 0.941
epoch  20  train loss 0.059  val loss 0.151  val acc 0.965
epoch  30  train loss 0.030  val loss 0.148  val acc 0.969
epoch  40  train loss 0.018  val loss 0.166  val acc 0.965
```

Evaluate on the test set exactly once, at the end:

```python
test_loss, test_acc = run_epoch(model, test_loader, nn.CrossEntropyLoss())
print(f"test accuracy {test_acc:.3f}")
```

Output:

```text
test accuracy 0.969
```

Always plot the learning curves:

```python
import matplotlib.pyplot as plt

fig, ax = plt.subplots(figsize=(5, 3.5))
ax.plot(hist["train_loss"], label="train")
ax.plot(hist["val_loss"], label="validation")
ax.set(xlabel="epoch", ylabel="cross-entropy loss")
ax.legend()
plt.show()
```

A validation loss that turns upward while training loss keeps falling is the classic overfitting signature (Stage 5).

## 5. Optimizers

```python
results = {}
for name, make_opt in [
    ("SGD lr=0.05", lambda p: torch.optim.SGD(p, lr=0.05)),
    ("SGD + momentum", lambda p: torch.optim.SGD(p, lr=0.05, momentum=0.9)),
    ("Adam lr=1e-3", lambda p: torch.optim.Adam(p, lr=1e-3)),
]:
    torch.manual_seed(0)
    m = make_mlp()
    h = fit(m, train_loader, val_loader, make_opt(m.parameters()), epochs=15, verbose_every=0)
    results[name] = h
    print(f"{name:15s} val loss after 5 epochs {h['val_loss'][4]:.3f}, after 15 {h['val_loss'][-1]:.3f}")
```

Output:

```text
SGD lr=0.05     val loss after 5 epochs 2.132, after 15 0.670
SGD + momentum  val loss after 5 epochs 0.263, after 15 0.183
Adam lr=1e-3    val loss after 5 epochs 0.361, after 15 0.157
```

| Optimizer | What it adds | Typical use |
| --- | --- | --- |
| `SGD` | Plain gradient steps | Baseline; needs a well-tuned learning rate |
| `SGD(momentum=0.9)` | Keeps a running "velocity", smoothing and accelerating steps | Strong for CNNs with a schedule |
| `Adam` | Per-parameter step sizes from running gradient statistics | The default first choice: `lr=1e-3` usually works |
| `AdamW` | Adam with correctly decoupled weight decay | The default when you also use weight decay |

**The learning rate is the most important hyperparameter.** If training doesn't work, try values 3–10 times higher and lower before changing anything else.

## 6. Learning-rate schedules

Large steps early make fast progress; small steps late settle into a good minimum. A **scheduler** changes the learning rate as training goes on:

```python
torch.manual_seed(0)
model = make_mlp()
opt = torch.optim.Adam(model.parameters(), lr=3e-3)
sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=30)   # smooth decay to ~0 over 30 epochs

lrs = []
for epoch in range(30):
    run_epoch(model, train_loader, nn.CrossEntropyLoss(), opt)
    lrs.append(opt.param_groups[0]["lr"])
    sched.step()                         # once per epoch, after the optimizer steps
print("learning rate at epochs 1, 10, 20, 30:", [f"{lrs[i]:.5f}" for i in (0, 9, 19, 29)])
print("val acc:", round(run_epoch(model, val_loader, nn.CrossEntropyLoss())[1], 3))
```

Output:

```text
learning rate at epochs 1, 10, 20, 30: ['0.00300', '0.00238', '0.00089', '0.00001']
val acc: 0.965
```

Common choices: `StepLR` (divide by 10 every N epochs), `CosineAnnealingLR`, `OneCycleLR` (warm up, then anneal; called every **batch**), and `ReduceLROnPlateau` (cut the rate when validation loss stalls; call `sched.step(val_loss)`).

## 7. Regularization

To make overfitting visible, train on only 300 examples with a large network:

```python
small_loader = DataLoader(torch.utils.data.Subset(train_ds, range(300)), batch_size=32, shuffle=True)

configs = {
    "plain": dict(),
    "dropout 0.3": dict(dropout=0.3),
    "batch norm": dict(batchnorm=True),
}
for name, kw in configs.items():
    torch.manual_seed(0)
    m = make_mlp(hidden=256, **kw)
    h = fit(m, small_loader, val_loader, torch.optim.Adam(m.parameters(), lr=1e-3),
            epochs=60, verbose_every=0)
    best = int(np.argmin(h["val_loss"]))
    print(f"{name:12s} best epoch {best + 1:2d}  val loss {h['val_loss'][best]:.3f}"
          f"  val acc {h['val_acc'][best]:.3f}  final train loss {h['train_loss'][-1]:.4f}")

torch.manual_seed(0)
m = make_mlp(hidden=256)
h = fit(m, small_loader, val_loader, torch.optim.AdamW(m.parameters(), lr=1e-3, weight_decay=0.05),
        epochs=60, verbose_every=0)
best = int(np.argmin(h["val_loss"]))
print(f"{'weight decay':12s} best epoch {best + 1:2d}  val loss {h['val_loss'][best]:.3f}"
      f"  val acc {h['val_acc'][best]:.3f}  final train loss {h['train_loss'][-1]:.4f}")
```

Output:

```text
plain        best epoch 29  val loss 0.221  val acc 0.931  final train loss 0.0042
dropout 0.3  best epoch 52  val loss 0.191  val acc 0.931  final train loss 0.0207
batch norm   best epoch 39  val loss 0.104  val acc 0.972  final train loss 0.0048
weight decay best epoch 29  val loss 0.220  val acc 0.931  final train loss 0.0049
```

| Technique | How | What it does |
| --- | --- | --- |
| **Dropout** | `nn.Dropout(p)` after activations | Randomly zeroes a fraction `p` of activations during training, so the network can't rely on any single unit |
| **Weight decay** | `AdamW(..., weight_decay=...)` | The L2 penalty from Stage 4: keeps weights small |
| **Batch normalization** | `nn.BatchNorm1d(n)` after a linear layer | Normalizes activations per batch; mainly speeds up and stabilizes training, with a mild regularizing effect |
| **Early stopping** | `patience` in `fit` | Stops when validation loss stops improving |
| **More data / augmentation** | Your Dataset | Usually the most effective of all |

What the numbers say for this problem:

- **Plain:** training loss reaches almost 0 (memorized) while validation loss bottoms out early, at epoch 29.
- **Dropout:** training loss stays higher (it's harder to memorize with units randomly switched off), and validation loss improves. The best epoch also moves later, because the model overfits more slowly.
- **Batch norm:** the clear winner here, at 97% validation accuracy.
- **Weight decay:** almost no effect, even when tried at much larger values (up to 2.0). This is common with Adam-style optimizers on small networks.

**The effect of each regularizer depends on the problem.** Don't assume: measure, exactly as done here.

Dropout and batch norm behave **differently in training and evaluation** mode, which is why `model.train()` and `model.eval()` matter. Forgetting `eval()` gives noisy, worse predictions at test time.

### 7.1 Early stopping in action

```python
torch.manual_seed(0)
m = make_mlp(hidden=256)
h = fit(m, small_loader, val_loader, torch.optim.Adam(m.parameters(), lr=1e-3),
        epochs=200, patience=10, verbose_every=0)
print("epochs actually run:", len(h["val_loss"]))
```

Output:

```text
early stop at epoch 39 (best val loss 0.221)
epochs actually run: 39
```

## 8. Saving and loading

Save the **state dict** (the weights), not the whole model object:

```python
import os

os.makedirs("checkpoints", exist_ok=True)
torch.save({"model": model.state_dict(), "optimizer": opt.state_dict(), "epoch": 30},
           "checkpoints/digits_mlp.pt")

restored = make_mlp()                                  # rebuild the same architecture
ckpt = torch.load("checkpoints/digits_mlp.pt")
restored.load_state_dict(ckpt["model"])
restored.eval()
with torch.no_grad():
    same = torch.equal(restored(test_ds.tensors[0]).argmax(1), model.eval()(test_ds.tensors[0]).argmax(1))
print("restored model gives identical predictions:", same)
```

Output:

```text
restored model gives identical predictions: True
```

Saving the optimizer state too lets you **resume** training exactly where it stopped.

## 9. When training goes wrong: a checklist

1. **Overfit one batch first.** A correct model and loop can drive the loss on a single small batch to almost 0. If yours can't, there's a bug, and more data won't help.
2. **Check the starting loss.** For $C$ balanced classes, an untrained network's cross-entropy should be about $\ln C$ (2.30 for 10 classes). Much higher means badly scaled inputs or weights.
3. **Loss is `nan`:** the learning rate is too high, or there's a `log(0)` or division by zero. Lower the rate; check the inputs for NaN.
4. **Loss doesn't move:** the learning rate is too low, you forgot `optimizer.step()` or `zero_grad()`, or the optimizer got the wrong parameters.
5. **Shapes and dtypes:** labels must be `int64` of shape `(batch,)` for `CrossEntropyLoss`; inputs `float32`.
6. **Train great, test terrible:** overfitting, or leakage between splits, or forgetting `model.eval()`.

Checks 1 and 2 in code:

```python
torch.manual_seed(0)
m = make_mlp()
loss_fn = nn.CrossEntropyLoss()
xb, yb = next(iter(train_loader))
print("initial loss:", round(loss_fn(m(xb), yb).item(), 3), " ln(10) =", round(np.log(10), 3))

opt = torch.optim.Adam(m.parameters(), lr=1e-3)
for step in range(200):
    loss = loss_fn(m(xb), yb)
    opt.zero_grad(); loss.backward(); opt.step()
print("loss after overfitting one batch:", round(loss.item(), 4))
```

Output:

```text
initial loss: 2.31  ln(10) = 2.303
loss after overfitting one batch: 0.0038
```

## 10. Exercises

**1.** Run a quick learning-rate sweep for Adam on the digits MLP: train for 10 epochs with each of `1e-4, 1e-3, 1e-2, 1e-1` and print the final validation accuracy. Which is best, and what happens at `1e-1`?

<details>
<summary>Solution</summary>

Too small learns slowly in 10 epochs; too large is unstable. The best is usually around `1e-3` to `1e-2`.

```python
for lr in [1e-4, 1e-3, 1e-2, 1e-1]:
    torch.manual_seed(0)
    m = make_mlp()
    h = fit(m, train_loader, val_loader, torch.optim.Adam(m.parameters(), lr=lr),
            epochs=10, verbose_every=0)
    print(f"lr={lr:g}: final val acc {h['val_acc'][-1]:.3f}")
```

</details>

**2.** Try **data augmentation** with `ArrayDataset`'s `transform`. Compare three transforms on the 300-example subset: none, small Gaussian noise (std 0.05), and a random one-pixel shift (`torch.roll` on the $8 \times 8$ view). Which helps?

<details>
<summary>Solution</summary>

```python
def add_noise(x):
    return x + 0.05 * torch.randn_like(x)

def shift_one_pixel(x):
    img = x.view(8, 8)
    shift = tuple(np.random.randint(-1, 2, size=2))
    return torch.roll(img, shifts=shift, dims=(0, 1)).reshape(64)

np.random.seed(0)
for name, tf in [("none", None), ("noise", add_noise), ("shift", shift_one_pixel)]:
    torch.manual_seed(0)
    loader = DataLoader(ArrayDataset(X_train[:300], y_train[:300], transform=tf),
                        batch_size=32, shuffle=True)
    m = make_mlp(hidden=256)
    h = fit(m, loader, val_loader, torch.optim.Adam(m.parameters(), lr=1e-3),
            epochs=60, verbose_every=0)
    print(f"{name:6s} best val acc {max(h['val_acc']):.3f}")
```

Noise helps slightly (about 0.934 to 0.941), but the shift **hurts** (about 0.92). On an $8 \times 8$ image a one-pixel shift is 12% of the width, `torch.roll` wraps pixels around to the opposite edge, and the digits in this dataset are already centred, so shifted images don't look like real test images. **An augmentation must produce examples that look like real data with the same label.** On full-size photos, small shifts and flips are among the most effective augmentations.

</details>

**3.** Use `ReduceLROnPlateau` instead of cosine annealing. It needs the validation loss: modify a copy of the loop to call `sched.step(va_loss)`, and print the learning rate whenever it changes.

<details>
<summary>Solution</summary>

```python
torch.manual_seed(0)
m = make_mlp()
opt = torch.optim.Adam(m.parameters(), lr=3e-3)
sched = torch.optim.lr_scheduler.ReduceLROnPlateau(opt, factor=0.3, patience=3)
loss_fn = nn.CrossEntropyLoss()
last_lr = opt.param_groups[0]["lr"]
for epoch in range(1, 41):
    run_epoch(m, train_loader, loss_fn, opt)
    va_loss, va_acc = run_epoch(m, val_loader, loss_fn)
    sched.step(va_loss)
    lr = opt.param_groups[0]["lr"]
    if lr != last_lr:
        print(f"epoch {epoch}: lr {last_lr:.2e} -> {lr:.2e}")
        last_lr = lr
print("final val acc:", round(va_acc, 3))
```

</details>

## 11. Cheat sheet

| Task | Code |
| --- | --- |
| Wrap arrays | `TensorDataset(torch.from_numpy(X), torch.from_numpy(y))` |
| Batches | `DataLoader(ds, batch_size=64, shuffle=True)` |
| Custom data | subclass `Dataset` with `__len__` and `__getitem__` |
| Modes | `model.train()`, `model.eval()` |
| Default optimizer | `torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-2)` |
| Schedules | `CosineAnnealingLR(opt, T_max)`, `ReduceLROnPlateau(opt)`, `OneCycleLR` |
| Regularize | `nn.Dropout(p)`, `weight_decay=...`, early stopping |
| Normalize activations | `nn.BatchNorm1d(n)` (MLP), `nn.BatchNorm2d(c)` (CNN) |
| Save | `torch.save(model.state_dict(), path)` |
| Load | `model.load_state_dict(torch.load(path))` |
| Sanity checks | initial loss about ln C; overfit one batch |

**Next:** [Stage 10: Convolutional networks](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/cnns-in-pytorch/).
