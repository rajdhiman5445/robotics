---
title: Permutation in String
description: Medium · Sliding Window
order: 4
tags:
  - dsa
  - sliding-window
  - medium
pattern: sliding-window
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/permutation-in-string/
status: todo
last_reviewed:
---

**Gist:** Does the second string contain, as a contiguous block, some rearrangement of the first string?

**Constraints that matter:** lengths up to 10⁴, lowercase letters only. Generating every permutation of `s1` is factorial, so it's hopeless. Compare letter counts instead.

**Example:** `s1 = "ab"`, `s2 = "eidbaooo"` → `True`, because `"ba"` appears. `s1 = "ab"`, `s2 = "eidboaoo"` → `False`.

> Open [LeetCode 567](https://leetcode.com/problems/permutation-in-string/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For every block of `s2` with the same length as `s1`, check whether it's an anagram of `s1` by sorting or counting. That's O(n · m).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

Neighbouring blocks share all but two characters, but you rebuild each block's counts from scratch. Update the counts by adding the character that enters and removing the one that leaves.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A fixed-size sliding window (size `len(s1)`) with 26-letter counts.

</details>

<details>
<summary>Key insight</summary>

A block is a permutation exactly when its letter counts equal `s1`'s counts. Keep the counts up to date as the window slides.

</details>

<details>
<summary>Approach and dry run</summary>

Count `s1`. Count the first `len(s1)` characters of `s2`. Then slide: add `s2[right]`, remove `s2[right - m]`, and compare the counts after each step.

Dry run on `s1 = "ab"`, `s2 = "eidbaooo"`, where the target counts are {a: 1, b: 1}:

| window | counts | match? |
|---|---|---|
| ei | {e: 1, i: 1} | no |
| id | {i: 1, d: 1} | no |
| db | {d: 1, b: 1} | no |
| ba | {b: 1, a: 1} | **yes**, return `True` |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def checkInclusion(self, s1: str, s2: str) -> bool:
        m = len(s1)
        if m > len(s2):
            return False
        need = [0] * 26
        have = [0] * 26
        for i in range(m):
            need[ord(s1[i]) - 97] += 1
            have[ord(s2[i]) - 97] += 1
        if need == have:
            return True
        for right in range(m, len(s2)):
            have[ord(s2[right]) - 97] += 1
            have[ord(s2[right - m]) - 97] -= 1
            if need == have:
                return True
        return False
```

**Time:** O(26 · n), which is O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- `s1` longer than `s2` → `False`.
- The match is at the very start: `"ab"`, `"bax"` → `True`.
- The match is at the very end: `"ab"`, `"xxab"` → `True`.
- Repeated letters: `"aab"`, `"abbab"` → `False` (every block has the wrong counts), but `"aab"`, `"xaba"` → `True`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Every permutation of `s1`:** O(m!). Never.
2. **Sort each block:** O(n · m log m).
3. **Fixed window with counts (optimal):** the solution above. O(26n).
4. **Window with a `matches` counter:** track how many of the 26 letters have equal counts, so each step is O(1) instead of O(26).

</details>

## Where I tripped
