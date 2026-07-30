#!/usr/bin/env python3
"""
clms_audit.py - Deterministic half of the CLMS question-bank audit,
ported for ChatGPT Code Interpreter (Custom GPT).

Usage (in Code Interpreter or a shell):
    python clms_audit.py <input.csv|tsv> <output_dir>

Or import and call:
    from clms_audit import run_audit
    result = run_audit("questions.csv", "audit_output")

Outputs in <output_dir>:
    normalized.json           - parsed question bank grouped by Node ID
    stage_lo_scores.csv       - LO clarity & EOL mapping rubric (1-3)
    chapter_scores.csv        - alignment / distractor / MCQ-cap scores
    stage_quality_scores.csv  - language & hygiene scores
    heuristic_flags.json      - per-question mechanical flags for SME review

Standard library only.
"""
import csv
import io
import json
import os
import re
import sys
from collections import OrderedDict

STOP_WORDS = {'a','an','the','and','or','but','is','are','was','were','of','in','on','to','for','with','by','at','from','it','this','that'}
VAGUE_VERBS = ['understand','learn','know','appreciate','familiarize','study','be aware of','comprehend','realize']
MEASURABLE_VERBS = ['define','list','identify','identifies','compute','calculate','explain','describe','analyze','evaluate','create','design','construct','solve','compare','contrast','demonstrate','apply','use','choose','complete','fill','select']
NEG_WORDS = ['not ', 'never', 'except', 'incorrect', 'false']
US_WORDS = ['color', 'center', 'organize', 'analyze', 'behavior', 'flavor', 'defense']

HEADER_MAP = {
    'locode': 'nodeId', 'nodeid': 'nodeId', 'nodeids': 'nodeId',
    'questionid': 'id', 'id': 'id',
    'grade': 'grade', 'subject': 'subject', 'chapter': 'chapter',
    'stage': 'stage', 'stagetopic': 'stage',
    'question': 'text', 'questiontext': 'text',
    'opt1': 'opt1', 'opt2': 'opt2', 'opt3': 'opt3', 'opt4': 'opt4', 'opt5': 'opt5',
    'option1': 'opt1', 'option2': 'opt2', 'option3': 'opt3', 'option4': 'opt4',
    'answer': 'answer', 'correctanswer': 'answer',
    'eol': 'eol', 'format': 'format', 'type': 'type', 'category': 'category',
    'weight': 'weight', 'qno': 'qno', 'hint': 'hint',
    'learningoutcomesquestions': 'eol', 'learningoutcome': 'eol',
}


def _canon(h):
    return re.sub(r'[^a-z0-9]', '', str(h).lower().replace('(en)', ''))


def strip_latex(s):
    s = str(s if s is not None else '')
    s = re.sub(r'\\frac{([^}]+)}{([^}]+)}', r'\1/\2', s)
    s = re.sub(r'\\(textbf|textit|underline|text|mathrm|mathbf|mathit){([^}]+)}', r'\2', s)
    s = re.sub(r'\$([^$]+)\$', r'\1', s)
    s = re.sub(r'\\[a-zA-Z]+', '', s)
    s = re.sub(r'[{}]', '', s)
    return re.sub(r'\s+', ' ', s).strip()


def tokenize(t):
    words = re.sub(r'[^\w\s]', '', str(t if t is not None else '').lower()).split()
    return [w for w in words if len(w) > 2 and w not in STOP_WORDS]


def keywords(t):
    return set(tokenize(t))


def jaccard(a, b):
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


# ---------------------------------------------------------------- normalize

def normalize(input_path):
    with open(input_path, 'r', encoding='utf-8-sig', newline='') as f:
        raw = f.read()
    header_line = raw.split('\n', 1)[0]
    delim = '\t' if '\t' in header_line else ','
    reader = csv.reader(io.StringIO(raw), delimiter=delim)
    rows = [r for r in reader if any(str(c).strip() for c in r)]
    if len(rows) < 2:
        raise SystemExit('Input has no data rows.')

    headers = [HEADER_MAP.get(_canon(h)) for h in rows[0]]
    for req in ('nodeId', 'text', 'opt1'):
        if req not in headers:
            raise SystemExit(f'Missing required column "{req}". Headers seen: {rows[0]}')

    nodes = OrderedDict()
    warnings = []
    assumed = 0
    count = 0

    for cells in rows[1:]:
        rec = {}
        for key, val in zip(headers, cells):
            if key:
                rec[key] = str(val or '').strip()
        if not rec.get('nodeId') or not rec.get('text'):
            continue
        count += 1
        node_id = re.sub(r'\s+', '', rec['nodeId']).upper()
        node = nodes.setdefault(node_id, {
            'nodeId': node_id, 'grade': rec.get('grade', ''), 'subject': rec.get('subject', ''),
            'chapter': rec.get('chapter', ''), 'stage': rec.get('stage', ''),
            'loText': '', 'eols': [], 'questions': [],
        })
        options = [rec.get(k) for k in ('opt1', 'opt2', 'opt3', 'opt4', 'opt5')]
        options = [o for o in options if o and o.lower() != 'undefined']

        answer = rec.get('answer', '')
        answer_assumed = False
        if not answer or answer.lower() in ('undefined', 'null'):
            answer = options[0] if options else ''
            answer_assumed = True
            assumed += 1

        eol = rec.get('eol', '')
        if eol and eol not in node['eols']:
            node['eols'].append(eol)
        if not node['loText'] and eol:
            node['loText'] = eol

        node['questions'].append({
            'id': rec.get('id') or f"Q{len(node['questions']) + 1}",
            'text': rec['text'], 'options': options,
            'answer': answer, 'answerAssumed': answer_assumed,
            'format': (rec.get('format') or 'mcq').lower(),
            'category': rec.get('category', ''), 'type': rec.get('type', ''),
            'weight': rec.get('weight', ''), 'eol': eol, 'hint': rec.get('hint', ''),
        })

    if assumed:
        warnings.append(
            f'{assumed}/{count} rows had a missing/"undefined" Answer column. '
            'Assumed Opt1 is the correct answer (answerAssumed=true). Verify this '
            'export convention; if Opt1 is also always correct in the delivered '
            'bank, flag positional bias.')
    two_opt = sum(1 for n in nodes.values() for q in n['questions'] if len(q['options']) < 3)
    if two_opt:
        warnings.append(f'{two_opt} questions have fewer than 3 options.')

    return {'warnings': warnings, 'generatedFrom': input_path,
            'nodeCount': len(nodes), 'questionCount': count,
            'nodes': list(nodes.values())}


# ---------------------------------------------------------------- heuristics

def _score_ratio(ratio, hi, mid):
    return 3 if ratio > hi else 2 if ratio > mid else 1


def _write_csv(path, rows):
    if not rows:
        rows = [{'note': 'no data'}]
    with open(path, 'w', encoding='utf-8', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)


def heuristics(data, out_dir):
    os.makedirs(out_dir, exist_ok=True)

    # 1. Stage LO scores
    lo_rows, seen_los = [], set()
    for node in data['nodes']:
        lo = (node['loText'] or node['stage'] or '').lower().strip()
        dup = lo in seen_los
        seen_los.add(lo)

        clarity, c_note = 2, 'Understandable but lacks strong observable verbs.'
        if not lo or len(lo) < 5:
            clarity, c_note = 1, 'LO text missing or invalid.'
        elif any(v in lo for v in VAGUE_VERBS):
            clarity, c_note = 2, 'LO uses vague verbs; replace with measurable verbs.'
        elif any(v in lo for v in MEASURABLE_VERBS):
            clarity, c_note = 3, 'LO uses measurable verbs.'

        mapping, m_note = 1, 'No EOLs found.'
        if node['eols']:
            overlap = jaccard(keywords(node['loText']), keywords(' '.join(node['eols'])))
            if overlap > 0.2:
                mapping, m_note = 3, 'Strong LO-EOL alignment.'
            elif overlap > 0.05:
                mapping, m_note = 2, 'Partial LO-EOL overlap.'
            else:
                mapping, m_note = 1, 'Weak LO-EOL alignment.'

        lo_rows.append({
            'Chapter': node['chapter'], 'Stage': node['stage'], 'LO Code': node['nodeId'],
            'Quoted LO': node['loText'], 'Quoted EOL(s)': ' | '.join(node['eols']),
            'Clarity & Measurability (1-3)': clarity, 'Skill Mapping EOL (1-3)': mapping,
            'Critical Error?': 'Yes' if 1 in (clarity, mapping) else 'No',
            'Comments': f"{c_note} {m_note}{' Duplicate LO text seen on another node.' if dup else ''}",
        })
    _write_csv(os.path.join(out_dir, 'stage_lo_scores.csv'), lo_rows)

    # 2. Per-question flags
    flags = []
    for node in data['nodes']:
        lo_kw = keywords(node['loText'] or node['stage'])
        for idx, q in enumerate(node['questions']):
            issues = []
            txt = str(q['text'] or '').strip()
            lower = txt.lower()

            if len(txt) > 150: issues.append('readability: stem >150 chars')
            if re.match(r'^[a-z]', txt): issues.append('capitalization: starts lowercase')
            if re.search(r'\s[.,?!]', txt): issues.append('punctuation: space before punctuation')
            if '  ' in txt: issues.append('spacing: double spaces')
            if any(w in lower for w in NEG_WORDS): issues.append('negative phrasing in stem')
            if any(w in lower for w in US_WORDS): issues.append('US English spelling')
            if '_' in txt and '_____' not in txt: issues.append('FIB blank not 5 underscores')
            if jaccard(lo_kw, keywords(txt + ' ' + (q['eol'] or ''))) < 0.05:
                issues.append('low LO alignment (Jaccard < 0.05)')

            opts = [strip_latex(o) for o in q['options']]
            if q['format'] == 'mcq':
                if len(opts) < 3: issues.append(f'only {len(opts)} options')
                if any(re.search(r'all of the above|none of the above|none of these|both a and b', o, re.I) for o in opts):
                    issues.append('lazy option (all/none of the above)')
                lens = [len(o) for o in opts]
                if lens and min(lens) > 0 and max(lens) > min(lens) * 4 and max(lens) > 20:
                    issues.append('high option length variance (answer cue)')
                seen = set()
                for o in (o.lower() for o in opts):
                    if o in seen:
                        issues.append(f'duplicate option: "{o}"')
                        break
                    seen.add(o)
                if q['answer'] and not any(str(o).strip().lower() == str(q['answer']).strip().lower() for o in q['options']):
                    issues.append('answer not present among options')
            if lower in ('test', 'dummy', 'asdf') or len(txt) < 3:
                issues.append('dummy question')

            for j in range(idx):
                other = node['questions'][j]['text'] or ''
                if len(txt) > 10 and len(other) > 10 and jaccard(keywords(txt), keywords(other)) > 0.8:
                    issues.append(f"near-duplicate of {node['questions'][j]['id']}")
                    break

            if issues:
                flags.append({'nodeId': node['nodeId'], 'chapter': node['chapter'],
                              'stage': node['stage'], 'questionId': q['id'],
                              'snippet': txt[:80], 'answerAssumed': q['answerAssumed'],
                              'issues': issues})
    with open(os.path.join(out_dir, 'heuristic_flags.json'), 'w', encoding='utf-8') as f:
        json.dump(flags, f, indent=2, ensure_ascii=False)

    # 3. Chapter scores
    by_chapter = OrderedDict()
    for node in data['nodes']:
        by_chapter.setdefault(node['chapter'], []).append(node)
    chapter_rows = []
    for chapter, ch_nodes in by_chapter.items():
        qs = [q for n in ch_nodes for q in n['questions']]
        mcqs = [q for q in qs if q['format'] == 'mcq']
        lo_kw = keywords(ch_nodes[0]['loText'] or ch_nodes[0]['stage'])
        aligned = sum(1 for q in qs if jaccard(lo_kw, keywords((q['text'] or '') + ' ' + (q['eol'] or ''))) > 0.05)
        clear = sum(1 for q in qs if 10 < len(q['text'] or '') < 300 and '??' not in q['text'] and '..' not in q['text'])
        good_d = 0
        for q in mcqs:
            opts = [strip_latex(o) for o in q['options']]
            lens = [len(o) for o in opts]
            lazy = any(re.search(r'all of the above|none of the above|none of these', o, re.I) for o in opts)
            variance = lens and min(lens) > 0 and max(lens) > min(lens) * 4 and max(lens) > 20
            if not lazy and not variance and len(opts) >= 3:
                good_d += 1
        mcq_ratio = len(mcqs) / len(qs) if qs else 0
        types = {q['format'] for q in qs}
        chapter_rows.append({
            'Chapter': chapter, 'Num Qs': len(qs), 'MCQs': len(mcqs),
            'MCQ Ratio %': round(mcq_ratio * 1000) / 10,
            'LO Alignment (1-3)': _score_ratio(aligned / len(qs) if qs else 0, 0.7, 0.4),
            'Clarity (1-3)': _score_ratio(clear / len(qs) if qs else 0, 0.9, 0.6),
            'Distractor Quality (1-3)': _score_ratio(good_d / len(mcqs), 0.8, 0.5) if mcqs else 3,
            'MCQ Cap (1-3)': 3 if mcq_ratio <= 0.6 else 2 if mcq_ratio <= 0.75 else 1,
            'Diversity of Types (1-3)': 3 if len(types) >= 2 else 2,
            'Node IDs': ' '.join(n['nodeId'] for n in ch_nodes),
        })
    _write_csv(os.path.join(out_dir, 'chapter_scores.csv'), chapter_rows)

    # 4. Stage language/hygiene scores
    by_stage = OrderedDict()
    for node in data['nodes']:
        by_stage.setdefault((node['chapter'], node['stage']), []).append(node)
    stage_rows = []
    for (chapter, stage), st_nodes in by_stage.items():
        qs = [q for n in st_nodes for q in n['questions']]
        n = len(qs) or 1
        mech = sum(1 for q in qs if '  ' in (q['text'] or '') or re.search(r'\s[.,?!]', q['text'] or '') or re.match(r'^[a-z]', q['text'] or ''))
        neg = sum(1 for q in qs if any(w in str(q['text']).lower() for w in NEG_WORDS))
        us = sum(1 for q in qs if any(w in str(q['text']).lower() for w in US_WORDS))
        long_stems = sum(1 for q in qs if len(strip_latex(q['text'])) > 150)
        word_lens = [len(w) for q in qs for w in tokenize(q['text'])]
        avg_word = sum(word_lens) / len(word_lens) if word_lens else 0
        stage_rows.append({
            'Chapter': chapter, 'Stage': stage, 'Num Qs': len(qs),
            'Vocabulary (1-3)': 3 if 4 <= avg_word <= 6.5 else 2,
            'Spelling & Grammar (1-3)': 3 if mech / n < 0.1 else 2 if mech / n < 0.3 else 1,
            'Readability (1-3)': 3 if long_stems == 0 else 2 if long_stems / n < 0.2 else 1,
            'Positive Phrasing (1-3)': 3 if neg / n < 0.15 else 2 if neg / n < 0.4 else 1,
            'UK English (1-3)': 3 if us == 0 else 2 if us < 3 else 1,
            'Mechanical Issues Count': mech, 'Negative Stems': neg,
            'Long Stems (>150ch)': long_stems,
        })
    _write_csv(os.path.join(out_dir, 'stage_quality_scores.csv'), stage_rows)

    return flags


def run_audit(input_path, out_dir='audit_output'):
    data = normalize(input_path)
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'normalized.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    flags = heuristics(data, out_dir)
    summary = {
        'nodes': data['nodeCount'], 'questions': data['questionCount'],
        'warnings': data['warnings'], 'flaggedQuestions': len(flags),
        'outputs': ['normalized.json', 'stage_lo_scores.csv', 'chapter_scores.csv',
                    'stage_quality_scores.csv', 'heuristic_flags.json'],
    }
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    return summary


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('Usage: python clms_audit.py <input.csv|tsv> [output_dir]')
        sys.exit(1)
    run_audit(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'audit_output')
