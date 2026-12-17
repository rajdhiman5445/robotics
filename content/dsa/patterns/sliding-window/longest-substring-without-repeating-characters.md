---
title: Longest Substring Without Repeating Characters
description: Medium · Sliding Window
order: 2
tags:
  - dsa
  - sliding-window
  - medium
pattern: sliding-window
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/longest-substring-without-repeating-characters/
status: todo
last_reviewed:
---

**Gist:** Find the length of the longest contiguous piece of a string in which no character repeats.

**Constraints that matter:** length up to 5 × 10⁴, with any printable characters. Checking all O(n²) substrings, each in O(n), is far too slow. You need O(n).

**Example:** `"abcabcbb"` → `3`, for `"abc"`. `"pwwkew"` → `3`, for `"wke"`.

> Open [LeetCode 3](https://leetcode.com/problems/longest-substring-without-repeating-characters/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

From each start index, extend to the right, adding characters to a set until one repeats. That's O(n²) with the set, or worse without it.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

When a repeat appears, the brute force throws away the whole substring and starts again from the next index. But everything after the earlier copy of that character is still repeat-free, so you only need to drop the part up to and including that copy.

</details>

<details>
<summary>Hint 3: the pattern</summary>

A variable sliding window for the longest valid window, with a set (or a map to the last index) holding what's inside.

</details>

<details>
<summary>Key insight</summary>

Move `right` forward every step. When `s[right]` is already in the window, move `left` forward until it isn't. Every window you then measure is repeat-free.

</details>

<details>
<summary>Approach and dry run</summary>

Keep a set of the characters in `s[left..right]`. For each `right`: while `s[right]` is in the set, remove `s[left]` and advance `left`. Then add `s[right]` and update the best length.

Dry run on `"pwwkew"`:

| right | char | shrink? | window | length | best |
|---|---|---|---|---|---|
| 0 | p | no | p | 1 | 1 |
| 1 | w | no | pw | 2 | 2 |
| 2 | w | yes: drop p, drop w | w | 1 | 2 |
| 3 | k | no | wk | 2 | 2 |
| 4 | e | no | wke | 3 | **3** |
| 5 | w | yes: drop w | kew | 3 | 3 |

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        window = set()
        left = best = 0
        for right, ch in enumerate(s):
            while ch in window:
                window.remove(s[left])
                left += 1
            window.add(ch)
            best = max(best, right - left + 1)
        return best
```

**Time:** O(n). Each character enters and leaves the set at most once. **Space:** O(min(n, alphabet)).

</details>

<details>
<summary>Edge cases to test</summary>

- The empty string → `0`.
- One repeated character: `"bbbb"` → `1`.
- A space counts as a character: `"a b"` → `3`.
- The repeat is not at the window's left edge: `"abba"` → `2`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Every start index, extending to the right:** O(n²).
2. **Window with a set (optimal):** the solution above. O(n).
3. **Window with a map to the last index:** jump `left` straight to `last[ch] + 1`, but only if that moves it forward: `left = max(left, last[ch] + 1)`. Also O(n), with fewer steps.

</details>

## Where I tripped
