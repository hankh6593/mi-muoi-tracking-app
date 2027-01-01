// Tóm tắt bảng Hôm nay cho widget màn hình chính (chỉ app Android).
const p2 = n => String(n).padStart(2, '0');
// OFF = phút lệch giờ địa phương so với UTC (máy chủ truyền 420 cho giờ Việt Nam)
let OFF = 0;
const L0 = t => new Date(+t + OFF * 60000);
const hm = t => { const d = L0(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
const dk = d => d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const toMin = s => { const m = /^(\d{1,2})[:h.](\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function slots(prof, b) {
  const raw = ((prof.sched || {})[b]) || '';
  return String(raw).split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => {
    const m = /^(\d{1,2}[:h.]\d{2})\s*([A-Za-zÀ-ỹ]+)?/.exec(l); if (!m) return null;
    const t = m[1].replace(/[h.]/, ':'); return { t: (t.length === 4 ? '0' + t : t), u: (m[2] || 'SG').toUpperCase() };
  }).filter(Boolean);
}

// Ghép bữa vào cữ, cùng quy tắc với assignFeeds trong app/index.html
function match(feeds, S) {
  const res = S.map(() => null), used = new Set(), put = (j, f) => { res[j] = f; used.add(f); };
  const same = (f, s) => (f.u || s.u) === s.u, min = f => { const d = L0(f.t); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const own = ok => S.forEach((s, j) => { if (res[j]) return; const f = feeds.find(e => !used.has(e) && e.plan === s.t && ok(e, s)); if (f) put(j, f); });
  own(same);
  const C = [];
  feeds.forEach(f => { if (!used.has(f)) S.forEach((s, j) => { const d = min(f) - (toMin(s.t) ?? NaN); if (!res[j] && same(f, s) && d >= -30 && d <= 120) C.push([Math.abs(d), j, f]); }); });
  C.sort((a, b) => a[0] - b[0]).forEach(([, j, f]) => { if (!res[j] && !used.has(f)) put(j, f); });
  own(() => true);
  return res;
}

function column(items, prof, b, now) {
  const L = items.filter(e => e && e.b === b);
  const feeds = L.filter(e => e.k === 'an' && e.u !== 'Nước').sort((x, y) => x.t - y.t);
  const skip = new Set(L.filter(e => e.k === 'skip').map(e => e.plan));
  const S = slots(prof, b), used = new Set(), out = [];
  const nowM = now.getUTCHours() * 60 + now.getUTCMinutes();
  const feedLine = e => {
    const amt = e.amt ? ' ' + e.amt + (e.unit || (e.u === 'SG' ? 'ml' : 'g')) : '';
    const mon = (e.u === 'AD' || e.u === 'BP') && e.mon ? ' ' + esc(cut(e.mon, 13)) : '';
    return '<font color="#2a9d48">✓</font> ' + hm(e.t) + ' ' + esc(e.u || '') + amt + mon;
  };
  const M = match(feeds, S.map(s => skip.has(s.t) ? { ...s, t: '' } : s));
  S.forEach((s, i) => {
    const f = M[i];
    if (f) { used.add(f); out.push(feedLine(f)); return; }
    if (skip.has(s.t)) return;
    const late = toMin(s.t) < nowM - 30;
    out.push(late ? '<font color="#d1495b">• ' + s.t + ' ' + s.u + ' chưa ghi</font>' : '<font color="#8a948f">○ ' + s.t + ' ' + s.u + '</font>');
  });
  feeds.filter(e => !used.has(e)).forEach(e => out.push(feedLine(e) + ' <font color="#8a948f">(thêm)</font>'));
  const nuoc = L.filter(e => e.k === 'an' && e.u === 'Nước').reduce((a, e) => a + (+e.amt || 0), 0);
  if (nuoc) out.push('💧 Nước ' + nuoc + 'ml');
  const day = L.filter(e => e.k === 'day').sort((x, y) => x.t - y.t)[0];
  if (day) out.push('☀️ Dậy ' + hm(day.t));
  L.filter(e => e.k === 'ngu').sort((x, y) => x.t - y.t).forEach(e => {
    out.push(e.e ? '😴 Ngủ ' + hm(e.t) + '–' + hm(e.e) : '<b>😴 Đang ngủ từ ' + hm(e.t) + '</b>');
  });
  const dem = L.filter(e => e.k === 'dem').sort((x, y) => x.t - y.t)[0];
  if (dem) out.push('🌙 Ngủ đêm ' + hm(dem.t));
  const poo = L.filter(e => e.k === 'i');
  if (poo.length) out.push('💩 Ị ' + poo.reduce((a, e) => a + (+e.n || 1), 0) + ' lần');
  L.filter(e => e.k === 'thuoc').forEach(e => out.push('💊 ' + esc(cut(e.name || 'Thuốc', 18)) + ' ' + hm(e.t)));
  L.filter(e => e.k === 'benh' || e.k === 'sot').forEach(e => out.push('<font color="#d1495b">🤒 ' + (e.temp ? e.temp + '° ' : '') + esc(cut(e.sym || 'Bệnh', 16)) + '</font>'));
  return out.length ? out.join('<br>') : '<font color="#8a948f">Chưa ghi gì</font>';
}

// Bảng kẻ dòng cho widget mới: hai bé thẳng hàng theo cữ.
// Dòng = [nhãn, nhãn phụ, ô Mì, ô Muối]; ô = [trạng thái, chữ chính, chữ phụ] (d đã ăn, w chưa tới, l quá giờ, a bệnh, b nổi bật, n thường)
const NONE = ['w', '–', ''];
const dur = ms => { const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return [h ? h + ' giờ' : '', m % 60 || !h ? m % 60 + (h ? '' : ' phút') : ''].filter(Boolean).join(' '); };
// Tổng ăn uống trong ngày; cách chia cơm, cháo giống dayFood trong app/index.html
function totalOf(L) {
  const o = { com: 0, chao: 0, bp: 0, sua: 0, nuoc: 0 };
  L.forEach(e => {
    const chao = /(^|[^\p{L}])cháo(?![\p{L}])/iu.test(e.mon || '') || e.unit === 'ml';
    o[e.u === 'Nước' ? 'nuoc' : e.u === 'BP' ? 'bp' : e.u === 'AD' ? (chao ? 'chao' : 'com') : 'sua'] += +e.amt || 0;
  });
  const t = P => P.filter(p => p[1]).map(p => p[0] + ' ' + Math.round(p[1] * 10) / 10 + p[2]).join(' · ');
  const uong = t([['Sữa', o.sua, 'ml'], ['Nước', o.nuoc, 'ml']]), an = t([['Cơm', o.com, 'g'], ['Cháo', o.chao, 'ml'], ['Phụ', o.bp, 'g']]);
  return uong || an ? ['b', uong || an, uong ? an : ''] : null;
}
function rowsOf(items, prof, now) {
  const B = ['mi', 'muoi'], nowM = now.getUTCHours() * 60 + now.getUTCMinutes(), rows = [];
  const X = B.map(b => {
    const L = items.filter(e => e.b === b).sort((x, y) => (x.t || 0) - (y.t || 0)), of = k => L.filter(e => e.k === k);
    const feeds = of('an').filter(e => e.u !== 'Nước'), used = new Set(), cells = new Map();
    const skip = new Set(of('skip').map(e => e.plan)), S = slots(prof, b);
    const cell = (e, u) => ['d', hm(e.t) + (e.amt ? ' · ' + e.amt + (e.unit || ((e.u || 'SG') === 'SG' ? 'ml' : 'g')) : ''),
      [e.u && e.u !== u ? e.u : '', (e.u === 'AD' || e.u === 'BP') && e.mon ? cut(e.mon, 40) : ''].filter(Boolean).join(' ')];
    const M = match(feeds, S.map(s => skip.has(s.t) ? { ...s, t: '' } : s));
    S.forEach((s, i) => {
      const key = s.t + '|' + s.u, sm = toMin(s.t), f = M[i];
      if (f) { used.add(f); cells.set(key, cell(f, s.u)); return; }
      cells.set(key, skip.has(s.t) ? ['w', 'bỏ qua', ''] : sm < nowM - 30 ? ['l', 'chưa ghi', ''] : NONE);
    });
    return { S, cells, extra: feeds.filter(e => !used.has(e)).map(e => cell(e, '')), of,
      total: totalOf(of('an')) };
  });
  const add = (l, s, a, b) => rows.push([l, s, a || NONE, b || NONE]);
  const both = (l, f) => { const [a, b] = X.map(f); if (a || b) add(l, '', a, b); };
  if (X.some(x => x.total)) add('Tổng', 'cả ngày', X[0].total, X[1].total);
  [...new Set(X.flatMap(x => x.S.map(s => s.t + '|' + s.u)))].sort().forEach(k => { const [t, u] = k.split('|'); add(t, u, X[0].cells.get(k), X[1].cells.get(k)); });
  for (let i = 0; i < Math.max(...X.map(x => x.extra.length)); i++) add('Thêm', '', X[0].extra[i], X[1].extra[i]);
  both('Dậy', x => { const e = x.of('day')[0]; return e && ['n', hm(e.t), '']; });
  for (let i = 0; i < Math.max(...X.map(x => x.of('ngu').length)); i++)
    both('Giấc ' + (i + 1), x => { const e = x.of('ngu')[i]; return e && (e.e ? ['n', hm(e.t) + '–' + hm(e.e), dur(e.e - e.t)] : ['b', 'Đang ngủ', 'từ ' + hm(e.t)]); });
  both('Ngủ đêm', x => { const e = x.of('dem')[0]; return e && ['n', hm(e.t), '']; });
  both('Ị', x => { const P = x.of('i'); return P.length ? ['n', P.reduce((a, e) => a + (+e.n || 1), 0) + ' lần', ''] : null; });
  both('Thuốc', x => { const P = x.of('thuoc'); return P.length ? ['n', cut(P.map(e => (e.name || 'Thuốc') + ' ' + hm(e.t)).join(', '), 60), ''] : null; });
  both('Bệnh', x => { const P = [...x.of('benh'), ...x.of('sot')].sort((a, b) => a.t - b.t); const e = P[P.length - 1]; return e && ['a', (e.temp ? e.temp + '° ' : '') + cut([].concat(e.sym || []).join(', ') || (e.temp ? '' : 'Bệnh'), 30), hm(e.t)]; });
  return rows;
}

export function widgetData(cache, offMin) {
  OFF = offMin == null ? -new Date().getTimezoneOffset() : offMin;
  const now = L0(Date.now()), d = dk(now);
  const prof = cache.get('meta/profile') || {};
  const doc = cache.get('days/' + d) || {};
  const items = Object.values(doc.items || {}).filter(e => e && typeof e === 'object');
  const names = prof.names || {};
  return {
    d, head: 'Hôm nay · ' + DOW[now.getUTCDay()] + ' ' + p2(now.getUTCDate()) + '/' + p2(now.getUTCMonth() + 1),
    upd: 'cập nhật ' + hm(Date.now()), nMi: names.mi || 'Mì', nMuoi: names.muoi || 'Muối',
    mi: column(items, prof, 'mi', now), muoi: column(items, prof, 'muoi', now), // bản app cũ đọc hai khóa này
    rows: rowsOf(items, prof, now)
  };
}
