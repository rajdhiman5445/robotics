---
title: How to think
description: The six steps to run on every problem, before and while coding.
order: 2
tags:
  - dsa
  - interview-prep
---

Interviewers grade the process as much as the final code. Run the same six steps every time, even on easy problems, so they're automatic by the time it matters.

## 1. Restate it and work an example

Say the problem back in your own words: what goes in, what comes out, and what counts as a valid answer. Then build a small example of your own and solve it by hand.

- Ask about edge cases now: empty input, duplicates, negative numbers, ties, a single element.
- If you can't solve your own example by hand, you don't understand the problem yet. Stop and reread it.

## 2. Brute force

Write down the simplest correct solution, even if it's slow. Usually that's "try everything": every pair, every subarray, every subset.

- State its time and space complexity.
- A correct slow answer beats a wrong fast one, and it gives you something to compare against.

## 3. Find the bottleneck

Ask where the brute force wastes time:

- Is it repeating a search it already did?
- Is it recomputing something that differs only slightly from the last step?
- Is it comparing everything with everything when only a few comparisons matter?

Then check the constraints. They tell you how fast you need to be:

| n up to | Usually needed |
|---|---|
| ~10 | O(n!) or O(2ⁿ) is fine |
| ~20 | O(2ⁿ) |
| ~500 | O(n³) |
| ~10⁴ | O(n²) |
| ~10⁵–10⁶ | O(n log n) or O(n) |
| ~10⁹ or more | O(log n) or O(1) |

## 4. Name the pattern

Match the bottleneck to a tool:

- "Have I seen this before?" → hash set or dict.
- A contiguous range of an array → sliding window or prefix sums.
- Sorted input, or pairs from both ends → two pointers or binary search.
- "Next greater" or matching brackets → stack.
- "Smallest k" or "next best" → heap.
- Every combination → backtracking.
- An optimum built from smaller optima → dynamic programming.

Each pattern's lesson lists its signals.

## 5. Say the approach and complexity before coding

In two or three sentences, say what you'll store, how you'll walk the input, and why it's correct. Give the time and space complexity. In an interview, wait for a nod before typing. Practising alone, say it out loud anyway.

If you can't explain it, you're not ready to code it.

## 6. Code it, then dry-run it

Write clean code with good names. Then trace your own example from step 1 through the code line by line, tracking variables as if you were the computer. Finally, check the edge cases from step 1.

Most bugs show up in the dry run: off-by-one errors, a wrong initial value, a missing return.

## After solving

Post a recap so the problem page and the [progress log](/dsa/progress/) get updated:

```text
recap: <problem> | <pattern> | <time> | tripped: <what> | insight: <line>
```
