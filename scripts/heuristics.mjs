#!/usr/bin/env node
/**
 * heuristics.mjs — Deterministic rubric scoring for a normalized CLMS
 * question bank (output of normalize.mjs).
 *
 * Usage: node heuristics.mjs <normalized.json> <output-dir>
 *
 * Writes:
 *   stage_lo_scores.csv       — per node: LO clarity & EOL mapping (1–3)
 *   chapter_scores.csv        — per chapter: alignment/distractor/variety scores
 *   stage_quality_scores.csv  — per stage: language & hygiene scores
 *   heuristic_flags.json      — per-question mechanical flags for the SME pass
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [, , inputPath, outDir = '.'] = process.argv;
if (!inputPath) {
  console.error('Usage: node heuristics.mjs <normalized.json> [output-dir]');
  process.exit(1);
}
const data = JSON.parse(readFileSync(inputPath, 'utf8'));
mkdirSync(outDir, { recursive: true });

// --- Text helpers (ported from the CLMS scoring app) ---
const STOP_WORDS = new Set(['a','an','the','and','or','but','is','are','was','were','of','in','on','to','for','with','by','at','from','it','this','that']);
const VAGUE_VERBS = ['understand','learn','know','appreciate','familiarize','study','be aware of','comprehend','realize'];
const MEASURABLE_VERBS = ['define','list','identify','identifies','compute','calculate','explain','describe','analyze','evaluate','create','design','construct','solve','compare','contrast','demonstrate','apply','use','choose','complete','fill','select'];

const stripLatex = (s) => String(s ?? '')
  .replace(/\\frac{([^}]+)}{([^}]+)}/g, '$1/$2')
  .replace(/\\(textbf|textit|underline|text|mathrm|mathbf|mathit){([^}]+)}/g, '$2')
  .replace(/\$([^$]+)\$/g, '$1')
  .replace(/\\[a-zA-Z]+/g, '')
  .replace(/[{}]/g, '')
  .replace(/\s+/g, ' ').trim();

const tokenize = (t) => String(t ?? '').toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter((w) => w.length > 2 && !STOP_WORDS.has(w));
const keywords = (t) => new Set(tokenize(t));
const jaccard = (a, b) => {
  if (!a.size || !b.size) return 0;
  let inter = 0; a.forEach((v) => { if (b.has(v)) inter++; });
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
};

const csvEscape = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (headers, rows) =>
  [headers.map(csvEscape).join(','), ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(','))].join('\n');

// --- 1. Stage LO scores (per node) ---
const loRows = [];
const seenLOs = new Set();
for (const node of data.nodes) {
  const lo = (node.loText || node.stage || '').toLowerCase().trim();
  const dup = seenLOs.has(lo); seenLOs.add(lo);

  let clarity = 2, clarityNote = 'Understandable but lacks strong observable verbs.';
  if (!lo || lo.length < 5) { clarity = 1; clarityNote = 'LO text missing or invalid.'; }
  else if (VAGUE_VERBS.some((v) => lo.includes(v))) { clarity = 2; clarityNote = 'LO uses vague verbs; replace with measurable verbs.'; }
  else if (MEASURABLE_VERBS.some((v) => lo.includes(v))) { clarity = 3; clarityNote = 'LO uses measurable verbs.'; }

  let mapping = 1, mappingNote = 'No EOLs found.';
  if (node.eols.length) {
    const overlap = jaccard(keywords(node.loText), keywords(node.eols.join(' ')));
    if (overlap > 0.2) { mapping = 3; mappingNote = 'Strong LO↔EOL alignment.'; }
    else if (overlap > 0.05) { mapping = 2; mappingNote = 'Partial LO↔EOL overlap.'; }
    else { mapping = 1; mappingNote = 'Weak LO↔EOL alignment.'; }
  }

  loRows.push({
    Chapter: node.chapter, Stage: node.stage, 'LO Code': node.nodeId,
    'Quoted LO': node.loText, 'Quoted EOL(s)': node.eols.join(' | '),
    'Clarity & Measurability (1-3)': clarity,
    'Skill Mapping EOL (1-3)': mapping,
    'Critical Error?': clarity === 1 || mapping === 1 ? 'Yes' : 'No',
    Comments: `${clarityNote} ${mappingNote}${dup ? ' Duplicate LO text seen on another node.' : ''}`,
  });
}
writeFileSync(join(outDir, 'stage_lo_scores.csv'), toCsv(Object.keys(loRows[0] ?? { none: '' }), loRows), 'utf8');

// --- 2. Per-question mechanical flags (feeds SME pass) ---
const NEG_WORDS = ['not ', 'never', 'except', 'incorrect', 'false'];
const US_WORDS = ['color', 'center', 'organize', 'analyze', 'behavior', 'flavor', 'defense'];
const flags = [];
for (const node of data.nodes) {
  const loKw = keywords(node.loText || node.stage);
  node.questions.forEach((q, idx) => {
    const issues = [];
    const txt = String(q.text || '').trim();
    const lower = txt.toLowerCase();

    if (txt.length > 150) issues.push('readability: stem >150 chars');
    if (/^[a-z]/.test(txt)) issues.push('capitalization: starts lowercase');
    if (/\s[.,?!]/.test(txt)) issues.push('punctuation: space before punctuation');
    if (txt.includes('  ')) issues.push('spacing: double spaces');
    if (NEG_WORDS.some((w) => lower.includes(w))) issues.push('negative phrasing in stem');
    if (US_WORDS.some((w) => lower.includes(w))) issues.push('US English spelling');
    if (txt.includes('_') && !txt.includes('_____')) issues.push('FIB blank not 5 underscores');
    if (jaccard(loKw, keywords(txt + ' ' + (q.eol || ''))) < 0.05) issues.push('low LO alignment (Jaccard < 0.05)');

    const opts = q.options.map((o) => stripLatex(o));
    if (q.format === 'mcq') {
      if (opts.length < 3) issues.push(`only ${opts.length} options`);
      if (opts.some((o) => /all of the above|none of the above|none of these|both a and b/i.test(o))) issues.push('lazy option (all/none of the above)');
      const lens = opts.map((o) => o.length);
      if (lens.length && Math.min(...lens) > 0 && Math.max(...lens) > Math.min(...lens) * 4 && Math.max(...lens) > 20) issues.push('high option length variance (answer cue)');
      const seen = new Set();
      for (const o of opts.map((o) => o.toLowerCase())) {
        if (seen.has(o)) { issues.push(`duplicate option: "${o}"`); break; }
        seen.add(o);
      }
      if (q.answer && !q.options.some((o) => String(o).trim().toLowerCase() === String(q.answer).trim().toLowerCase()))
        issues.push('answer not present among options');
    }
    if (['test', 'dummy', 'asdf'].includes(lower) || txt.length < 3) issues.push('dummy question');

    // Duplicate stems within the node
    for (let j = 0; j < idx; j++) {
      const other = node.questions[j].text || '';
      if (txt.length > 10 && other.length > 10 && jaccard(keywords(txt), keywords(other)) > 0.8) {
        issues.push(`near-duplicate of ${node.questions[j].id}`);
        break;
      }
    }

    if (issues.length) flags.push({ nodeId: node.nodeId, chapter: node.chapter, stage: node.stage, questionId: q.id, snippet: txt.slice(0, 80), answerAssumed: q.answerAssumed, issues });
  });
}
writeFileSync(join(outDir, 'heuristic_flags.json'), JSON.stringify(flags, null, 2), 'utf8');

// --- 3. Chapter scores ---
const byChapter = new Map();
for (const node of data.nodes) {
  if (!byChapter.has(node.chapter)) byChapter.set(node.chapter, []);
  byChapter.get(node.chapter).push(node);
}
const scoreRatio = (ratio, hi, mid) => (ratio > hi ? 3 : ratio > mid ? 2 : 1);
const chapterRows = [];
for (const [chapter, chNodes] of byChapter) {
  const qs = chNodes.flatMap((n) => n.questions);
  const mcqs = qs.filter((q) => q.format === 'mcq');
  const loKw = keywords(chNodes[0].loText || chNodes[0].stage);

  const aligned = qs.filter((q) => jaccard(loKw, keywords((q.text || '') + ' ' + (q.eol || ''))) > 0.05).length;
  const clear = qs.filter((q) => { const t = q.text || ''; return t.length > 10 && t.length < 300 && !t.includes('??') && !t.includes('..'); }).length;
  const goodDistractors = mcqs.filter((q) => {
    const opts = q.options.map((o) => stripLatex(o));
    const lens = opts.map((o) => o.length);
    const lazy = opts.some((o) => /all of the above|none of the above|none of these/i.test(o));
    const variance = lens.length && Math.min(...lens) > 0 && Math.max(...lens) > Math.min(...lens) * 4 && Math.max(...lens) > 20;
    return !lazy && !variance && opts.length >= 3;
  }).length;
  const mcqRatio = qs.length ? mcqs.length / qs.length : 0;
  const types = new Set(qs.map((q) => q.format));

  chapterRows.push({
    Chapter: chapter,
    'Num Qs': qs.length, MCQs: mcqs.length, 'MCQ Ratio %': Math.round(mcqRatio * 1000) / 10,
    'LO Alignment (1-3)': scoreRatio(qs.length ? aligned / qs.length : 0, 0.7, 0.4),
    'Clarity (1-3)': scoreRatio(qs.length ? clear / qs.length : 0, 0.9, 0.6),
    'Distractor Quality (1-3)': mcqs.length ? scoreRatio(goodDistractors / mcqs.length, 0.8, 0.5) : 3,
    'MCQ Cap (1-3)': mcqRatio <= 0.6 ? 3 : mcqRatio <= 0.75 ? 2 : 1,
    'Diversity of Types (1-3)': types.size >= 2 ? 3 : 2,
    'Node IDs': chNodes.map((n) => n.nodeId).join(' '),
  });
}
writeFileSync(join(outDir, 'chapter_scores.csv'), toCsv(Object.keys(chapterRows[0] ?? { none: '' }), chapterRows), 'utf8');

// --- 4. Stage language/hygiene scores ---
const byStage = new Map();
for (const node of data.nodes) {
  const key = `${node.chapter}||${node.stage}`;
  if (!byStage.has(key)) byStage.set(key, []);
  byStage.get(key).push(node);
}
const stageRows = [];
for (const [key, stNodes] of byStage) {
  const [chapter, stage] = key.split('||');
  const qs = stNodes.flatMap((n) => n.questions);
  const n = qs.length || 1;

  const mech = qs.filter((q) => { const t = q.text || ''; return t.includes('  ') || /\s[.,?!]/.test(t) || /^[a-z]/.test(t); }).length;
  const neg = qs.filter((q) => NEG_WORDS.some((w) => String(q.text).toLowerCase().includes(w))).length;
  const us = qs.filter((q) => US_WORDS.some((w) => String(q.text).toLowerCase().includes(w))).length;
  const long = qs.filter((q) => stripLatex(q.text).length > 150).length;
  const wordLens = qs.flatMap((q) => tokenize(q.text)).map((w) => w.length);
  const avgWord = wordLens.length ? wordLens.reduce((a, b) => a + b, 0) / wordLens.length : 0;

  stageRows.push({
    Chapter: chapter, Stage: stage, 'Num Qs': qs.length,
    'Vocabulary (1-3)': avgWord >= 4 && avgWord <= 6.5 ? 3 : 2,
    'Spelling & Grammar (1-3)': mech / n < 0.1 ? 3 : mech / n < 0.3 ? 2 : 1,
    'Readability (1-3)': long === 0 ? 3 : long / n < 0.2 ? 2 : 1,
    'Positive Phrasing (1-3)': neg / n < 0.15 ? 3 : neg / n < 0.4 ? 2 : 1,
    'UK English (1-3)': us === 0 ? 3 : us < 3 ? 2 : 1,
    'Mechanical Issues Count': mech, 'Negative Stems': neg, 'Long Stems (>150ch)': long,
  });
}
writeFileSync(join(outDir, 'stage_quality_scores.csv'), toCsv(Object.keys(stageRows[0] ?? { none: '' }), stageRows), 'utf8');

console.log(`Scored ${data.nodes.length} nodes / ${data.nodes.reduce((a, n) => a + n.questions.length, 0)} questions.`);
console.log(`Flags for SME review: ${flags.length} questions -> heuristic_flags.json`);
console.log(`Wrote: stage_lo_scores.csv, chapter_scores.csv, stage_quality_scores.csv`);
