---
title: "Stage 4: Linear Models, from Scratch and in scikit-learn"
description: Implement linear and logistic regression with gradient descent in NumPy, then use scikit-learn's versions with polynomial features and regularization.
order: 4
tags:
  - machine-learning
  - python
  - numpy
  - scikit-learn
  - gradient-descent
---

## 1. Why build it yourself once

scikit-learn fits a linear model in one line. Writing it yourself once, in about 20 lines of NumPy, shows you what every model in this path does under the hood: **define a loss, compute its gradient, step downhill, repeat**. Neural networks in Stages 8–11 are exactly this loop with a bigger model, and PyTorch computes the gradient for you.

Theory background: [Backpropagation, gradient descent and training](/courses/Machine%20Learning/For%20Exams/Backpropagation_and_Neural_Network_Training/).

## 2. Linear regression

### 2.1 Data

```python
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(0)
n = 200
X = rng.uniform(-3, 3, size=(n, 2))                       # 2 features
true_w, true_b = np.array([2.0, -1.0]), 0.5
y = X @ true_w + true_b + rng.normal(scale=0.5, size=n)   # linear plus noise
print(X.shape, y.shape)
```

Output:

```text
(200, 2) (200,)
```

### 2.2 The model and the loss

The model predicts $\hat{y} = Xw + b$. We measure how wrong it is with the **mean squared error**:

$$
L(w, b) = \frac{1}{n}\sum_{i=1}^{n}\left(\hat{y}_i - y_i\right)^2 .
$$

Its gradient tells us how to change the parameters to reduce the loss:

$$
\frac{\partial L}{\partial w} = \frac{2}{n}X^{T}(\hat{y} - y),
\qquad
\frac{\partial L}{\partial b} = \frac{2}{n}\sum_{i=1}^{n}(\hat{y}_i - y_i).
$$

### 2.3 Gradient descent from scratch

Repeat: predict, compute the gradient, step against it, scaled by the **learning rate**.

```python
def fit_linear_gd(X, y, lr=0.05, epochs=200):
    n, d = X.shape
    w, b = np.zeros(d), 0.0
    history = []
    for epoch in range(epochs):
        y_hat = X @ w + b
        error = y_hat - y
        history.append(np.mean(error ** 2))
        grad_w = 2 / n * X.T @ error
        grad_b = 2 / n * error.sum()
        w -= lr * grad_w
        b -= lr * grad_b
    return w, b, history

w, b, history = fit_linear_gd(X, y)
print("w =", w.round(3), " b =", round(b, 3))
print("loss: first", round(history[0], 2), " last", round(history[-1], 3))
```

Output:

```text
w = [ 2.028 -0.946]  b = 0.504
loss: first 18.06  last 0.235
```

The recovered weights match the true ones (2, -1) and bias (0.5), and the final loss is about the noise variance, $0.5^2 = 0.25$: we can't do better than the noise.

Plot the **learning curve** to see training progress:

```python
fig, ax = plt.subplots(figsize=(5, 3))
ax.plot(history)
ax.set(xlabel="epoch", ylabel="MSE", yscale="log", title="Gradient descent")
plt.show()
```

### 2.4 The learning rate

```python
for lr in [0.001, 0.05, 0.3]:
    _, _, h = fit_linear_gd(X, y, lr=lr, epochs=100)
    print(f"lr={lr:<6} final loss = {h[-1]:.3g}")
```

Output:

```text
lr=0.001  final loss = 4.83
lr=0.05   final loss = 0.235
lr=0.3    final loss = 1.21e+11
```

- **Too small:** it converges, but slowly.
- **Too large:** each step overshoots the minimum by more than the last, and the loss **explodes**.

There's no universal good value: it depends on the scale of the data, which is one reason to **standardize features** first.

### 2.5 Check against the closed form and scikit-learn

Linear regression also has an exact solution (least squares). All three methods should agree:

```python
from sklearn.linear_model import LinearRegression

Xb = np.column_stack([np.ones(n), X])                  # bias column
theta = np.linalg.lstsq(Xb, y, rcond=None)[0]
sk = LinearRegression().fit(X, y)

print("closed form :", theta.round(3))
print("scikit-learn:", np.r_[sk.intercept_, sk.coef_].round(3))
print("our GD      :", np.r_[b, w].round(3))
```

Output:

```text
closed form : [ 0.504  2.028 -0.946]
scikit-learn: [ 0.504  2.028 -0.946]
our GD      : [ 0.504  2.028 -0.946]
```

Why bother with gradient descent if there's a formula? The closed form needs a $d \times d$ matrix inverse, which is too slow for many features, and **most models (logistic regression, neural networks) have no closed form at all**. Gradient descent works for all of them.

### 2.6 Mini-batch gradient descent

On large datasets, computing the gradient over all $n$ rows per step is wasteful. **Mini-batch** gradient descent uses a random subset (a batch) per step. One **epoch** is one pass over the data:

```python
def fit_linear_minibatch(X, y, lr=0.05, epochs=20, batch_size=16, seed=0):
    rng = np.random.default_rng(seed)
    n, d = X.shape
    w, b = np.zeros(d), 0.0
    for epoch in range(epochs):
        order = rng.permutation(n)                  # reshuffle every epoch
        for start in range(0, n, batch_size):
            idx = order[start:start + batch_size]
            err = X[idx] @ w + b - y[idx]
            w -= lr * 2 / len(idx) * X[idx].T @ err
            b -= lr * 2 / len(idx) * err.sum()
    return w, b

w_mb, b_mb = fit_linear_minibatch(X, y)
print(w_mb.round(2), round(b_mb, 2))
```

Output:

```text
[ 2.04 -0.93] 0.52
```

This is the loop PyTorch training uses in Stage 8.

## 3. Non-linear data: polynomial features

A "linear" model is linear in its **parameters**, not necessarily in the inputs. Add powers of $x$ as new features and a linear model can fit curves.

```python
x = np.sort(rng.uniform(-3, 3, 40))
y_curve = 0.5 * x ** 3 - x ** 2 + 2 + rng.normal(scale=2, size=x.size)
X1 = x.reshape(-1, 1)

from sklearn.preprocessing import PolynomialFeatures, StandardScaler
from sklearn.pipeline import make_pipeline

print(PolynomialFeatures(degree=3).fit_transform(X1[:2]).round(2))   # columns: 1, x, x^2, x^3
```

Output:

```text
[[  1.    -2.96   8.76 -25.95]
 [  1.    -2.85   8.11 -23.12]]
```

### 3.1 Underfitting and overfitting

Compare polynomial degrees by their error on the training data and on held-out validation data:

```python
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_squared_error

X_tr, X_val, y_tr, y_val = train_test_split(X1, y_curve, test_size=0.3, random_state=1)
for degree in [1, 3, 15]:
    model = make_pipeline(PolynomialFeatures(degree), StandardScaler(), LinearRegression())
    model.fit(X_tr, y_tr)
    tr = mean_squared_error(y_tr, model.predict(X_tr))
    va = mean_squared_error(y_val, model.predict(X_val))
    print(f"degree {degree:2d}: train MSE {tr:6.2f}   validation MSE {va:10.2f}")
```

Output:

```text
degree  1: train MSE  16.20   validation MSE      10.01
degree  3: train MSE   3.26   validation MSE       6.37
degree 15: train MSE   1.09   validation MSE    1305.16
```

| Degree | Diagnosis | Signature |
| --- | --- | --- |
| 1 | **Underfitting** (high bias) | Train and validation errors both high |
| 3 | Good fit | Both low, close to the noise level (here the variance is 4) |
| 15 | **Overfitting** (high variance) | Train error lowest, validation error much higher |

This train-versus-validation comparison is the single most useful diagnostic in ML.

## 4. Regularization

Instead of picking the degree by hand, keep a flexible model and **penalize large weights**:

| Model | Penalty added to the loss | Effect |
| --- | --- | --- |
| `Ridge` | $\alpha\sum_j w_j^2$ (L2) | Shrinks all weights smoothly |
| `Lasso` | $\alpha\sum_j \lvert w_j \rvert$ (L1) | Drives some weights to exactly 0 (feature selection) |
| `ElasticNet` | A mix of both | A compromise |

$\alpha$ (`alpha`) controls the strength: 0 means plain linear regression, large values mean a nearly flat model.

```python
from sklearn.linear_model import Ridge, Lasso

for name, reg in [("none ", LinearRegression()),
                  ("ridge", Ridge(alpha=1.0)),
                  ("lasso", Lasso(alpha=0.1, max_iter=50_000))]:
    model = make_pipeline(PolynomialFeatures(15), StandardScaler(), reg).fit(X_tr, y_tr)
    coefs = model[-1].coef_
    va = mean_squared_error(y_val, model.predict(X_val))
    print(f"{name}: validation MSE {va:8.2f}   largest |w| {np.abs(coefs).max():9.1f}   zero weights {np.sum(coefs == 0)}")
```

Output:

```text
none : validation MSE  1305.16   largest |w|   28149.9   zero weights 1
ridge: validation MSE     6.32   largest |w|       1.5   zero weights 1
lasso: validation MSE     6.59   largest |w|       1.7   zero weights 11
```

The degree-15 model was useless unregularized; with a penalty it becomes competitive with the hand-picked degree 3. Lasso also switched off many of the polynomial terms entirely. (The single zero weight in every row belongs to the constant column $x^0 = 1$, which becomes all zeros after scaling; the model's intercept handles it.)

> **Always scale before regularizing.** The penalty treats all weights equally, so features must be on comparable scales, or features with small units get punished unfairly. That's why `StandardScaler` sits before the model in the pipeline.

Choosing $\alpha$ is a hyperparameter search. `RidgeCV` does it with built-in cross-validation:

```python
from sklearn.linear_model import RidgeCV

model = make_pipeline(PolynomialFeatures(15), StandardScaler(),
                      RidgeCV(alphas=np.logspace(-3, 3, 13))).fit(X_tr, y_tr)
print("chosen alpha:", model[-1].alpha_)
print("validation MSE:", round(mean_squared_error(y_val, model.predict(X_val)), 2))
```

Output:

```text
chosen alpha: 10.0
validation MSE: 7.79
```

Notice that the cross-validated choice ($\alpha = 10$) scores slightly *worse* on our validation split than $\alpha = 1$ did. That isn't a bug: `RidgeCV` chose $\alpha$ using only the 28 training points, and with this little data every score is noisy, including our 12-point validation score. Cross-validation gives the most trustworthy choice on average, not a guaranteed best on any single split. With small datasets, expect differences this size to be noise.

## 5. Logistic regression (classification)

### 5.1 From scores to probabilities

For a binary label $y \in \{0, 1\}$, compute a score $z = Xw + b$ and squash it into a probability with the **sigmoid**:

$$
\sigma(z) = \frac{1}{1 + e^{-z}},
\qquad
p = \sigma(Xw + b).
$$

The loss is the **binary cross-entropy** (log loss), which punishes confident wrong answers heavily:

$$
L = -\frac{1}{n}\sum_{i=1}^{n}\left[y_i\log p_i + (1 - y_i)\log(1 - p_i)\right].
$$

Remarkably, its gradient has the same form as linear regression's:

$$
\frac{\partial L}{\partial w} = \frac{1}{n}X^{T}(p - y),
\qquad
\frac{\partial L}{\partial b} = \frac{1}{n}\sum_{i=1}^{n}(p_i - y_i).
$$

### 5.2 From scratch

```python
from sklearn.datasets import make_classification

Xc, yc = make_classification(n_samples=400, n_features=2, n_redundant=0,
                             n_clusters_per_class=1, class_sep=1.2, random_state=3)

def sigmoid(z):
    return 1 / (1 + np.exp(-z))

def fit_logistic_gd(X, y, lr=0.1, epochs=1000):
    n, d = X.shape
    w, b = np.zeros(d), 0.0
    for _ in range(epochs):
        p = sigmoid(X @ w + b)
        w -= lr * X.T @ (p - y) / n
        b -= lr * np.mean(p - y)
    return w, b

def log_loss_np(y, p, eps=1e-12):
    p = np.clip(p, eps, 1 - eps)            # avoid log(0)
    return -np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))

w, b = fit_logistic_gd(Xc, yc)
p = sigmoid(Xc @ w + b)
print("loss:", round(log_loss_np(yc, p), 3), " accuracy:", np.mean((p > 0.5) == yc))
```

Output:

```text
loss: 0.029  accuracy: 0.9975
```

Predict class 1 when $p > 0.5$, which is the same as $Xw + b > 0$. The **decision boundary** is therefore the line $Xw + b = 0$: logistic regression is a linear classifier.

### 5.3 The scikit-learn version and a decision boundary

```python
from sklearn.linear_model import LogisticRegression

clf = LogisticRegression().fit(Xc, yc)
print("sklearn accuracy:", clf.score(Xc, yc))
print("P(class 1) for first 3 points:", clf.predict_proba(Xc[:3])[:, 1].round(3))
```

Output:

```text
sklearn accuracy: 0.9975
P(class 1) for first 3 points: [0.013 0.995 0.002]
```

`LogisticRegression` applies L2 regularization by default, with strength set by `C`: **smaller `C` means stronger regularization** (the opposite convention to `alpha`).

A reusable function to draw any 2-D classifier's decision regions, used again in later stages:

```python
def plot_decision_boundary(model, X, y, ax=None, title=""):
    ax = ax or plt.subplots(figsize=(5, 4))[1]
    x0, x1 = np.meshgrid(np.linspace(X[:, 0].min() - 1, X[:, 0].max() + 1, 300),
                         np.linspace(X[:, 1].min() - 1, X[:, 1].max() + 1, 300))
    grid = np.c_[x0.ravel(), x1.ravel()]
    zz = model.predict(grid).reshape(x0.shape)
    ax.contourf(x0, x1, zz, alpha=0.25, cmap="coolwarm")
    ax.scatter(X[:, 0], X[:, 1], c=y, s=12, cmap="coolwarm", edgecolor="k", linewidth=0.3)
    ax.set_title(title)
    return ax

plot_decision_boundary(clf, Xc, yc, title="Logistic regression")
plt.show()
```

### 5.4 More than two classes

`LogisticRegression` handles multi-class problems automatically, using the **softmax** (Stage 1, exercise 3) over one score per class:

```python
from sklearn.datasets import load_iris

iris = load_iris()
Xi_tr, Xi_te, yi_tr, yi_te = train_test_split(iris.data, iris.target, test_size=0.3,
                                              random_state=0, stratify=iris.target)
iris_clf = make_pipeline(StandardScaler(), LogisticRegression()).fit(Xi_tr, yi_tr)
print("test accuracy:", round(iris_clf.score(Xi_te, yi_te), 3))
print("class probabilities, first test flower:", iris_clf.predict_proba(Xi_te[:1]).round(3))
```

Output:

```text
test accuracy: 0.978
class probabilities, first test flower: [[0.    0.036 0.964]]
```

## 6. Exercises

**1.** Run `fit_linear_gd` on unscaled data where one feature is 1000 times larger than the other. What largest learning rate still converges? Then standardize the features and try again.

<details>
<summary>Solution</summary>

With a feature 1000 times larger, the gradient along that weight is huge, so the loss diverges unless the learning rate is tiny (about 1e-7). At that rate the small feature barely learns, and the loss gets stuck around 3.2 instead of 0.235. Standardizing puts both on the same scale, so one learning rate suits both.

```python
X_bad = X * np.array([1000.0, 1.0])
for lr in [1e-3, 1e-6, 1e-7]:
    _, _, h = fit_linear_gd(X_bad, y, lr=lr, epochs=200)
    print(f"unscaled lr={lr:g}: final loss {h[-1]:.3g}")

X_good = (X_bad - X_bad.mean(axis=0)) / X_bad.std(axis=0)
_, _, h = fit_linear_gd(X_good, y, lr=0.05, epochs=200)
print(f"standardized lr=0.05: final loss {h[-1]:.3g}")
```

</details>

**2.** Add L2 regularization to `fit_linear_gd`: the loss gains $\lambda\sum_j w_j^2$, so the gradient for $w$ gains $2\lambda w$. Show that the weights shrink as $\lambda$ grows.

<details>
<summary>Solution</summary>

The bias is usually not penalized.

```python
def fit_ridge_gd(X, y, lam, lr=0.05, epochs=500):
    n, d = X.shape
    w, b = np.zeros(d), 0.0
    for _ in range(epochs):
        err = X @ w + b - y
        w -= lr * (2 / n * X.T @ err + 2 * lam * w)
        b -= lr * 2 / n * err.sum()
    return w, b

for lam in [0, 0.1, 1, 10]:
    print(lam, fit_ridge_gd(X, y, lam)[0].round(3))
```

</details>

**3.** Train logistic regression from scratch on the breast-cancer dataset (`sklearn.datasets.load_breast_cancer`, 30 features). Standardize using statistics from the training split only, and report test accuracy.

<details>
<summary>Solution</summary>

```python
from sklearn.datasets import load_breast_cancer

data = load_breast_cancer()
Xb_tr, Xb_te, yb_tr, yb_te = train_test_split(data.data, data.target, test_size=0.25,
                                              random_state=0, stratify=data.target)
mu, sd = Xb_tr.mean(axis=0), Xb_tr.std(axis=0)            # training statistics only
w, b = fit_logistic_gd((Xb_tr - mu) / sd, yb_tr, lr=0.1, epochs=2000)
p_te = sigmoid(((Xb_te - mu) / sd) @ w + b)
print("test accuracy:", round(np.mean((p_te > 0.5) == yb_te), 3))
```

</details>

**4.** Using `make_moons` (two interleaving half-circles), show that plain logistic regression can't separate the classes well, but logistic regression on degree-3 polynomial features can. Compare test accuracies.

<details>
<summary>Solution</summary>

```python
from sklearn.datasets import make_moons

Xm, ym = make_moons(n_samples=400, noise=0.2, random_state=0)
Xm_tr, Xm_te, ym_tr, ym_te = train_test_split(Xm, ym, test_size=0.3, random_state=0)
plain = LogisticRegression().fit(Xm_tr, ym_tr)
poly = make_pipeline(PolynomialFeatures(3), StandardScaler(),
                     LogisticRegression(max_iter=1000)).fit(Xm_tr, ym_tr)
print("plain:", plain.score(Xm_te, ym_te), " poly:", poly.score(Xm_te, ym_te))
plot_decision_boundary(poly, Xm, ym, title="Polynomial logistic regression")
plt.show()
```

</details>

## 7. Common bugs

> **Common bug:** loss becomes `nan` or `inf`. The learning rate is too high or the features aren't scaled. Lower the rate and standardize.

> **Common bug:** `ConvergenceWarning` from `LogisticRegression` or `Lasso`. Scale the features, or raise `max_iter`.

> **Common bug:** judging a model by training error alone. The degree-15 polynomial "wins" on training data and loses badly on new data.

## 8. Cheat sheet

| Task | Code |
| --- | --- |
| Linear regression | `LinearRegression()` |
| L2 and L1 regularization | `Ridge(alpha=...)`, `Lasso(alpha=...)` |
| Pick alpha by cross-validation | `RidgeCV(alphas=...)`, `LassoCV()` |
| Polynomial features | `PolynomialFeatures(degree)` |
| Logistic regression | `LogisticRegression(C=...)`: smaller `C` regularizes more |
| Probabilities | `clf.predict_proba(X)` |
| Gradient step | `w -= lr * grad` |
| MSE gradient | `2 / n * X.T @ (X @ w + b - y)` |
| Log-loss gradient | `X.T @ (sigmoid(X @ w + b) - y) / n` |

**Next:** [Stage 5: Evaluating and tuning models](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/evaluating-and-tuning-models/).
