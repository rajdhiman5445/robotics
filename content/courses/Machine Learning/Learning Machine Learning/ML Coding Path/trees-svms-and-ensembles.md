---
title: "Stage 6: Trees, SVMs, Neighbours and Ensembles"
description: The classic non-linear models in scikit-learn - k-nearest neighbours, decision trees, support vector machines, random forests and gradient boosting - and how to choose between them.
order: 6
tags:
  - machine-learning
  - python
  - scikit-learn
  - ensembles
  - svm
---

## 1. The classic toolbox

Before deep learning, and still today for most **tabular** data (rows and columns, like a spreadsheet), these models are the workhorses. On tabular data, a well-tuned gradient-boosted tree ensemble is often the strongest model there is.

Because every model has the same scikit-learn interface (`fit`, `predict`), this stage is mostly about **what each model does, which knobs matter, and when to choose it**. Theory background: [Decision trees](/courses/Machine%20Learning/For%20Exams/Decision_Trees_and_ID3_Algorithm_LaTeX_Fixed/), [SVMs](/courses/Machine%20Learning/For%20Exams/SVM_and_Multiclass_Classification_formatted/), [kernel methods](/courses/Machine%20Learning/For%20Exams/Kernel_Methods_and_Nonlinear_SVMs_formatted/) and [ensembles](/courses/Machine%20Learning/For%20Exams/Ensemble_Learning/).

## 2. Setup: data and a plotting helper

```python
import numpy as np
import matplotlib.pyplot as plt
from sklearn.datasets import make_moons
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

X, y = make_moons(n_samples=500, noise=0.3, random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.3, random_state=0)

def plot_decision_boundary(model, X, y, ax, title=""):
    x0, x1 = np.meshgrid(np.linspace(X[:, 0].min() - 0.5, X[:, 0].max() + 0.5, 250),
                         np.linspace(X[:, 1].min() - 0.5, X[:, 1].max() + 0.5, 250))
    zz = model.predict(np.c_[x0.ravel(), x1.ravel()]).reshape(x0.shape)
    ax.contourf(x0, x1, zz, alpha=0.25, cmap="coolwarm")
    ax.scatter(X[:, 0], X[:, 1], c=y, s=8, cmap="coolwarm")
    ax.set_title(title, fontsize=10)

print(X_train.shape, X_test.shape)
```

Output:

```text
(350, 2) (150, 2)
```

The two "moons" can't be separated by a straight line, so each model's way of bending the boundary is visible.

## 3. k-nearest neighbours

**Idea:** to classify a point, look at the $k$ closest training points and take a majority vote. There is no real training: the model just stores the data.

```python
from sklearn.neighbors import KNeighborsClassifier

fig, axes = plt.subplots(1, 3, figsize=(12, 3.5))
for ax, k in zip(axes, [1, 15, 150]):
    knn = KNeighborsClassifier(n_neighbors=k).fit(X_train, y_train)
    plot_decision_boundary(knn, X, y, ax, f"k={k}")
    print(f"k={k:3d}: train {knn.score(X_train, y_train):.2f}  test {knn.score(X_test, y_test):.2f}")
plt.show()
```

Output:

```text
k=  1: train 1.00  test 0.85
k= 15: train 0.92  test 0.87
k=150: train 0.86  test 0.83
```

- Small $k$: a jagged boundary that follows every noisy point, so it overfits (train accuracy 1.0 at $k = 1$).
- Large $k$: an over-smooth boundary that underfits.

**kNN depends on distances, so scaling is essential.** The wine dataset has features on very different scales (one is in the hundreds, others below 1):

```python
from sklearn.datasets import load_wine

wine = load_wine()
raw = cross_val_score(KNeighborsClassifier(), wine.data, wine.target, cv=5).mean()
scaled = cross_val_score(make_pipeline(StandardScaler(), KNeighborsClassifier()),
                         wine.data, wine.target, cv=5).mean()
print(f"kNN on raw features:    {raw:.3f}")
print(f"kNN on scaled features: {scaled:.3f}")
```

Output:

```text
kNN on raw features:    0.691
kNN on scaled features: 0.949
```

Without scaling, the distance is dominated by the one large-scale feature, and the others are effectively ignored.

**Use kNN when:** the dataset is small, there are few features, and you want a quick, assumption-free baseline. It becomes slow at prediction time with lots of data, and weak with many features (in high dimensions, every point is far from every other).

## 4. Decision trees

**Idea:** ask a sequence of yes/no questions about single features ("is $x_1 > 0.3$?"), chosen greedily to make the groups as pure as possible.

```python
from sklearn.tree import DecisionTreeClassifier, export_text

fig, axes = plt.subplots(1, 2, figsize=(9, 3.5))
for ax, depth in zip(axes, [3, None]):
    tree = DecisionTreeClassifier(max_depth=depth, random_state=0).fit(X_train, y_train)
    plot_decision_boundary(tree, X, y, ax, f"max_depth={depth}")
    print(f"max_depth={str(depth):4s}: leaves {tree.get_n_leaves():3d}  "
          f"train {tree.score(X_train, y_train):.2f}  test {tree.score(X_test, y_test):.2f}")
plt.show()
```

Output:

```text
max_depth=3   : leaves   6  train 0.90  test 0.88
max_depth=None: leaves  47  train 1.00  test 0.86
```

An unlimited tree keeps splitting until every leaf is pure, memorizing the noise. Limit it with `max_depth`, `min_samples_leaf` or `ccp_alpha` (cost-complexity pruning).

A shallow tree is easy to read:

```python
small = DecisionTreeClassifier(max_depth=2, random_state=0).fit(X_train, y_train)
print(export_text(small, feature_names=["x0", "x1"]))
```

Output:

```text
|--- x1 <= 0.20
|   |--- x0 <= -0.59
|   |   |--- class: 0
|   |--- x0 >  -0.59
|   |   |--- class: 1
|--- x1 >  0.20
|   |--- x0 <= 1.67
|   |   |--- class: 0
|   |--- x0 >  1.67
|   |   |--- class: 1
```

Trees have useful practical properties:

- **No scaling needed:** each split looks at one feature at a time, so units don't matter.
- They handle mixed feature types and non-linear interactions naturally.
- But a single tree is **unstable**: small changes in the data can change the whole tree. Its boundaries are always axis-aligned "staircases".

The fix for instability is to average many trees, which is what ensembles do (§6).

## 5. Support vector machines

**Idea:** find the boundary with the **widest margin** between the classes. With a **kernel**, the boundary is found in a transformed feature space, so it can be curved in the original space.

```python
from sklearn.svm import SVC

fig, axes = plt.subplots(1, 3, figsize=(12, 3.5))
configs = [("linear", dict(kernel="linear", C=1)),
           ("RBF, gamma=1", dict(kernel="rbf", C=1, gamma=1)),
           ("RBF, gamma=50", dict(kernel="rbf", C=1, gamma=50))]
for ax, (name, params) in zip(axes, configs):
    svm = make_pipeline(StandardScaler(), SVC(**params)).fit(X_train, y_train)
    plot_decision_boundary(svm, X, y, ax, name)
    print(f"{name:14s} train {svm.score(X_train, y_train):.2f}  test {svm.score(X_test, y_test):.2f}")
plt.show()
```

Output:

```text
linear         train 0.87  test 0.83
RBF, gamma=1   train 0.91  test 0.88
RBF, gamma=50  train 0.96  test 0.85
```

The two RBF knobs:

| Parameter | Large value | Small value |
| --- | --- | --- |
| `C` (penalty for errors) | Fits training points tightly, so risks overfitting | Wider margin, smoother boundary |
| `gamma` (reach of each point) | Each point influences only its close neighbourhood: wiggly boundary, overfits | Smooth, almost linear boundary |

Tune `C` and `gamma` together, on a log scale, with grid or randomized search (Stage 5). **Always scale features** for SVMs.

**Use SVMs when:** the dataset is small to medium (training scales roughly quadratically with the number of samples, so it gets slow beyond tens of thousands of rows) and features are numeric, especially with many features. For probabilities, set `SVC(probability=True)`, which is slower and fits an extra calibration step.

## 6. Ensembles

Combining many models usually beats any single one.

### 6.1 Random forests (bagging)

Train many deep trees, each on a **bootstrap sample** (rows drawn with replacement) and considering a random subset of features at each split, then let them vote. Averaging many different, overfitting trees cancels out much of their noise.

```python
from sklearn.ensemble import RandomForestClassifier

forest = RandomForestClassifier(n_estimators=300, oob_score=True, random_state=0, n_jobs=-1)
forest.fit(X_train, y_train)
print(f"train {forest.score(X_train, y_train):.2f}  test {forest.score(X_test, y_test):.2f}"
      f"  out-of-bag {forest.oob_score_:.2f}")
```

Output:

```text
train 1.00  test 0.88  out-of-bag 0.89
```

Each tree never sees about a third of the rows (the ones left out of its bootstrap sample). Scoring every row with only the trees that didn't see it gives the **out-of-bag** score: a free validation estimate, with no separate split needed.

Random forests are robust with defaults. The main knobs are `n_estimators` (more is better, but slower), `max_features` and `min_samples_leaf`.

### 6.2 Gradient boosting

Build trees **one after another**, each correcting the errors of the ensemble so far. Boosting usually beats random forests on tabular data when tuned, but it can overfit, so use **early stopping**:

```python
from sklearn.ensemble import HistGradientBoostingClassifier

gb = HistGradientBoostingClassifier(learning_rate=0.1, max_iter=500,
                                    early_stopping=True, validation_fraction=0.2,
                                    n_iter_no_change=20, random_state=0)
gb.fit(X_train, y_train)
print(f"stopped after {gb.n_iter_} trees (of max 500)")
print(f"train {gb.score(X_train, y_train):.2f}  test {gb.score(X_test, y_test):.2f}")
```

Output:

```text
stopped after 51 trees (of max 500)
train 0.92  test 0.89
```

With early stopping, the model holds out part of the training data and stops adding trees when the validation score stops improving.

`HistGradientBoosting*` is scikit-learn's fast implementation (it bins the features into histograms), and it **handles missing values natively**. The popular external libraries XGBoost, LightGBM and CatBoost implement the same idea with more features.

Key knobs: `learning_rate` (smaller is usually better but needs more trees), `max_iter` (the number of trees), `max_depth` or `max_leaf_nodes`, and `l2_regularization`.

### 6.3 All the boundaries side by side

```python
from sklearn.linear_model import LogisticRegression

models = {
    "logistic": make_pipeline(StandardScaler(), LogisticRegression()),
    "kNN (k=15)": KNeighborsClassifier(15),
    "tree (depth 5)": DecisionTreeClassifier(max_depth=5, random_state=0),
    "SVM (RBF)": make_pipeline(StandardScaler(), SVC(gamma=1)),
    "random forest": RandomForestClassifier(300, min_samples_leaf=3, random_state=0),
    "boosting": HistGradientBoostingClassifier(max_iter=100, random_state=0),
}
fig, axes = plt.subplots(2, 3, figsize=(12, 7))
for ax, (name, m) in zip(axes.ravel(), models.items()):
    m.fit(X_train, y_train)
    plot_decision_boundary(m, X, y, ax, f"{name}: {m.score(X_test, y_test):.2f}")
plt.tight_layout()
plt.show()
```

Each model bends the boundary in its own characteristic way: straight (logistic), blobby (kNN), axis-aligned steps (trees), smooth curves (SVM), and smoothed steps (forest, boosting).

## 7. Which features matter?

Tree ensembles report a built-in importance, but it is biased toward features with many possible split points. **Permutation importance** is more reliable: shuffle one feature on held-out data and measure how much the score drops.

```python
from sklearn.datasets import load_breast_cancer
from sklearn.inspection import permutation_importance

cancer = load_breast_cancer()
Xc_tr, Xc_te, yc_tr, yc_te = train_test_split(cancer.data, cancer.target, test_size=0.3,
                                              stratify=cancer.target, random_state=0)
rf = RandomForestClassifier(300, random_state=0, n_jobs=-1).fit(Xc_tr, yc_tr)

perm = permutation_importance(rf, Xc_te, yc_te, n_repeats=20, random_state=0, n_jobs=-1)
top = perm.importances_mean.argsort()[::-1][:5]
for i in top:
    print(f"{cancer.feature_names[i]:22s} {perm.importances_mean[i]:.4f} +/- {perm.importances_std[i]:.4f}")
```

Output:

```text
worst radius           0.0216 +/- 0.0056
worst area             0.0181 +/- 0.0074
worst concave points   0.0173 +/- 0.0079
worst perimeter        0.0152 +/- 0.0062
worst texture          0.0140 +/- 0.0047
```

Importances are small here because many features are strongly correlated (radius, perimeter and area measure the same thing). When one is shuffled, the forest falls back on its correlated twins. Low permutation importance can mean "redundant", not "useless".

## 8. A fair comparison on real data

Compare the models with the same cross-validation folds on the breast-cancer data:

```python
from sklearn.model_selection import StratifiedKFold
from sklearn.naive_bayes import GaussianNB

cv = StratifiedKFold(5, shuffle=True, random_state=0)
contenders = {
    "naive Bayes": GaussianNB(),
    "logistic": make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000)),
    "kNN": make_pipeline(StandardScaler(), KNeighborsClassifier(7)),
    "tree": DecisionTreeClassifier(max_depth=4, random_state=0),
    "SVM (RBF)": make_pipeline(StandardScaler(), SVC()),
    "random forest": RandomForestClassifier(300, random_state=0, n_jobs=-1),
    "boosting": HistGradientBoostingClassifier(random_state=0),
}
for name, m in contenders.items():
    s = cross_val_score(m, Xc_tr, yc_tr, cv=cv)
    print(f"{name:14s} {s.mean():.3f} +/- {s.std():.3f}")
```

Output:

```text
naive Bayes    0.945 +/- 0.010
logistic       0.987 +/- 0.011
kNN            0.970 +/- 0.013
tree           0.927 +/- 0.027
SVM (RBF)      0.982 +/- 0.010
random forest  0.957 +/- 0.006
boosting       0.957 +/- 0.013
```

Here the **simple models win**: logistic regression and the SVM (about 98–99%) beat the forest and boosting (about 96%), and the single tree comes last. This dataset is small (about 400 training rows), clean and nearly linearly separable once scaled, which is exactly where well-regularized linear models shine. Boosting's advantage shows up on larger, messier tabular data with non-linear interactions.

Two lessons: never assume the fancier model is better, so always run the comparison; and differences smaller than about one standard deviation (logistic against SVM here) are noise.

## 9. Choosing a model

| Model | Needs scaling | Strengths | Weaknesses |
| --- | --- | --- | --- |
| Logistic or linear | Yes | Fast, interpretable, strong baseline | Only linear boundaries (without feature engineering) |
| kNN | Yes | No training, simple | Slow to predict, weak in high dimensions |
| Decision tree | No | Interpretable, handles mixed types | Unstable, overfits |
| SVM (RBF) | Yes | Strong on small and medium data | Slow on large data, two knobs to tune |
| Random forest | No | Robust, good defaults, OOB estimate | Large model, slower to predict |
| Gradient boosting | No | Usually the best on tabular data | More tuning, can overfit |
| Naive Bayes | No | Very fast, works with tiny data and text | Strong independence assumption |

**A sensible default plan for a tabular problem:** a logistic or linear baseline, then a random forest, then tuned gradient boosting. Pick the winner by cross-validation.

## 10. Exercises

**1.** Plot the train and test accuracy of a decision tree on the moons data as `max_depth` goes from 1 to 15. Which depth would you choose, and why?

<details>
<summary>Solution</summary>

Training accuracy keeps rising towards 1.0, while test accuracy peaks at a small depth and then drifts down as the tree starts memorizing noise. Choose the depth near the test peak, and in a real project choose it with cross-validation, not the test set.

```python
depths = range(1, 16)
tr, te = [], []
for d in depths:
    t = DecisionTreeClassifier(max_depth=d, random_state=0).fit(X_train, y_train)
    tr.append(t.score(X_train, y_train)); te.append(t.score(X_test, y_test))
fig, ax = plt.subplots(figsize=(5, 3.5))
ax.plot(depths, tr, "o-", label="train"); ax.plot(depths, te, "o-", label="test")
ax.set(xlabel="max_depth", ylabel="accuracy"); ax.legend()
plt.show()
print("best test depth:", list(depths)[int(np.argmax(te))])
```

</details>

**2.** Tune an RBF SVM on the moons data with `GridSearchCV` over `C` in `[0.1, 1, 10, 100]` and `gamma` in `[0.1, 1, 10]`, then report the best parameters and test accuracy.

<details>
<summary>Solution</summary>

```python
from sklearn.model_selection import GridSearchCV

grid = GridSearchCV(make_pipeline(StandardScaler(), SVC()),
                    {"svc__C": [0.1, 1, 10, 100], "svc__gamma": [0.1, 1, 10]}, cv=5)
grid.fit(X_train, y_train)
print(grid.best_params_, round(grid.score(X_test, y_test), 3))
```

</details>

**3.** Show that a random forest's out-of-bag score is a good stand-in for cross-validation: compare the OOB score with 5-fold CV accuracy on the breast-cancer training set.

<details>
<summary>Solution</summary>

The two estimates should agree closely, but the OOB score needed only one fit instead of five.

```python
rf_oob = RandomForestClassifier(300, oob_score=True, random_state=0, n_jobs=-1).fit(Xc_tr, yc_tr)
cv_acc = cross_val_score(RandomForestClassifier(300, random_state=0, n_jobs=-1),
                         Xc_tr, yc_tr, cv=5).mean()
print(f"OOB {rf_oob.oob_score_:.3f}   5-fold CV {cv_acc:.3f}")
```

</details>

**4.** Build a `VotingClassifier` from the logistic, SVM and random-forest models (soft voting: average the predicted probabilities) and compare its CV accuracy with each member's.

<details>
<summary>Solution</summary>

Soft voting needs probabilities, so the SVM gets `probability=True`.

```python
from sklearn.ensemble import VotingClassifier

vote = VotingClassifier([
    ("lr", make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))),
    ("svm", make_pipeline(StandardScaler(), SVC(probability=True, random_state=0))),
    ("rf", RandomForestClassifier(300, random_state=0, n_jobs=-1)),
], voting="soft")
s = cross_val_score(vote, Xc_tr, yc_tr, cv=cv)
print(f"soft voting: {s.mean():.3f} +/- {s.std():.3f}")
```

It scores about 0.990, slightly above its best member (logistic, 0.987). Ensembles of *different kinds* of models help most when their errors differ.

</details>

## 11. Cheat sheet

| Model | Code | Key knobs |
| --- | --- | --- |
| kNN | `KNeighborsClassifier(n_neighbors=k)` | `n_neighbors`, `weights` |
| Tree | `DecisionTreeClassifier()` | `max_depth`, `min_samples_leaf`, `ccp_alpha` |
| SVM | `SVC(kernel="rbf")` | `C`, `gamma` |
| Random forest | `RandomForestClassifier(oob_score=True)` | `n_estimators`, `max_features`, `min_samples_leaf` |
| Boosting | `HistGradientBoostingClassifier(early_stopping=True)` | `learning_rate`, `max_iter`, `max_leaf_nodes` |
| Naive Bayes | `GaussianNB()` | (none) |
| Voting | `VotingClassifier([...], voting="soft")` | the members |
| Importance | `permutation_importance(model, X_val, y_val)` | `n_repeats` |

Every classifier above has a `...Regressor` twin for regression (for example `RandomForestRegressor`, `SVR`, `KNeighborsRegressor`).

**Next:** [Stage 7: Unsupervised learning](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/unsupervised-learning/).
