---
title: "Stage 1: NumPy for Machine Learning"
description: Arrays, shapes, indexing, broadcasting, vectorization and the linear algebra that every ML library is built on.
order: 1
tags:
  - machine-learning
  - python
  - numpy
---

## 1. Why start here

Every ML library you'll use (pandas, scikit-learn, PyTorch) is built on the same idea: **data is an array of numbers, and you operate on whole arrays at once**. A dataset is a 2-D array with one row per example and one column per feature. A batch of images is a 4-D array. Model weights are arrays.

If you are fluent with shapes, broadcasting and matrix products, the rest of this path is mostly learning which function to call. If you aren't, every later stage will feel like fighting error messages.

**By the end you can:** create and reshape arrays, select data with masks, replace Python loops with vectorized code, and write a linear model's prediction as one matrix product.

Run the code yourself in a Jupyter notebook or VS Code, one block at a time. Every block on this page was run, and the outputs shown are real.

## 2. Arrays and shapes

```python
import numpy as np

x = np.array([1.0, 2.0, 3.0])              # 1-D: a vector
X = np.array([[1.0, 2.0, 3.0],
              [4.0, 5.0, 6.0]])            # 2-D: a matrix, 2 rows x 3 columns

print(x.shape, X.shape)
print(X.ndim, X.dtype, X.size)
```

Output:

```text
(3,) (2, 3)
2 float64 6
```

The **shape** is the single most important property of an array. In ML, the convention for a dataset is

$$
X \in \mathbb{R}^{n \times d},
$$

with $n$ rows (examples, also called samples) and $d$ columns (features). Get into the habit of printing `.shape` whenever you're unsure.

Common constructors:

```python
print(np.zeros((2, 3)))
print(np.arange(0, 10, 3))          # like range(), but returns an array
print(np.linspace(0, 1, 5))         # 5 evenly spaced points from 0 to 1
rng = np.random.default_rng(seed=42)  # always seed for reproducible experiments
print(rng.normal(size=(2, 2)).round(3))
```

Output:

```text
[[0. 0. 0.]
 [0. 0. 0.]]
[0 3 6 9]
[0.   0.25 0.5  0.75 1.  ]
[[ 0.305 -1.04 ]
 [ 0.75   0.941]]
```

> **Habit:** use `rng = np.random.default_rng(seed)` rather than the old `np.random.seed`. Pass the same seed and you get the same "random" numbers every run, which makes experiments reproducible.

### 2.1 Reshaping

```python
a = np.arange(12)
print(a.reshape(3, 4))
print(a.reshape(-1, 6).shape)    # -1 means "work this dimension out for me"
col = a[:3].reshape(-1, 1)       # a column vector, shape (3, 1)
print(col.shape)
```

Output:

```text
[[ 0  1  2  3]
 [ 4  5  6  7]
 [ 8  9 10 11]]
(2, 6)
(3, 1)
```

scikit-learn always wants `X` to be 2-D. A single feature stored as shape `(n,)` must become `(n, 1)` with `.reshape(-1, 1)`. This is the most common beginner error in Stage 3.

## 3. Indexing, slicing and masks

```python
X = np.arange(20).reshape(4, 5)
print(X)
print(X[0])          # first row
print(X[:, 1])       # second column (all rows)
print(X[1:3, ::2])   # rows 1-2, every second column
```

Output:

```text
[[ 0  1  2  3  4]
 [ 5  6  7  8  9]
 [10 11 12 13 14]
 [15 16 17 18 19]]
[0 1 2 3 4]
[ 1  6 11 16]
[[ 5  7  9]
 [10 12 14]]
```

**Boolean masks** select the rows that satisfy a condition. This is how you filter data:

```python
heights = np.array([150, 172, 181, 165, 190])
labels  = np.array([0, 1, 1, 0, 1])

tall = heights > 170          # array of True/False
print(tall)
print(heights[tall])          # keep only the tall ones
print(labels[heights > 170].mean())   # fraction of tall people with label 1
```

Output:

```text
[False  True  True False  True]
[172 181 190]
1.0
```

> **Common bug:** slices are **views**, not copies. `b = a[:3]; b[0] = 99` changes `a` too. Use `a[:3].copy()` when you need an independent copy.

## 4. Vectorization: no Python loops over data

Loops over individual numbers are slow in Python. NumPy runs the loop in compiled code when you write the operation on the whole array:

```python
import time

v = rng.normal(size=1_000_000)

t = time.perf_counter()
total = 0.0
for value in v:
    total += value * value
loop_time = time.perf_counter() - t

t = time.perf_counter()
total_vec = np.sum(v * v)        # same computation, vectorized
vec_time = time.perf_counter() - t

print(np.isclose(total, total_vec), f"speed-up: about {loop_time / vec_time:.0f}x")
```

On a typical laptop the speed-up is in the hundreds. The exact number varies by machine, so it isn't shown here.

Element-wise operations and **reductions** (sum, mean, max) are the building blocks. Reductions take an `axis` argument:

```python
X = np.array([[1.0, 2.0, 3.0],
              [4.0, 5.0, 6.0]])
print(X.mean())            # one number: mean of everything
print(X.mean(axis=0))      # mean of each column (collapse the rows)
print(X.mean(axis=1))      # mean of each row (collapse the columns)
print(np.argmax(X, axis=1))   # index of the largest value in each row
```

Output:

```text
3.5
[2.5 3.5 4.5]
[2. 5.]
[2 2]
```

**How to remember `axis`:** it is the axis that **disappears**. `axis=0` collapses the rows, leaving one value per column: exactly the per-feature statistics you want for a dataset.

## 5. Broadcasting

Broadcasting lets arrays of different shapes combine. NumPy compares shapes from the right; two dimensions are compatible if they are equal or one of them is 1, and a dimension of 1 is stretched to match.

The classic ML use is **standardizing features**: subtract each column's mean and divide by its standard deviation.

```python
X = rng.normal(loc=[10, 200], scale=[2, 50], size=(1000, 2))   # 2 features, very different scales
mu = X.mean(axis=0)        # shape (2,)
sigma = X.std(axis=0)      # shape (2,)
X_std = (X - mu) / sigma   # (1000, 2) with (2,): broadcast across all rows

print(mu.round(1), sigma.round(1))
print(X_std.mean(axis=0).round(3), X_std.std(axis=0).round(3))
```

Output:

```text
[  9.9 200.3] [ 2.  49.6]
[-0. -0.] [1. 1.]
```

Each feature now has mean 0 and standard deviation 1 (the `-0.` is just a tiny negative rounding error printed to 3 decimals). Many models (gradient descent, kNN, SVMs, neural networks) need this, and you'll do it with `StandardScaler` in Stage 3.

A second classic: **all pairwise distances** between two sets of points without any loop.

```python
A = rng.normal(size=(5, 2))     # 5 points
B = rng.normal(size=(3, 2))     # 3 points
diff = A[:, None, :] - B[None, :, :]   # (5,1,2) - (1,3,2) -> (5,3,2)
D = np.sqrt((diff ** 2).sum(axis=2))   # (5,3): distance from each A to each B
print(D.shape)
print(D.argmin(axis=1))   # nearest B point for each A point: the heart of kNN and k-means
```

Output:

```text
(5, 3)
[1 2 1 1 2]
```

`None` (or `np.newaxis`) inserts a dimension of size 1 so that broadcasting lines up the way you intend.

> **Common bug:** silent broadcasting with the wrong shapes. `y_true` of shape `(n,)` minus `y_pred` of shape `(n, 1)` gives an `(n, n)` matrix, not `n` errors, and your "loss" is garbage. Check shapes before subtracting.

## 6. Linear algebra for ML

A linear model predicts each output as a weighted sum of the features plus a bias:

$$
\hat{y} = Xw + b,
$$

where $X$ is $n \times d$, $w$ has $d$ entries and $b$ is a number. For all $n$ examples at once, it is a single matrix-vector product, written `@` in Python:

```python
X = np.array([[1.0, 2.0],
              [3.0, 4.0],
              [5.0, 6.0]])     # 3 examples, 2 features
w = np.array([0.5, -1.0])      # one weight per feature
b = 2.0

y_hat = X @ w + b              # (3,2) @ (2,) -> (3,), then broadcast + b
print(y_hat)
```

Output:

```text
[ 0.5 -0.5 -1.5]
```

Other operations you'll meet:

```python
M = np.array([[2.0, 1.0],
              [1.0, 3.0]])
print(M.T)                       # transpose
print(np.linalg.inv(M) @ M)      # inverse times matrix = identity
vals, vecs = np.linalg.eigh(M)   # eigen-decomposition of a symmetric matrix (used by PCA)
print(vals.round(3))
print(np.linalg.norm([3.0, 4.0]))   # vector length
```

Output:

```text
[[2. 1.]
 [1. 3.]]
[[ 1.00000000e+00 -5.55111512e-17]
 [ 0.00000000e+00  1.00000000e+00]]
[1.382 3.618]
5.0
```

Values like `-5.55e-17` are floating-point rounding errors: treat them as 0. Compare floats with `np.allclose`, never with `==`.

> **Habit:** to solve $Mx = c$, use `np.linalg.solve(M, c)`, not `inv(M) @ c`. It's faster and numerically more accurate.

## 7. Putting it together: a tiny vectorized pipeline

Generate data from a known line, then recover the line with least squares. This is a preview of Stage 4.

```python
n = 200
x = rng.uniform(0, 10, size=n)
y = 3.0 * x + 5.0 + rng.normal(scale=2.0, size=n)    # true slope 3, intercept 5, plus noise

X = np.column_stack([np.ones(n), x])     # add a column of ones for the intercept -> (200, 2)
theta, *_ = np.linalg.lstsq(X, y, rcond=None)
print("intercept, slope:", theta.round(2))

residuals = y - X @ theta
print("RMSE:", np.sqrt(np.mean(residuals ** 2)).round(3))
```

Output:

```text
intercept, slope: [5.03 2.99]
RMSE: 2.146
```

The recovered intercept and slope are close to the true 5 and 3, and the RMSE is close to the noise level of 2.

## 8. Exercises

Try each one before opening the solution.

**1.** Create a $5 \times 5$ array of the numbers 0–24 and extract the main diagonal and the bottom-right $2 \times 2$ block.

<details>
<summary>Solution</summary>

```python
A = np.arange(25).reshape(5, 5)
print(np.diag(A))
print(A[-2:, -2:])
```

</details>

**2.** Given scores of shape `(100, 4)` (100 examples, 4 classes), compute the predicted class for each example and the fraction predicted as class 2.

<details>
<summary>Solution</summary>

```python
scores = rng.normal(size=(100, 4))
pred = scores.argmax(axis=1)          # one class index per row
print(pred.shape, (pred == 2).mean())
```

</details>

**3.** Write `softmax(Z)` that turns each row of scores into probabilities that sum to 1. Make it numerically safe for large scores such as 1000.

<details>
<summary>Solution</summary>

Subtracting each row's maximum doesn't change the result (it cancels in the ratio) but prevents `exp` from overflowing.

```python
def softmax(Z):
    Z = Z - Z.max(axis=1, keepdims=True)   # keepdims keeps shape (n, 1) so it broadcasts
    E = np.exp(Z)
    return E / E.sum(axis=1, keepdims=True)

P = softmax(np.array([[1000.0, 1001.0, 1002.0], [0.0, 0.0, 0.0]]))
print(P.round(3), P.sum(axis=1))
```

</details>

**4.** Min-max scale a dataset so that each column lies in $[0, 1]$, with no loops.

<details>
<summary>Solution</summary>

```python
X = rng.uniform(-5, 50, size=(10, 3))
X_scaled = (X - X.min(axis=0)) / (X.max(axis=0) - X.min(axis=0))
print(X_scaled.min(axis=0), X_scaled.max(axis=0))
```

</details>

**5.** One-hot encode labels `y = [2, 0, 1, 2]` with 3 classes into a $4 \times 3$ matrix, using indexing rather than a loop.

<details>
<summary>Solution</summary>

```python
y = np.array([2, 0, 1, 2])
one_hot = np.zeros((len(y), 3))
one_hot[np.arange(len(y)), y] = 1     # row i gets a 1 in column y[i]
print(one_hot)
```

</details>

## 9. Cheat sheet

| Task | Code |
| --- | --- |
| Shape, dimensions | `X.shape`, `X.ndim` |
| Reproducible randomness | `rng = np.random.default_rng(42)` |
| Make a column vector | `x.reshape(-1, 1)` |
| Column statistics | `X.mean(axis=0)`, `X.std(axis=0)` |
| Filter rows | `X[mask]`, with `mask = X[:, 0] > 5` |
| Class with the highest score | `scores.argmax(axis=1)` |
| Matrix product | `A @ B` |
| Add a dimension | `a[:, None]` |
| Stack columns | `np.column_stack([a, b])` |
| Solve a linear system | `np.linalg.solve(M, c)` |

**Next:** [Stage 2: Data with pandas and matplotlib](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/data-with-pandas-and-matplotlib/).
