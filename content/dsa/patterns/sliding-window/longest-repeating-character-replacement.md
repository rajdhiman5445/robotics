---
title: Longest Repeating Character Replacement
description: Medium · Sliding Window
order: 3
tags:
  - dsa
  - sliding-window
  - medium
pattern: sliding-window
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/longest-repeating-character-replacement/
status: todo
last_reviewed:
---

**Gist:** You may change at most `k` characters of an uppercase string. What's the longest block of one repeated letter you can end up with?

**Constraints that matter:** length up to 10⁵, with only 26 letters. You need an O(n) scan, and counts over 26 letters are cheap.

**Example:** `s = "AABABBA"`, `k = 1` → `4`: change the middle `A` of `"BABB"` to get `"BBBB"`.

> Open [LeetCode 424](https://leetcode.com/problems/longest-repeating-character-replacement/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

For every substring, count its letters. It works if `length - most_frequent_count <= k`. There are O(n²) substrings.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The validity test only needs the window's length and the count of its most common letter, and both can be updated as the window slides. And if a window is valid, every smaller window inside it is valid too, so a "longest" window works.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A variable sliding window with letter counts. The rule is "the window is valid while `length - maxCount <= k`".

</details>

<details>
<summary>Key insight</summary>

The characters you must replace are everything except the most frequent letter. Shrink the window from the left whenever `window_length - max_count > k`.

</details>

<details>
<summary>Approach and dry run</summary>

Grow `right` and count `s[right]`, updating `max_count`. While `(right - left + 1) - max_count > k`, decrement `counts[s[left]]` and advance `left`. Record the window length.

Dry run on `"AABABBA"`, `k = 1`:

| right | char | counts (A, B) | max_count | window length | valid? | best |
|---|---|---|---|---|---|---|
| 0 | A | 1, 0 | 1 | 1 | yes | 1 |
| 1 | A | 2, 0 | 2 | 2 | yes | 2 |
| 2 | B | 2, 1 | 2 | 3 | yes (3 − 2 = 1) | 3 |
| 3 | A | 3, 1 | 3 | 4 | yes | **4** |
| 4 | B | 3, 2 | 3 | 5 | no, so drop A → 4 | 4 |
| 5 | B | 2, 3 | 3 | 5 | no, so drop A → 4 | 4 |
| 6 | A | 2, 3 | 3 | 5 | no, so drop B → 4 | 4 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        counts = {}
        left = max_count = best = 0
        for right, ch in enumerate(s):
            counts[ch] = counts.get(ch, 0) + 1
            max_count = max(max_count, counts[ch])
            while (right - left + 1) - max_count > k:
                counts[s[left]] -= 1
                left += 1
            best = max(best, right - left + 1)
        return best
```

`max_count` is never decreased when the window shrinks. That's safe: the best answer only grows when some letter reaches a new, higher count, so a stale `max_count` can't produce a wrong maximum.

**Time:** O(n). **Space:** O(26), which is O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- `k = 0`: the longest run of one letter, e.g. `"AABBB"` → `3`.
- `k` at least the length: the whole string, e.g. `"ABCD"`, `k = 4` → `4`.
- All one letter: `"AAAA"`, `k = 2` → `4`.
- `"ABAB"`, `k = 2` → `4`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Every substring:** O(n² · 26).
2. **One window per target letter:** for each of the 26 letters, find the longest window with at most k other letters. O(26n), and easier to reason about.
3. **One window with `max_count` (optimal):** the solution above. O(n).

</details>

## Where I tripped
