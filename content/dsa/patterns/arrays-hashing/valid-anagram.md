---
title: Valid Anagram
description: Easy · Arrays & Hashing · NeetCode 150
order: 2
tags:
  - dsa
  - arrays-hashing
  - easy
pattern: arrays-hashing
difficulty: easy
source: nc150
leetcode: https://leetcode.com/problems/valid-anagram/
status: todo
last_reviewed:
---

**Gist:** Given two strings, decide whether one is a rearrangement of the other: the same letters, each used the same number of times.

**Constraints that matter:** lengths up to 5 × 10⁴, lowercase English letters only. Counting is O(n), and with only 26 possible letters the counts take O(1) space. The follow-up asks about Unicode input, where a dict keeps working but a 26-slot array doesn't.

**Example:** `"listen"`, `"silent"` → `True`. `"rat"`, `"car"` → `False`.

> Open [LeetCode 242](https://leetcode.com/problems/valid-anagram/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For each character of `s`, find a matching character in `t` and cross it out. If one is ever missing, the answer is `False`. That's O(n²). Sorting both strings and comparing them is better, at O(n log n).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The order of the letters doesn't matter at all. Only how many of each letter there are. Sorting does extra work to put the letters in order and then ignores that order.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Arrays & Hashing: frequency counting with a dict or a 26-slot array.

</details>

<details>
<summary>Key insight</summary>

Two strings are anagrams exactly when their letter counts are identical.

</details>

<details>
<summary>Approach and dry run</summary>

If the lengths differ, return `False`. Otherwise walk both strings together, adding 1 for each letter of `s` and subtracting 1 for each letter of `t`. They're anagrams if every count ends at zero.

Dry run on `s = "rat"`, `t = "tar"`:

| i | s[i] (+1) | t[i] (−1) | counts after |
|---|---|---|---|
| 0 | r | t | {r: 1, t: −1} |
| 1 | a | a | {r: 1, t: −1, a: 0} |
| 2 | t | r | {r: 0, t: 0, a: 0} |

Every count is 0, so the answer is `True`.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def isAnagram(self, s: str, t: str) -> bool:
        if len(s) != len(t):
            return False
        count = {}
        for a, b in zip(s, t):
            count[a] = count.get(a, 0) + 1
            count[b] = count.get(b, 0) - 1
        return all(v == 0 for v in count.values())
```

**Time:** O(n). **Space:** O(1), because there are at most 26 keys (O(k) for an alphabet of size k).

</details>

<details>
<summary>Edge cases to test</summary>

- Different lengths: `"ab"`, `"abc"` → `False`. The early return handles this.
- The same letters in different amounts: `"aab"`, `"abb"` → `False`. Comparing `set(s) == set(t)` would wrongly say `True`.
- Identical strings → `True`.
- Single characters: `"a"`, `"b"` → `False`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Cross-out search:** O(n²).
2. **Sort and compare:** `sorted(s) == sorted(t)`. O(n log n) time, O(n) space.
3. **Count (optimal):** a dict, `Counter(s) == Counter(t)`, or a 26-slot list indexed by `ord(c) - ord('a')`. O(n) time, O(1) space.

</details>

## Where I tripped
