---
title: Search a 2D Matrix
description: Medium · Binary Search
order: 2
tags:
  - dsa
  - binary-search
  - medium
pattern: binary-search
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/search-a-2d-matrix/
status: todo
last_reviewed:
---

**Gist:** Each row of the matrix is sorted, and each row's first value is greater than the previous row's last value. Is `target` in the matrix?

**Constraints that matter:** up to 100 × 100 values, and it must run in O(log(m · n)). Scanning everything is O(m · n).

**Example:** `[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]]`, `target = 16` → `True`. `target = 13` → `False`.

> Open [LeetCode 74](https://leetcode.com/problems/search-a-2d-matrix/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Check every cell, O(m · n), or binary-search every row, O(m log n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Read the rows one after another and you get a single sorted list of `m · n` values. Why treat the rows separately?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Binary search over a virtual flat array, mapping each index back to a row and column.

</details>

<details>
<summary>Key insight</summary>

Index `i` of the flattened matrix is `matrix[i // cols][i % cols]`, so run ordinary binary search on `0 … m·n − 1`.

</details>

<details>
<summary>Approach and dry run</summary>

Dry run on the 3 × 4 example (12 cells), `target = 16`:

| lo | hi | mid | (row, col) | value | action |
|---|---|---|---|---|---|
| 0 | 11 | 5 | (1, 1) | 11 | 11 < 16, so lo = 6 |
| 6 | 11 | 8 | (2, 0) | 23 | 23 > 16, so hi = 7 |
| 6 | 7 | 6 | (1, 2) | 16 | **found** |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def searchMatrix(self, matrix: List[List[int]], target: int) -> bool:
        rows, cols = len(matrix), len(matrix[0])
        lo, hi = 0, rows * cols - 1
        while lo <= hi:
            mid = (lo + hi) // 2
            value = matrix[mid // cols][mid % cols]
            if value == target:
                return True
            if value < target:
                lo = mid + 1
            else:
                hi = mid - 1
        return False
```

**Time:** O(log(m · n)). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- A single cell, matching or not.
- A single row, or a single column.
- The target falls between two rows: 8 in the example → `False`.
- The target is the first or the last cell.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Scan everything:** O(m · n).
2. **Two binary searches:** first find the row whose range could hold the target, then search inside that row. Also O(log m + log n).
3. **Staircase search from the top-right corner:** O(m + n). Useful for matrices that are sorted by rows and by columns but don't chain row to row (that's LeetCode 240).
4. **Flattened binary search (optimal):** the solution above.

</details>

## Where I tripped
