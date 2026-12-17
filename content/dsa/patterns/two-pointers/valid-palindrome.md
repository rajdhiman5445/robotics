---
title: Valid Palindrome
description: Easy · Two Pointers
order: 1
tags:
  - dsa
  - two-pointers
  - easy
pattern: two-pointers
difficulty: easy
source: core
leetcode: https://leetcode.com/problems/valid-palindrome/
status: todo
last_reviewed:
---

**Gist:** Ignoring case and every character that isn't a letter or a digit, does the string read the same forwards and backwards?

**Constraints that matter:** length up to 2 × 10⁵. O(n) is easy. The interesting part is doing it with O(1) extra space instead of building a cleaned copy.

**Example:** `"No 'x' in Nixon"` → `True`, because it's `noxinnixon` once cleaned. `"race a car"` → `False`.

> Open [LeetCode 125](https://leetcode.com/problems/valid-palindrome/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Build a cleaned, lowercased string and compare it with its reverse: `t == t[::-1]`. That's O(n) time but O(n) extra space.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The copy exists only so you can compare the first character with the last, the second with the second-to-last, and so on. Can you make those comparisons directly on the original string?

</details>

<details>
<summary>Hint 3: the pattern</summary>

Two pointers from opposite ends, each skipping characters that don't count.

</details>

<details>
<summary>Key insight</summary>

Move `left` and `right` inward, skipping non-alphanumeric characters, and compare lowercased characters. One mismatch means it isn't a palindrome.

</details>

<details>
<summary>Approach and dry run</summary>

While `left < right`: advance `left` past characters that aren't letters or digits, retreat `right` the same way, then compare `s[left].lower()` with `s[right].lower()`. If they differ, return `False`. Otherwise step both inward.

Dry run on `"a,b A"` (indices: 0 `a`, 1 `,`, 2 `b`, 3 space, 4 `A`):

| step | left | right | compare | result |
|---|---|---|---|---|
| 1 | 0 (a) | 4 (A) | a vs a | match, move both inward |
| 2 | 1 (,) → skip to 2 (b) | 3 (space) → skip to 2 (b) | b vs b | match, and the pointers have met |

The loop ends without a mismatch, so the answer is `True`: `"a,b A"` cleans to `aba`.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def isPalindrome(self, s: str) -> bool:
        left, right = 0, len(s) - 1
        while left < right:
            while left < right and not s[left].isalnum():
                left += 1
            while left < right and not s[right].isalnum():
                right -= 1
            if s[left].lower() != s[right].lower():
                return False
            left += 1
            right -= 1
        return True
```

**Time:** O(n). **Space:** O(1).

</details>

<details>
<summary>Edge cases to test</summary>

- Only punctuation or spaces: `" ,."` → `True`, because the empty string is a palindrome.
- Digits count: `"0P"` → `False`, since `0` and `p` differ.
- Mixed case: `"Aa"` → `True`.
- A single character → `True`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Clean and reverse:** O(n) time, O(n) space. The easiest to write correctly.
2. **Clean, then two pointers:** still O(n) space for the cleaned copy.
3. **Two pointers with skipping (optimal):** the solution above. O(n) time, O(1) space.

</details>

## Where I tripped
