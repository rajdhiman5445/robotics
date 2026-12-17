---
title: Valid Sudoku
description: Medium · Arrays & Hashing · NeetCode 150
order: 8
tags:
  - dsa
  - arrays-hashing
  - medium
pattern: arrays-hashing
difficulty: medium
source: nc150
leetcode: https://leetcode.com/problems/valid-sudoku/
status: todo
last_reviewed:
---

**Gist:** Given a partly filled 9 × 9 grid, check whether the filled cells already break a rule: no digit may repeat within a row, a column or a 3 × 3 box. You don't have to check whether the puzzle can be solved.

**Constraints that matter:** the grid is always 9 × 9, so every approach is technically O(1). What's being tested is checking all three rules in one clean pass, instead of 27 separate scans with fiddly index arithmetic.

**Example:** put an `8` at `(0, 0)` and another `8` at `(2, 2)`. Their rows and columns differ, but both cells are in the top-left box, so the board is **invalid**.

> Open [LeetCode 36](https://leetcode.com/problems/valid-sudoku/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Check each of the 9 rows, then each of the 9 columns, then each of the 9 boxes, starting a fresh set of seen digits for each one.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

That's three separate passes, and the box loops are easy to get wrong. Could each filled cell register itself in its row, its column and its box all at once?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Arrays & Hashing: duplicate detection with sets, one per row, column and box.

</details>

<details>
<summary>Key insight</summary>

The box a cell belongs to is `(r // 3, c // 3)`. Keep a set for each row, column and box, and check all three for every filled cell.

</details>

<details>
<summary>Approach and dry run</summary>

Loop over every cell, skipping `"."`. For digit `d` at `(r, c)`, compute `b = (r // 3, c // 3)`. If `d` is already in `rows[r]`, `cols[c]` or `boxes[b]`, return `False`. Otherwise add it to all three. If the loop finishes, return `True`.

Dry run with `8`s at `(0, 0)`, `(1, 4)` and `(2, 2)`:

| cell | box | row has 8? | col has 8? | box has 8? | result |
|---|---|---|---|---|---|
| (0, 0) | (0, 0) | no | no | no | record it |
| (1, 4) | (0, 1) | no | no | no | record it |
| (2, 2) | (0, 0) | no | no | **yes** | return `False` |

</details>

<details>
<summary>Python solution</summary>

```python
from collections import defaultdict

class Solution:
    def isValidSudoku(self, board: List[List[str]]) -> bool:
        rows = defaultdict(set)
        cols = defaultdict(set)
        boxes = defaultdict(set)   # key: (r // 3, c // 3)

        for r in range(9):
            for c in range(9):
                d = board[r][c]
                if d == ".":
                    continue
                b = (r // 3, c // 3)
                if d in rows[r] or d in cols[c] or d in boxes[b]:
                    return False
                rows[r].add(d)
                cols[c].add(d)
                boxes[b].add(d)
        return True
```

**Time:** O(81), which is O(1). For an n × n board it would be O(n²). **Space:** O(81), which is also O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- An entirely empty board (all `"."`) is valid.
- A repeat only within a box, as in the example above.
- A repeat only within a column: `(0, 5)` and `(8, 5)` hold the same digit.
- A valid but unsolvable board must still return `True`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Three separate passes:** 27 checks, each with a fresh set. Also O(1), just longer and easier to get wrong.
2. **One set of tagged tuples:** add `("r", r, d)`, `("c", c, d)` and `("b", r // 3, c // 3, d)` to a single set. Compact and clever.
3. **Bitmasks:** use one 9-bit integer per row, column and box instead of sets. The fastest, and a good follow-up answer.

</details>

## Where I tripped
