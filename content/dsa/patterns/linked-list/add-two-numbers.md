---
title: Add Two Numbers
description: Medium · Linked List
order: 7
tags:
  - dsa
  - linked-list
  - medium
pattern: linked-list
difficulty: medium
source: core
leetcode: https://leetcode.com/problems/add-two-numbers/
status: todo
last_reviewed:
---

**Gist:** Two non-negative numbers are stored as linked lists of digits, ones digit first. Return their sum as a list in the same format.

**Constraints that matter:** up to 100 digits each, too long for fixed-size integers in most languages, so add digit by digit as in school.

**Example:** `2 → 4 → 3` (342) plus `5 → 6 → 4` (465) → `7 → 0 → 8` (807).

> Open [LeetCode 2](https://leetcode.com/problems/add-two-numbers/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Convert both lists to integers, add them, and convert back. In Python this works thanks to arbitrary-precision integers, but it sidesteps the point of the problem and fails in most languages.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The digits are already stored ones first, which is exactly the order you add in by hand. You only need to carry 1 to the next position when a column sum reaches 10.

</details>

<details>
<summary>Hint 3: the pattern</summary>

Walk both lists together, building the result with a dummy head and carrying as you go.

</details>

<details>
<summary>Key insight</summary>

Keep looping while either list still has digits **or** there's a carry. Each column contributes `(a + b + carry) % 10`, and the next carry is `// 10`.

</details>

<details>
<summary>Approach and dry run</summary>

| column | a | b | carry in | sum | digit | carry out |
|---|---|---|---|---|---|---|
| 1 | 2 | 5 | 0 | 7 | 7 | 0 |
| 2 | 4 | 6 | 0 | 10 | 0 | 1 |
| 3 | 3 | 4 | 1 | 8 | 8 | 0 |

The result is `7 → 0 → 8`.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def addTwoNumbers(self, l1: Optional[ListNode], l2: Optional[ListNode]) -> Optional[ListNode]:
        dummy = tail = ListNode()
        carry = 0
        while l1 or l2 or carry:
            total = carry
            if l1:
                total += l1.val
                l1 = l1.next
            if l2:
                total += l2.val
                l2 = l2.next
            carry, digit = divmod(total, 10)
            tail.next = ListNode(digit)
            tail = tail.next
        return dummy.next
```

**Time:** O(max(m, n)). **Space:** O(max(m, n)) for the output.

</details>

<details>
<summary>Edge cases to test</summary>

- A final carry adds an extra digit: `9 → 9` plus `1` → `0 → 0 → 1`.
- Lists of different lengths.
- `0` plus `0` → `0`.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Convert to integers and back:** O(n) in Python, but not acceptable in interviews and overflows elsewhere.
2. **Recursion over columns:** the same logic, with O(n) stack space.
3. **Iterative with a carry (optimal):** the solution above.

</details>

## Where I tripped
