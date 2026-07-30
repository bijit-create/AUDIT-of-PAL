# SME Review Checklist

Perform a two-level sanity check on every question: (1) is it a sound
assessment item, (2) is it correctly keyed and aligned. Report only objective,
verifiable errors. Ported and extended from the CLMS scoring rubric.

## Error categories (use these exact names in `Error Type`)

1. **Spelling** — misspellings and typos anywhere in stem or options
   ("Indentify", "catched" *offered as a key*, etc.). Options and stems must
   be perfectly accurate. Flag US English spellings (color, center, analyze,
   behavior) — UK English (colour, centre, analyse, behaviour) is required.
2. **Punctuation** — missing terminal punctuation, double periods, space
   before punctuation, lowercase sentence starts. In Hindi content, a pipe
   `|` or Latin `l` used instead of the Devanagari danda `।` is an error.
   EXCEPTION: a stem that quotes a correct sentence ("What is your name? My
   name is Aamir.") is fine.
3. **Terminology / Grammar** — wrong grammatical terms, article errors
   ("a intransitive verb"), agreement errors in the stem itself.
4. **Mapping Error** — the marked correct answer does not match the question
   logic, OR more than one option is defensibly correct, OR no option is
   correct. If answers were assumed (answerAssumed=true), judge whether the
   assumed answer is the uniquely correct one; if a different option is
   correct, that is a critical Mapping Error.
5. **Factual** — content is factually wrong regardless of the key.
6. **Assessment Design** — implausible or off-domain distractors (an option
   that isn't even in the quoted sentence for an "identify the word" item),
   fewer than 3 options on an MCQ, cognitive-level mismatch with the EOL,
   excessively long stems, missing/incorrect units.
7. **All of the Above Rule** — "all of the above", "none of the above",
   "none of these", "both A and B". Suggest a distinct replacement option.
8. **Ambiguity Flag** — technically answerable but readable two ways; a
   human expert must intervene.
9. **Duplicacy** — identical or near-identical stems within the same node
   or stage.
10. **Localization** — culturally unfamiliar names/contexts for the target
    audience, or age-inappropriate content for the stated Grade (e.g. adult
    topics like smoking/alcohol in a primary-grade item).
11. **Positional/Reference Error** — "see the image below/above/following"
    when no such asset can exist in this format, or directional references
    that don't hold.
12. **EOL Mismatch** — the question tests a different skill than the row's
    EOL states (e.g. EOL says "identify the kind of verb" but the question
    tests past-tense formation).

## Severity and Critical flags

- **Critical = Yes**: wrong answer key, factual error, misspelling in stem or
  options, unanswerable/multi-answer questions, age-inappropriate content.
- **High**: misleads or blocks a student (mapping, factual, ambiguity).
- **Medium**: weakens measurement (lazy/implausible distractors, EOL
  mismatch, duplicates, 2-option MCQs).
- **Low**: polish issues (punctuation, spacing, capitalization).

## Anti-hallucination rules (binding)

- Every issue must include a **verbatim quote** from the stem or options. No
  quote, no report.
- LaTeX/math notation is NOT an error. Interpret `\frac{1}{2}`, `$x^2$` etc.
  as intended; never flag LaTeX syntax as spelling or punctuation.
- Grammatically correct sentences must not be flagged. "Identify the kind of
  adverb in the given sentence: The children are playing near the park." is
  perfect — do not invent errors on items like it.
- Negative phrasing ("Choose the incorrect use...") is a style observation
  for the improvement report, not a per-question error, unless the negation
  is missable and changes the answer.
- Do not report the same root cause twice for one question; pick the primary
  category and mention the rest in the diagnostic comment.
- When uncertain whether something is an error, it is not an error — note it
  in the improvement recommendations as a pattern to review instead.
