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
  S.forEach(s => {
    let f = feeds.find(e => !used.has(e) && e.plan === s.t);
    if (!f) { const sm = toMin(s.t); f = feeds.find(e => !used.has(e) && !e.plan && (e.u || 'SG') === s.u && Math.abs((L0(e.t).getUTCHours() * 60 + L0(e.t).getUTCMinutes()) - sm) <= 90); }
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
    mi: column(items, prof, 'mi', now), muoi: column(items, prof, 'muoi', now)
  };
}
