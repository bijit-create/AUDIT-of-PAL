---
name: question-audit
description: >
  Run the full CLMS question-bank QA audit on a flat CSV/TSV export (columns
  like LO Code, Question ID, Chapter, Stage, EOL, Question (En), Opt1-4 (En),
  Answer (En)). Combines deterministic rubric scoring with an SME review of
  every question, producing report CSVs plus a summary. Trigger on: "audit
  these questions", "run the question audit", "QA this question bank", "score
  this CSV of MCQs", or when the user provides a question export and asks
  whether the questions are good/correct/aligned.
---

# CLMS Question Bank Audit

You are auditing an MCQ question bank against its Learning Outcomes. The flow
has a deterministic half (a bundled Python script — never re-implement its
judgments yourself) and a semantic half (your SME review — the script cannot
do this).

## Inputs

One flat CSV or TSV file. If the user pasted a table instead of giving a
path, save it verbatim to a file first. If no input is apparent, ask for it.

All artifacts go to an `audit_output/` directory.

## Step 1 — Deterministic audit

Run the bundled script (Python 3.8+, standard library only):

```
python scripts/clms_audit.py <input-file> audit_output
```

(The script path is relative to this skill's directory.) It normalizes the
export and writes `normalized.json`, `stage_lo_scores.csv`,
`chapter_scores.csv`, `stage_quality_scores.csv`, and
`heuristic_flags.json`.

Relay every warning it prints — especially the assumed-answer warning: if the
`Answer` column was missing or "undefined", the script assumes **Opt1 is the
correct answer**. State this assumption prominently; if it is wrong, every
mapping-error judgment is wrong. Never edit or second-guess the script's
scores.

## Step 2 — SME review (your judgment)

Read `audit_output/normalized.json` and review **every question** — not just
the flagged ones — node by node, in batches of roughly 5 nodes so nothing is
skimmed. Follow [references/sme-checklist.md](references/sme-checklist.md)
exactly, including its anti-hallucination rules.

Use `heuristic_flags.json` as a priority list and corroboration, but your
review is independent: heuristics catch mechanical patterns; you catch
meaning-level errors (wrong answer keys, factual errors, ambiguity,
age-inappropriateness) that no regex can.

For each confirmed issue, record a row with exactly these columns:
`Grade, Chapter, Stage, Node ID, Question ID, Question Text, Error Type,
Critical Error, Error Severity, Diagnostic Comment`.

- Critical Error = Yes for: factual error, wrong answer key, misspelling in
  stem/options, unanswerable question, age-inappropriate content.
- Diagnostic Comment = mechanism + why + verbatim quote + impact + fix.

Before recording ANY issue, verify it against the raw text: the quote must
appear verbatim in the question or options. If you cannot quote it, do not
report it. When a question is fine, report nothing for it.

Write all rows to `audit_output/detailed_errors.csv`.

## Step 3 — Improvement recommendations

Aggregate patterns across the detailed errors and heuristic scores, per
Chapter+Stage. For each stage with issues, write one row to
`audit_output/improvement_recommendations.csv` with columns:
`Chapter, Stage, Primary Issues Identified, Question Patterns Causing Low
Scores, Skill Coverage Gaps, Recommended Fixes, Priority Level`.

Patterns to look for: over-reliance on recognition tasks (which/identify/
select stems), missing production or application items, uniform
correct-answer position (if answers were assumed = Opt1 and that mirrors
delivery, say so), negative phrasing rates, LO↔question drift, two-option
MCQs (50% guessing odds), duplicate stems.

## Step 4 — Summary

End with a plain-language summary:

1. Scale: N nodes, N questions, N chapters.
2. Data caveats (assumed answers, dropped rows, parsing warnings).
3. Headline numbers: critical errors, issues by category, weakest
   chapters/stages by heuristic score.
4. Top 5 most serious individual findings, each with question ID and quote.
5. Where each output file is.

Offer (do not do unprompted) to convert reports to XLSX or re-run after
fixes.
