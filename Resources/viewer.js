const $ = i => document.getElementById(i), main = document.querySelector('main'), post = (kind, value) => window.webkit?.messageHandlers.app.postMessage({ kind, value });
let cur = null, hist = [], jump = null, goingBack = false, list = [];
const norm = p => { const o = []; for (const s of p.split('/')) { if (s === '..') o.pop(); else if (s && s !== '.') o.push(s); } return '/' + o.join('/'); };
const dec = s => { try { return decodeURIComponent(s); } catch { return s; } };
const full = h => norm(h.startsWith('/') ? h : h.startsWith('~') ? h : cur.path.replace(/[^/]*$/, '') + h);
window.receive = (kind, b) => {
  if (kind === 'fail') { $('n').textContent = b.message; goingBack = false; return; }
  if (cur && !b.keep && !goingBack && cur.path !== b.path) hist.push({ path: cur.path, y: main.scrollTop });
  const y = b.keep ? main.scrollTop : goingBack ? goingBack.y : 0; goingBack = false; cur = b; list = b.files; $('back').disabled = !hist.length;
  $('doc').innerHTML = renderMarkdown(b.text); $('n').textContent = '';
  for (const i of $('doc').querySelectorAll('img')) { const s = i.dataset.src; if (/^data:image\//.test(s)) i.src = s; else if (/^https?:/.test(s)) i.replaceWith(Object.assign(document.createElement('a'), { textContent: '[画像] ' + (i.alt || s), href: '#', onclick: e => { e.preventDefault(); post('web', s); } })); else i.src = 'mdimg://f/?p=' + encodeURIComponent(full(dec(s))); }
  for (const c of $('doc').querySelectorAll('td')) if (c.textContent.length <= 12) c.classList.add('nw');
  if (!b.keep) $('find').value = ''; drawFiles(); find(); main.scrollTop = y; if (jump) { document.getElementById(jump)?.scrollIntoView(); jump = null; }
};
function drawFiles() {
  const q = $('ff').value.toLowerCase(), box = $('files'); box.replaceChildren(); let d = null;
  for (const f of list) { if (q && !(f.rel + ' ' + f.title).toLowerCase().includes(q)) continue; const k = f.rel.lastIndexOf('/'), dir = k < 0 ? '' : f.rel.slice(0, k); if (dir !== d) { d = dir; if (dir) box.append(Object.assign(document.createElement('b'), { textContent: dir })); }
    const a = Object.assign(document.createElement('a'), { textContent: f.rel.slice(k + 1).replace(/\.(md|markdown|mdown)$/i, ''), title: f.rel + (f.title ? '\n' + f.title : ''), href: '#', className: f.path === cur.path ? 'on' : '' }); a.onclick = e => { e.preventDefault(); post('open', f.path); }; if (f.title) a.append(Object.assign(document.createElement('small'), { textContent: f.title })); box.append(a); }
  box.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}
function find() {
  const q = $('find').value.trim().toLowerCase(), R = []; for (const r of $('doc').querySelectorAll('tbody tr')) r.hidden = !!q && !r.textContent.toLowerCase().includes(q);
  if (q) { const w = document.createTreeWalker($('doc'), NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) { if (t.parentElement.closest('tr[hidden]')) continue; const s = t.data.toLowerCase(); for (let i = s.indexOf(q); i >= 0; i = s.indexOf(q, i + q.length)) { const r = new Range(); r.setStart(t, i); r.setEnd(t, i + q.length); R.push(r); } } }
  if (window.Highlight) CSS.highlights.set('find', new Highlight(...R)); $('n').textContent = q ? R.length + ' 件' : ''; find.r = R; find.i = -1;
}
$('find').oninput = find; $('ff').oninput = () => cur && drawFiles();
$('find').onkeydown = e => { if (e.isComposing) return; if (e.key === 'Escape') { $('find').value = ''; find(); } if (e.key === 'Enter' && find.r?.length) { find.i = (find.i + (e.shiftKey ? -1 : 1) + find.r.length) % find.r.length; const y = find.r[find.i].getBoundingClientRect().top; main.scrollBy({ top: y - innerHeight / 2 }); $('n').textContent = (find.i + 1) + ' / ' + find.r.length + ' 件'; } };
$('doc').onclick = e => {
  const a = e.target.closest('a[data-href]'), th = e.target.closest('th');
  if (a) { e.preventDefault(); const h = a.dataset.href; if (/^(https?|mailto):/i.test(h)) return post('web', h); const [p, id] = h.split('#').map(dec); if (!p) return document.getElementById(id)?.scrollIntoView(); if (/^[a-z][a-z0-9+.-]*:/i.test(p)) return; jump = id || null; const f = full(p); return post(/\.(md|markdown|mdown)$/i.test(f) ? 'open' : 'reveal', f); }
  if (th) { const k = th.cellIndex, tb = th.closest('table').tBodies[0], d = th.dataset.d === '1' ? -1 : 1; for (const x of th.parentElement.cells) delete x.dataset.d; th.dataset.d = d; const v = r => r.cells[k].textContent.trim(), num = s => s !== '' && !isNaN(s);
    [...tb.rows].sort((a, b) => { const x = v(a), y = v(b); if (!x !== !y) return x ? -1 : 1; return d * (num(x) && num(y) ? x - y : x.localeCompare(y, 'ja', { numeric: true })); }).forEach(r => tb.append(r)); }
};
window.goBack = () => { const h = hist.pop(); if (h) { goingBack = h; post('open', h.path); } }; window.toggleSide = () => document.body.classList.toggle('noside'); window.focusFind = () => { $('find').focus(); $('find').select(); };
$('back').onclick = goBack; $('side').onclick = toggleSide;
