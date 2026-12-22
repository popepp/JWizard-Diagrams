'use strict';
const NativeReview = (() => {
  const limit = 12 * 1024 * 1024;
  function fail(message) {
    throw new Error(message);
  }
  function xml(str) {
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(str)) fail('不接受外部實體或樣式表');
    const root = new DOMParser().parseFromString(str, 'application/xml').documentElement;
    if (root.localName === 'parsererror' || root.querySelector('parsererror')) fail('無法讀取圖檔 XML');
    return root;
  }
  async function inflate(data, remaining) {
    if (!('DecompressionStream' in window)) fail('瀏覽器不支援壓縮頁，請改用未壓縮 XML');
    const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'))
      .getReader();
    let result = '',
      n = 0;
    const decoder = new TextDecoder();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > remaining) {
        await reader.cancel();
        fail('解壓後的圖檔太大');
      }
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
    return result.trim().startsWith('<') ? result : decodeURIComponent(result);
  }
  const plain = (s) =>
    String(s || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(
        /&(?:nbsp|amp|quot|lt|gt);/g,
        (v) => ({ '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>' })[v],
      )
      .replace(/&#(x[\da-f]+|\d+);/gi, (_, x) => {
        const n = x[0] === 'x' ? parseInt(x.slice(1), 16) : Number(x);
        return n < 1114112 ? String.fromCodePoint(n) : '';
      })
      .trim();
  function readPage(root, title, words) {
    const cells = [...root.querySelectorAll('mxCell')];
    if (cells.length > 5000) fail('單頁元件太多，請分拆檢查');
    const attr = (el, k) => el?.getAttribute(k) || '';
    const signatures = new Map();
    const map = new Map(),
      issues = [],
      flags = new Set(JW.scan(title, words));
    const raw = new XMLSerializer().serializeToString(root);
    const types = JW.scan(raw.replace(/(?:strokeColor|fillColor|fontColor)="?#[a-f\d]{6}/gi, ''), words);
    types.forEach((v) => flags.add(v));
    let hidden = 0,
      links = 0,
      embedded = 0;
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (attr(el, 'visible') === '0' || attr(el, 'collapsed') === '1') hidden++;
      if (el.hasAttribute('link') || el.hasAttribute('href') || el.hasAttribute('src')) links++;
      if (/image=|<img\b|data:image/i.test(attr(el, 'style') + ' ' + attr(el, 'value'))) embedded++;
    }
    for (const el of cells) {
      const wrap = ['object', 'UserObject'].includes(el.parentElement?.localName)
        ? el.parentElement
        : null;
      const id = attr(wrap, 'id') || attr(el, 'id');
      if (map.has(id) || !id) {
        issues.push('元件代碼重複或遺漏');
        continue;
      }
      const value = plain(attr(wrap, 'label') || attr(el, 'value'));
      for (const k of JW.scan(value, words)) flags.add(k);
      const style = attr(el, 'style'),
        geom = el.querySelector('mxGeometry');
      signatures.set(id, {
        文字變更: value,
        連線變更: JSON.stringify([attr(el, 'source'), attr(el, 'target')]),
        分組變更: attr(el, 'parent'),
        樣式變更: style,
        位置或尺寸變更: geom ? new XMLSerializer().serializeToString(geom) : '',
        顯示變更: attr(el, 'visible') + attr(el, 'collapsed'),
      });
      map.set(id, {
        id,
        value,
        style,
        parent: attr(el, 'parent'),
        from: attr(el, 'source'),
        to: attr(el, 'target'),
        lane: /\bswimlane(?:;|$)/i.test(style),
        decision: /rhombus|diamond/i.test(style),
        edge: attr(el, 'edge') === '1',
        vertex: attr(el, 'vertex') === '1',
        visible:
          attr(el, 'visible') !== '0' &&
          attr(wrap, 'visible') !== '0' &&
          !/(?:^|;)(?:opacity|textOpacity|fontSize)=0(?:;|$)/.test(style),
        w: +attr(geom, 'width'),
        h: +attr(geom, 'height'),
      });
    }
    const all = [...map.values()],
      verts = all.filter((n) => n.vertex),
      edges = all.filter((n) => n.edge);
    function ancestors(n) {
      const list = [],
        seen = new Set([n.id]);
      let p = map.get(n.parent);
      while (p) {
        if (seen.has(p.id) || list.length > 50) fail('群組層次異常');
        list.push(p);
        seen.add(p.id);
        p = map.get(p.parent);
      }
      return list;
    }
    const visible = (n) => n.visible && ancestors(n).every((a) => a.visible);
    const marks = verts.filter((n) => n.value === 'JWizard' && visible(n) && n.w > 0 && n.h > 0);
    if (!marks.length) issues.push('未識別可見 JWizard 水印');
    if (marks.length > 1) issues.push('找到多個水印');
    if (hidden) issues.push('隱藏或摺疊元件 × ' + hidden);
    if (links) issues.push('連結屬性 × ' + links);
    if (embedded) issues.push('內嵌或外部圖片 × ' + embedded);
    const degree = new Set(),
      outs = new Map();
    for (const e of edges) {
      if (!map.get(e.from)?.vertex || !map.get(e.to)?.vertex) {
        issues.push('未接妥的連線 · ' + e.id);
        continue;
      }
      degree.add(e.from);
      degree.add(e.to);
      if (!outs.has(e.from)) outs.set(e.from, []);
      outs.get(e.from).push(e);
    }
    for (const n of verts.filter((n) => n.decision)) {
      const out = outs.get(n.id) || [];
      if (
        out.length < 2 ||
        out.some((e) => !e.value && !verts.some((v) => v.parent === e.id && v.value))
      )
        issues.push('判斷分支不足或缺標籤 · ' + n.id);
    }
    const nodes = verts.filter(
      (v) => degree.has(v.id) && visible(v) && !v.lane && v.value !== 'JWizard',
    );
    const rank = new Map(nodes.map((v, i) => [v.id, 'S' + (i + 1)]));
    const safe = (v) => v.replace(/[|\r\n]/g, ' ').trim();
    const rows = nodes
      .map((v) => {
        const lane = ancestors(v).find((a) => a.lane);
        const targets = (outs.get(v.id) || []).map((e) => {
          const label = e.value || verts.find((n) => n.parent === e.id)?.value || '';
          return (
            (label ? safe(label).replace(/[,，:：]/g, ' ') + ':' : '') + (rank.get(e.to) || 'UNKNOWN')
          );
        });
        return [
          rank.get(v.id),
          safe(lane?.value || '流程'),
          safe(v.value || '待命名'),
          targets.join(', ') || '-',
        ].join(' | ');
      })
      .join('\n');
    return {
      title,
      signatures,
      vertices: verts.length,
      edges: edges.length,
      lanes: verts.filter((v) => v.lane).length,
      marks: marks.length,
      issues,
      flags: [...flags],
      rows,
      refs: nodes.map((n) => [rank.get(n.id), n.id, n.value]),
    };
  }
  async function inspect(text, words = '') {
    if (text.length > limit) fail('只接受 12 MB 以內的圖檔');
    const root = xml(text);
    const list =
      root.localName === 'mxGraphModel'
        ? [root]
        : root.localName === 'mxfile'
          ? [...root.children].filter((v) => v.localName === 'diagram')
          : [];
    if (!list.length || list.length > 60) fail('請使用 1–60 頁的 .drawio 或原生 XML');
    const result = [];
    let budget = limit;
    const flags = new Set(
      JW.scan(text.replace(/<diagram\b[^>]*>[\s\w+/=]{32,}<\/diagram>/gi, ''), words),
    );
    for (const [i, el] of list.entries()) {
      let graph = el.localName === 'mxGraphModel' ? el : el.querySelector('mxGraphModel');
      if (!graph) {
        const content = el.textContent.trim();
        const raw = content.startsWith('<') ? content : await inflate(content, budget);
        budget -= raw.length;
        if (budget < 0) fail('圖檔太大');
        graph = xml(raw);
      }
      if (graph.localName !== 'mxGraphModel' || !graph.querySelector('root'))
        fail('第 ' + (i + 1) + ' 頁格式不符');
      result.push({
        ...readPage(graph, el.getAttribute('name') || 'Page ' + (i + 1), words),
        pageId: el.getAttribute('id') || '',
      });
    }
    return { flags: [...flags], pages: result };
  }
  return { inspect };
})();
