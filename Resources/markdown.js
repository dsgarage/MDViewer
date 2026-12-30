// Markdown → HTML。生の HTML は実行せず文字として出す
(function (g) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
  const LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  function inline(src) {
    const hold = [], keep = h => '\u0001' + (hold.push(h) - 1) + '\u0002';
    let s = src.replace(/[\u0001\u0002]/g, '');
    s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, q, c) => keep('<code>' + esc(c.trim()) + '</code>'));
    s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|~<>])/g, (_, c) => keep(esc(c)));
    const dest = d => { d = d.trim(); const m = d.match(/^<([^>]*)>/) || d.match(/^(\S+?)(?:\s+["'(].*)?$/); return m ? m[1] : d; };
    s = s.replace(/!\[([^\]]*)\]\(((?:[^()]|\([^()]*\))*)\)/g, (_, a, u) => keep('<img alt="' + esc(a) + '" data-src="' + esc(dest(u)) + '">'));
    s = s.replace(/\[((?:[^\[\]]|\[[^\]]*\])+)\]\(((?:[^()]|\([^()]*\))*)\)/g, (_, t, u) => keep('<a href="#" data-href="' + esc(dest(u)) + '">') + t + keep('</a>'));
    s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, u, t) => keep('<a href="#" data-href="' + esc(u) + '.md">' + esc(t || u) + '</a>'));
    s = s.replace(/<(https?:\/\/[^>\s]+)>/g, (_, u) => keep('<a href="#" data-href="' + esc(u) + '">' + esc(u) + '</a>'));
    s = s.replace(/https?:\/\/[^\s<>"'`\u0001\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef)]+/g, u => keep('<a href="#" data-href="' + esc(u) + '">' + esc(u) + '</a>'));
    s = s.replace(/<br\s*\/?>/gi, () => keep('<br>'));
    s = esc(s).replace(/\*\*\*(\S(?:.*?\S)?)\*\*\*/g, '<strong><em>$1</em></strong>').replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^\w])__(\S(?:.*?\S)?)__(?!\w)/g, '$1<strong>$2</strong>').replace(/\*(\S(?:[^*]*?\S)?)\*/g, '<em>$1</em>')
      .replace(/(^|[^\w])_(\S(?:[^_]*?\S)?)_(?!\w)/g, '$1<em>$2</em>').replace(/~~(.+?)~~/g, '<del>$1</del>');
    for (let i = 0; i < 4 && s.includes('\u0001'); i++) s = s.replace(/\u0001(\d+)\u0002/g, (_, n) => hold[n]);
    return s;
  }
  function cells(l) {
    l = l.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1'); const o = ['']; let code = false;
    for (let i = 0; i < l.length; i++) {
      if (l[i] === '\\' && l[i + 1] === '|') { o[o.length - 1] += '|'; i++; continue; }
      if (l[i] === '`') code = !code;
      if (l[i] === '|' && !(code && l.indexOf('`', i) > 0)) o.push(''); else o[o.length - 1] += l[i];
    }
    return o.map(c => c.trim());
  }
  const isRule = l => l.includes('-') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l);
  function blocks(L, ids) {
    let o = '', i = 0;
    const starts = k => /^\s{0,3}(#{1,6}\s|>|```|~~~)/.test(L[k]) || /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(L[k]) || LIST.test(L[k]) || (L[k].includes('|') && k + 1 < L.length && L[k + 1].includes('|') && isRule(L[k + 1]));
    while (i < L.length) {
      const l = L[i]; let m;
      if (!l.trim()) { i++; continue; }
      if ((m = l.match(/^(\s*)(`{3,}|~{3,})\s*([^\s`]*)/))) {
        const c = []; i++; while (i < L.length && !(L[i].trim().startsWith(m[2]) && !L[i].trim().replace(/[`~]/g, ''))) c.push(L[i++].replace(new RegExp('^\\s{0,' + m[1].length + '}'), '')); i++;
        o += '<pre><code>' + esc(c.join('\n')) + '</code></pre>'; continue;
      }
      if ((m = l.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/))) {
        const t = inline(m[2]); let id = slug(m[2].replace(/[`*]/g, '')); if (id in ids) id += '-' + (++ids[id]); else ids[id] = 0;
        o += `<h${m[1].length} id="${esc(id)}">${t}</h${m[1].length}>`; i++; continue;
      }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)) { o += '<hr>'; i++; continue; }
      if (/^\s{0,3}>/.test(l)) { const q = []; while (i < L.length && L[i].trim() && (/^\s{0,3}>/.test(L[i]) || !starts(i))) q.push(L[i++].replace(/^\s{0,3}>\s?/, '')); o += '<blockquote>' + blocks(q, ids) + '</blockquote>'; continue; }
      if (l.includes('|') && i + 1 < L.length && L[i + 1].includes('|') && isRule(L[i + 1])) {
        const h = cells(l), al = cells(L[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : ''); i += 2; const cl = k => al[k] ? ` class="${al[k]}"` : '';
        o += '<div class="table"><table><thead><tr>' + h.map((c, k) => `<th${cl(k)}>${inline(c)}</th>`).join('') + '</tr></thead><tbody>';
        while (i < L.length && L[i].trim() && L[i].includes('|')) { const r = cells(L[i++]); o += '<tr>' + h.map((_, k) => `<td${cl(k)}>${inline(r[k] || '')}</td>`).join('') + '</tr>'; }
        o += '</tbody></table></div>'; continue;
      }
      if ((m = l.match(LIST))) {
        const ind = m[1].length, num = /\d/.test(m[2]), items = [];
        while (i < L.length) {
          const x = L[i].match(LIST);
          if (x && x[1].length <= ind + 1 && x[1].length >= ind && /\d/.test(x[2]) === num) { const w = L[i].length - x[3].length; const b = [x[3]]; i++;
            while (i < L.length) {
              if (!L[i].trim()) { let k = i; while (k < L.length && !L[k].trim()) k++; if (k < L.length && L[k].match(/^\s*/)[0].length > ind + 1) { b.push(''); i++; continue; } break; }
              const s = L[i].match(/^\s*/)[0].length; if (s <= ind + 1 && starts(i)) break; if (s <= ind && !L[i - 1].trim()) break;
              b.push(L[i].slice(Math.min(s, w))); i++;
            }
            items.push(b); let k = i; while (k < L.length && !L[k].trim()) k++; const y = k < L.length && L[k].match(LIST); if (y && y[1].length >= ind && y[1].length <= ind + 1) i = k;
          } else break;
        }
        o += num ? `<ol start="${parseInt(m[2])}">` : '<ul>';
        for (const b of items) { const t = b[0].match(/^\[([ xX])\]\s+(.*)/); if (t) b[0] = t[2]; let h = blocks(b, ids); h = h.replace(/^<p>([\s\S]*?)<\/p>/, '$1'); o += t ? `<li class="task"><input type="checkbox" disabled${t[1] === ' ' ? '' : ' checked'}>${h}</li>` : `<li>${h}</li>`; }
        o += num ? '</ol>' : '</ul>'; continue;
      }
      const p = [l]; i++; while (i < L.length && L[i].trim() && !starts(i)) p.push(L[i++]);
      o += '<p>' + p.map(x => inline(x.trim())).join('<br>') + '</p>';
    }
    return o;
  }
  g.renderMarkdown = function (t) {
    t = t.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\t/g, '    '); let head = '';
    const f = t.match(/^---\n([\s\S]*?)\n---(?:\n|$)/); if (f && /^[\w-]+\s*:/m.test(f[1])) { head = '<details class="front"><summary>文書の情報</summary><pre>' + esc(f[1]) + '</pre></details>'; t = t.slice(f[0].length); }
    return head + blocks(t.replace(/<!--[\s\S]*?-->/g, '').split('\n'), {});
  };
})(typeof window === 'undefined' ? module.exports : window);
