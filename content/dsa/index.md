---
title: Patterns
description: The NeetCode 150, grouped by pattern, in the order to learn them.
order: 1
tags:
  - dsa
  - interview-prep
---

## How to use this

Work through the patterns top to bottom. Each pattern starts with a short lesson, then a ladder of problems that goes from easy to hard. Read the lesson, then open the first problem, solve it on LeetCode, and post a recap.

Each pattern builds on earlier ones. Sliding Window assumes hashing, Graphs assume Trees, and so on, so don't skip ahead.

## Roadmap

| # | Pattern | Problems | The idea in one line |
|---|---|---|---|
| 1 | [Arrays & Hashing](/dsa/patterns/arrays-hashing/overview/) | 9 | Trade memory for speed: a set or dict answers "have I seen this?" in O(1). |
| 2 | Two Pointers | 5 | Two indices moving toward each other (or together) over sorted or symmetric data. |
| 3 | Sliding Window | 6 | Grow and shrink a contiguous window instead of recomputing every subarray. |
| 4 | Stack | 7 | Last-in-first-out: matching pairs, "next greater", undoing the most recent thing. |
| 5 | Binary Search | 7 | Halve the search space each step, on an array or on the answer itself. |
| 6 | Linked List | 11 | Pointer rewiring: dummy heads, fast/slow pointers, in-place reversal. |
| 7 | Trees | 15 | Recursion on left and right subtrees; DFS for paths, BFS for levels. |
| 8 | Heap / Priority Queue | 7 | Always grab the smallest (or largest) next item in O(log n). |
| 9 | Backtracking | 9 | Build a choice, recurse, undo it: enumerate subsets, permutations, paths. |
| 10 | Tries | 3 | A tree of characters for prefix lookups. |
| 11 | Graphs | 13 | BFS/DFS over grids and adjacency lists; topological sort; union-find. |
| 12 | Advanced Graphs | 6 | Weighted shortest paths (Dijkstra) and minimum spanning trees. |
| 13 | 1-D Dynamic Programming | 12 | Answer = best choice built from smaller answers along one index. |
| 14 | 2-D Dynamic Programming | 11 | Same idea over two indices: grids, two strings, item × capacity. |
| 15 | Greedy | 8 | Make the locally best choice and argue it never hurts. |
| 16 | Intervals | 6 | Sort by start, then merge, insert or count overlaps. |
| 17 | Math & Geometry | 8 | Matrix rotation and traversal, digit tricks, fast power. |
| 18 | Bit Manipulation | 7 | XOR, masks and shifts to do set operations on bits. |

Patterns without a link haven't been written yet.

## Also here

- [How to think](/dsa/how-to-think/): the checklist to run on every problem.
- [Progress](/dsa/progress/): a dated log of every recap.
