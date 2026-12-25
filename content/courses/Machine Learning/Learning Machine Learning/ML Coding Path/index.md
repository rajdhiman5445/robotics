---
title: ML Coding Path
description: A hands-on route through machine learning in Python, from NumPy to PyTorch, built around runnable code, real outputs and exercises.
order: 0
tags:
  - machine-learning
  - python
  - roadmap
---

## 1. What this is

A practical path for learning to **write** machine-learning code. The [For Exams](/courses/Machine%20Learning/For%20Exams/Introduction_to_Machine_Learning/) notes cover the theory; this path covers the other half: how to load and clean data, train and evaluate models, tune them honestly, and build neural networks in PyTorch.

Every stage is built the same way:

- **Runnable code** in small blocks, meant to be typed out and run in order.
- **Real outputs** under each block, produced by actually running it, so you can check your results.
- **Exercises** with hidden solutions. Try them before opening the solution.
- **Common bugs** and a **cheat sheet** at the end.
- Links to the matching theory notes.

Everything runs **offline on a laptop CPU**: the datasets either ship with scikit-learn or are generated in code. No GPU or downloads needed beyond the libraries.

## 2. Setup

Use Python 3.10 or newer, in a virtual environment:

```text
python -m venv ml-env
source ml-env/bin/activate          # Windows: ml-env\Scripts\activate
pip install numpy pandas matplotlib scikit-learn scipy torch jupyter
```

The `torch` package from `pip` is fine on CPU. If you have an NVIDIA GPU, the PyTorch website has the right install command for your CUDA version, but nothing in this path needs one.

Then work in **Jupyter** (`jupyter lab`) or in VS Code with its Python and Jupyter extensions. One notebook per stage works well: run each block as a cell, in order, because later blocks reuse variables from earlier ones.

The outputs on these pages were produced with NumPy 2.5, pandas 3.1, scikit-learn 1.10 and PyTorch 2.16. With other versions, the last digits of some numbers may differ; the conclusions won't.

## 3. The stages

| # | Stage | You will learn to | Time |
| --- | --- | --- | --- |
| 1 | [NumPy for ML](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/numpy-for-ml/) | Work with arrays, shapes, broadcasting and vectorized maths | 3–4 h |
| 2 | [Data with pandas and matplotlib](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/data-with-pandas-and-matplotlib/) | Load, inspect, clean, summarize and plot a messy dataset | 3–4 h |
| 3 | [Your first model with scikit-learn](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/first-model-with-scikit-learn/) | Split, preprocess with pipelines, train, evaluate and save a model | 3 h |
| 4 | [Linear models, from scratch and in scikit-learn](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/linear-models-from-scratch/) | Implement gradient descent; use polynomial features and regularization | 4 h |
| 5 | [Evaluating and tuning models](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/evaluating-and-tuning-models/) | Choose metrics and thresholds, cross-validate, search hyperparameters, avoid leakage | 4 h |
| 6 | [Trees, SVMs, neighbours and ensembles](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/trees-svms-and-ensembles/) | Use and compare the classic non-linear models | 4 h |
| 7 | [Unsupervised learning](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/unsupervised-learning/) | Cluster, reduce dimensions and detect anomalies | 3–4 h |
| 8 | [PyTorch fundamentals](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/pytorch-fundamentals/) | Use tensors and autograd; write modules and a training loop | 3–4 h |
| 9 | [Training neural networks properly](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/training-neural-networks/) | Use DataLoaders, optimizers, schedules, regularization and checkpoints | 4–5 h |
| 10 | [Convolutional networks](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/cnns-in-pytorch/) | Build and inspect CNNs; understand transfer learning | 3–4 h |
| 11 | [Sequence models](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/sequence-models/) | Forecast time series with windows, baselines, RNNs and LSTMs | 3–4 h |
| 12 | [ML projects in practice](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/ml-projects-in-practice/) | Run a reproducible project end to end, with a robotics mini-project | 3 h + project |

The times are rough estimates for reading, typing the code and doing the exercises.

## 4. How the stages fit together

- **Stages 1–2** are the foundation: almost every bug in later stages is a shape or data problem.
- **Stages 3–7** are classical ML with scikit-learn. Stage 3 introduces the workflow (split, pipeline, evaluate) that everything else reuses; Stage 5 is the one that saves you from fooling yourself.
- **Stages 8–11** are deep learning with PyTorch. Stage 4's hand-written gradient descent is the bridge: PyTorch automates exactly that loop.
- **Stage 12** puts it together into a project.

If you already know NumPy and pandas, start at Stage 3. If you only want deep learning, do Stages 1, 3 and 5 first anyway, then jump to Stage 8.

## 5. How to study with it

1. **Type the code, don't paste it.** Typing makes you notice every argument.
2. **Predict before running.** Guess the shape or the score, then check. Being wrong is where the learning happens.
3. **Break things on purpose.** Remove the scaler, change the learning rate, forget `model.eval()`, and watch what happens.
4. **Do the exercises** before opening the solutions.
5. **Read the matching theory note** when a stage links to one.
6. **Finish with a project** from the list in Stage 12. That's where it all sticks.

## 6. Theory companions

| Topic | Theory note |
| --- | --- |
| Overview of ML | [Introduction to machine learning](/courses/Machine%20Learning/For%20Exams/Introduction_to_Machine_Learning/) |
| Evaluation | [Learning paradigms and model evaluation](/courses/Machine%20Learning/For%20Exams/Learning_Paradigms_and_Model_Evaluation/) |
| Probabilistic models | [Bayes classification](/courses/Machine%20Learning/For%20Exams/Bayes_Classification_Notes_Labeled_Visuals/), [parameter estimation](/courses/Machine%20Learning/For%20Exams/Parameter_Estimation_and_Probability_Smoothing/) |
| Trees and ensembles | [Decision trees](/courses/Machine%20Learning/For%20Exams/Decision_Trees_and_ID3_Algorithm_LaTeX_Fixed/), [ensemble learning](/courses/Machine%20Learning/For%20Exams/Ensemble_Learning/) |
| SVMs and kernels | [SVMs](/courses/Machine%20Learning/For%20Exams/SVM_and_Multiclass_Classification_formatted/), [kernel methods](/courses/Machine%20Learning/For%20Exams/Kernel_Methods_and_Nonlinear_SVMs_formatted/) |
| Unsupervised | [Unsupervised learning](/courses/Machine%20Learning/For%20Exams/Unsupervised_Learning/), [autoencoders](/courses/Machine%20Learning/For%20Exams/Representation_Learning_and_Autoencoders/) |
| Neural networks | [Neural networks](/courses/Machine%20Learning/For%20Exams/Neural_Networks/), [backpropagation](/courses/Machine%20Learning/For%20Exams/Backpropagation_and_Neural_Network_Training/), [CNNs and RNNs](/courses/Machine%20Learning/For%20Exams/Deep_Neural_Networks_CNNs_and_RNNs/), [RBF networks](/courses/Machine%20Learning/For%20Exams/Neural_Functions_and_RBF_Networks/) |

**Start:** [Stage 1: NumPy for ML](/courses/Machine%20Learning/Learning%20Machine%20Learning/ML%20Coding%20Path/numpy-for-ml/).
