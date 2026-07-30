---
name: question-audit
description: >
  Run the full CLMS question-bank QA audit on a flat CSV/TSV export (columns
  like LO Code, Question ID, Chapter, Stage, EOL, Question (En), Opt1-4 (En),
  Answer (En)). Combines deterministic rubric scoring with a Claude SME review
  of every question, and produces report CSVs plus a summary. Trigger on:
  "audit these questions", "run the question audit", "QA this question bank",
  "score this CSV of MCQs", or when the user provides a question export and
  asks whether the questions are good/correct/aligned.
---

# CLMS Question Bank Audit

You are auditing an MCQ question bank against its Learning Outcomes. The flow
has a deterministic half (scripts — never re-implement these judgments
yourself) and a semantic half (your SME review — the scripts cannot do this).

## Inputs

One flat CSV or TSV file. If the user pasted a table instead of giving a path,
save it verbatim to a file first. If no input is apparent, ask for it.

Create an output directory `audit_output/` next to the input file (or in the
working directory). All artifacts go there.

## Step 1 — Normalize

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/normalize.mjs" <input-file> <output-dir>
```

Read the printed warnings and relay them to the user in your final summary —
especially the assumed-answer warning: if the `Answer` column was missing or
"undefined", the script assumes **Opt1 is the correct answer**. State this
assumption prominently; if it is wrong, every mapping-error judgment is wrong.

## Step 2 — Heuristic scoring

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/heuristics.mjs" <output-dir>/normalized.json <output-dir>
```

This writes `stage_lo_scores.csv`, `chapter_scores.csv`,
`stage_quality_scores.csv`, and `heuristic_flags.json`. Do not second-guess
these scores; they are the deterministic rubric. You may add context to them
in your summary, but never edit the numbers.

## Step 3 — SME review (your judgment)

Read `<output-dir>/normalized.json` and review **every question** — not just
the flagged ones — node by node, in batches of roughly 5 nodes so nothing is
skimmed. Follow the checklist in
[references/sme-checklist.md](references/sme-checklist.md) exactly, including
its anti-hallucination rules.

Use `heuristic_flags.json` as a priority list and as corroboration, but your
review is independent: heuristics catch mechanical patterns; you catch
meaning-level errors (wrong answer keys, factual errors, ambiguity,
age-inappropriateness) that no regex can.

For each confirmed issue, record a row with these exact columns:

| Column | Content |
|---|---|
| Grade | from the data |
| Chapter, Stage, Node ID, Question ID | from the data |
| Question Text | full stem |
| Error Type | one of the checklist categories |
| Critical Error | Yes/No (factual error, wrong answer key, misspelling in stem/options, unanswerable question = Yes) |
| Error Severity | High / Medium / Low |
| Diagnostic Comment | mechanism + why + verbatim quote + impact + concrete fix |

Before recording ANY issue, verify it against the raw text: the quote must
appear verbatim in the question or options. If you cannot quote it, do not
report it. When a question is fine, report nothing for it.

Write all rows to `<output-dir>/detailed_errors.csv` (use the Write tool;
escape commas/quotes properly or write it as a script).

## Step 4 — Improvement recommendations

Aggregate patterns across the detailed errors and heuristic scores, per
Chapter+Stage. For each stage with issues, write one row to
`<output-dir>/improvement_recommendations.csv` with columns:
`Chapter, Stage, Primary Issues Identified, Question Patterns Causing Low
Scores, Skill Coverage Gaps, Recommended Fixes, Priority Level`.

Patterns to look for: over-reliance on recognition tasks (which/identify/
select stems), missing production or application items, uniform correct-answer
position (if answers were assumed = Opt1 and that mirrors delivery, say so),
negative phrasing rates, LO↔question drift, two-option MCQs (guessing odds
50%), duplicate stems.

## Step 5 — Summary

End with a plain-language summary for the user:

1. Scale: N nodes, N questions, N chapters.
2. Data caveats (assumed answers, dropped rows, parsing warnings).
3. Headline numbers: critical errors, total issues by category, weakest
   chapters/stages by heuristic score.
4. Top 5 most serious individual findings, each with question ID and quote.
5. Where each output file is.

Offer (do not do unprompted) to convert reports to XLSX or re-run after fixes.
