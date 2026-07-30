---
description: Run the full CLMS question-bank QA audit on a CSV/TSV export
argument-hint: <path-to-question-export.csv>
---

Run the complete CLMS question audit using the `question-audit` skill from
this plugin.

Input file: $ARGUMENTS

If no file path was given, check whether the user pasted a question table in
the conversation (save it to a file), otherwise ask for the export file.

Follow the skill's five steps in order: normalize, heuristic scoring, SME
review of every question, improvement recommendations, and the final summary.
Do not skip the SME review even for small files.
