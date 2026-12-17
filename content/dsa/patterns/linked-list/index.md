---
title: Linked List
description: Pointer rewiring. Dummy heads, fast and slow pointers, and in-place reversal.
order: 6
tags:
  - dsa
  - linked-list
  - pattern
---

## Intuition

A linked list gives up random access (no `nums[i]`) in exchange for O(1) insertion and removal once you hold the right node. Almost every linked-list problem combines a few moves:

- **Walk:** `node = node.next`. You can only go forward.
- **Rewire:** change `.next` pointers. Always save the next node before you overwrite the pointer to it.
- **Dummy head:** put a fake node before the head, so "insert or delete at the front" stops being a special case.
- **Fast and slow pointers:** one moves twice as fast. They find the middle, detect cycles, and locate the n-th node from the end.

Drawing boxes and arrows on paper is genuinely the fastest way to get these right.

## Signals in the question

- The input is a `ListNode` head.
- Reverse, reorder, merge, split or remove nodes **in place**.
- "O(1) extra space" on a list: pointer tricks instead of copying values into an array.
- Cycles, the middle node, or "n-th from the end".
- Designing a cache or ordered structure that needs O(1) moves: a hash map plus a doubly linked list.

## Worked example: middle of the linked list

Return the middle node of `1 → 2 → 3 → 4 → 5`, or the second middle node for an even length. (This one isn't in the ladder.)

**Brute force:** count the nodes, then walk n / 2 steps. That's two passes.

**Fast and slow:** `fast` moves 2 steps for every 1 step of `slow`. When `fast` reaches the end, `slow` is in the middle.

| step | slow | fast |
|---|---|---|
| 0 | 1 | 1 |
| 1 | 2 | 3 |
| 2 | 3 | 5, and `fast.next` is None, so stop |

`slow` ends at **3**.

```python
def middle_node(head):
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
    return slow
```

## Templates

```python
# 1. Reverse in place
prev, curr = None, head
while curr:
    nxt = curr.next        # save before overwriting
    curr.next = prev
    prev, curr = curr, nxt
# prev is the new head

# 2. Dummy head for building or deleting
dummy = ListNode(0, head)
tail = dummy
...                        # tail.next = something; tail = tail.next
return dummy.next

# 3. Fast and slow (middle, or cycle detection)
slow = fast = head
while fast and fast.next:
    slow, fast = slow.next, fast.next.next
    if slow is fast:       # only for cycle detection
        ...

# 4. Gap of n: the n-th from the end
fast = slow = dummy
for _ in range(n + 1):
    fast = fast.next
while fast:
    fast, slow = fast.next, slow.next
# slow.next is the n-th node from the end
```

## Variants

- **Split, reverse, merge:** many "reorder" problems are three templates in a row.
- **Arrays as linked lists:** if every value is a valid index, `i → nums[i]` forms a linked list, so cycle detection applies (Find the Duplicate Number).
- **Merging k lists:** use a heap of the k current heads.
- **Hash map plus a doubly linked list:** O(1) lookup and O(1) reordering, the standard way to build an LRU cache.

## Common mistakes

- **Losing the rest of the list** by overwriting `.next` before saving it.
- **Not checking for None:** `fast.next.next` needs both `fast` and `fast.next` to exist.
- **Special-casing the head** instead of using a dummy node.
- **Forgetting to terminate:** after reordering, the new tail's `.next` must be `None`, or you've built a cycle.

## Problem ladder

| # | Problem | Difficulty | Trains |
|---|---|---|---|
| 1 | [Reverse Linked List](/dsa/patterns/linked-list/reverse-linked-list/) | Easy | In-place reversal |
| 2 | [Merge Two Sorted Lists](/dsa/patterns/linked-list/merge-two-sorted-lists/) | Easy | Dummy head and tail |
| 3 | [Linked List Cycle](/dsa/patterns/linked-list/linked-list-cycle/) | Easy | Fast and slow pointers |
| 4 | [Reorder List](/dsa/patterns/linked-list/reorder-list/) | Medium | Split, reverse, merge |
| 5 | [Remove Nth Node From End of List](/dsa/patterns/linked-list/remove-nth-node-from-end-of-list/) | Medium | A gap of n |
| 6 | [Copy List with Random Pointer](/dsa/patterns/linked-list/copy-list-with-random-pointer/) | Medium | A map from old nodes to new |
| 7 | [Add Two Numbers](/dsa/patterns/linked-list/add-two-numbers/) | Medium | Building with a carry |
| 8 | [Find the Duplicate Number](/dsa/patterns/linked-list/find-the-duplicate-number/) | Medium | An array as a linked list, cycle start |
| 9 | [LRU Cache](/dsa/patterns/linked-list/lru-cache/) | Medium | Hash map plus a doubly linked list |
| 10 | [Merge k Sorted Lists](/dsa/patterns/linked-list/merge-k-sorted-lists/) | Hard | A heap of heads |
| 11 | [Reverse Nodes in k-Group](/dsa/patterns/linked-list/reverse-nodes-in-k-group/) | Hard | Reversing segments and stitching them |
