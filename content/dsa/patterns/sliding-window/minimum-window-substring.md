---
title: Minimum Window Substring
description: Hard · Sliding Window
order: 5
tags:
  - dsa
  - sliding-window
  - hard
pattern: sliding-window
difficulty: hard
source: core
leetcode: https://leetcode.com/problems/minimum-window-substring/
status: todo
last_reviewed:
---

**Gist:** Find the shortest contiguous block of `s` that contains every character of `t`, including duplicates. Return `""` if there isn't one. The answer is unique when it exists.

**Constraints that matter:** lengths up to 10⁵, with upper- and lowercase letters. You need O(n + m). Checking validity by comparing all counts at every step is slow but acceptable for 52 letters. The clean solution makes the check O(1).

**Example:** `s = "ADOBECODEBANC"`, `t = "ABC"` → `"BANC"`.

> Open [LeetCode 76](https://leetcode.com/problems/minimum-window-substring/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Check every substring of `s` to see whether its counts cover `t`'s counts, and keep the shortest. That's O(n²) substrings.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

If `s[left..right]` covers `t`, every longer window that contains it does too. So for each `right`, you only care about the largest `left` that still covers `t`. Both pointers only ever move forward.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A variable sliding window for the shortest valid window. Track how many of `t`'s distinct characters are fully satisfied (`have` vs `need`).

</details>

<details>
<summary>Key insight</summary>

Expand `right` until all required characters are covered. Then shrink `left` as far as possible, recording the window, until coverage breaks. Repeat.

</details>

<details>
<summary>Approach and dry run</summary>

`need` = the counts of `t`, and `required` = the number of distinct characters in `t`. As `right` adds a character, increment `formed` when that character's count reaches its requirement. While `formed == required`: record the window, remove `s[left]` (decrementing `formed` if that character drops below its requirement), and advance `left`.

Dry run on `s = "ADOBECODEBANC"`, `t = "ABC"`, showing only the moments the window becomes valid:

| right reaches | window | valid? | shrink to | best |
|---|---|---|---|---|
| 5 (C) | ADOBEC | yes | can't drop A | ADOBEC (6) |
| 10 (A) | DOBECODEBA | yes | CODEBA, then dropping C breaks it | ADOBEC (CODEBA ties at 6, not shorter) |
| 12 (C) | ODEBANC | yes | BANC, then dropping B breaks it | **BANC (4)** |

</details>

<details>
<summary>Python solution</summary>

```python
from collections import Counter

class Solution:
    def minWindow(self, s: str, t: str) -> str:
        if not t or len(t) > len(s):
            return ""
        need = Counter(t)
        required = len(need)
        window = {}
        formed = 0
        best_len, best_start = float("inf"), 0
        left = 0
        for right, ch in enumerate(s):
            window[ch] = window.get(ch, 0) + 1
            if ch in need and window[ch] == need[ch]:
                formed += 1
            while formed == required:
                if right - left + 1 < best_len:
                    best_len, best_start = right - left + 1, left
                out = s[left]
                window[out] -= 1
                if out in need and window[out] < need[out]:
                    formed -= 1
                left += 1
        return "" if best_len == float("inf") else s[best_start:best_start + best_len]
```

**Time:** O(n + m). **Space:** O(alphabet).

</details>

<details>
<summary>Edge cases to test</summary>

- `t` has duplicate letters: `s = "aa"`, `t = "aa"` → `"aa"`, but `s = "a"`, `t = "aa"` → `""`.
- `t` longer than `s` → `""`.
- Case matters: `s = "a"`, `t = "A"` → `""`.
- The answer is all of `s`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Every substring:** O(n² · alphabet).
2. **Window, comparing all counts each step:** O(n · alphabet). Fine here, just slower.
3. **Window with `formed`/`required` (optimal):** the solution above. O(n + m).
4. **Filtered `s`:** first keep only the positions whose characters appear in `t`, then slide over those. Faster when `s` is mostly irrelevant characters.

</details>

## Where I tripped
