# CLMS Question Audit — Claude Code Plugin

Agentic QA audit for CLMS question banks. Point it at a flat CSV/TSV export
(LO Code, Question ID, Chapter, Stage, EOL, Question (En), Opt1–4 (En),
Answer (En)) and it produces a full audit:

| Output (in `audit_output/`) | Produced by |
|---|---|
| `normalized.json` | script — parsed & grouped question bank |
| `stage_lo_scores.csv` | script — LO clarity & EOL mapping rubric (1–3) |
| `chapter_scores.csv` | script — alignment, distractor, MCQ-cap scores |
| `stage_quality_scores.csv` | script — language & hygiene scores |
| `heuristic_flags.json` | script — per-question mechanical flags |
| `detailed_errors.csv` | Claude SME review — mapping errors, spelling, ambiguity, age-appropriateness, wrong keys |
| `improvement_recommendations.csv` | Claude — pattern-level fixes per stage |

The deterministic rubric runs as zero-dependency Node scripts (Node.js ≥ 18
required, no `npm install`); Claude does only the semantic judgment a script
can't, under strict anti-hallucination rules (every reported issue must carry
a verbatim quote).

## Install (for teammates)

From a git host (recommended — push this folder to a repo first):

```
/plugin marketplace add <git-url-of-this-repo>
/plugin install clms-question-audit@clms-tools
```

Or from a local checkout:

```
/plugin marketplace add /path/to/clms-audit-plugin
/plugin install clms-question-audit@clms-tools
```

## Use

```
/audit-questions path/to/questions_export.csv
```

or just ask: *"audit this question bank"* with the file in the conversation.

## ChatGPT / OpenAI versions

Two ways to use the same audit on the OpenAI side:

- [openai-plugin/](openai-plugin/) — the audit in **OpenAI's plugin format**
  (July 2026, `.codex-plugin/plugin.json` + skill), installable in ChatGPT
  and Codex via a plugin marketplace. Closest equivalent to this plugin.
- [custom-gpt/](custom-gpt/) — a **Custom GPT** package (instructions +
  knowledge files + Code Interpreter); see its `SETUP.md`. Simpler to share
  with non-developers via a GPT link.

## Important data caveat

If the `Answer` column is empty or the literal string `undefined`, the
normalizer assumes **Opt1 is the correct answer** and flags every such row
(`answerAssumed: true`). The audit summary repeats this warning. If Opt1 is
also always the correct answer in the *delivered* bank, that positional bias
is itself reported as a defect.
