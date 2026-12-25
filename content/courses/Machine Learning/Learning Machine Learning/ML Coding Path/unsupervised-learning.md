---
title: "Stage 7: Unsupervised Learning"
description: Clustering with k-means (from scratch and in scikit-learn), DBSCAN, hierarchical clustering and Gaussian mixtures; dimensionality reduction with PCA and t-SNE; and anomaly detection.
order: 7
tags:
  - machine-learning
  - python
  - scikit-learn
  - clustering
  - pca
---

## 1. Learning without labels

In unsupervised learning there is no target `y`. The goal is to find **structure** in `X`:

- **Clustering:** group similar examples (customer segments, terrain types from robot sensor readings).
- **Dimensionality reduction:** compress many features into a few, to visualize, denoise or speed up other models.
- **Anomaly detection:** flag the examples that don't fit the pattern (faulty sensors, fraud).

Without labels, there's no accuracy to check, so evaluating results takes judgement: internal scores, visual inspection and, when available, comparing with known labels. Theory background: [unsupervised learning](/courses/Machine%20Learning/For%20Exams/Unsupervised_Learning/).

## 2. k-means

### 2.1 The algorithm, from scratch

k-means alternates two steps until nothing changes:

1. **Assign** every point to its nearest centre.
2. **Update** every centre to the mean of its assigned points.

```python
import numpy as np
import matplotlib.pyplot as plt
from sklearn.datasets import make_blobs

X, y_true = make_blobs(n_samples=600, centers=4, cluster_std=0.9, random_state=7)

def kmeans(X, k, n_iter=100, seed=0):
    rng = np.random.default_rng(seed)
    centres = X[rng.choice(len(X), k, replace=False)]           # k random points to start
    for _ in range(n_iter):
        d = np.linalg.norm(X[:, None, :] - centres[None, :, :], axis=2)   # (n, k) distances
        labels = d.argmin(axis=1)                                          # 1. assign
        new = np.array([X[labels == j].mean(axis=0) for j in range(k)])    # 2. update
        if np.allclose(new, centres):
            break
        centres = new
    inertia = ((X - centres[labels]) ** 2).sum()                 # within-cluster sum of squares
    return labels, centres, inertia

labels, centres, inertia = kmeans(X, 4)
print("cluster sizes:", np.bincount(labels), " inertia:", round(inertia, 1))
```

Output:

```text
cluster sizes: [150 150 150 150]  inertia: 913.2
```

The pairwise-distance line is the broadcasting trick from Stage 1. **Inertia** is the total squared distance from each point to its centre, which is what k-means minimizes.

### 2.2 In scikit-learn

```python
from sklearn.cluster import KMeans
from sklearn.metrics import adjusted_rand_score

km = KMeans(n_clusters=4, n_init=10, random_state=0).fit(X)
print("inertia:", round(km.inertia_, 1))
print("agreement with the true blobs (ARI):", round(adjusted_rand_score(y_true, km.labels_), 3))

fig, ax = plt.subplots(figsize=(5, 4))
ax.scatter(X[:, 0], X[:, 1], c=km.labels_, s=8, cmap="tab10")
ax.scatter(*km.cluster_centers_.T, c="k", marker="x", s=100)
ax.set_title("k-means, k=4")
plt.show()
```

Output:

```text
inertia: 913.2
agreement with the true blobs (ARI): 1.0
```

- k-means only finds a **local** optimum that depends on the starting centres. `n_init=10` runs it 10 times and keeps the best (lowest inertia).
- The **adjusted Rand index** (ARI) compares two labellings, ignoring which number each cluster got: 1 means identical, about 0 means random. It's only usable when you happen to know the true groups, as in this demo.
- Distances again, so **scale your features** first on real data.

### 2.3 Choosing k

```python
from sklearn.metrics import silhouette_score

for k in range(2, 8):
    m = KMeans(n_clusters=k, n_init=10, random_state=0).fit(X)
    print(f"k={k}: inertia {m.inertia_:8.1f}   silhouette {silhouette_score(X, m.labels_):.3f}")
```

Output:

```text
k=2: inertia  18162.5   silhouette 0.594
k=3: inertia   5018.2   silhouette 0.773
k=4: inertia    913.2   silhouette 0.830
k=5: inertia    826.1   silhouette 0.696
k=6: inertia    745.7   silhouette 0.571
k=7: inertia    663.4   silhouette 0.467
```

- **Elbow method:** inertia always falls as $k$ grows. Look for the "elbow" where adding clusters stops helping much.
- **Silhouette score** (from -1 to 1): how much closer each point is to its own cluster than to the next nearest one. Higher is better, and it doesn't automatically improve with $k$.

Both point to $k = 4$ here. On real data the answer is rarely this clear, and "what's useful for the task" matters as much as any score.

## 3. When k-means fails: DBSCAN

k-means assumes roughly round, similarly sized clusters. On curved shapes it fails:

```python
from sklearn.datasets import make_moons
from sklearn.cluster import DBSCAN

Xm, ym = make_moons(n_samples=500, noise=0.06, random_state=0)
km_m = KMeans(2, n_init=10, random_state=0).fit(Xm)
db = DBSCAN(eps=0.2, min_samples=5).fit(Xm)

print("k-means ARI:", round(adjusted_rand_score(ym, km_m.labels_), 3))
print("DBSCAN  ARI:", round(adjusted_rand_score(ym, db.labels_), 3))
print("DBSCAN clusters found:", len(set(db.labels_) - {-1}), " noise points:", np.sum(db.labels_ == -1))

fig, axes = plt.subplots(1, 2, figsize=(9, 3.5))
axes[0].scatter(Xm[:, 0], Xm[:, 1], c=km_m.labels_, s=8, cmap="coolwarm"); axes[0].set_title("k-means")
axes[1].scatter(Xm[:, 0], Xm[:, 1], c=db.labels_, s=8, cmap="coolwarm"); axes[1].set_title("DBSCAN")
plt.show()
```

Output:

```text
k-means ARI: 0.253
DBSCAN  ARI: 1.0
DBSCAN clusters found: 2  noise points: 0
```

**DBSCAN** grows clusters from dense regions: a point with at least `min_samples` neighbours within distance `eps` is a core point, and clusters are chains of connected core points. Points that belong to no dense region get the label **-1 (noise)**.

| | k-means | DBSCAN |
| --- | --- | --- |
| Number of clusters | You choose $k$ | Found automatically |
| Cluster shapes | Round, convex | Any shape |
| Outliers | Forced into a cluster | Labelled as noise |
| Main knobs | $k$ | `eps`, `min_samples` |
| Weakness | Non-round shapes | Clusters of very different densities |

`eps` is the sensitive one. A common heuristic is to plot each point's distance to its `min_samples`-th nearest neighbour, sorted; the knee of that curve is a good `eps`.

**Hierarchical (agglomerative) clustering** is a third option: start with every point as its own cluster and repeatedly merge the closest pair. `AgglomerativeClustering(linkage="single")` follows chains like DBSCAN, while `linkage="ward"` behaves more like k-means.

## 4. Gaussian mixture models

A **Gaussian mixture model** (GMM) assumes the data comes from $k$ Gaussian blobs, each with its own shape (covariance). Unlike k-means, it gives **soft** assignments: a probability for each cluster.

```python
from sklearn.mixture import GaussianMixture

rng = np.random.default_rng(1)
stretched = np.vstack([rng.multivariate_normal([0, 0], [[4, 3.6], [3.6, 4]], 300),
                       rng.multivariate_normal([5, -2], [[0.5, 0], [0, 0.5]], 150)])
gmm = GaussianMixture(n_components=2, covariance_type="full", random_state=0).fit(stretched)
print("weights:", gmm.weights_.round(2))
print("P(cluster) for 3 points:\n", gmm.predict_proba(stretched[[0, 1, 400]]).round(3))
```

Output:

```text
weights: [0.67 0.33]
P(cluster) for 3 points:
 [[1. 0.]
 [1. 0.]
 [0. 1.]]
```

The estimated weights match the 2:1 ratio of points generated. GMMs also give two practical tools:

```python
for k in range(1, 6):
    g = GaussianMixture(k, random_state=0).fit(stretched)
    print(f"k={k}: BIC {g.bic(stretched):8.1f}")

scores = gmm.score_samples(stretched)                  # log-likelihood of each point
threshold = np.percentile(scores, 2)                   # flag the 2% least likely points
print("flagged as unusual:", np.sum(scores < threshold))
```

Output:

```text
k=1: BIC   4087.0
k=2: BIC   3288.1
k=3: BIC   3326.1
k=4: BIC   3362.7
k=5: BIC   3390.2
flagged as unusual: 9
```

- **BIC** (Bayesian information criterion) trades fit against complexity. Pick the $k$ with the **lowest** BIC.
- **Density-based anomaly detection:** points the model considers very unlikely are candidate anomalies.

## 5. Dimensionality reduction with PCA

### 5.1 The idea

**Principal component analysis** finds new axes (principal components) along which the data varies most, ordered by variance. Keeping only the first few compresses the data while losing as little variance as possible.

We'll use the **digits** dataset: 1797 images of handwritten digits, each $8 \times 8$ pixels, so 64 features.

```python
from sklearn.datasets import load_digits
from sklearn.decomposition import PCA

digits = load_digits()
Xd, yd = digits.data, digits.target
print(Xd.shape)

pca = PCA().fit(Xd)
cum = np.cumsum(pca.explained_variance_ratio_)
for n in [2, 10, 20, 30]:
    print(f"{n:2d} components keep {cum[n - 1]:.0%} of the variance")
```

Output:

```text
(1797, 64)
 2 components keep 29% of the variance
10 components keep 74% of the variance
20 components keep 89% of the variance
30 components keep 96% of the variance
```

64 pixels, but most of the variation lives in far fewer directions, because neighbouring pixels are correlated.

### 5.2 Visualizing in 2-D

```python
Z = PCA(n_components=2).fit_transform(Xd)
fig, ax = plt.subplots(figsize=(6, 5))
sc = ax.scatter(Z[:, 0], Z[:, 1], c=yd, cmap="tab10", s=6)
fig.colorbar(sc, ax=ax, label="digit")
ax.set(xlabel="PC 1", ylabel="PC 2", title="Digits projected onto 2 principal components")
plt.show()
```

Some digits (0, 6, 4) form clear groups; others overlap. Two linear components can't separate everything.

### 5.3 Compression and reconstruction

```python
pca20 = PCA(n_components=20).fit(Xd)
X_rec = pca20.inverse_transform(pca20.transform(Xd))      # 64 -> 20 -> 64
print("mean squared reconstruction error:", round(np.mean((Xd - X_rec) ** 2), 3))

fig, axes = plt.subplots(2, 6, figsize=(9, 3))
for i in range(6):
    axes[0, i].imshow(Xd[i].reshape(8, 8), cmap="gray_r"); axes[0, i].axis("off")
    axes[1, i].imshow(X_rec[i].reshape(8, 8), cmap="gray_r"); axes[1, i].axis("off")
axes[0, 0].set_title("original", loc="left"); axes[1, 0].set_title("20 components", loc="left")
plt.show()
```

Output:

```text
mean squared reconstruction error: 1.984
```

### 5.4 PCA as a preprocessing step

```python
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score

for n in [None, 30, 10]:
    steps = [StandardScaler()] + ([PCA(n_components=n)] if n else []) + [LogisticRegression(max_iter=2000)]
    acc = cross_val_score(make_pipeline(*steps), Xd, yd, cv=5).mean()
    print(f"{'all 64 features' if n is None else f'PCA to {n}':16s} CV accuracy {acc:.3f}")
```

Output:

```text
all 64 features  CV accuracy 0.920
PCA to 30        CV accuracy 0.907
PCA to 10        CV accuracy 0.840
```

Reducing 64 features to 30 costs very little accuracy (and makes training faster); at 10 the loss starts to show. Pass a fraction such as `PCA(n_components=0.95)` to keep however many components are needed for 95% of the variance.

> **Remember Stage 5:** PCA learns from data, so it must sit inside the pipeline, or cross-validation will leak.

### 5.5 t-SNE for visualization only

**t-SNE** is a non-linear method that keeps similar points close together in 2-D. It makes beautiful cluster plots, but its axes, distances between clusters and cluster sizes mean nothing, and it can't transform new data. Use it to **look**, not as a preprocessing step.

```python
from sklearn.manifold import TSNE

Z_tsne = TSNE(n_components=2, perplexity=30, init="pca", random_state=0).fit_transform(Xd)
fig, ax = plt.subplots(figsize=(6, 5))
ax.scatter(Z_tsne[:, 0], Z_tsne[:, 1], c=yd, cmap="tab10", s=6)
ax.set_title("t-SNE of the digits")
plt.show()
print(Z_tsne.shape)
```

Output:

```text
(1797, 2)
```

Compared with the PCA plot, the ten digits separate into much cleaner groups, even though t-SNE never saw the labels.

## 6. Anomaly detection with Isolation Forest

**Isolation Forest** builds random trees that split the data at random thresholds. Anomalies are easy to isolate (they need few splits), so short average path lengths signal anomalies.

```python
from sklearn.ensemble import IsolationForest

rng = np.random.default_rng(0)
normal = rng.normal(0, 1, size=(500, 2))
outliers = rng.uniform(-6, 6, size=(15, 2))
Xa = np.vstack([normal, outliers])
is_outlier = np.r_[np.zeros(500), np.ones(15)]

iso = IsolationForest(contamination=0.03, random_state=0).fit(Xa)
pred = iso.predict(Xa)                       # +1 normal, -1 anomaly
flagged = pred == -1
print("flagged:", flagged.sum(), " of which true outliers:", int(is_outlier[flagged].sum()), "/ 15")
```

Output:

```text
flagged: 16  of which true outliers: 10 / 15
```

`contamination` is your guess at the fraction of anomalies; it sets the threshold. Some of the uniform "outliers" land inside the normal cloud by chance, and no method could flag those.

## 7. Exercises

**1.** Implement k-means++ initialization: pick the first centre at random, then pick each next centre with probability proportional to its squared distance from the nearest centre chosen so far. Plug it into the `kmeans` function and compare final inertias over 10 seeds with random initialization.

<details>
<summary>Solution</summary>

Spreading the initial centres out makes bad local optima much rarer, so k-means++ gives a lower, more consistent inertia.

```python
def kmeanspp_init(X, k, rng):
    centres = [X[rng.integers(len(X))]]
    for _ in range(k - 1):
        d2 = np.min([((X - c) ** 2).sum(axis=1) for c in centres], axis=0)
        centres.append(X[rng.choice(len(X), p=d2 / d2.sum())])
    return np.array(centres)

def kmeans_pp(X, k, n_iter=100, seed=0):
    rng = np.random.default_rng(seed)
    centres = kmeanspp_init(X, k, rng)
    for _ in range(n_iter):
        labels = np.linalg.norm(X[:, None] - centres[None], axis=2).argmin(axis=1)
        new = np.array([X[labels == j].mean(axis=0) for j in range(k)])
        if np.allclose(new, centres):
            break
        centres = new
    return ((X - centres[labels]) ** 2).sum()

X6, _ = make_blobs(n_samples=600, centers=8, cluster_std=0.8, random_state=3)
rand_in = [kmeans(X6, 8, seed=s)[2] for s in range(10)]
pp_in = [kmeans_pp(X6, 8, seed=s) for s in range(10)]
print(f"random init: mean {np.mean(rand_in):.0f}, worst {np.max(rand_in):.0f}")
print(f"k-means++  : mean {np.mean(pp_in):.0f}, worst {np.max(pp_in):.0f}")
```

</details>

**2.** Cluster the digits with k-means ($k = 10$) on the raw 64 features and on 2 PCA components. Which gives a higher ARI against the true digits?

<details>
<summary>Solution</summary>

Two components throw away too much information, so the clustering gets much worse.

```python
for name, data in [("64 pixels", Xd), ("2 PCA comps", PCA(2).fit_transform(Xd))]:
    lab = KMeans(10, n_init=10, random_state=0).fit_predict(data)
    print(f"{name:12s} ARI {adjusted_rand_score(yd, lab):.3f}")
```

</details>

**3.** Find a good `eps` for DBSCAN on the moons data with the k-distance plot: compute each point's distance to its 5th nearest neighbour (`NearestNeighbors`), sort, and plot.

<details>
<summary>Solution</summary>

The curve is flat for points inside dense regions and shoots up for sparse ones; choose `eps` near where it bends.

```python
from sklearn.neighbors import NearestNeighbors

dist, _ = NearestNeighbors(n_neighbors=5).fit(Xm).kneighbors(Xm)
kdist = np.sort(dist[:, -1])
fig, ax = plt.subplots(figsize=(5, 3.5))
ax.plot(kdist); ax.set(xlabel="points (sorted)", ylabel="distance to 5th neighbour")
plt.show()
print("90th percentile of k-distance:", round(np.percentile(kdist, 90), 3))
```

</details>

## 8. Cheat sheet

| Task | Code |
| --- | --- |
| k-means | `KMeans(n_clusters=k, n_init=10).fit(X)` then `.labels_`, `.cluster_centers_` |
| Choose k | `.inertia_` (elbow), `silhouette_score(X, labels)` |
| Arbitrary shapes, noise | `DBSCAN(eps=..., min_samples=...)` (noise is -1) |
| Hierarchical | `AgglomerativeClustering(n_clusters=k, linkage="ward")` |
| Soft clusters | `GaussianMixture(k).predict_proba(X)`, choose k by `.bic(X)` |
| Compare with known labels | `adjusted_rand_score(y_true, labels)` |
| PCA | `PCA(n_components=0.95)`, `.explained_variance_ratio_` |
| Reconstruct | `pca.inverse_transform(pca.transform(X))` |
| Visualize only | `TSNE(n_components=2)` |
| Anomalies | `IsolationForest(contamination=...)`, `gmm.score_samples` |

**Next:** [Stage 8: PyTorch fundamentals](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/pytorch-fundamentals/).
