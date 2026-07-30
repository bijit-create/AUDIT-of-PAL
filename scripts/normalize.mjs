#!/usr/bin/env node
/**
 * normalize.mjs — Convert a flat CLMS question export (CSV or TSV) into
 * normalized JSON grouped by Node ID / LO Code.
 *
 * Usage: node normalize.mjs <input.csv|input.tsv> <output-dir>
 *
 * Output: <output-dir>/normalized.json
 * {
 *   warnings: string[],
 *   nodes: [{ nodeId, grade, subject, chapter, stage, loText, eols[],
 *             questions: [{ id, text, options[], answer, answerAssumed,
 *                           format, category, type, weight }] }]
 * }
 *
 * Zero dependencies — RFC4180-ish parser handles quoted fields and
 * embedded newlines for both comma and tab delimiters.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [, , inputPath, outDir = '.'] = process.argv;
if (!inputPath) {
  console.error('Usage: node normalize.mjs <input.csv|tsv> [output-dir]');
  process.exit(1);
}

const raw = readFileSync(inputPath, 'utf8').replace(/^﻿/, '');

// Detect delimiter from the header line: prefer tab if present.
const headerLine = raw.split(/\r?\n/, 1)[0];
const delim = headerLine.includes('\t') ? '\t' : ',';

function parseTable(text, d) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === d) {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const table = parseTable(raw, delim);
if (table.length < 2) {
  console.error('Input has no data rows.');
  process.exit(1);
}

// --- Header mapping (case/space insensitive) ---
const canon = (h) => String(h).toLowerCase().replace(/\(en\)/g, '').replace(/[^a-z0-9]/g, '');
const HEADER_MAP = {
  locode: 'nodeId', nodeid: 'nodeId', nodeids: 'nodeId',
  questionid: 'id', id: 'id',
  grade: 'grade', subject: 'subject', chapter: 'chapter',
  stage: 'stage', stagetopic: 'stage',
  question: 'text', questiontext: 'text',
  opt1: 'opt1', opt2: 'opt2', opt3: 'opt3', opt4: 'opt4', opt5: 'opt5',
  option1: 'opt1', option2: 'opt2', option3: 'opt3', option4: 'opt4',
  answer: 'answer', correctanswer: 'answer',
  eol: 'eol', format: 'format', type: 'type', category: 'category',
  weight: 'weight', qno: 'qno', hint: 'hint',
  learningoutcomesquestions: 'eol', learningoutcome: 'eol',
};
const headers = table[0].map((h) => HEADER_MAP[canon(h)] || null);

const warnings = [];
const required = ['nodeId', 'text', 'opt1'];
for (const r of required) {
  if (!headers.includes(r)) {
    console.error(`Missing required column mapping for "${r}". Headers seen: ${table[0].join(' | ')}`);
    process.exit(1);
  }
}

const nodes = new Map();
let assumedAnswerCount = 0;
let rowCount = 0;

for (let i = 1; i < table.length; i++) {
  const cells = table[i];
  if (cells.every((c) => !String(c).trim())) continue;
  const rec = {};
  headers.forEach((key, idx) => { if (key) rec[key] = String(cells[idx] ?? '').trim(); });
  if (!rec.nodeId || !rec.text) continue;
  rowCount++;

  const nodeId = rec.nodeId.replace(/\s+/g, '').toUpperCase();
  if (!nodes.has(nodeId)) {
    nodes.set(nodeId, {
      nodeId,
      grade: rec.grade || '',
      subject: rec.subject || '',
      chapter: rec.chapter || '',
      stage: rec.stage || '',
      loText: '',
      eols: [],
      questions: [],
    });
  }
  const node = nodes.get(nodeId);

  const options = [rec.opt1, rec.opt2, rec.opt3, rec.opt4, rec.opt5]
    .filter((o) => o !== undefined && o !== null && String(o).trim() !== '' && String(o).toLowerCase() !== 'undefined');

  let answer = rec.answer || '';
  let answerAssumed = false;
  if (!answer || answer.toLowerCase() === 'undefined' || answer.toLowerCase() === 'null') {
    // Export convention: first option is the correct answer.
    answer = options[0] || '';
    answerAssumed = true;
    assumedAnswerCount++;
  }

  const eol = rec.eol || '';
  if (eol && !node.eols.includes(eol)) node.eols.push(eol);
  if (!node.loText && eol) node.loText = eol;

  node.questions.push({
    id: rec.id || `Q${node.questions.length + 1}`,
    text: rec.text,
    options,
    answer,
    answerAssumed,
    format: (rec.format || 'mcq').toLowerCase(),
    category: rec.category || '',
    type: rec.type || '',
    weight: rec.weight || '',
    eol,
    hint: rec.hint || '',
  });
}

if (assumedAnswerCount > 0) {
  warnings.push(
    `${assumedAnswerCount}/${rowCount} rows had a missing/"undefined" Answer column. ` +
    `Assumed Opt1 is the correct answer (marked answerAssumed=true). ` +
    `Verify this export convention; if Opt1 is also always correct in the delivered bank, flag positional bias.`
  );
}
const twoOpt = [...nodes.values()].flatMap((n) => n.questions).filter((q) => q.options.length < 3).length;
if (twoOpt > 0) warnings.push(`${twoOpt} questions have fewer than 3 options.`);

mkdirSync(outDir, { recursive: true });
const out = { warnings, generatedFrom: inputPath, nodeCount: nodes.size, questionCount: rowCount, nodes: [...nodes.values()] };
writeFileSync(join(outDir, 'normalized.json'), JSON.stringify(out, null, 2), 'utf8');

console.log(`Normalized ${rowCount} questions across ${nodes.size} nodes -> ${join(outDir, 'normalized.json')}`);
warnings.forEach((w) => console.log(`WARNING: ${w}`));
