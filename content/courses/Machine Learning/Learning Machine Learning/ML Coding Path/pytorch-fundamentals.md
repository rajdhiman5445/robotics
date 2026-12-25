---
title: "Stage 8: PyTorch Fundamentals"
description: Tensors, autograd, nn.Module, loss functions, optimizers and the training loop, building up from a NumPy-style model to idiomatic PyTorch.
order: 8
tags:
  - machine-learning
  - python
  - pytorch
  - deep-learning
---

## 1. Why PyTorch

In Stage 4 you computed gradients by hand. That's fine for linear models, but a neural network has millions of parameters and many layers. **PyTorch** gives you three things:

1. **Tensors:** NumPy-like arrays that can also run on a GPU.
2. **Autograd:** it records the operations you perform and computes all gradients automatically.
3. **Building blocks:** layers, loss functions, optimizers and data loaders.

The training loop stays exactly the one from Stage 4: predict, compute the loss, compute gradients, step. Install the CPU build with `pip install torch`; everything in this path runs on a laptop CPU.

Theory background: [neural networks](/courses/Machine%20Learning/For%20Exams/Neural_Networks/) and [backpropagation](/courses/Machine%20Learning/For%20Exams/Backpropagation_and_Neural_Network_Training/).

## 2. Tensors

### 2.1 Creating tensors

```python
import numpy as np
import torch

print(torch.__version__)
a = torch.tensor([[1.0, 2.0], [3.0, 4.0]])
print(a, a.shape, a.dtype)
print(torch.zeros(2, 3))
print(torch.arange(6).reshape(2, 3))
torch.manual_seed(0)                 # reproducible random numbers
print(torch.randn(2, 2))
```

Output:

```text
2.16.0+cpu
tensor([[1., 2.],
        [3., 4.]]) torch.Size([2, 2]) torch.float32
tensor([[0., 0., 0.],
        [0., 0., 0.]])
tensor([[0, 1, 2],
        [3, 4, 5]])
tensor([[ 1.5410, -0.2934],
        [-2.1788,  0.5684]])
```

Almost everything you learned in Stage 1 carries over: indexing, slicing, broadcasting, `reshape`, reductions with `dim=` (PyTorch's name for `axis=`), and `@` for matrix multiplication.

```python
x = torch.arange(12, dtype=torch.float32).reshape(3, 4)
print(x[:, 1])                       # a column
print(x.mean(dim=0))                 # mean of each column
print(x - x.mean(dim=0))             # broadcasting
print((x @ x.T).shape)
```

Output:

```text
tensor([1., 5., 9.])
tensor([4., 5., 6., 7.])
tensor([[-4., -4., -4., -4.],
        [ 0.,  0.,  0.,  0.],
        [ 4.,  4.,  4.,  4.]])
torch.Size([3, 3])
```

### 2.2 Data types: the most common source of errors

```python
from_numpy = torch.from_numpy(np.array([1.5, 2.5]))
print(from_numpy.dtype)              # NumPy defaults to float64
print(from_numpy.float().dtype)      # neural networks use float32
labels = torch.tensor([0, 2, 1])
print(labels.dtype)                  # class labels must be integers (int64)
```

Output:

```text
torch.float64
torch.float32
torch.int64
```

| Use | dtype | Convert with |
| --- | --- | --- |
| Inputs, weights, regression targets | `torch.float32` | `.float()` |
| Class labels for `CrossEntropyLoss` | `torch.int64` (long) | `.long()` |
| Masks | `torch.bool` | `x > 0` |

A NumPy array converts with `torch.from_numpy(arr)` (shares memory) or `torch.tensor(arr)` (copies). Convert back with `t.numpy()`, or `t.detach().numpy()` if the tensor tracks gradients.

### 2.3 Devices

```python
device = "cuda" if torch.cuda.is_available() else "cpu"
print("using", device)
t = torch.ones(3, device=device)     # create on the device
t = t.to(device)                     # or move it there
```

Output:

```text
using cpu
```

The model and its data must be on the same device. Writing `device` once and using `.to(device)` everywhere makes the same code run on CPU or GPU.

## 3. Autograd

Mark a tensor with `requires_grad=True` and PyTorch records every operation applied to it. Calling `.backward()` on a scalar result fills in `.grad` for every recorded input.

```python
w = torch.tensor(3.0, requires_grad=True)
loss = (2 * w - 4) ** 2              # L(w) = (2w - 4)^2
loss.backward()
print("loss:", loss.item(), " dL/dw:", w.grad.item())   # by hand: 2 * (2w - 4) * 2 = 8
```

Output:

```text
loss: 4.0  dL/dw: 8.0
```

By hand, $\frac{dL}{dw} = 2(2w - 4)\cdot 2 = 8$ at $w = 3$, matching autograd. It works through any chain of operations: this is backpropagation, done for you.

Two rules that trip everyone up:

```python
w = torch.tensor(3.0, requires_grad=True)
for step in range(2):
    loss = (2 * w - 4) ** 2
    loss.backward()
    print("step", step, "grad:", w.grad.item())     # 8, then 16: gradients ACCUMULATE
w.grad.zero_()                                       # so reset them every step

with torch.no_grad():                                # don't record: for updates and evaluation
    w -= 0.1 * 8
print("updated w:", round(w.item(), 3))
```

Output:

```text
step 0 grad: 8.0
step 1 grad: 16.0
updated w: 2.2
```

1. **Gradients accumulate** across `.backward()` calls. Zero them before each step.
2. **Wrap parameter updates and evaluation in `torch.no_grad()`**, so they aren't recorded in the graph.

## 4. Linear regression, three ways

The same data as Stage 4: $y = 2x_1 - x_2 + 0.5$ plus noise.

```python
torch.manual_seed(0)
X = torch.rand(200, 2) * 6 - 3
y = X @ torch.tensor([2.0, -1.0]) + 0.5 + 0.5 * torch.randn(200)
print(X.shape, y.shape)
```

Output:

```text
torch.Size([200, 2]) torch.Size([200])
```

### 4.1 Manual parameters, autograd gradients

Exactly the Stage 4 loop, but autograd computes the gradient:

```python
w = torch.zeros(2, requires_grad=True)
b = torch.zeros(1, requires_grad=True)
lr = 0.05
for epoch in range(200):
    y_hat = X @ w + b
    loss = ((y_hat - y) ** 2).mean()
    loss.backward()                  # fills w.grad and b.grad
    with torch.no_grad():
        w -= lr * w.grad
        b -= lr * b.grad
        w.grad.zero_()
        b.grad.zero_()
print("w =", w.detach().numpy().round(3), " b =", round(b.item(), 3), " loss =", round(loss.item(), 3))
```

Output:

```text
w = [ 2.026 -1.005]  b = 0.54  loss = 0.29
```

### 4.2 With `nn.Linear`, a loss module and an optimizer

```python
import torch.nn as nn

model = nn.Linear(in_features=2, out_features=1)     # holds w and b for you
loss_fn = nn.MSELoss()
optimizer = torch.optim.SGD(model.parameters(), lr=0.05)

for epoch in range(200):
    y_hat = model(X).squeeze(1)      # (200, 1) -> (200,)
    loss = loss_fn(y_hat, y)
    optimizer.zero_grad()            # 1. reset gradients
    loss.backward()                  # 2. compute gradients
    optimizer.step()                 # 3. update parameters
print(model.weight.data.numpy().round(3), model.bias.data.numpy().round(3), round(loss.item(), 3))
```

Output:

```text
[[ 2.026 -1.005]] [0.54] 0.29
```

The three lines `zero_grad`, `backward`, `step` are the heart of **every** PyTorch training loop. The optimizer does the `w -= lr * w.grad` for all parameters, and smarter optimizers (Adam, Stage 9) change only this object.

> **Common bug:** forgetting `.squeeze(1)`. `model(X)` has shape `(200, 1)` and `y` has shape `(200,)`. Subtracting them **broadcasts** to `(200, 200)`, and the loss is silently wrong. PyTorch prints a warning for `MSELoss`; heed it.

### 4.3 A custom `nn.Module`

Real models are classes that subclass `nn.Module`. Define the layers in `__init__` and the computation in `forward`:

```python
class TinyMLP(nn.Module):
    def __init__(self, n_in, n_hidden, n_out):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Linear(n_in, n_hidden),
            nn.ReLU(),
            nn.Linear(n_hidden, n_out),
        )

    def forward(self, x):
        return self.layers(x)

net = TinyMLP(2, 16, 1)
print(net)
n_params = sum(p.numel() for p in net.parameters())
print("parameters:", n_params)       # (2*16 + 16) + (16*1 + 1)
```

Output:

```text
TinyMLP(
  (layers): Sequential(
    (0): Linear(in_features=2, out_features=16, bias=True)
    (1): ReLU()
    (2): Linear(in_features=16, out_features=1, bias=True)
  )
)
parameters: 65
```

`nn.Module` tracks every layer assigned as an attribute, so `net.parameters()` finds all weights automatically, `net.to(device)` moves them all, and `net.state_dict()` saves them all.

## 5. A neural network learns a non-linear function

A linear model can't fit $\sin(x)$. A small network can:

```python
torch.manual_seed(0)
x = torch.linspace(-3, 3, 300).unsqueeze(1)          # (300, 1)
y = torch.sin(2 * x) + 0.1 * torch.randn_like(x)

def train(model, x, y, epochs=2000, lr=0.01):
    opt = torch.optim.Adam(model.parameters(), lr=lr)
    loss_fn = nn.MSELoss()
    for epoch in range(epochs):
        loss = loss_fn(model(x), y)
        opt.zero_grad()
        loss.backward()
        opt.step()
    return loss.item()

linear = nn.Linear(1, 1)
mlp = TinyMLP(1, 64, 1)
print("linear final MSE:", round(train(linear, x, y), 4))
print("MLP    final MSE:", round(train(mlp, x, y), 4))
```

Output:

```text
linear final MSE: 0.4509
MLP    final MSE: 0.0096
```

The noise variance is $0.1^2 = 0.01$, so the MLP fits essentially everything that can be fitted, while the line is stuck. Plot it:

```python
import matplotlib.pyplot as plt

with torch.no_grad():
    pred_lin, pred_mlp = linear(x), mlp(x)
fig, ax = plt.subplots(figsize=(6, 3.5))
ax.scatter(x, y, s=4, color="gray", label="data")
ax.plot(x, pred_lin, label="linear")
ax.plot(x, pred_mlp, label="MLP, 64 hidden units")
ax.legend()
plt.show()
```

The `nn.ReLU()` between the layers is what makes this possible. Without a non-linear activation, two stacked linear layers collapse into one linear layer.

## 6. Classification in PyTorch

For $C$ classes the network outputs $C$ raw scores called **logits**, one per class. `nn.CrossEntropyLoss` applies the softmax and the log loss in one numerically stable step, so **don't add a softmax layer yourself**.

```python
from sklearn.datasets import make_moons

Xm, ym = make_moons(n_samples=1000, noise=0.2, random_state=0)
Xm = torch.tensor(Xm, dtype=torch.float32)
ym = torch.tensor(ym, dtype=torch.long)              # labels: int64
Xtr, Xte, ytr, yte = Xm[:800], Xm[800:], ym[:800], ym[800:]

torch.manual_seed(0)
clf = TinyMLP(2, 32, 2)                              # 2 logits for 2 classes
opt = torch.optim.Adam(clf.parameters(), lr=0.01)
loss_fn = nn.CrossEntropyLoss()

for epoch in range(300):
    logits = clf(Xtr)                                # (800, 2)
    loss = loss_fn(logits, ytr)                      # targets: (800,) class indices
    opt.zero_grad()
    loss.backward()
    opt.step()
    if epoch % 100 == 0:
        print(f"epoch {epoch:3d}  loss {loss.item():.3f}")

clf.eval()
with torch.no_grad():
    test_pred = clf(Xte).argmax(dim=1)               # the class with the largest logit
    probs = torch.softmax(clf(Xte[:3]), dim=1)       # probabilities, only when you need them
print("test accuracy:", round((test_pred == yte).float().mean().item(), 3))
print("probabilities for 3 test points:\n", probs.numpy().round(3))
```

Output:

```text
epoch   0  loss 0.738
epoch 100  loss 0.123
epoch 200  loss 0.086
test accuracy: 0.96
probabilities for 3 test points:
 [[0.99  0.01 ]
 [0.622 0.378]
 [0.028 0.972]]
```

| Problem | Final layer outputs | Loss | Targets |
| --- | --- | --- | --- |
| Regression | 1 number (no activation) | `nn.MSELoss()` | float, same shape as the output |
| Binary classification | 1 logit | `nn.BCEWithLogitsLoss()` | float 0.0 or 1.0 |
| Multi-class | $C$ logits | `nn.CrossEntropyLoss()` | int64 class indices |

`model.eval()` and `model.train()` switch layers like dropout and batch norm between training and evaluation behaviour (Stage 9). Make it a habit now: `eval()` plus `torch.no_grad()` for evaluation.

## 7. Exercises

**1.** Use autograd to compute the gradient of $f(x, y) = x^2 y + \sin(xy)$ at $(1, 2)$, and check it against the hand-derived $\frac{\partial f}{\partial x} = 2xy + y\cos(xy)$ and $\frac{\partial f}{\partial y} = x^2 + x\cos(xy)$.

<details>
<summary>Solution</summary>

```python
a = torch.tensor(1.0, requires_grad=True)       # x
b = torch.tensor(2.0, requires_grad=True)       # y
f = a ** 2 * b + torch.sin(a * b)
f.backward()
print("autograd:", a.grad.item(), b.grad.item())
print("by hand :", 2 * 1 * 2 + 2 * np.cos(2), 1 + np.cos(2))
```

</details>

**2.** Rewrite the Stage 4 logistic-regression model in PyTorch, as `nn.Linear(2, 1)` trained with `BCEWithLogitsLoss`, on `make_classification(n_samples=400, n_features=2, n_redundant=0, n_clusters_per_class=1, random_state=3)`. Report the training accuracy.

<details>
<summary>Solution</summary>

`BCEWithLogitsLoss` wants float targets with the same shape as the output, hence `.float().unsqueeze(1)`. A logit above 0 means a probability above 0.5.

```python
from sklearn.datasets import make_classification

Xc, yc = make_classification(n_samples=400, n_features=2, n_redundant=0,
                             n_clusters_per_class=1, random_state=3)
Xc = torch.tensor(Xc, dtype=torch.float32)
yc = torch.tensor(yc, dtype=torch.float32).unsqueeze(1)    # (400, 1)

torch.manual_seed(0)
logreg = nn.Linear(2, 1)
opt = torch.optim.SGD(logreg.parameters(), lr=0.1)
loss_fn = nn.BCEWithLogitsLoss()
for _ in range(500):
    loss = loss_fn(logreg(Xc), yc)
    opt.zero_grad(); loss.backward(); opt.step()
with torch.no_grad():
    acc = ((logreg(Xc) > 0).float() == yc).float().mean().item()
print(f"loss {loss.item():.3f}  accuracy {acc:.3f}")
```

</details>

**3.** Remove the `nn.ReLU()` from `TinyMLP` and train it on the sine data again. What happens, and why?

<details>
<summary>Solution</summary>

Without the activation, `Linear(1, 64)` followed by `Linear(64, 1)` is just one linear function, so the network does no better than the plain linear model.

```python
torch.manual_seed(0)
no_relu = nn.Sequential(nn.Linear(1, 64), nn.Linear(64, 1))
print("no-ReLU MSE:", round(train(no_relu, x, y), 4))
```

</details>

## 8. Cheat sheet

| Task | Code |
| --- | --- |
| Create | `torch.tensor(data)`, `torch.zeros`, `torch.randn`, `torch.arange` |
| From and to NumPy | `torch.from_numpy(a).float()`, `t.detach().cpu().numpy()` |
| Reproducibility | `torch.manual_seed(0)` |
| Device | `device = "cuda" if torch.cuda.is_available() else "cpu"`, `.to(device)` |
| Shape tweaks | `.unsqueeze(1)`, `.squeeze(1)`, `.reshape`, `.view` |
| Track gradients | `requires_grad=True`, then `loss.backward()`, read `.grad` |
| Model | subclass `nn.Module`, layers in `__init__`, maths in `forward` |
| Count parameters | `sum(p.numel() for p in model.parameters())` |
| Training step | `opt.zero_grad(); loss.backward(); opt.step()` |
| Evaluate | `model.eval()` and `with torch.no_grad():` |
| Class prediction | `logits.argmax(dim=1)` |

**Next:** [Stage 9: Training neural networks properly](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/training-neural-networks/).
