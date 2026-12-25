---
title: "Stage 3: Your First Model with scikit-learn"
description: The end-to-end supervised learning workflow - split, baseline, preprocessing pipelines, training, evaluation, cross-validation and saving a model.
order: 3
tags:
  - machine-learning
  - python
  - scikit-learn
---

## 1. The workflow you'll reuse forever

Almost every supervised ML project follows the same steps:

1. **Get the data** and define the target (what to predict).
2. **Split** off a test set and don't look at it again until the end.
3. **Build a baseline**: the dumbest reasonable prediction.
4. **Preprocess**: impute missing values, scale numbers, encode categories.
5. **Train** a model, and **evaluate** it with cross-validation.
6. **Improve**: features, models, hyperparameters (Stages 4–6).
7. **Final check** on the test set, then **save** the model.

This stage walks through all of them once, on the used-cars data from Stage 2. Theory background: [Learning paradigms and model evaluation](/courses/Machine%20Learning/For%20Exams/Learning_Paradigms_and_Model_Evaluation/).

## 2. The scikit-learn API in one minute

scikit-learn has three kinds of object, all with the same method names:

| Kind | Methods | Examples |
| --- | --- | --- |
| **Estimator** | `fit(X, y)` learns parameters from data | every model |
| **Predictor** | `predict(X)`, sometimes `predict_proba(X)` | `LinearRegression`, `RandomForestClassifier` |
| **Transformer** | `fit(X)` then `transform(X)`, or `fit_transform(X)` | `StandardScaler`, `OneHotEncoder`, `PCA` |

Learned parameters get a trailing underscore: `scaler.mean_`, `model.coef_`. Settings chosen by you (hyperparameters) are constructor arguments: `RandomForestRegressor(n_estimators=200)`.

## 3. Get the data

The same generator as Stage 2, wrapped in a function so this page stands on its own:

```python
import numpy as np
import pandas as pd

def make_cars(n=1000, seed=0):
    rng = np.random.default_rng(seed)
    age = rng.integers(0, 15, n)
    km = (age * rng.uniform(8_000, 20_000, n)).round(-2)
    engine = rng.choice([1.0, 1.4, 1.6, 2.0, 3.0], n)
    fuel = rng.choice(["petrol", "diesel", "electric"], n, p=[0.55, 0.35, 0.10])
    price = (30_000 * 0.88 ** age - 0.03 * km + 4_000 * engine
             + np.where(fuel == "electric", 6_000, 0) + rng.normal(0, 1_500, n))
    price = price.clip(min=500).round(-1)     # no car is worth less than its scrap value
    df = pd.DataFrame({"age": age, "km": km, "engine_l": engine, "fuel": fuel, "price": price})
    df.loc[rng.choice(n, n // 20, replace=False), "km"] = np.nan    # 5% missing mileage
    return df

df = make_cars()
X = df.drop(columns="price")     # features: keep as a DataFrame, pipelines can use column names
y = df["price"]                  # target
print(X.shape, y.shape)
print(X.head(3))
```

Output:

```text
(1000, 4) (1000,)
   age        km  engine_l      fuel
0   12       NaN       1.4  electric
1    9  166500.0       1.0    petrol
2    7  135100.0       1.6  electric
```

## 4. Split off a test set first

```python
from sklearn.model_selection import train_test_split

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42)
print(len(X_train), "train /", len(X_test), "test")
```

Output:

```text
800 train / 200 test
```

The test set simulates **future, unseen data**. Every decision (features, model, hyperparameters) is made using the training set only. If you keep checking test scores while tuning, you are tuning to the test set, and the final number is optimistically biased.

`random_state` fixes the shuffle, so the split (and your results) are reproducible. For classification, add `stratify=y` to keep the class proportions the same in both sets.

## 5. A baseline

Before any real model, ask: how good is a prediction that ignores the features?

```python
from sklearn.dummy import DummyRegressor
from sklearn.metrics import mean_absolute_error

baseline = DummyRegressor(strategy="median").fit(X_train, y_train)
print("baseline MAE:", round(mean_absolute_error(y_test, baseline.predict(X_test))))
```

Output:

```text
baseline MAE: 8090
```

Predicting the median price for every car is off by this much on average. Any model worth keeping must beat it clearly. Without a baseline, you can't tell whether a number like "MAE = 2000" is good.

## 6. Preprocessing with pipelines

### 6.1 The problem

Our data has missing values (`km`), features on very different scales (`age` around 10, `km` around 100,000) and text (`fuel`). Each column type needs different treatment:

- **numeric:** fill missing values, then standardize;
- **categorical:** one-hot encode.

### 6.2 The solution: ColumnTransformer inside a Pipeline

```python
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.linear_model import LinearRegression

numeric = ["age", "km", "engine_l"]
categorical = ["fuel"]

preprocess = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), numeric),
    ("cat", OneHotEncoder(handle_unknown="ignore"), categorical),
])

model = Pipeline([
    ("prep", preprocess),
    ("reg", LinearRegression()),
])
model.fit(X_train, y_train)
print("linear MAE:", round(mean_absolute_error(y_test, model.predict(X_test))))
```

Output:

```text
linear MAE: 1722
```

Already far better than the baseline. What the pipeline does:

- On `fit`, each step is **fitted on the training data only**: the imputer learns the training medians, the scaler learns the training means and standard deviations, the encoder learns the categories, and the regressor learns its weights.
- On `predict`, the **same learned** transformations are applied to the new data.

> **Why this matters (data leakage):** if you scaled or imputed using the whole dataset before splitting, statistics of the test set would leak into training, and your scores would be optimistic. Putting every preprocessing step in a pipeline makes leakage impossible.

`handle_unknown="ignore"` means a category never seen in training (say, `"hybrid"`) becomes all zeros instead of crashing at prediction time.

You can look inside a fitted pipeline:

```python
prep = model.named_steps["prep"]
print(prep.get_feature_names_out())
print(model.named_steps["reg"].coef_.round(0))
```

Output:

```text
['num__age' 'num__km' 'num__engine_l' 'cat__fuel_diesel'
 'cat__fuel_electric' 'cat__fuel_petrol']
[-7767. -1553.  2720. -2123.  4239. -2116.]
```

Because the numbers were standardized, each coefficient is "price change per standard deviation of that feature", so they are comparable across features: age matters most.

## 7. Metrics for regression

| Metric | Meaning | Code |
| --- | --- | --- |
| MAE | Average absolute error, in the target's units | `mean_absolute_error` |
| RMSE | Root of the mean squared error; punishes large errors more | `root_mean_squared_error` |
| R² | Fraction of the target's variance explained (1 is perfect, 0 is no better than the mean) | `r2_score` |

```python
from sklearn.metrics import root_mean_squared_error, r2_score

pred = model.predict(X_test)
print(f"MAE  {mean_absolute_error(y_test, pred):8.0f}")
print(f"RMSE {root_mean_squared_error(y_test, pred):8.0f}")
print(f"R2   {r2_score(y_test, pred):8.3f}")
```

Output:

```text
MAE      1722
RMSE     2218
R2      0.950
```

## 8. Try a different model

Swapping the model is one line, because the preprocessing is shared:

```python
from sklearn.ensemble import RandomForestRegressor

forest = Pipeline([
    ("prep", preprocess),
    ("reg", RandomForestRegressor(n_estimators=200, random_state=0)),
])
forest.fit(X_train, y_train)
print("forest MAE:", round(mean_absolute_error(y_test, forest.predict(X_test))))
```

Output:

```text
forest MAE: 1397
```

The forest beats the linear model because price falls **non-linearly** with age (0.88 to the power of age), which a straight line can't capture. Stage 4 shows how to give a linear model non-linear features instead.

> Strictly, we've now looked at the test set twice to compare models. In a real project, compare models with **cross-validation on the training set** (next section) and touch the test set only once at the end.

## 9. Cross-validation

A single train/validation split is noisy: a lucky split flatters a model. **k-fold cross-validation** splits the training set into $k$ folds, trains on $k-1$ of them and validates on the remaining one, $k$ times, then averages:

```python
from sklearn.model_selection import cross_val_score

for name, pipe in [("linear", model), ("forest", forest)]:
    scores = -cross_val_score(pipe, X_train, y_train, cv=5,
                              scoring="neg_mean_absolute_error")
    print(f"{name:7s} MAE {scores.mean():6.0f} +/- {scores.std():4.0f}")
```

Output:

```text
linear  MAE   1957 +/-   64
forest  MAE   1515 +/-  120
```

scikit-learn's scorers follow "higher is better", so error metrics come negated: `neg_mean_absolute_error`. Negate them back for reporting. The spread (`std`) tells you how much the score depends on the particular split.

## 10. Save and reuse the model

```python
import joblib

joblib.dump(forest, "car_price_model.joblib")
loaded = joblib.load("car_price_model.joblib")

new_cars = pd.DataFrame({
    "age": [1, 10], "km": [12_000, np.nan], "engine_l": [2.0, 1.4],
    "fuel": ["electric", "diesel"]})
print(loaded.predict(new_cars).round(-2))
```

Output:

```text
[38300.  9300.]
```

The saved file contains the **whole pipeline**: imputation, scaling and encoding included, so raw data goes in directly. Note the missing mileage in the second car is handled automatically.

> **Security:** `joblib.load` (like `pickle`) can run arbitrary code. Only load model files you created or trust.

## 11. Exercises

**1.** Add the `km_per_year` feature from Stage 2 as a column of `X` and check whether the linear model's cross-validated MAE improves.

<details>
<summary>Solution</summary>

Compute it in the DataFrame (from age and mileage), then add it to the numeric column list. The imputer handles the missing values it inherits from `km`.

```python
X2 = X.copy()
X2["km_per_year"] = X2["km"] / (X2["age"] + 1)
prep2 = ColumnTransformer([
    ("num", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()),
     numeric + ["km_per_year"]),
    ("cat", OneHotEncoder(handle_unknown="ignore"), categorical),
])
lin2 = make_pipeline(prep2, LinearRegression())
X2_train = X2.loc[X_train.index]
score = -cross_val_score(lin2, X2_train, y_train, cv=5, scoring="neg_mean_absolute_error").mean()
print(round(score))
```

The cross-validated MAE drops from about 1957 to about 1547: one well-chosen feature helps the linear model a lot.

</details>

**2.** The relationship between price and age is roughly exponential. Train the linear pipeline to predict `log(price)` instead, and convert predictions back with `exp`. Compare the test MAE. (The generator floors prices at 500, so they are all positive and the log is defined.)

<details>
<summary>Solution</summary>

`TransformedTargetRegressor` applies a function to `y` for training and its inverse to the predictions.

```python
from sklearn.compose import TransformedTargetRegressor

log_model = TransformedTargetRegressor(
    regressor=Pipeline([("prep", preprocess), ("reg", LinearRegression())]),
    func=np.log, inverse_func=np.exp)
log_model.fit(X_train, y_train)
print("log-target MAE:", round(mean_absolute_error(y_test, log_model.predict(X_test))))
```

It comes out **worse** (about 2158 against 1722). Price here isn't purely multiplicative: mileage and engine size add fixed amounts, and the price floor distorts the cheapest cars, so a log model is wrong in a different way. The lesson: a target transform is a hypothesis to test, not a guaranteed improvement.

</details>

**3.** Build a classification version: predict whether a car is **expensive** (price above the training median). Use `LogisticRegression` with the same preprocessing and report the test accuracy, with a `DummyClassifier` as baseline.

<details>
<summary>Solution</summary>

Use the **training** median as the threshold, so no test information leaks in.

```python
from sklearn.linear_model import LogisticRegression
from sklearn.dummy import DummyClassifier
from sklearn.metrics import accuracy_score

threshold = y_train.median()
yc_train, yc_test = (y_train > threshold).astype(int), (y_test > threshold).astype(int)

clf = Pipeline([("prep", preprocess), ("clf", LogisticRegression())]).fit(X_train, yc_train)
dummy = DummyClassifier(strategy="most_frequent").fit(X_train, yc_train)
print("dummy   ", accuracy_score(yc_test, dummy.predict(X_test)))
print("logistic", accuracy_score(yc_test, clf.predict(X_test)))
```

</details>

## 12. Common bugs

> **Common bug:** fitting the scaler on all the data, then splitting. Always split first, and keep preprocessing inside the pipeline.

> **Common bug:** `ValueError: Expected 2D array, got 1D array`. A single feature must have shape `(n, 1)`: use `X[["col"]]` (a DataFrame), not `X["col"]` (a Series).

> **Common bug:** using `fit_transform` on the test set. On new data, only ever call `transform` (or `predict`), never `fit`.

## 13. Cheat sheet

| Task | Code |
| --- | --- |
| Split | `train_test_split(X, y, test_size=0.2, random_state=42, stratify=...)` |
| Baseline | `DummyRegressor()`, `DummyClassifier()` |
| Different preprocessing per column | `ColumnTransformer([(name, transformer, columns), ...])` |
| Chain steps | `Pipeline([(name, step), ...])` or `make_pipeline(...)` |
| Missing values | `SimpleImputer(strategy="median")` |
| Scale | `StandardScaler()` |
| Encode categories | `OneHotEncoder(handle_unknown="ignore")` |
| Cross-validate | `cross_val_score(pipe, X, y, cv=5, scoring=...)` |
| Save and load | `joblib.dump(m, path)`, `joblib.load(path)` |

**Next:** [Stage 4: Linear models, from scratch and in scikit-learn](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/linear-models-from-scratch/).
