---
title: "Stage 5: Evaluating and Tuning Models"
description: Classification metrics beyond accuracy, decision thresholds, ROC and precision-recall curves, cross-validation done right, hyperparameter search, learning curves and data leakage.
order: 5
tags:
  - machine-learning
  - python
  - scikit-learn
  - evaluation
---

## 1. Why a whole stage on evaluation

A model is only as good as your way of measuring it. Most ML mistakes in practice aren't bad models: they are **bad evaluations** that make a bad model look good. This stage teaches you to pick the right metric, estimate it honestly, and tune hyperparameters without fooling yourself.

Theory background: [Learning paradigms and model evaluation](/courses/Machine%20Learning/For%20Exams/Learning_Paradigms_and_Model_Evaluation/).

## 2. When accuracy lies

Imagine a fault detector where 5% of machines are faulty:

```python
import numpy as np
import matplotlib.pyplot as plt
from sklearn.datasets import make_classification
from sklearn.model_selection import train_test_split
from sklearn.dummy import DummyClassifier

X, y = make_classification(n_samples=4000, n_features=20, n_informative=6,
                           weights=[0.95, 0.05], flip_y=0.01, random_state=0)
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.25,
                                                    stratify=y, random_state=0)
print("fraction faulty:", y.mean().round(3))

lazy = DummyClassifier(strategy="most_frequent").fit(X_train, y_train)
print("accuracy of always saying 'healthy':", lazy.score(X_test, y_test))
```

Output:

```text
fraction faulty: 0.054
accuracy of always saying 'healthy': 0.946
```

A model that **never** detects a fault scores 95% accuracy. On imbalanced problems, accuracy is close to meaningless. We need metrics that look at each kind of error.

## 3. The confusion matrix and its metrics

Train a real model, then count the four outcomes:

```python
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import make_pipeline
from sklearn.metrics import confusion_matrix, classification_report

clf = make_pipeline(StandardScaler(), LogisticRegression()).fit(X_train, y_train)
y_pred = clf.predict(X_test)
print(confusion_matrix(y_test, y_pred))
```

Output:

```text
[[946   0]
 [ 38  16]]
```

Rows are the **true** class, columns the **predicted** class:

| | Predicted healthy (0) | Predicted faulty (1) |
| --- | --- | --- |
| **Actually healthy (0)** | True negatives (TN) | False positives (FP): false alarms |
| **Actually faulty (1)** | False negatives (FN): missed faults | True positives (TP) |

From these four counts:

$$
\text{precision} = \frac{TP}{TP + FP},
\qquad
\text{recall} = \frac{TP}{TP + FN},
\qquad
F_1 = \frac{2\cdot\text{precision}\cdot\text{recall}}{\text{precision} + \text{recall}}.
$$

- **Precision:** of the machines we flagged, how many were really faulty? (Cost of false alarms.)
- **Recall:** of the faulty machines, how many did we catch? (Cost of misses.)
- **F1:** a single number balancing the two.

```python
print(classification_report(y_test, y_pred, digits=3))
```

Output:

```text
              precision    recall  f1-score   support

           0      0.961     1.000     0.980       946
           1      1.000     0.296     0.457        54

    accuracy                          0.962      1000
   macro avg      0.981     0.648     0.719      1000
weighted avg      0.963     0.962     0.952      1000
```

Read the row for class 1, the class you care about. Accuracy looks great, but the recall shows how many faults are actually being caught.

## 4. Decision thresholds

`predict` uses a threshold of 0.5 on the predicted probability. That's arbitrary: **you** should choose it based on the cost of each error. Missing a fault might cost far more than a false alarm.

```python
from sklearn.metrics import precision_score, recall_score

proba = clf.predict_proba(X_test)[:, 1]          # P(faulty) for each test machine
for t in [0.5, 0.3, 0.1]:
    pred_t = (proba >= t).astype(int)
    print(f"threshold {t:.1f}: precision {precision_score(y_test, pred_t):.3f}"
          f"   recall {recall_score(y_test, pred_t):.3f}")
```

Output:

```text
threshold 0.5: precision 1.000   recall 0.296
threshold 0.3: precision 0.600   recall 0.444
threshold 0.1: precision 0.305   recall 0.741
```

Lowering the threshold catches more faults (recall up) at the price of more false alarms (precision down). This is the **precision-recall trade-off**: you can't improve both just by moving the threshold.

> **Rule:** choose the threshold on **validation** data (or with cross-validation), never on the test set, or the test score will be optimistic.

## 5. Threshold-free metrics: ROC and PR curves

To compare models without picking a threshold, sweep all thresholds at once.

```python
from sklearn.metrics import roc_auc_score, average_precision_score, RocCurveDisplay, PrecisionRecallDisplay

print("ROC AUC          :", round(roc_auc_score(y_test, proba), 3))
print("average precision:", round(average_precision_score(y_test, proba), 3))
print("(random guessing gives ROC AUC 0.5 and average precision", y_test.mean().round(3), ")")

fig, axes = plt.subplots(1, 2, figsize=(10, 4))
RocCurveDisplay.from_predictions(y_test, proba, ax=axes[0])
PrecisionRecallDisplay.from_predictions(y_test, proba, ax=axes[1])
plt.tight_layout()
plt.show()
```

Output:

```text
ROC AUC          : 0.885
average precision: 0.578
(random guessing gives ROC AUC 0.5 and average precision 0.054 )
```

| Curve | Axes | Summary number | Best when |
| --- | --- | --- | --- |
| **ROC** | True-positive rate vs false-positive rate | ROC AUC: the probability that a random positive is scored above a random negative | Classes are roughly balanced |
| **Precision-recall** | Precision vs recall | Average precision | The positive class is **rare** |

With rare positives, ROC AUC can look excellent while precision is poor, because there are so many negatives that even a small false-positive *rate* means many false alarms. Prefer the PR curve and average precision there.

## 6. Cross-validation done right

### 6.1 Stratified folds

For classification, use **stratified** folds so that each fold keeps the class balance. With 5% positives, a plain random fold could end up with very few:

```python
from sklearn.model_selection import StratifiedKFold, cross_validate

cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=0)
res = cross_validate(clf, X_train, y_train, cv=cv,
                     scoring=["accuracy", "recall", "f1", "average_precision"])
for metric in ["accuracy", "recall", "f1", "average_precision"]:
    s = res[f"test_{metric}"]
    print(f"{metric:18s} {s.mean():.3f} +/- {s.std():.3f}")
```

Output:

```text
accuracy           0.957 +/- 0.003
recall             0.321 +/- 0.057
f1                 0.444 +/- 0.057
average_precision  0.531 +/- 0.055
```

(Passing an integer `cv=5` to a classifier already uses stratified folds, but without shuffling. Being explicit is clearer.)

`cross_validate` reports several metrics at once. Always look at the spread: if two models differ by less than the standard deviation, the difference may be noise.

### 6.2 Other splitting schemes

| Situation | Splitter | Why |
| --- | --- | --- |
| Ordinary classification | `StratifiedKFold` | Keeps class proportions |
| Several rows per subject (patient, robot, recording) | `GroupKFold` | Keeps each group in one fold, so the model can't memorize a subject |
| Time series | `TimeSeriesSplit` | Always trains on the past and validates on the future |

Using a random split on grouped or time-ordered data is a common source of wildly optimistic scores.

## 7. Hyperparameter search

**Hyperparameters** are settings you choose before training (regularization strength, tree depth, number of neighbours). Search for them with cross-validation on the training set.

### 7.1 Grid search

Parameters of steps inside a pipeline are named `stepname__parameter` (two underscores):

```python
from sklearn.model_selection import GridSearchCV
from sklearn.svm import SVC

pipe = make_pipeline(StandardScaler(), SVC())
print([k for k in pipe.get_params() if k.startswith("svc__")][:6])   # how parameters are named

grid = GridSearchCV(pipe,
                    param_grid={"svc__C": [0.1, 1, 10], "svc__gamma": [0.01, 0.1, 1]},
                    cv=cv, scoring="average_precision", n_jobs=-1)
grid.fit(X_train, y_train)
print("best params:", grid.best_params_)
print("best CV average precision:", round(grid.best_score_, 3))
```

Output:

```text
['svc__C', 'svc__break_ties', 'svc__cache_size', 'svc__class_weight', 'svc__coef0', 'svc__decision_function_shape']
best params: {'svc__C': 10, 'svc__gamma': 0.01}
best CV average precision: 0.667
```

Grid search tried all 9 combinations, 5 folds each (45 fits), then **refit** the best combination on the full training set. `grid` itself now behaves like that best model: `grid.predict(...)`.

### 7.2 Randomized search

Grids grow exponentially with the number of parameters. **Randomized search** samples a fixed number of combinations from distributions, which usually finds good settings much faster:

```python
from sklearn.model_selection import RandomizedSearchCV
from scipy.stats import loguniform

rand = RandomizedSearchCV(pipe,
                          param_distributions={"svc__C": loguniform(1e-2, 1e2),
                                               "svc__gamma": loguniform(1e-3, 1e0)},
                          n_iter=15, cv=cv, scoring="average_precision",
                          random_state=0, n_jobs=-1)
rand.fit(X_train, y_train)
print("best params:", {k: round(float(v), 4) for k, v in rand.best_params_.items()})
print("best CV average precision:", round(rand.best_score_, 3))
```

Output:

```text
best params: {'svc__C': 2.5766, 'svc__gamma': 0.0431}
best CV average precision: 0.673
```

Use a **log-uniform** distribution for parameters that span orders of magnitude, such as `C`, `gamma`, `alpha` and learning rates.

### 7.3 The final, single test-set evaluation

Only now, with everything chosen, touch the test set once:

```python
from sklearn.metrics import average_precision_score
best = grid.best_estimator_
test_scores = best.decision_function(X_test)     # SVC gives scores; ranking metrics only need scores
print("test average precision:", round(average_precision_score(y_test, test_scores), 3))
```

Output:

```text
test average precision: 0.672
```

The test score should be close to the cross-validated estimate. A much lower test score is a sign that the search overfitted the validation folds.

## 8. Diagnosing with learning curves

A **learning curve** shows training and validation scores as the training set grows. It tells you whether more data would help:

```python
from sklearn.model_selection import learning_curve

sizes, train_sc, val_sc = learning_curve(best, X_train, y_train, cv=cv,
                                         scoring="average_precision",
                                         train_sizes=np.linspace(0.1, 1.0, 5), n_jobs=-1)
for s, tr, va in zip(sizes, train_sc.mean(axis=1), val_sc.mean(axis=1)):
    print(f"{s:5d} examples: train {tr:.3f}   validation {va:.3f}")

fig, ax = plt.subplots(figsize=(5, 3.5))
ax.plot(sizes, train_sc.mean(axis=1), "o-", label="train")
ax.plot(sizes, val_sc.mean(axis=1), "o-", label="validation")
ax.set(xlabel="training examples", ylabel="average precision", title="Learning curve")
ax.legend()
plt.show()
```

Output:

```text
  240 examples: train 0.909   validation 0.523
  780 examples: train 0.890   validation 0.592
 1320 examples: train 0.867   validation 0.643
 1860 examples: train 0.834   validation 0.638
 2400 examples: train 0.846   validation 0.667
```

| Pattern | Diagnosis | What helps |
| --- | --- | --- |
| Big gap: train high, validation lower but still rising | **Overfitting** (variance) | More data, more regularization, a simpler model |
| Both low and close together | **Underfitting** (bias) | A more flexible model, better features |
| Both high and close | Good | Ship it |

Our SVM shows the first pattern: training score well above validation, with validation still climbing as data is added (0.52 to 0.67). Collecting more data is likely to help this model.

## 9. Data leakage: a demonstration

**Leakage** is when information from the validation or test data sneaks into training. Here's a dramatic example: the labels are **pure random noise**, so no model can genuinely beat 50%.

```python
from sklearn.feature_selection import SelectKBest, f_classif
from sklearn.model_selection import cross_val_score

rng = np.random.default_rng(0)
X_noise = rng.normal(size=(100, 10_000))       # 100 samples, 10,000 random features
y_noise = rng.integers(0, 2, 100)              # random labels

# WRONG: select the "best" features using ALL the data, then cross-validate
X_selected = SelectKBest(f_classif, k=20).fit_transform(X_noise, y_noise)
wrong = cross_val_score(LogisticRegression(), X_selected, y_noise, cv=5).mean()

# RIGHT: feature selection inside the pipeline, so it is redone within each training fold
right_pipe = make_pipeline(SelectKBest(f_classif, k=20), LogisticRegression())
right = cross_val_score(right_pipe, X_noise, y_noise, cv=5).mean()

print(f"leaky CV accuracy:  {wrong:.2f}")
print(f"honest CV accuracy: {right:.2f}")
```

Output:

```text
leaky CV accuracy:  0.87
honest CV accuracy: 0.48
```

The leaky version picked features that happened to correlate with the labels **including the validation labels**, so it "predicts" noise far better than chance. The honest version shows the truth: about 50%.

**Every step that learns from data** (scaling, imputing, feature selection, PCA, target encoding, oversampling) must go inside the pipeline that cross-validation refits for each fold.

## 10. Exercises

**1.** For the fault detector, find the **highest** threshold that achieves at least 90% recall, choosing it with cross-validated probabilities on the training set (`cross_val_predict(..., method="predict_proba")`). Then report precision and recall on the test set at that threshold.

<details>
<summary>Solution</summary>

`cross_val_predict` gives each training example a probability from a model that didn't see it, which is safe for tuning the threshold.

```python
from sklearn.model_selection import cross_val_predict
from sklearn.metrics import precision_recall_curve

oof = cross_val_predict(clf, X_train, y_train, cv=cv, method="predict_proba")[:, 1]
prec, rec, thr = precision_recall_curve(y_train, oof)
ok = rec[:-1] >= 0.90                 # rec has one more entry than thr
t = thr[ok].max()
pred_t = (clf.predict_proba(X_test)[:, 1] >= t).astype(int)
print(f"threshold {t:.3f}: test precision {precision_score(y_test, pred_t):.3f}, "
      f"recall {recall_score(y_test, pred_t):.3f}")
```

Two honest observations. Test recall lands near, but slightly below, 90%: a threshold tuned on one set of data doesn't hit its target exactly on another. And precision collapses to about 13%: to catch 9 out of 10 faults, this linear model must raise a lot of false alarms. The fix for that is a better model (the SVM in §7 ranks much better), not a better threshold.

</details>

**2.** Logistic regression has a `class_weight="balanced"` option that up-weights the rare class during training. Compare its cross-validated recall and average precision with the default.

<details>
<summary>Solution</summary>

Class weights mostly act like moving the threshold: recall rises, precision falls. Ranking quality (average precision) usually changes little.

```python
for cw in [None, "balanced"]:
    m = make_pipeline(StandardScaler(), LogisticRegression(class_weight=cw))
    r = cross_validate(m, X_train, y_train, cv=cv, scoring=["recall", "average_precision"])
    print(cw, round(r["test_recall"].mean(), 3), round(r["test_average_precision"].mean(), 3))
```

</details>

**3.** Write a **validation curve** for `C` in logistic regression (`validation_curve`) over `np.logspace(-6, 2, 9)`. Score it twice, with `"average_precision"` and with `"neg_log_loss"`. Where does it underfit, and why do the two metrics disagree?

<details>
<summary>Solution</summary>

```python
from sklearn.model_selection import validation_curve

Cs = np.logspace(-6, 2, 9)
for scoring in ["average_precision", "neg_log_loss"]:
    tr, va = validation_curve(make_pipeline(StandardScaler(), LogisticRegression()),
                              X_train, y_train, param_name="logisticregression__C",
                              param_range=Cs, cv=cv, scoring=scoring)
    print(scoring)
    for c, a, b in zip(Cs, tr.mean(axis=1), va.mean(axis=1)):
        print(f"  C={c:<8g} train {a:.3f}  validation {b:.3f}")
```

Average precision barely moves, even at `C = 1e-6`. It only depends on how the examples are **ranked**, and shrinking all the weights towards zero mostly keeps their direction, so the ranking survives. Log loss scores the **probabilities** themselves: with tiny `C` they collapse towards the base rate of 5%, and both train and validation log loss get clearly worse together, which is the signature of underfitting. The lesson: the metric you watch decides what you can see.

</details>

## 11. Cheat sheet

| Task | Code |
| --- | --- |
| Confusion matrix | `confusion_matrix(y_true, y_pred)` |
| Per-class precision, recall, F1 | `classification_report(y_true, y_pred)` |
| Probabilities for thresholds | `clf.predict_proba(X)[:, 1]` |
| Ranking metrics | `roc_auc_score`, `average_precision_score` |
| Curves | `RocCurveDisplay`, `PrecisionRecallDisplay` |
| Stratified CV | `StratifiedKFold(5, shuffle=True, random_state=0)` |
| Several metrics | `cross_validate(m, X, y, cv=cv, scoring=[...])` |
| Out-of-fold predictions | `cross_val_predict(m, X, y, cv=cv, method="predict_proba")` |
| Grid search | `GridSearchCV(pipe, {"step__param": [...]}, cv=cv)` |
| Random search | `RandomizedSearchCV(pipe, {...: loguniform(a, b)}, n_iter=...)` |
| Diagnose | `learning_curve`, `validation_curve` |

**Next:** [Stage 6: Trees, SVMs, neighbours and ensembles](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/trees-svms-and-ensembles/).
