---
title: "Stage 2: Data with pandas and matplotlib"
description: Load, inspect, clean, transform and plot tabular data, then hand it to a model as NumPy arrays.
order: 2
tags:
  - machine-learning
  - python
  - pandas
  - matplotlib
---

## 1. Why this stage matters

Real projects spend more time on data than on models. Before training anything you need to answer: What columns are there? Which are missing values? Which are text? Are there outliers? How do the features relate to the target?

**pandas** answers these questions for tables of data, and **matplotlib** shows you the answers. By the end of this stage you can take a messy CSV file and turn it into a clean feature matrix `X` and target vector `y`.

## 2. A messy dataset to practise on

Real data is never clean, so we'll generate a small, deliberately messy CSV of **used cars**: price depends on age, mileage, engine size and fuel type, with missing values, inconsistent text and one data-entry error.

```python
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
n = 300
age = rng.integers(0, 15, n)
km = (age * rng.uniform(8_000, 20_000, n)).round(-2)
engine = rng.choice([1.0, 1.4, 1.6, 2.0, 3.0], n)
fuel = rng.choice(["petrol", "diesel", "electric"], n, p=[0.55, 0.35, 0.10])
price = (30_000 * 0.88 ** age - 0.03 * km + 4_000 * engine
         + np.where(fuel == "electric", 6_000, 0) + rng.normal(0, 1_500, n))
price = price.clip(min=500).round(-1)     # no car is worth less than its scrap value

df = pd.DataFrame({"age": age, "km": km, "engine_l": engine, "fuel": fuel, "price": price})
df.loc[rng.choice(n, 15, replace=False), "km"] = np.nan                 # missing values
df.loc[rng.choice(n, 10, replace=False), "fuel"] = "Petrol "            # inconsistent text
df.loc[5, "price"] = 9_999_999                                           # a typo
df.to_csv("cars.csv", index=False)
print("saved", df.shape)
```

Output:

```text
saved (300, 5)
```

From here on we pretend we've just been handed `cars.csv`.

## 3. Loading and first look

```python
pd.set_option("display.width", 100)
df = pd.read_csv("cars.csv")
print(df.head())
print(df.shape)
```

Output:

```text
   age        km  engine_l    fuel    price
0   12   97400.0       1.6  petrol  10960.0
1    9  111400.0       2.0  diesel  13350.0
2    7   62600.0       2.0  diesel  17720.0
3    4   63300.0       3.0  diesel  28900.0
4    4   45100.0       1.0  diesel  20280.0
(300, 5)
```

`head()` shows the first rows. Next, the column types and missing counts:

```python
df.info()
```

Output:

```text
<class 'pandas.DataFrame'>
RangeIndex: 300 entries, 0 to 299
Data columns (total 5 columns):
 #   Column    Non-Null Count  Dtype  
---  ------    --------------  -----  
 0   age       300 non-null    int64  
 1   km        285 non-null    float64
 2   engine_l  300 non-null    float64
 3   fuel      300 non-null    str    
 4   price     300 non-null    float64
dtypes: float64(3), int64(1), str(1)
memory usage: 11.8 KB
```

`info()` tells you that `km` has fewer non-null values than the others (missing data) and that `fuel` is text. Then the summary statistics of the numeric columns:

```python
print(df.describe().round(1))
```

Output:

```text
         age        km  engine_l      price
count  300.0     285.0     300.0      300.0
mean     7.4  105524.9       1.8    51166.4
std      4.4   70178.0       0.6   576410.9
min      0.0       0.0       1.0      560.0
25%      4.0   49100.0       1.4     9435.0
50%      8.0  103200.0       1.6    15490.0
75%     11.2  149300.0       2.0    25045.0
max     14.0  275300.0       3.0  9999999.0
```

Look at the `max` of `price`: almost 10 million, far above everything else. `describe()` is the fastest way to spot impossible values.

For text columns, count the categories:

```python
print(df["fuel"].value_counts())
```

Output:

```text
fuel
petrol      161
diesel      107
electric     22
Petrol       10
Name: count, dtype: int64
```

`"Petrol "` (capital P, trailing space) should be the same category as `"petrol"`.

## 4. Selecting data

A **DataFrame** is a table; each column is a **Series**.

```python
print(type(df["price"]))
print(df[["age", "price"]].head(3))          # several columns -> DataFrame
print(df.loc[0, "price"], df.iloc[0, 4])    # by label, by position
print(df.loc[df["age"] < 2, ["age", "km", "price"]].head(3))   # rows by condition
```

Output:

```text
<class 'pandas.Series'>
   age    price
0   12  10960.0
1    9  13350.0
2    7  17720.0
10960.0 10960.0
   age       km      price
5    0      0.0  9999999.0
6    1  19300.0    32430.0
7    0      0.0    36230.0
```

- `df.loc[rows, cols]` selects by **label** (row index and column names), and accepts boolean masks.
- `df.iloc[rows, cols]` selects by **integer position**, like NumPy.

Combine conditions with `&` (and), `|` (or), `~` (not), with parentheses around each condition:

```python
mask = (df["fuel"] == "diesel") & (df["engine_l"] >= 2.0)
print(mask.sum(), "big diesel cars")
```

Output:

```text
42 big diesel cars
```

## 5. Cleaning

### 5.1 Fix inconsistent text

```python
df["fuel"] = df["fuel"].str.strip().str.lower()
print(df["fuel"].value_counts())
```

Output:

```text
fuel
petrol      171
diesel      107
electric     22
Name: count, dtype: int64
```

The `.str` accessor applies string methods to every value in the column.

### 5.2 Remove impossible values

```python
print(df["price"].sort_values(ascending=False).head(3))
df = df[df["price"] < 200_000].copy()
print(df.shape)
```

Output:

```text
5      9999999.0
228      44450.0
119      44080.0
Name: price, dtype: float64
(299, 5)
```

Only drop values you have a reason to believe are **errors**. Genuine extreme values carry information; deleting them because they are inconvenient biases your model.

### 5.3 Missing values

```python
print(df.isna().sum())
```

Output:

```text
age          0
km          15
engine_l     0
fuel         0
price        0
dtype: int64
```

Three options, from crudest to best:

1. **Drop the rows:** `df.dropna()`. Fine if very few rows are affected.
2. **Fill with a statistic:** the median is robust to outliers.
3. **Fill using a model** of the other columns, or let the ML pipeline do it (Stage 3, `SimpleImputer`).

Here, mileage is strongly related to age, so filling with the median mileage **for cars of the same age** is better than one global median:

```python
df["km"] = df["km"].fillna(df.groupby("age")["km"].transform("median"))
print(df["km"].isna().sum(), "missing left")
```

Output:

```text
0 missing left
```

> **pandas 3 note:** always assign the result back (`df["km"] = df["km"].fillna(...)`). The old `df["km"].fillna(..., inplace=True)` style no longer modifies `df`.

## 6. Transforming

### 6.1 New features

Good features often matter more than the choice of model:

```python
df["km_per_year"] = df["km"] / (df["age"] + 1)       # +1 avoids division by zero for new cars
df["is_new"] = (df["age"] <= 1).astype(int)
print(df[["age", "km", "km_per_year", "is_new"]].head(3).round(0))
```

Output:

```text
   age        km  km_per_year  is_new
0   12   97400.0       7492.0       0
1    9  111400.0      11140.0       0
2    7   62600.0       7825.0       0
```

### 6.2 Group and aggregate

`groupby` splits the table by a column, computes something per group, and combines the results. It answers questions like "what's the average price by fuel type?":

```python
print(df.groupby("fuel")["price"].agg(["count", "mean", "median"]).round(0))
```

Output:

```text
          count     mean   median
fuel                             
diesel      106  18573.0  16770.0
electric     22  24975.0  21920.0
petrol      171  16560.0  14500.0
```

### 6.3 Encoding categories as numbers

Models need numbers. **One-hot encoding** turns a category into one 0/1 column per value:

```python
encoded = pd.get_dummies(df, columns=["fuel"], dtype=int)
print(encoded.columns.tolist())
```

Output:

```text
['age', 'km', 'engine_l', 'price', 'km_per_year', 'is_new', 'fuel_diesel', 'fuel_electric', 'fuel_petrol']
```

In Stage 3 you'll do the same with scikit-learn's `OneHotEncoder`, which remembers the categories seen in training. That matters when new data arrives with a category missing or a new one added.

## 7. Plotting

A plot answers "what does this data look like?" faster than any table.

### 7.1 Distributions

```python
import matplotlib.pyplot as plt

fig, axes = plt.subplots(1, 2, figsize=(10, 3.5))
axes[0].hist(df["price"], bins=30)
axes[0].set(title="Price", xlabel="price", ylabel="count")
axes[1].hist(df["km"], bins=30, color="tab:orange")
axes[1].set(title="Mileage", xlabel="km")
plt.tight_layout()
plt.show()
```

Use histograms to check for skew, outliers and odd spikes (for example, a pile of zeros meaning "unknown").

### 7.2 Relationships with the target

```python
fig, ax = plt.subplots(figsize=(6, 4))
for fuel, group in df.groupby("fuel"):
    ax.scatter(group["age"], group["price"], s=12, alpha=0.6, label=fuel)
ax.set(xlabel="age (years)", ylabel="price", title="Price vs age")
ax.legend()
plt.show()
```

You should see price falling with age, and electric cars sitting above the others.

### 7.3 Correlations

```python
corr = df[["age", "km", "engine_l", "km_per_year", "price"]].corr()
print(corr["price"].sort_values().round(2))
```

Output:

```text
age           -0.92
km            -0.88
km_per_year   -0.69
engine_l       0.27
price          1.00
Name: price, dtype: float64
```

Correlation measures only **linear** relationships, and correlated features aren't necessarily causes. It's a starting point for choosing features, not a verdict.

> **The matplotlib pattern:** always create `fig, ax = plt.subplots(...)` and call methods on `ax`. This scales from one plot to a grid of plots and avoids the confusing global-state style (`plt.plot`, `plt.title`).

## 8. Hand-off to a model

ML libraries take NumPy arrays (or DataFrames) split into features `X` and target `y`:

```python
features = ["age", "km", "engine_l", "km_per_year", "is_new"]
X = pd.get_dummies(df[features + ["fuel"]], columns=["fuel"], dtype=int).to_numpy(dtype=float)
y = df["price"].to_numpy()
print(X.shape, y.shape)
```

Output:

```text
(299, 8) (299,)
```

This is the starting point of Stage 3.

## 9. Exercises

**1.** Which fuel type has the highest median mileage per year? Answer with one `groupby` line.

<details>
<summary>Solution</summary>

```python
print(df.groupby("fuel")["km_per_year"].median().idxmax())
```

</details>

**2.** Add a column `age_group` with the values `"0-3"`, `"4-7"` and `"8+"`, then show the mean price per group.

<details>
<summary>Solution</summary>

`pd.cut` bins a numeric column into labelled intervals.

```python
df["age_group"] = pd.cut(df["age"], bins=[-1, 3, 7, 100], labels=["0-3", "4-7", "8+"])
print(df.groupby("age_group", observed=True)["price"].mean().round(0))
```

</details>

**3.** Plot a box plot of price for each fuel type.

<details>
<summary>Solution</summary>

```python
fig, ax = plt.subplots(figsize=(6, 4))
fuels = sorted(df["fuel"].unique())
ax.boxplot([df.loc[df["fuel"] == f, "price"] for f in fuels], tick_labels=fuels)
ax.set(ylabel="price", title="Price by fuel type")
plt.show()
```

</details>

**4.** Re-read `cars.csv` from scratch and write one function `clean(df)` that applies every cleaning step from §5 and returns a new DataFrame. Check that it has no missing values.

<details>
<summary>Solution</summary>

Packing cleaning into a function means you can apply exactly the same steps to new data later.

```python
def clean(raw):
    out = raw.copy()
    out["fuel"] = out["fuel"].str.strip().str.lower()
    out = out[out["price"] < 200_000].copy()
    out["km"] = out["km"].fillna(out.groupby("age")["km"].transform("median"))
    return out

cleaned = clean(pd.read_csv("cars.csv"))
print(cleaned.shape, int(cleaned.isna().sum().sum()))
```

</details>

## 10. Cheat sheet

| Task | Code |
| --- | --- |
| Load a CSV | `df = pd.read_csv("file.csv")` |
| Overview | `df.head()`, `df.info()`, `df.describe()` |
| Count categories | `df["col"].value_counts()` |
| Select by label or position | `df.loc[mask, ["a", "b"]]`, `df.iloc[:5, :2]` |
| Missing values | `df.isna().sum()`, `df.dropna()`, `s.fillna(v)` |
| Clean text | `s.str.strip().str.lower()` |
| Group statistics | `df.groupby("g")["y"].agg(["mean", "count"])` |
| One-hot encode | `pd.get_dummies(df, columns=["c"])` |
| Bin a numeric column | `pd.cut(s, bins=[...], labels=[...])` |
| To NumPy | `df.to_numpy()` |
| Plot | `fig, ax = plt.subplots()`, then `ax.hist`, `ax.scatter` |

**Next:** [Stage 3: Your first model with scikit-learn](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/first-model-with-scikit-learn/).
