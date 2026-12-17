# Markdown Formatting Guide: Robotics Wiki course notes

These are the formatting rules for notes published on this site. They describe how **this** site renders Markdown, so treat them as fixed rules, not preferences. Pair this guide with `MASTER_PROMPT_STUDY_NOTES.md`, which covers what to write.

The reference example that follows every rule is `content/courses/Robotics/Path Planning/path-planning-and-collision-avoidance.md`.

## 1. How the site works

The site is built with Astro. Markdown goes through GitHub-flavoured Markdown (`remark-gfm`), math through `remark-math` and KaTeX, and code highlighting through Shiki (`vitesse-dark` theme).

- **Every `.md` file under `content/` becomes a public page,** and appears in the folder's menu and in search. Never save prompts, guides, drafts or scratch files under `content/`. Keep them in `guides/` or outside the repository.
- **Folders become menus.** A folder's `index.md` appears as its "Overview" item. Other `.md` files and any PDFs in the folder appear as items too.
- **The page title comes from the frontmatter** and is drawn as the page's large heading, with `description` shown underneath.
- **The right-hand contents list** is built from `##` and `###` headings only.
- A page's URL is its folder path. Folder names may contain spaces, but name new files in lowercase with hyphens.

## 2. Frontmatter

Every note starts with YAML frontmatter, with nothing before the first `---`:

```yaml
---
title: Path Planning and Collision Avoidance
description: Configuration space, potential-field planners, random escapes from local minima, and probabilistic roadmaps.
order: 1
tags:
  - robotics
  - motion-planning
---
```

| Field | Required | Rules |
|---|---|---|
| `title` | yes | Plain text. Quote it if it contains a colon: `title: "Search: A* and IDA*"`. |
| `description` | yes | One sentence, shown under the title. No math. |
| `order` | yes | A **number**, not a string (`order: 3`, not `order: "3"`). It sets the position in the folder's menu; ties sort by title. |
| `tags` | recommended | A YAML block list of lowercase-hyphen words. Tags are searchable. |
| `related` | optional | A list of page URLs, such as `/concepts/linear-algebra/overview/`. They're shown as "Related concepts" at the bottom. |
| `draft` | optional | `draft: true` hides the page completely. |

Don't invent other fields; the site ignores them.

## 3. Headings

- **No `#` heading.** The title is already drawn from the frontmatter, so a `#` line shows the title twice.
- Start sections at `##` and number them: `## 1. Configuration space`, then `### 1.1 Configuration-space obstacles`. Use `####` sparingly; it doesn't appear in the contents list.
- Don't skip levels (`##` straight to `####`).
- **No math in headings.** The contents list shows heading text literally, so `### Finding $\theta_2$` appears there as `Finding $\theta_2$`. Write `### Finding the second joint angle` instead.
- Keep headings short. Long headings wrap badly in the narrow contents column.

## 4. Mathematics

The site recognises exactly two math delimiters.

| Use | Write | Never write |
|---|---|---|
| Inline math | `$Q_{\mathrm{free}}$` | `\(Q_{\mathrm{free}}\)` or `(Q_free)` |
| Display math | `$$` on its own line, the equation, `$$` on its own line | `\[ … \]` |

`\( … \)` and `\[ … \]` are **not** recognised: they show up as raw LaTeX on the page. This was the most common break in existing notes.

Display math:

```md
The free configuration space is

$$
Q_{\mathrm{free}} = Q \setminus Q_O.
$$

and a collision-free path is a continuous map …
```

- Leave a blank line before and after every `$$` block.
- Inside math, use LaTeX commands, not Unicode symbols: `\to` or `\rightarrow`, not `→`; `\le`, not `≤`; `\theta`, not `θ`. Unicode in math triggers KaTeX warnings and can render inconsistently.
- Use `\mathrm{…}` for word subscripts (`q_{\mathrm{goal}}`) and braces for every multi-character subscript or superscript (`x_{i+1}`, `e^{-x^2}`).
- Use `\lVert x \rVert` for norms and `\lvert x \rvert` for absolute values. They're clearer than `\|` and `|`, and they're required inside tables (§5).
- A literal dollar sign in prose must be escaped as `\$`. Otherwise it may start math.
- Write math as math: `$p > 0.5$`, not `p > 0.5` and not `` `p > 0.5` ``. Use backticks only for code.
- Supported and checked on this site: `cases`, `bmatrix`, `aligned`, `align` (display only), `\frac`, `\nabla`, `\mathbb{R}`, `\operatorname{…}`, `\boxed{…}` and `\tag{…}`. **Not supported:** `\label` and `\eqref`, so refer to equations in words ("the repulsive force above").

## 5. Tables

Use pipe tables with a header row and a separator row:

```md
| Method | Main representation | Main limitation |
| --- | --- | --- |
| PRM | Graph of sampled free configurations | Narrow passages may be missed |
```

- Every row must have the same number of cells as the header.
- **The `|` character always splits cells, even inside `$…$`.** In table cells, write norms as `\lVert … \rVert`, absolute values as `\lvert … \rvert`, and "such that" as `\mid`. Never put `|` or `\|` inside math in a table.
- Keep cells short: no lists or multiple paragraphs inside cells. Move explanation into prose under the table.
- Prefer two narrow tables to one very wide table. Wide tables are hard to read on a phone.

## 6. Lists, emphasis, code and links

- Use `-` for bullet lists and `1.` for numbered lists. Indent nested items by four spaces.
- Leave a blank line before a list and after it.
- Bold a key term the first time it's defined (`**configuration space**`). Don't bold whole sentences.
- Code: use fenced blocks with a language (` ```python `, ` ```bash `, ` ```text `), and backticks for inline code, file names and commands.
- Internal links use the page's URL with a trailing slash, with spaces written as `%20`: `[configuration space](/courses/Robotics/Path%20Planning/path-planning-and-collision-avoidance/#2-configuration-space)`. A section's anchor is its heading text in lowercase, with spaces turned into hyphens and punctuation dropped.
- Footnotes (`[^1]`) work. Use them for sources, not for content the reader needs.

## 7. Callouts and hidden answers

- For a note or warning, use a blockquote starting with a bold label: `> **Common mistake:** …`. (Components such as `<Callout>` need an `.mdx` file. Don't use them in `.md`.)
- For an answer or solution that should stay hidden until clicked, use `<details>`, with blank lines around the Markdown inside it:

```md
<details>
<summary>Show answer</summary>

The force points toward the goal, so …

$$
F_{\mathrm{att}} = -\zeta (q - q_{\mathrm{goal}})
$$

</details>
```

Use a plain `<summary>` label. Don't put a heading inside it.

## 8. Images

- Store a chapter's images in the **same folder** as its `.md` file, and reference them with a relative path: `![Alt text](./two-link-configuration-space-obstacle.png)`. The site converts them to optimised WebP automatically.
- Filenames: lowercase words with hyphens, describing the content (`prm-narrow-passage.png`). No spaces, and no `image1.png`.
- Alt text must say what the figure teaches, not just "diagram".
- Place each image right after the paragraph it supports, and introduce it with a sentence that says what to look for.
- **Every referenced file must exist** with exactly that name and capitalisation. A missing image makes the whole site build fail, not just that page.
- An image that is drawn, not computed (a sketched configuration-space region, an example plot), must say so in the sentence that introduces it: "illustrative, not to scale".
- For the visual style of generated images, see `MASTER_PROMPT_STUDY_NOTES.md` §6.

## 9. Source material and self-contained notes

- Explain the material directly. A reader must never need to open the slides or the book to understand a concept.
- Slide or page numbers may appear as provenance (`Source: book §7.2, Fig. 7.4`), never as a substitute for content ("see slide 22").
- Never invent content for an unreadable source. Say what's missing in the handoff note instead.

## 10. Checks before publishing

Run these from the repository root. Each one has caught real problems in this repository.

```bash
f="content/<folder>/<note>.md"

grep -n '\\(\|\\\[' "$f"                   # must print nothing: \( or \[ math is never rendered
grep -n '^# ' "$f"                         # must print nothing: the title comes from the frontmatter
grep -nE '^#{2,3} .*\$' "$f"               # must print nothing: no math in headings
grep -n '→\|≤\|≥\|θ' "$f"                 # inspect: Unicode math symbols should be LaTeX inside $…$
grep -in 'see slide\|as shown on slide\|placeholder\|TODO' "$f"   # must print nothing
grep -o '](\./[^)]*)' "$f" | sed 's/](\.\///; s/)$//' | while read img; do
  [ -f "$(dirname "$f")/$img" ] || echo "missing image: $img"
done
npm run build                              # must finish with no errors
```

Table check: every row must have as many cells as its header, and no row may contain `\|` (a pipe hidden inside math splits a cell). This must print nothing:

```bash
python3 - "$f" <<'EOF'
import re, sys
header = None
for n, line in enumerate(open(sys.argv[1]), 1):
    if not line.lstrip().startswith("|"):
        header = None
        continue
    cells = len(re.split(r"(?<!\\)\|", line.strip().strip("|")))
    if "\\|" in line:
        print(f"line {n}: \\| in a table row (use \\lVert ... \\rVert)")
    if header is None:
        header = cells
    elif cells != header:
        print(f"line {n}: {cells} cells, header has {header}")
EOF
```

Then open the built page (`npm run preview`, or the build in `dist/`) and check:

- inline and display math both render, with no raw `$`, `\frac` or `\(` visible;
- tables have the right columns, and norms show double bars;
- images appear where intended;
- the page reads well at phone width (about 390 px).

If you couldn't render the page, say so in the handoff. Don't claim it was checked.

## 11. Handoff

When handing a chapter over, report:

- the files created or changed;
- the images that exist, and those still pending from the manifest;
- which of the checks in §10 were run, and their results;
- anything unresolved: unreadable sources, unverified claims, and illustrative figures.
