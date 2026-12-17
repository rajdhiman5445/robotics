---
title: Stack
description: Last in, first out. Matching pairs, undoing the most recent thing, and "next greater" lookups.
order: 4
tags:
  - dsa
  - stack
  - pattern
---

## Intuition

A stack remembers things in the order you'll need to come back to them: the most recent first. In Python it's just a list with `append` and `pop`.

Use one whenever the current item interacts with the **most recent unfinished** item: a closing bracket matches the latest opening bracket, an operator applies to the latest two numbers, and a new warm day resolves the latest days that were waiting for a warmer one.

The most powerful form is the **monotonic stack**: a stack whose values always increase (or always decrease). When a new element breaks the order, everything it pops has just found its "next greater" (or "next smaller") element. Each element is pushed and popped once, so the total is O(n) even though there's a loop inside a loop.

## Signals in the question

- Brackets, nesting, or matching an opener with its closer.
- Evaluating expressions, or undo/backspace behaviour.
- "Next greater", "next smaller" or "how many days until" for every element.
- "Largest rectangle" or a span: how far each element extends before something smaller (or larger) blocks it.
- A brute force that scans right from every element looking for the first element that's bigger.

## Worked example: next greater element

For each value in `[2, 1, 5, 3, 4]`, find the first larger value to its right, or −1. (This one isn't in the ladder.)

**Brute force:** scan right from every element. That's O(n²).

**Monotonic stack:** keep the indices still waiting for an answer. Their values decrease from bottom to top. A new value pops and resolves every waiting value smaller than itself.

| i | value | pops (now resolved) | stack after (values) | answer so far |
|---|---|---|---|---|
| 0 | 2 | — | [2] | [_, _, _, _, _] |
| 1 | 1 | — | [2, 1] | [_, _, _, _, _] |
| 2 | 5 | 1 → 5, 2 → 5 | [5] | [5, 5, _, _, _] |
| 3 | 3 | — | [5, 3] | [5, 5, _, _, _] |
| 4 | 4 | 3 → 4 | [5, 4] | [5, 5, _, 4, _] |
| end | — | the rest stay −1 | — | [5, 5, −1, 4, −1] |

```python
def next_greater(nums: list[int]) -> list[int]:
    answer = [-1] * len(nums)
    stack = []                                  # indices waiting for a greater value
    for i, x in enumerate(nums):
        while stack and nums[stack[-1]] < x:
            answer[stack.pop()] = x
        stack.append(i)
    return answer
```

## Templates

```python
# 1. Matching pairs
pairs = {")": "(", "]": "[", "}": "{"}
stack = []
for ch in s:
    if ch in pairs:                       # a closer
        if not stack or stack.pop() != pairs[ch]:
            return False
    else:
        stack.append(ch)
return not stack                          # leftover openers mean invalid

# 2. Monotonic DEcreasing stack: "next greater"
stack = []                                # indices; their values decrease upward
for i, x in enumerate(nums):
    while stack and nums[stack[-1]] < x:
        j = stack.pop()                   # x is j's next greater element
        ...
    stack.append(i)

# 3. Monotonic INcreasing stack: "next smaller" and spans
ext = nums + [0]                          # a sentinel flushes the stack at the end
stack = []
for i, x in enumerate(ext):
    while stack and ext[stack[-1]] > x:
        j = stack.pop()                   # x is j's next smaller element
        ...
    stack.append(i)
```

## Variants

- **A stack of pairs:** store `(value, extra)`, such as the running minimum, or a start index for rectangle widths.
- **Expression evaluation:** push operands and pop two when you meet an operator.
- **Sort, then stack:** sort by one key, then use a stack to merge or collapse items (Car Fleet).
- **Two stacks:** queue tricks, or a min stack.

## Common mistakes

- **Popping an empty stack.** Always check `if stack` first.
- **Forgetting the leftovers.** After the loop, elements still on the stack have no answer, or need a final flush.
- **Storing values when you need indices.** Distances and widths need positions.
- **`<` vs `<=`** in monotonic stacks changes how equal values are handled. Decide on purpose.

## Problem ladder

| # | Problem | Difficulty | Trains |
|---|---|---|---|
| 1 | [Valid Parentheses](/dsa/patterns/stack/valid-parentheses/) | Easy | Matching pairs |
| 2 | [Min Stack](/dsa/patterns/stack/min-stack/) | Medium | A stack of pairs |
| 3 | [Evaluate Reverse Polish Notation](/dsa/patterns/stack/evaluate-reverse-polish-notation/) | Medium | Expression evaluation |
| 4 | [Generate Parentheses](/dsa/patterns/stack/generate-parentheses/) | Medium | Building valid nestings |
| 5 | [Daily Temperatures](/dsa/patterns/stack/daily-temperatures/) | Medium | Monotonic stack, next greater |
| 6 | [Car Fleet](/dsa/patterns/stack/car-fleet/) | Medium | Sort, then collapse with a stack |
| 7 | [Largest Rectangle in Histogram](/dsa/patterns/stack/largest-rectangle-in-histogram/) | Hard | Monotonic stack, spans |
