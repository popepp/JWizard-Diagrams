'use strict';
const $ = (id) => document.getElementById(id);
const esc = JW.escape;
let pages = structuredClone(JW.examples),
  active = 1,
  undo = [],
  redo = [],
  dirty = false,
  model,
  svg = '',
  nativeText = '',
  review = null,
  sequence = 0,
  timeout;
function alertUser(message) {
  const el = $('notice');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(timeout);
  timeout = setTimeout(() => (el.hidden = true), 4200);
}
function snapshot() {
  return structuredClone({ pages, active });
}
function modify(fn, redraw = true) {
  undo.push(snapshot());
  if (undo.length > 50) undo.shift();
  redo = [];
  fn();
  dirty = true;
  render(redraw);
}
function historyStep(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  ({ pages, active } = from.pop());
  dirty = true;
  render();
}
function openMode(edit) {
  $('studio').hidden = !edit;
  $('inspector').hidden = edit;
  $('plan').setAttribute('aria-pressed', edit);
  $('review').setAttribute('aria-pressed', !edit);
}
function render(fields = true) {
  const page = pages[active];
  if (fields) {
    $('rows').value = page.rows;
    $('title').value = page.title;
  }
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('remove').disabled = pages.length < 2;
  $('add').disabled = pages.length >= 15;
  $('pages').innerHTML = pages
    .map(
      (p, i) =>
        `<button data-tab="${i}" aria-pressed="${active === i}" title="${esc(p.title)}">L${i}　${esc(p.title || '新頁面')}</button>`,
    )
    .join('');
  model = JW.parse(page);
  const bad = model.errors.length > 0;
  for (const id of ['svg', 'png', 'mermaid']) $(id).disabled = bad;
  const issues = [
    ...model.errors,
    ...model.warnings,
    ...JW.scan(page.title + '\n' + page.rows, $('terms').value).map((k) => '發布前請確認 · ' + k),
  ];
  svg = bad ? '' : JW.drawing(page, active, model);
  $('canvas').innerHTML = bad ? '<p>補齊左側資料後將更新預覽。</p>' : svg;
  $('checks').innerHTML =
    `<div class="line"><strong class="${issues.length ? 'amber' : 'green'}">${issues.length ? '需覆核 · ' + issues.length : '✓ 結構檢查完成'}</strong><span class="grow"></span>${bad ? '' : model.roles.length + ' 角色　' + model.nodes.length + ' 步驟　' + model.edges.length + ' 連線'}</div>${issues.length ? '<ul>' + issues.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : ''}`;
}
function download(name, data, type = 'text/plain;charset=utf-8') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.download = 'JWizard-' + name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function present(title, help, data) {
  $('modalTitle').textContent = title;
  $('help').textContent = help;
  $('output').value = data;
  $('copy').textContent = '複製';
  $('dialog').showModal();
}
function exportText(kind) {
  try {
    const isAI = kind === 'prompt';
    const text = isAI ? JW.prompt(pages) : JW.mermaid(pages[active]);
    const flags = JW.scan(text, $('terms').value);
    present(
      isAI ? '交給 Next AI Draw.io' : 'Mermaid · 目前頁',
      (isAI
        ? '涵蓋所有頁面。先確認資料允許外發，並在繪圖工具內覆核結果。'
        : '貼入支援 Mermaid 的工具。位置和泳道排列可能因工具而異。') +
        (flags.length ? ' 需覆核：' + flags.join('、') : ''),
      text,
    );
  } catch (e) {
    alertUser(e.message);
  }
}
function addRow(branch) {
  const page = pages[active],
    ids = new Set(page.rows.split('\n').map((l) => l.split('|')[0].trim()));
  let i = 1;
  function fresh() {
    while (ids.has('S' + i)) i++;
    return 'S' + i++;
  }
  const id = fresh(),
    a = fresh(),
    b = fresh();
  const role = page.rows.trim().split('\n').at(-1).split('|')[1]?.trim() || '負責人';
  const row = branch
    ? `${id} | ${role} | 是否通過？ | 是:${a}, 否:${b}\n${a} | ${role} | 通過 | -\n${b} | ${role} | 退回 | -`
    : `${id} | ${role} | 新步驟 | -`;
  const prior = page.rows.trimEnd().replace(/\|\s*-$/, '| ' + id);
  modify(() => (page.rows = (prior ? prior + '\n' : '') + row));
  $('rows').focus();
  $('rows').setSelectionRange(prior.length + (prior ? 1 : 0), page.rows.length);
}
$('rows').oninput = (e) => modify(() => (pages[active].rows = e.target.value), false);
$('title').oninput = (e) => modify(() => (pages[active].title = e.target.value), false);
$('step').onclick = () => addRow(false);
$('branch').onclick = () => addRow(true);
$('pages').onclick = (e) => {
  if (e.target.dataset.tab !== undefined) {
    active = +e.target.dataset.tab;
    render();
  }
};
$('add').onclick = () =>
  modify(() => {
    active = pages.length;
    pages.push({ title: '新流程', rows: 'A | 負責人 | 開始 | B\nB | 負責人 | 完成 | -' });
  });
$('remove').onclick = () => {
  if (pages.length > 1 && confirm('刪除此頁？後續頁碼會改變，請檢查跨頁引用。'))
    modify(() => {
      pages.splice(active, 1);
      active = Math.max(0, active - 1);
    });
};
$('clear').onclick = () => modify(() => (pages[active].rows = ''));
$('undo').onclick = () => historyStep(undo, redo);
$('redo').onclick = () => historyStep(redo, undo);
$('example').onclick = () => {
  if (confirm('將全部頁面改回虛構範例？'))
    modify(() => {
      pages = structuredClone(JW.examples);
      active = 1;
    });
};
$('canvas').onclick = (e) => {
  const id = e.target.closest('[data-node]')?.dataset.node;
  if (!id) return;
  const row = model.nodes.find((n) => n.id === id).line,
    lines = pages[active].rows.split('\n');
  const offset = lines.slice(0, row).reduce((a, line) => a + line.length + 1, 0);
  $('rows').focus();
  $('rows').setSelectionRange(offset, offset + lines[row].length);
};
$('fit').onclick = () => {
  $('fit').textContent = $('canvas').classList.toggle('full') ? '符合寬度' : '原尺寸';
};
$('new').onclick = () => {
  if (dirty && !confirm('開始新專案會清除未儲存的編輯，確定繼續？')) return;
  pages = [{ title: '新流程', rows: 'A | 負責人 | 開始 | B\nB | 負責人 | 完成 | -' }];
  active = 0;
  undo = [];
  redo = [];
  dirty = false;
  openMode(true);
  render();
};
$('save').onclick = () => {
  download(
    'project.json',
    JSON.stringify({ format: 'JWizard Flow 1', pages }, null, 2),
    'application/json',
  );
  dirty = false;
};
$('open').onclick = () => $('project').click();
$('project').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 600000) throw Error();
    const next = JW.validate(JSON.parse(await file.text()));
    if (dirty && !confirm('載入新專案會取代未儲存編輯，繼續？')) return;
    pages = next;
    active = 0;
    dirty = false;
    undo = [];
    redo = [];
    openMode(true);
    render();
  } catch {
    alertUser('請選擇工作台另存的 JSON 專案。');
  }
};
$('prompt').onclick = () => exportText('prompt');
$('mermaid').onclick = () => exportText('mermaid');
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('output').value);
    $('copy').textContent = '已複製';
  } catch {
    $('output').select();
    $('copy').textContent = '請按 Ctrl+C / ⌘C';
  }
};
$('text').onclick = () => download('instructions.txt', $('output').value);
$('close').onclick = () => $('dialog').close();
$('svg').onclick = () => download('L' + active + '.svg', svg, 'image/svg+xml');
$('png').onclick = async () => {
  const name = 'L' + active + '.png';
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(
      2,
      8000 / img.width,
      8000 / img.height,
      Math.sqrt(23000000 / (img.width * img.height)),
    );
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
    if (!blob) throw Error();
    download(name, blob);
  } catch {
    alertUser('無法建立 PNG。請縮短單頁或先匯出 SVG。');
  } finally {
    URL.revokeObjectURL(url);
  }
};
function preparePrint() {
  try {
    $('paper').innerHTML = pages.map((p, i) => '<div>' + JW.drawing(p, i) + '</div>').join('');
    return true;
  } catch {
    $('paper').textContent = 'JWizard · 請先檢查所有頁面的流程結構。';
    return false;
  }
}
$('print').onclick = () => {
  if (preparePrint()) window.print();
  else alertUser('先修正所有頁面結構再列印。');
};
window.addEventListener('beforeprint', preparePrint);
$('plan').onclick = () => openMode(true);
$('review').onclick = () => openMode(false);
$('inspect').onclick = () => $('native').click();
$('native').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  resetInspector();
  if (f.size > 12000000) {
    alertUser('檔案超過 12 MB');
    return;
  }
  const seq = sequence;
  const text = await f.text();
  if (seq !== sequence) return;
  nativeText = text;
  $('again').disabled = false;
  await audit();
};
function resetInspector() {
  sequence++;
  review = null;
  nativeText = '';
  $('again').disabled = true;
  $('report').disabled = true;
  $('compare').disabled = true;
  $('diff').textContent = '';
  $('results').innerHTML = '<p>尚未選擇圖檔。可用 examples 資料夾內的 workshop.drawio 試用。</p>';
}
$('again').onclick = audit;
$('forget').onclick = () => {
  resetInspector();
  $('terms').value = '';
  render();
};
$('terms').oninput = () => {
  sequence++;
  review = null;
  $('report').disabled = true;
  $('compare').disabled = true;
  $('diff').textContent = '';
  if (nativeText) $('results').textContent = '敏感詞已變更，請按重新檢查。';
  render(false);
};
async function audit() {
  const seq = ++sequence;
  $('results').textContent = '正在檢查…';
  $('report').disabled = true;
  $('compare').disabled = true;
  $('diff').textContent = '';
  review = null;
  try {
    const result = await NativeReview.inspect(nativeText, $('terms').value);
    if (seq !== sequence) return;
    review = result;
    $('report').disabled = false;
    $('compare').disabled = false;
    $('results').innerHTML =
      `<p>共 ${review.pages.length} 頁。檔案提示：${esc(review.flags.join('、') || '未發現已知模式')}。</p>` +
      review.pages
        .map((p, i) => {
          const msgs = [...p.issues, ...p.flags];
          return `<article><h3>${i + 1}　${esc(p.title)}</h3><p>${p.vertices} 元件　${p.edges} 連線　${p.lanes} 泳道　${p.marks} 水印</p><p class="${msgs.length ? 'amber' : 'green'}">${esc(msgs.join(' · ') || '未發現已知問題，請目視核對。')}</p>
 <div class="line"><button data-import="${i}" ${!p.rows || pages.length >= 15 ? 'disabled' : ''}>擷取為新頁</button><button data-fix="${i}">產生修圖指令</button></div>
 <details><summary>節點對照（本機）</summary><pre>${esc(
   p.refs
     .slice(0, 100)
     .map((row) => row.join(' · '))
     .join('\n') || '沒有已連接節點',
 )}</pre></details></article>`;
        })
        .join('');
  } catch (e) {
    if (seq === sequence)
      $('results').textContent =
        '無法檢查。' + (e.message.length < 75 ? e.message : '請使用受支援的原生檔案。');
  }
}
$('results').onclick = (e) => {
  const { import: idx, fix } = e.target.dataset;
  if (!review) return;
  if (idx !== undefined) {
    const p = review.pages[+idx];
    if (p.rows.length > 8000 || p.refs.length > 22 || pages.length >= 15) {
      alertUser('頁面過大，請先拆分');
      return;
    }
    if (!confirm('只擷取可見且已連接的步驟及角色。原佈局和樣式不會複製。確認加入目前專案？')) return;
    modify(() => {
      pages.push({ title: [...p.title].slice(0, 36).join(''), rows: p.rows });
      active = pages.length - 1;
    });
    openMode(true);
  }
  if (fix !== undefined) {
    const p = review.pages[+fix];
    const list = p.issues
      .filter((v) => !v.includes(' · ') || / · [A-Za-z0-9_-]{1,24}$/.test(v))
      .slice(0, 25);
    present(
      '局部修訂指令',
      '只列頁序及問題。原圖或節點代碼可能敏感，複製前請覆核。',
      [
        '只修改目前開啟圖檔的第 ' + (+fix + 1) + ' 頁，保留其他頁面、元件 ID、分組和原有文案。',
        ...list.map((x) => '• ' + x),
        '先核對疑點及所有分支，不推測缺少的條件。未確定的連線先列出問題待確認。用原生元件作局部修訂，更新相連箭頭並避免穿框。',
        '在每頁覆核時只處理這一頁的 JWizard 水印，保留一個可見獨立文字元件置於右下留白。完成後逐項列出改動。',
      ].join('\n'),
    );
  }
};
$('compare').onclick = () => $('revision').click();
$('revision').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!review || !file) return;
  const seq = ++sequence;
  try {
    if (file.size > 12000000) throw Error();
    const next = await NativeReview.inspect(await file.text(), $('terms').value);
    if (seq !== sequence) return;
    const diff = JW.compare(review, next);
    $('diff').innerHTML =
      '<article><h3>版本比較 · ' +
      diff.length +
      ' 項差異</h3><p>按原頁與元件代碼比對，最多顯示前 80 項。下方仍為原檔報告。請另行檢查修訂版的隱私及水印。</p><pre>' +
      esc(
        diff
          .slice(0, 80)
          .map(([page, type, id]) => 'P' + page + ' · ' + type + ' ' + id)
          .join('\n') || '未見已檢查欄位的變更',
      ) +
      '</pre></article>';
  } catch {
    if (seq === sequence) $('diff').textContent = '無法比較，請選擇支援的原生圖檔。';
  }
};
$('report').onclick = () => {
  if (review)
    download(
      'audit.txt',
      [
        'JWizard · 初篩摘要',
        review.flags.join(' / '),
        ...review.pages.map(
          (p, i) =>
            'Page ' +
            (i + 1) +
            ' · ' +
            p.vertices +
            ' shapes · ' +
            p.edges +
            ' edges · ' +
            p.lanes +
            ' lanes · ' +
            p.marks +
            ' watermarks · ' +
            p.issues.length +
            ' issues · ' +
            p.flags.join(' / '),
        ),
      ].join('\n'),
    );
};
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
});
resetInspector();
render();
