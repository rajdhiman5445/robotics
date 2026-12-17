---
title: Merge k Sorted Lists
description: Hard · Linked List
order: 10
tags:
  - dsa
  - linked-list
  - hard
pattern: linked-list
difficulty: hard
source: core
leetcode: https://leetcode.com/problems/merge-k-sorted-lists/
status: todo
last_reviewed:
---

**Gist:** Merge `k` sorted linked lists into one sorted list.

**Constraints that matter:** up to 10⁴ lists with 10⁴ nodes in total (N). Merging the lists into the result one at a time costs O(k · N). Aim for O(N log k).

**Example:** `[1 → 4 → 5, 1 → 3 → 4, 2 → 6]` → `1 → 1 → 2 → 3 → 4 → 4 → 5 → 6`.

> Open [LeetCode 23](https://leetcode.com/problems/merge-k-sorted-lists/) and try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Collect every value and sort, O(N log N). Or merge the lists into the result one after another, O(k · N).

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The next node of the output is always the smallest of the k current heads. Scanning all k heads every time costs O(k) per node. Which structure gives you the minimum faster?

</details>

<details>
<summary>Hint 3: the pattern</summary>

A min-heap holding the current head of each list. (Heaps get a full pattern later; this is their first appearance.)

</details>

<details>
<summary>Key insight</summary>

Pop the smallest head, attach it to the result, and push that node's `next` if there is one. The heap never holds more than k nodes.

</details>

<details>
<summary>Approach and dry run</summary>

Push `(value, list_index, node)` for every non-empty head. The list index breaks ties, so Python never has to compare two nodes.

| pop | push | heap values after |
|---|---|---|
| — | heads 1, 1, 2 | [1, 1, 2] |
| 1 (list 0) | 4 | [1, 2, 4] |
| 1 (list 1) | 3 | [2, 3, 4] |
| 2 (list 2) | 6 | [3, 4, 6] |
| 3 | 4 | [4, 4, 6] |
| … | … | … |

</details>

<details>
<summary>Python solution</summary>

```python
import heapq

class Solution:
    def mergeKLists(self, lists: List[Optional[ListNode]]) -> Optional[ListNode]:
        heap = [(node.val, i, node) for i, node in enumerate(lists) if node]
        heapq.heapify(heap)
        dummy = tail = ListNode()
        while heap:
            val, i, node = heapq.heappop(heap)
            tail.next = node
            tail = node
            if node.next:
                heapq.heappush(heap, (node.next.val, i, node.next))
        return dummy.next
```

**Time:** O(N log k). **Space:** O(k) for the heap.

</details>

<details>
<summary>Edge cases to test</summary>

- An empty input `[]`, or `[None, None]` → None.
- A single list → unchanged.
- Equal values across lists: the tie-breaker index prevents a `TypeError` from comparing nodes.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Collect and sort:** O(N log N).
2. **Merge one list at a time:** O(k · N).
3. **Divide and conquer:** merge the lists in pairs, then pairs of the results, and so on. O(N log k), with no heap.
4. **Min-heap of heads (optimal):** the solution above.

</details>

## Where I tripped
