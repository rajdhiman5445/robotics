---
title: "Stage 10: Convolutional Networks in PyTorch"
description: Convolutions by hand and with nn.Conv2d, tracking shapes through a CNN, training a small CNN on the digits images, inspecting its filters and mistakes, and how transfer learning works on real images.
order: 10
tags:
  - machine-learning
  - python
  - pytorch
  - deep-learning
  - cnn
---

## 1. Why convolutions

The MLP in Stage 9 flattened each image into 64 numbers, throwing away which pixels are next to each other. A **convolutional neural network** (CNN) keeps the 2-D layout and slides small learnable **filters** (kernels) across the image. Each filter detects a local pattern, such as an edge or a corner, wherever it appears.

Two properties make CNNs efficient:

- **Weight sharing:** one $3 \times 3$ filter has 9 weights, used at every position.
- **Translation equivariance:** a pattern produces the same response wherever it is in the image.

Theory background: [deep networks, CNNs and RNNs](/courses/Machine%20Learning/For%20Exams/Deep_Neural_Networks_CNNs_and_RNNs/).

## 2. A convolution by hand

```python
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

img = torch.zeros(1, 1, 6, 6)          # (batch, channels, height, width)
img[0, 0, :, 3:] = 1.0                 # left half dark, right half bright: a vertical edge

vertical_edge = torch.tensor([[[[-1.0, 0.0, 1.0],
                                [-1.0, 0.0, 1.0],
                                [-1.0, 0.0, 1.0]]]])   # (out_ch, in_ch, 3, 3)

out = F.conv2d(img, vertical_edge)
print(img[0, 0])
print(out[0, 0])
```

Output:

```text
tensor([[0., 0., 0., 1., 1., 1.],
        [0., 0., 0., 1., 1., 1.],
        [0., 0., 0., 1., 1., 1.],
        [0., 0., 0., 1., 1., 1.],
        [0., 0., 0., 1., 1., 1.],
        [0., 0., 0., 1., 1., 1.]])
tensor([[0., 3., 3., 0.],
        [0., 3., 3., 0.],
        [0., 3., 3., 0.],
        [0., 3., 3., 0.]])
```

The output is large only where the filter straddles the edge. A CNN **learns** the values in filters like this one from data, instead of having them designed by hand.

## 3. Shapes through the layers

Image tensors in PyTorch are `(N, C, H, W)`: batch size, channels, height, width. For a convolution with kernel size $k$, padding $p$ and stride $s$, each spatial size becomes

$$
H_{\text{out}} = \left\lfloor \frac{H + 2p - k}{s} \right\rfloor + 1 .
$$

So `padding=1` with a $3 \times 3$ kernel keeps the size, and `MaxPool2d(2)` halves it.

```python
x = torch.randn(32, 1, 8, 8)                        # a batch of 32 grayscale 8x8 images
layers = [
    nn.Conv2d(1, 16, kernel_size=3, padding=1),     # -> 16 channels, 8x8
    nn.ReLU(),
    nn.MaxPool2d(2),                                # -> 4x4
    nn.Conv2d(16, 32, kernel_size=3, padding=1),    # -> 32 channels, 4x4
    nn.ReLU(),
    nn.MaxPool2d(2),                                # -> 2x2
    nn.Flatten(),                                   # -> 32 * 2 * 2 = 128
    nn.Linear(128, 10),
]
for layer in layers:
    x = layer(x)
    print(f"{layer.__class__.__name__:10s} -> {tuple(x.shape)}")
```

Output:

```text
Conv2d     -> (32, 16, 8, 8)
ReLU       -> (32, 16, 8, 8)
MaxPool2d  -> (32, 16, 4, 4)
Conv2d     -> (32, 32, 4, 4)
ReLU       -> (32, 32, 4, 4)
MaxPool2d  -> (32, 32, 2, 2)
Flatten    -> (32, 128)
Linear     -> (32, 10)
```

Printing shapes layer by layer like this is the fastest way to find the right size for the first `nn.Linear` after `Flatten`.

## 4. Training a CNN on the digits

The data set-up and the `run_epoch` and `fit` functions are the ones from Stage 9, repeated here so the page runs on its own. The only change to the data is the shape: `(N, 1, 8, 8)` instead of `(N, 64)`.

```python
from torch.utils.data import TensorDataset, DataLoader
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

torch.manual_seed(0)
digits = load_digits()
X = (digits.data.astype(np.float32) / 16.0).reshape(-1, 1, 8, 8)   # images, not vectors
y = digits.target.astype(np.int64)
X_trval, X_test, y_trval, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)
X_train, X_val, y_train, y_val = train_test_split(X_trval, y_trval, test_size=0.2,
                                                  stratify=y_trval, random_state=0)
make_ds = lambda a, b: TensorDataset(torch.from_numpy(a), torch.from_numpy(b))
train_loader = DataLoader(make_ds(X_train, y_train), batch_size=64, shuffle=True)
val_loader = DataLoader(make_ds(X_val, y_val), batch_size=256)
test_loader = DataLoader(make_ds(X_test, y_test), batch_size=256)

def run_epoch(model, loader, loss_fn, optimizer=None):
    training = optimizer is not None
    model.train(training)
    total, correct, count = 0.0, 0, 0
    with torch.set_grad_enabled(training):
        for xb, yb in loader:
            logits = model(xb)
            loss = loss_fn(logits, yb)
            if training:
                optimizer.zero_grad(); loss.backward(); optimizer.step()
            total += loss.item() * len(yb)
            correct += (logits.argmax(1) == yb).sum().item()
            count += len(yb)
    return total / count, correct / count

def fit(model, optimizer, epochs, verbose_every=5):
    loss_fn = nn.CrossEntropyLoss()
    best, best_state = float("inf"), None
    for epoch in range(1, epochs + 1):
        tr_loss, _ = run_epoch(model, train_loader, loss_fn, optimizer)
        va_loss, va_acc = run_epoch(model, val_loader, loss_fn)
        if va_loss < best:
            best, best_state = va_loss, {k: v.clone() for k, v in model.state_dict().items()}
        if verbose_every and epoch % verbose_every == 0:
            print(f"epoch {epoch:2d}  train loss {tr_loss:.3f}  val loss {va_loss:.3f}  val acc {va_acc:.3f}")
    model.load_state_dict(best_state)

print(X_train.shape)
```

Output:

```text
(1149, 1, 8, 8)
```

Now the model, written as a module with a feature extractor and a classifier head, the standard CNN layout:

```python
class SmallCNN(nn.Module):
    def __init__(self, n_classes=10):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(1, 16, 3, padding=1), nn.BatchNorm2d(16), nn.ReLU(),
            nn.Conv2d(16, 32, 3, padding=1), nn.BatchNorm2d(32), nn.ReLU(),
            nn.MaxPool2d(2),                              # 8x8 -> 4x4
            nn.Conv2d(32, 64, 3, padding=1), nn.BatchNorm2d(64), nn.ReLU(),
            nn.MaxPool2d(2),                              # 4x4 -> 2x2
        )
        self.head = nn.Sequential(nn.Flatten(), nn.Dropout(0.3), nn.Linear(64 * 2 * 2, n_classes))

    def forward(self, x):
        return self.head(self.features(x))

torch.manual_seed(0)
cnn = SmallCNN()
print("parameters:", sum(p.numel() for p in cnn.parameters()))
fit(cnn, torch.optim.AdamW(cnn.parameters(), lr=3e-3, weight_decay=1e-4), epochs=20)
print("test accuracy:", round(run_epoch(cnn, test_loader, nn.CrossEntropyLoss())[1], 3))
```

Output:

```text
parameters: 26090
epoch  5  train loss 0.021  val loss 0.061  val acc 0.986
epoch 10  train loss 0.009  val loss 0.046  val acc 0.986
epoch 15  train loss 0.003  val loss 0.039  val acc 0.983
epoch 20  train loss 0.001  val loss 0.038  val acc 0.986
test accuracy: 0.986
```

For comparison, the best MLP in Stage 9 reached about 97% on the validation set, so the CNN (about 98.6%) cuts the error roughly in half. On $8 \times 8$ images there is little spatial structure to exploit, so the absolute gain is modest. On real photos (say $224 \times 224$ pixels with 3 colour channels) an MLP would need over 150,000 inputs per hidden unit, and CNNs win by a huge margin.

## 5. Looking inside

### 5.1 The learned filters

```python
import matplotlib.pyplot as plt

filters = cnn.features[0].weight.detach()          # (16, 1, 3, 3)
fig, axes = plt.subplots(2, 8, figsize=(9, 2.5))
for ax, f in zip(axes.ravel(), filters):
    ax.imshow(f[0], cmap="RdBu")
    ax.axis("off")
fig.suptitle("First-layer filters")
plt.show()
```

First-layer filters typically look like small edge and blob detectors, similar to the hand-made edge filter in §2.

### 5.2 The mistakes

```python
from sklearn.metrics import confusion_matrix

cnn.eval()
with torch.no_grad():
    X_test_t = torch.from_numpy(X_test)
    pred = cnn(X_test_t).argmax(1).numpy()
cm = confusion_matrix(y_test, pred)
off = cm - np.diag(np.diag(cm))                        # only the errors
pairs = np.argwhere(off > 0)
print("errors:", off.sum(), "of", len(y_test))
for t, p in pairs:
    print(f"  true {t} predicted as {p}: {off[t, p]} time(s)")

wrong = np.where(pred != y_test)[0][:6]
fig, axes = plt.subplots(1, len(wrong), figsize=(1.6 * len(wrong), 2))
for ax, i in zip(np.atleast_1d(axes), wrong):
    ax.imshow(X_test[i, 0], cmap="gray_r")
    ax.set_title(f"true {y_test[i]}, pred {pred[i]}", fontsize=8)
    ax.axis("off")
plt.show()
```

Output:

```text
errors: 5 of 360
  true 2 predicted as 1: 1 time(s)
  true 4 predicted as 9: 2 time(s)
  true 8 predicted as 1: 2 time(s)
```

Looking at the actual misclassified images is one of the most useful habits in deep learning: many "errors" turn out to be genuinely ambiguous or mislabelled examples.

## 6. Real images and transfer learning

For real-world images you rarely train a CNN from scratch. Instead, take a network **pretrained** on a huge dataset (such as ImageNet, 1.2 million photos) and adapt it. This is **transfer learning**, and it works with a few hundred images per class.

That requires the `torchvision` package and downloading pretrained weights, so the code below is a pattern to adapt rather than something run on this page:

```text
from torchvision import models, transforms, datasets

# 1. Preprocess images the way the pretrained network expects
tf = transforms.Compose([
    transforms.Resize(256), transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])
train_ds = datasets.ImageFolder("data/train", transform=tf)   # one sub-folder per class

# 2. Load a pretrained network and freeze its feature extractor
model = models.resnet18(weights=models.ResNet18_Weights.DEFAULT)
for p in model.parameters():
    p.requires_grad = False

# 3. Replace the final layer with one for your classes (this layer stays trainable)
model.fc = nn.Linear(model.fc.in_features, len(train_ds.classes))

# 4. Train only the new layer, with the usual loop
optimizer = torch.optim.AdamW(model.fc.parameters(), lr=1e-3)
```

Once the new head works, you can **fine-tune**: unfreeze the last block or the whole network and keep training with a learning rate about 10 times smaller.

For training augmentation on real images, the usual starting set is `RandomResizedCrop(224)`, `RandomHorizontalFlip()` (unless orientation matters, as with digits or text) and a little `ColorJitter`.

## 7. Exercises

**1.** Compute by hand the output shape of `nn.Conv2d(3, 8, kernel_size=5, stride=2, padding=1)` applied to a `(4, 3, 32, 32)` tensor, then check it in PyTorch. How many parameters does the layer have?

<details>
<summary>Solution</summary>

$H_{\text{out}} = \lfloor (32 + 2 - 5)/2 \rfloor + 1 = 15$, so the output is `(4, 8, 15, 15)`. The layer has $8 \times 3 \times 5 \times 5$ weights plus 8 biases, so 608 parameters.

```python
conv = nn.Conv2d(3, 8, kernel_size=5, stride=2, padding=1)
print(conv(torch.randn(4, 3, 32, 32)).shape, sum(p.numel() for p in conv.parameters()))
```

</details>

**2.** Replace the `Flatten` plus `Linear` head of `SmallCNN` with **global average pooling** (`nn.AdaptiveAvgPool2d(1)`, then `Flatten`, then `Linear(64, 10)`). How does the parameter count change? Train it and compare the test accuracy.

<details>
<summary>Solution</summary>

Global average pooling averages each channel to a single number, so the head needs only $64 \times 10 + 10 = 650$ parameters instead of $256 \times 10 + 10 = 2570$ (the total drops from 26,090 to 24,170), and the network accepts any input size. Here it also scores slightly higher, about 99.2% against 98.6%, though on 360 test images that's a difference of 2 images. Modern architectures such as ResNet use it.

```python
class GapCNN(SmallCNN):
    def __init__(self):
        super().__init__()
        self.head = nn.Sequential(nn.AdaptiveAvgPool2d(1), nn.Flatten(), nn.Linear(64, 10))

torch.manual_seed(0)
gap = GapCNN()
print("parameters:", sum(p.numel() for p in gap.parameters()))
fit(gap, torch.optim.AdamW(gap.parameters(), lr=3e-3, weight_decay=1e-4), epochs=20, verbose_every=0)
print("test accuracy:", round(run_epoch(gap, test_loader, nn.CrossEntropyLoss())[1], 3))
```

</details>

**3.** Test the CNN's robustness: shift every test image one pixel to the right (`torch.roll(X_test_t, 1, dims=3)`) and measure the accuracy again.

<details>
<summary>Solution</summary>

Accuracy drops noticeably. Convolutions are translation *equivariant*, but on images this small one pixel is a big move, the max-pooling grid changes, and the roll wraps the edge column around. In practice, robustness to shifts comes mostly from augmentation during training.

```python
with torch.no_grad():
    shifted = torch.roll(X_test_t, shifts=1, dims=3)
    acc = (cnn(shifted).argmax(1).numpy() == y_test).mean()
print("accuracy on shifted test images:", round(acc, 3))
```

</details>

## 8. Cheat sheet

| Task | Code |
| --- | --- |
| Image tensor layout | `(N, C, H, W)` |
| Convolution | `nn.Conv2d(in_ch, out_ch, kernel_size=3, padding=1)` |
| Downsample | `nn.MaxPool2d(2)`, or `stride=2` in the conv |
| Normalize | `nn.BatchNorm2d(channels)` |
| Global pooling | `nn.AdaptiveAvgPool2d(1)` |
| Output size | `floor((H + 2p - k) / s) + 1` |
| Debug shapes | loop over layers and print `x.shape` |
| Transfer learning | load pretrained, freeze, replace the last layer, train it, then fine-tune |

**Next:** [Stage 11: Sequence models](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/sequence-models/).
