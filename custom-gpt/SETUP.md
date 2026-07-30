# Creating the "CLMS Question Auditor" Custom GPT

ChatGPT's old plugin system was retired; the current way to package this
audit for ChatGPT is a **Custom GPT** (requires ChatGPT Plus/Team/Enterprise
to create; Team/Enterprise recommended so it can be shared privately with
your workspace).

## Steps

1. Go to **chatgpt.com → Explore GPTs → + Create** and switch to the
   **Configure** tab.
2. **Name:** `CLMS Question Auditor`
   **Description:** `Audits CLMS MCQ exports against Learning Outcomes —
   rubric scores, SME error report, and improvement recommendations.`
3. **Instructions:** paste the block from
   [INSTRUCTIONS.md](INSTRUCTIONS.md) (everything below its divider line).
4. **Knowledge:** upload both files from this folder:
   - `clms_audit.py` — the deterministic scorer (runs in Code Interpreter)
   - `sme-checklist.md` — the 12-category review checklist
5. **Capabilities:** enable **Code Interpreter & Data Analysis**. Web
   browsing, canvas, and image generation are not needed and can stay off.
6. **Conversation starters** (optional):
   - `Audit this question export`
   - `Run the CLMS QA audit on my CSV`
7. **Share:** publish to *Anyone with the link* or to your workspace
   (Team/Enterprise), and send teammates the GPT link.

## Using it

Teammates open the GPT, upload a CSV/TSV export (LO Code, Question ID,
Chapter, Stage, EOL, Question (En), Opt1–4 (En), Answer (En)), and ask it
to run the audit. They get back a zip containing the score CSVs, the
detailed SME error report, and improvement recommendations.

## Keeping it in sync with the Claude Code plugin

`clms_audit.py` is a line-for-line port of `scripts/normalize.mjs` +
`scripts/heuristics.mjs` (verified to produce identical flags on the same
input). If you change thresholds or checks in one, mirror the change in the
other and re-upload `clms_audit.py` to the GPT's knowledge files — GPT
knowledge does not auto-update from the repo.

`sme-checklist.md` here is a copy of
`skills/question-audit/references/sme-checklist.md`; keep them identical.

## Limitations vs the Claude Code plugin

- File size: Code Interpreter handles typical exports fine, but very large
  banks (tens of thousands of rows) may need to be split.
- The GPT reviews questions in one long conversation; for huge banks,
  instruct it to process and deliver chapter by chapter.
- Knowledge files are frozen at upload time — updates are manual.
