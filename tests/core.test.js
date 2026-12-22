'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const JW = require('../web/core');
const parse = (rows) => JW.parse({ title: 'Demo', rows });
const ok = (rows) => assert.deepEqual(parse(rows).errors, []);
const bad = (rows) => assert.ok(parse(rows).errors.length);
test('three sample levels have connected routes and visible brand', () => {
  for (const [i, p] of JW.examples.entries()) {
    const model = JW.parse(p);
    assert.deepEqual(model.errors, []);
    assert.deepEqual(model.warnings, []);
    assert.match(JW.drawing(p, i), />JWizard<\/text>/);
    assert.match(JW.mermaid(p), /brand\["JWizard"\]/);
  }
});
test('swimlane roles retain input order', () => {
  const m = JW.parse(JW.examples[1]);
  assert.deepEqual(m.roles, ['參加者', '報名平台', '活動組']);
  assert.equal(m.edges.length, 4);
  assert.equal(m.nodes[3].col, m.nodes[4].col);
});
test('missing targets and duplicate identifiers stop export', () => {
  bad('A|R|send|X\nB|R|finish|-');
  bad('A|R|send|B\nA|R|stop|-');
});
test('a complete branch requires distinct conditions', () => {
  ok('A|R|Pass?|yes:B,no:C\nB|R|OK|-\nC|R|Retry|-');
  bad('A|R|Pass?|B,C\nB|R|OK|-\nC|R|Retry|-');
  bad('A|R|Pass?|yes:B,yes:C\nB|R|OK|-\nC|R|Retry|-');
});
test('explicit ending is required', () => bad('A|R|Start|B\nB|R|Back|A'));
test('return paths are flagged without blocking a valid exit', () => {
  const m = parse('A|R|Draft|B\nB|R|Pass?|N:A,Y:C\nC|R|OK|-');
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /回線/);
});
test('disconnected tasks and unescapable cycles are detected', () => {
  const m = parse('A|R|Start|B\nB|R|Back|A\nC|R|Done|-');
  assert.equal(m.warnings.length, 4);
});
test('unsafe labels stay inert in SVG and Mermaid', () => {
  const page = { title: 'Demo', rows: 'A | Guest | <script> | -' };
  assert.doesNotMatch(JW.drawing(page, 0), /<script>/);
  assert.doesNotMatch(JW.mermaid(page), /<script>/);
});
test('private terms normalize punctuation and case', () => {
  assert.ok(JW.scan('S.a m_Ple', 'Sample').length);
  assert.ok(JW.scan('%53%41%4D%50%4C%45', 'sample').length);
  assert.ok(JW.scan('demo@example.invalid').includes('電郵'));
});
test('validates project envelopes', () => {
  const obj = { format: 'JWizard Flow 1', pages: JW.examples };
  assert.deepEqual(JW.validate(obj), JW.examples);
  assert.throws(() => JW.validate({ format: 'JWizard Flow 1', pages: [{ rows: 4 }] }));
});
test('handoff retains branch conditions and watermark instructions', () => {
  const p = JW.prompt(JW.examples);
  assert.match(p, /JWizard/);
  assert.match(p, /是:D, 否:E/);
  assert.match(p, /L2 ·/);
});
test('compare tracks cell id and detects only the edited attribute', () => {
  const x = {
    pages: [
      { pageId: 'A', title: 'Overview', signatures: new Map([['S1', { label: 'Note', group: 'R' }]]) },
    ],
  };
  const next = structuredClone(x);
  next.pages[0].signatures.get('S1').label = 'Review';
  assert.deepEqual(JW.compare(x, next), [[1, 'label', 'S1']]);
  assert.equal(JW.compare(x, x).length, 0);
});
test('extra or deleted pages cannot silently disappear', () => {
  const x = { pages: [{ pageId: 'A', title: 'Overview', signatures: new Map() }] };
  assert.deepEqual(JW.compare(x, { pages: [] }), [[1, '移除頁面', '']]);
  assert.deepEqual(JW.compare({ pages: [] }, x), [[1, '新增頁面', '']]);
});
test('the native sample contains three individually watermarked pages', () => {
  const src = require('node:fs').readFileSync(require.resolve('../examples/workshop.drawio'), 'utf8');
  const pages = src.split('<diagram ').slice(1);
  assert.equal(pages.length, 3);
  for (const p of pages) assert.equal(p.split('value="JWizard"').length, 2);
});
