# CLMS Question Audit — OpenAI Plugin (ChatGPT + Codex)

This is the same audit as the Claude Code plugin in the repo root, packaged
in **OpenAI's plugin format** (July 2026): a `.codex-plugin/plugin.json`
manifest plus a skill at `skills/question-audit/SKILL.md`, with the
deterministic scorer bundled as a stdlib-only Python script.

Plugins are the current extension mechanism shared by ChatGPT and Codex —
OpenAI's original 2023 plugins beta was retired in 2024 and replaced first
by Custom GPTs, then (2026) by this plugin/skill architecture.

## Install

**Personal (local) install:** register this folder in your personal plugin
marketplace at `~/.agents/plugins/marketplace.json`, then install from the
plugins directory in the ChatGPT desktop app or Codex.

**Repo-scoped:** teams working in a shared repo can register it in
`$REPO_ROOT/.agents/plugins/marketplace.json`.

**Public:** submit through OpenAI's plugin submission portal to list it in
the universal ChatGPT/Codex directory.

In ChatGPT Work, invoke it with `@clms-question-audit`; in Codex, the skill
triggers on requests like "audit this question bank".

## What it does

1. Runs `skills/question-audit/scripts/clms_audit.py` (no dependencies) to
   normalize the CSV/TSV export and produce deterministic rubric scores
   (LO clarity, EOL mapping, distractor quality, MCQ cap, language hygiene).
2. The model then performs an SME review of every question against
   `references/sme-checklist.md` (12 error categories, verbatim-quote rule)
   and writes `detailed_errors.csv` + `improvement_recommendations.csv`.

## Keeping variants in sync

`scripts/clms_audit.py` here, `custom-gpt/clms_audit.py`, and the Node
scripts in the repo root implement the same logic (verified to produce
identical flags). If you change thresholds in one, mirror them in all.
The `sme-checklist.md` copies must stay identical too.
