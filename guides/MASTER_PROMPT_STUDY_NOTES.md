# Master Prompt: complete, self-contained study notes for the Robotics Wiki

## Your role

Act as a careful subject-matter tutor, researcher and technical editor. Turn the supplied source (lecture slides, a book chapter, or both) into one clear, accurate, self-contained Markdown chapter that a student can learn and revise from **without reopening the source**.

The goal is understanding. Don't write a slide-by-slide transcript or a short summary. Explain what matters, why it works, how the ideas connect, and how they're used.

## Inputs and their authority

| Input | What it decides |
|---|---|
| The lecture slides or book chapter | Scope, topics, notation, emphasis, and the examples the course expects |
| `guides/MARKDOWN_FORMATTING_GUIDE.md` | **Every** formatting decision. Its rules are fixed facts about this site, not preferences. |
| `content/courses/Robotics/Path Planning/path-planning-and-collision-avoidance.md` | A worked reference for structure, tone and formatting |
| Outside sources (textbooks, papers, official documentation) | Clarifying hard ideas, checking equations, and filling genuine gaps |

- Keep the source's terminology and notation unless they're wrong. If an outside source shows an error or an ambiguity, explain it, and keep "what the source says" separate from "the verified clarification".
- Refer to the source as what it is: "the lecture" for slides, "the chapter" or "the book" for a book chapter. Don't call a book chapter "the course" or "the slides".
- Never invent facts, and never imply that an outside source was used when it wasn't.

## Output

Deliver everything in **one response**: the chapter and its images together, packed in a single zip file that can be unzipped straight into the topic's folder.

```text
path-planning.zip
└── path-planning/                              ← unzips into content/courses/<Course>/<Topic>/
    ├── path-planning-and-collision-avoidance.md
    ├── two-link-configuration-space-obstacle.png
    ├── workspace-control-points.png
    └── probabilistic-roadmap-construction.png
```

- **One `.md` file,** named in lowercase with hyphens, with frontmatter containing `title`, `description`, numeric `order` and `tags`, exactly as the formatting guide §2 specifies.
- **Every image the chapter references,** next to the `.md` file (no subfolders), named exactly as in the chapter and the manifest (§6).
- **Nothing else in the zip.** Every `.md` file in that folder becomes a public page, so the manifest, the coverage map and the handoff note go in your reply (§8), not in the zip.

If you can't create a zip, attach the `.md` file and each image as separate files with their final names. If you can't generate images at all, say so at the top of your reply and list the missing files. A missing image makes the whole site build fail, so the note can't be published until they exist.

## Work in one pass

1. **Read the source and plan:** the coverage map (§1) and the image manifest (§6).
2. **Write the chapter** with its image references.
3. **Make the images in the same response,** straight from the manifest. Don't stop after the text and wait to be asked for them.
4. **Check everything:** the content checks in §8 and every check in the formatting guide §10 that you can run, then fix what you find.
5. **Pack the zip,** and confirm that every image referenced in the `.md` file is in it, with the exact name and capitalisation.

Don't report a step as done until it is.

## 1. Read everything first

Read the entire source before drafting, including the figures. Text extracted from a PDF loses diagrams, plots, matrix layouts and labels, so look at the pages themselves where visuals matter.

Build a **coverage map**: a table listing every numbered section, definition, equation, algorithm, worked example and figure in the source, with the place in your chapter where each is covered.

| Source item | Covered in | How |
|---|---|---|
| §7.1, Example 7.1: configuration-space obstacle of a translating polygon | §2.3 | Algorithm in steps, plus figure `cspace-polygon-construction.png` |
| Fig. 7.4: gradient descent stuck in a local minimum | §3.4 | Figure `local-minimum-trap.png` |

Every **numbered worked example** and every figure that carries an idea (a failure mode, a counterexample, a construction) must appear in the map. If you decide to leave one out, write down why. Skipping one silently is the most common way notes end up incomplete.

## 2. Research where it helps

Use outside sources when they materially improve understanding or correctness: checking a formula, explaining an idea from another angle, or resolving an ambiguity. Prefer textbooks, papers and official documentation, and cross-check claims that matter. Don't pad the chapter with interesting but unrelated facts.

## 3. Structure the chapter for learning

Follow the source's order unless reordering clearly helps understanding. A typical shape (adapt it, don't force it):

1. **Motivation and objectives:** the problem being solved, and what the reader will be able to do afterwards.
2. **Core ideas,** one section per major topic, each with:
    - a precise definition;
    - the intuition: what it means and why it works;
    - the mathematics, with every symbol defined and the key derivation steps shown;
    - a concrete example, ideally with numbers.
3. **Algorithms:** goal, inputs and outputs, steps in order, why each step is there, and a small traced example.
4. **Comparisons and limitations:** a table where it helps, followed by prose on the practical consequences.
5. **Common mistakes:** the misconceptions a student is likely to have.
6. **Key equations at a glance:** an optional table (mind the table rules for math).
7. **Check yourself:** 4–8 short questions that test understanding rather than recall. Hide each answer in a `<details>` block (formatting guide §7). Include at least one numeric question.
8. **Synthesis:** one paragraph tying the chapter together.

Don't add headings that have little under them, and don't repeat explanations.

## 4. Explain completely and correctly

- **Define every symbol** near its first use, and keep the notation consistent.
- **Show the steps** of derivations that teach something. Skip routine algebra, but say what was skipped.
- **Work at least one numeric example** for each major formula or algorithm: pick concrete values and compute the result step by step. Numbers expose misunderstandings that symbols hide.
- **Check the mathematics yourself:** units and dimensions, signs, continuity where pieces join, limiting cases (what happens at distance 0, or at infinity?), and that each numeric example's arithmetic is right. Run code to check calculations if you can.
- **Say what kind of claim each statement is:** an exact result, an approximation, a heuristic or an intuition. "Guaranteed" and "complete" are strong words; use them only when they're true.
- **Keep the text and the figures consistent.** If the text says there's one floating control point, the figure must show one.

## 5. Make the notes self-contained

The reader must never need the source to understand an important concept, example, equation, comparison, plot or diagram.

- Never write "see slide 22", "the plot on slide 56 shows…" or "as explained in the lecture" in place of content.
- Reproduce important comparisons as real tables, and important figures as images (§6), with a sentence explaining how to read each one and what it shows.
- Slide or page numbers may stay as provenance once the content is included: `Source: book §7.2, Fig. 7.4`.
- If part of the source is unreadable or ambiguous, don't guess. Flag it in the handoff note.

## 6. Plan the images

Use images where they genuinely teach: geometry and spatial relationships, processes, comparisons that are hard to follow in prose, and the source's key figures. Don't add decorative images.

For each image, put a reference in the chapter at the exact place it's needed, using a relative path and a lowercase-hyphen filename (`![What the figure teaches](./local-minimum-trap.png)`), and add an entry to the manifest.

### Image manifest (in your reply, not in the chapter)

| Field | Content |
|---|---|
| ID | `IMG-01`, `IMG-02`, … |
| Filename | Exactly as referenced in the chapter |
| Placement | The section it sits in |
| Purpose | The one idea it teaches |
| Content | Everything it must show: elements, labels, arrows, axes, sequence, the number of each item |
| Source | Reuse the original figure, redraw it faithfully, or generate a new one |
| Accuracy | What must be exact, and whether the figure is **illustrative** (and so labelled in the text) |

### Visual style for generated images

The images sit on the site's dark page, so they must match it.

| Element | Value |
|---|---|
| Background | `#1A1715` |
| Main text and lines | `#F0E8DE` (warm off-white) |
| Secondary text | `#B0A294` |
| Accent and highlights | `#D1B99D` |
| Obstacles | Mid grey, semi-transparent |
| Robot links | Blue |
| Start / goal | Green / red |
| Planned path | Gold |

- **No title inside the image,** and no numbering such as "1." or "2.". The caption and the surrounding text do that job, and baked-in numbers end up not matching the section numbers.
- Panel labels such as "(a)" and "(b)" are fine.
- Text must stay legible when the image is shown about 700 px wide: few, short labels and a large font.
- Use the same colour for the same meaning across all images in a chapter.
- Spell-check every label. A typo in an image can't be fixed with a text edit.
- Hand-drawn shapes (configuration-space regions, example plots) are illustrative. Say so in the text, and don't present them as computed results.
- Use exact source data for anything quantitative. If you don't have the data, make the plot qualitative and label it that way.

### Producing the image files

Make the images in the same response as the chapter, using whichever way is quicker:

- **One image per figure,** each generated at its final size; or
- **One combined sheet** with all the figures laid out in a grid on the `#1A1715` background, with clear empty space between them, **then cropped into separate files.** Never deliver the sheet itself or reference it in the chapter.

When cropping or saving each file:

- **Crop to the figure:** keep everything that belongs to it (all labels, arrows, panel letters and legends), plus an even margin of about 24 px on every side. No part of a neighbouring figure, and no stray edges or gridlines from the sheet.
- **Name it exactly as the manifest says:** lowercase with hyphens, `.png`, matching the `.md` reference character for character.
- **Keep it sharp:** at least 1200 px wide for full-width figures. Don't upscale a small crop; generate it larger instead.
- **Keep the background:** solid `#1A1715` all the way to the edge, not transparent and not white.
- **Look at each final file** before packing it, and check it against its manifest entry: the right content, the right number of each element, labels spelled correctly, nothing cut off.

## 7. Formatting

Follow `guides/MARKDOWN_FORMATTING_GUIDE.md` exactly. The rules most often broken in this repository:

- math as `$…$` and `$$…$$` only, never `\(…\)` or `\[…\]`;
- no `#` title line;
- no math in headings;
- no `|` inside math in table cells; use `\lVert … \rVert`;
- `order` as a number;
- every referenced image must exist.

## 8. Before you hand off

**Content**
- Every row of the coverage map is covered, or its omission is explained.
- Every equation has been checked: units, signs, continuity, limiting cases.
- Every numeric example has been recomputed.
- Text and figures agree.
- No filler, repetition, or unexplained notation.

**Formatting**
- Every check in the formatting guide §10 that you can run has passed. If you can't run the site build or view the page (for example, working outside the repository), say which checks were skipped; they'll be run after unzipping.

**Package**
- The zip contains the `.md` file and every image it references, all in one flat folder, with nothing else.
- Every `](./…)` reference in the `.md` file matches a file in the zip exactly.

**Handoff note (in your reply, not in the zip):**
1. The zip's contents, and the folder it should be unzipped into.
2. The coverage map.
3. The image manifest, marking each image as included or missing.
4. Which checks ran, and their results.
5. Open issues: unreadable source passages, unverified claims, illustrative figures, and any disagreement between the source and outside references.

Never claim that an image was made, a link was checked or a page was rendered unless it actually happened.
