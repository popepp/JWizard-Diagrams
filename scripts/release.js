'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const JW = require('../web/core');
const root = fs.realpathSync(path.join(__dirname, '..'));
const list = [
  '.gitignore',
  'README.md',
  'package.json',
  'web/index.html',
  'web/ui.css',
  'web/core.js',
  'web/inspect.js',
  'web/ui.js',
  'tests/core.test.js',
  'scripts/release.js',
  'docs/workflow.md',
  'docs/release.md',
  'examples/workshop.drawio',
  'examples/roles.png',
  'skills/jwizard-diagrams/SKILL.md',
  'skills/jwizard-diagrams/agents/openai.yaml',
];
const known = new Map([
  ['examples/workshop.drawio', '79587d0074caabb75fca50ff75a71a5eb9da0666eeaab747ac5664f165aef501'],
  ['examples/roles.png', '942815afe409d4deebcce473b9de2bd887b26b65299674d0fdcfcf57288f33c9'],
]);
const files = new Map();
for (const file of list) {
  const full = path.join(root, file);
  if (fs.realpathSync(full) !== full || !fs.lstatSync(full).isFile())
    throw Error('Expected a normal file: ' + file);
  const data = fs.readFileSync(full);
  if (known.has(file)) {
    const bytes = file.endsWith('.drawio')
      ? Buffer.from(data.toString('utf8').replaceAll('\r\n', '\n'))
      : data;
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== known.get(file))
      throw Error('Review changed example: ' + file);
  }
  if (!file.endsWith('.png')) {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    const alerts = JW.scan(file + '\n' + text, process.env.JW_EXCLUDE || '');
    if (
      text.includes('\0') ||
      alerts.some((x) => ['自訂敏感詞', '疑似憑證', '本機路徑', '嵌入資料'].includes(x)) ||
      /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)
    )
      throw Error('Review source: ' + file);
  }
  files.set(file, data);
}
if (process.argv[2]) {
  const dest = path.resolve(process.argv[2]);
  if (dest === root || dest.startsWith(root + path.sep))
    throw Error('Use a new folder outside the project');
  fs.mkdirSync(dest);
  for (const [file, bytes] of files) {
    const output = path.join(dest, file);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, bytes, { flag: 'wx' });
  }
}
console.log('JWizard Diagrams · ' + files.size + ' public files checked');
