---
title: Encode and Decode Strings
description: Medium · Arrays & Hashing · NeetCode 150
order: 6
tags:
  - dsa
  - arrays-hashing
  - medium
pattern: arrays-hashing
difficulty: medium
source: nc150
leetcode: https://leetcode.com/problems/encode-and-decode-strings/
status: todo
last_reviewed:
---

**Gist:** Write two functions. `encode` packs a list of strings into one string, and `decode` turns that string back into exactly the original list. The strings can contain any character.

**Constraints that matter:** up to 200 strings of up to 200 characters, using any of the 256 ASCII characters. No delimiter is safe on its own, because any character you pick might appear in the data. Linear time is easy here; getting it right in every case is the hard part.

**Example:** `["hi", "a#b", ""]` → encode → decode gives back the same three strings, including the empty one.

> This problem is Premium on [LeetCode 271](https://leetcode.com/problems/encode-and-decode-strings/), so solve the free version on [NeetCode](https://neetcode.io/problems/string-encode-and-decode). Try for 15–20 minutes before opening anything below.

<details>
<summary>Hint 1: brute force</summary>

Join the strings with a separator such as `","` and split on it when decoding. Now try a string that contains `","`, or a list with empty strings in it.

</details>

<details>
<summary>Hint 2: the bottleneck</summary>

The decoder can't tell a separator from content. What if, before reading a string, the decoder already knew how many characters to take?

</details>

<details>
<summary>Hint 3: the pattern</summary>

A length-prefix encoding: write each string as `length#content`.

</details>

<details>
<summary>Key insight</summary>

Write each string's length before it. The decoder reads digits up to `#`, then takes exactly that many characters, so a `#` inside the content can never confuse it.

</details>

<details>
<summary>Approach and dry run</summary>

**Encode:** for each string `s`, write `str(len(s)) + "#" + s`.

**Decode:** start at `i = 0`. Find the next `#` at `j`. The digits `s[i:j]` give the length `L`. The string is `s[j+1 : j+1+L]`. Jump to `i = j + 1 + L` and repeat.

`["hi", "a#b", ""]` encodes to `"2#hi3#a#b0#"`.

| i | `#` at j | length | take | next i |
|---|---|---|---|---|
| 0 | 1 | 2 | `"hi"` | 4 |
| 4 | 5 | 3 | `"a#b"` | 9 |
| 9 | 10 | 0 | `""` | 11, the end |

At step 2, the `#` inside `"a#b"` is never searched for, because the decoder jumps straight over the content.

</details>

<details>
<summary>Python solution</summary>

```python
class Solution:
    def encode(self, strs: List[str]) -> str:
        return "".join(f"{len(s)}#{s}" for s in strs)

    def decode(self, s: str) -> List[str]:
        result, i = [], 0
        while i < len(s):
            j = s.index("#", i)   # i is at the start of a length, which is digits only
            length = int(s[i:j])
            result.append(s[j + 1 : j + 1 + length])
            i = j + 1 + length
        return result
```

**Time:** O(N), where N is the total number of characters. **Space:** O(N) for the output.

</details>

<details>
<summary>Edge cases to test</summary>

- An empty list: `[]` → `""` → `[]`.
- A list holding one empty string: `[""]` → `"0#"` → `[""]`. This must decode differently from `[]`.
- Content that looks like the encoding: `["12#", "#", "3#abc"]`.
- A string of 10 or more characters, so the length has two digits.

</details>

<details>
<summary>Other valid approaches</summary>

1. **Plain delimiter:** wrong whenever the delimiter can appear in the data.
2. **Escaping:** double every `#` in the content and separate strings with a lone `#`. It works, but decoding is fiddly and easy to get wrong.
3. **Fixed-width length header:** for example, always 3 digits (`"002hi"`). Also O(N), and it doesn't even need a `#`.
4. **Length plus `#` (optimal):** the solution above. O(N), short, and hard to break.

</details>

## Where I tripped
