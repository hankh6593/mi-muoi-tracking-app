// Lên lịch thông báo trên máy (Android) từ dữ liệu sổ.
const pad = n => String(n).padStart(2, '0');
const dk = ms => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const at = (day, hm) => { const [y, m, d] = day.split('-').map(Number); const [h, mi] = String(hm || '08:00').split(':').map(Number); return new Date(y, m - 1, d, h || 0, mi || 0, 0, 0).getTime(); };
const ddmm = s => s.split('-').reverse().slice(0, 2).join('/');
const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 1e9 + 1000; };

const SEEN = 'mm-seen-todo';
export const PREF = 'mm-noti'; // {daily:true}

export async function scheduleReminders(LN, cache, me) {
  const now = Date.now(), horizon = now + 60 * 864e5;
  const prof = cache.get('meta/profile') || {};
  const bn = b => (prof.names || {})[b] || (b === 'mi' ? 'Mì' : 'Muối');
  const pref = Object.assign({ daily: true }, JSON.parse(localStorage.getItem(PREF) || '{}'));
  const out = [];
  const add = (key, t, title, body, h) => { if (t > now + 5000 && t < horizon) out.push({ id: hash(key), title, body, schedule: { at: new Date(t), allowWhileIdle: true }, extra: { hash: h }, smallIcon: 'ic_stat_notify', channelId: 'nhac' }); };

  // việc cần làm
  const todos = [...cache.entries()].filter(([p]) => p.startsWith('todo/')).map(([p, t]) => Object.assign({ id: p.slice(5) }, t));
  const mine = t => !t.who || t.who === me || String(t.who).startsWith('n:');
  todos.filter(t => !t.done && t.due && mine(t)).forEach(t => {
    const tt = at(t.due, t.dueT || '08:00');
    add('td' + t.id, tt, (t.urg ? 'GẤP · ' : '') + 'Việc cần làm' + (t.dueT ? ' lúc ' + t.dueT : ' hôm nay'), t.title, '#viec');
    if (t.dueT) add('tdb' + t.id, tt - 30 * 60e3, 'Còn 30 phút: ' + t.title, 'Hạn ' + t.dueT + ' hôm nay', '#viec');
    if (t.urg) add('tdu' + t.id, at(t.due, '20:00') - 864e5, 'Ngày mai có việc gấp', t.title, '#viec');
  });

  // sự kiện lịch
  [...cache.entries()].filter(([p]) => p.startsWith('cal/')).forEach(([p, c]) => {
    if (!c.date) return; const who = c.b === 'mi' || c.b === 'muoi' ? bn(c.b) + ': ' : '';
    if (c.rem !== undefined && c.rem !== '' && +c.rem > 0) add('cr' + p, at(c.date, '08:00') - (+c.rem) * 864e5, 'Sắp tới ' + ddmm(c.date), who + c.title, '#lich');
    add('cd' + p, c.time ? at(c.date, c.time) - 60 * 60e3 : at(c.date, '07:30'), c.time ? 'Còn 1 giờ: ' + c.title : 'Hôm nay: ' + c.title, who + c.title + (c.time ? ' lúc ' + c.time : ''), '#lich');
  });

  // vaccine và cân đo (từ các ngày + vax)
  const ev = [];
  for (const [p, d] of cache) {
    if (p.startsWith('days/') && d && d.items) Object.values(d.items).forEach(e => e && ev.push(e));
    else if (p.startsWith('vax/') && d) ev.push(d);
  }
  const vx = ev.filter(e => e.k === 'vax' && e.next);
  const latest = {};
  vx.forEach(e => { const k = e.b + '|' + e.name; if (!latest[k] || (latest[k].t || 0) < (e.t || 0)) latest[k] = e; });
  Object.values(latest).forEach(e => {
    if (!/^\d{4}-\d\d-\d\d$/.test(e.next)) return;
    add('vx1' + e.b + e.name, at(e.next, '19:00') - 864e5, 'Mai tiêm vaccine', bn(e.b) + ': ' + e.name, '#suc-khoe');
    add('vx0' + e.b + e.name, at(e.next, '07:30'), 'Hôm nay tiêm vaccine', bn(e.b) + ': ' + e.name, '#suc-khoe');
  });
  const wd = +prof.weighDays || 0;
  if (wd) ['mi', 'muoi'].forEach(b => {
    const l = ev.filter(e => e.k === 'can' && e.b === b).sort((x, y) => y.t - x.t)[0]; if (!l) return;
    let d = at(dk(l.t), '08:00') + wd * 864e5; while (d < now) d += wd * 864e5;
    add('cn' + b, d, 'Hôm nay cân đo', 'Đến ngày cân ' + bn(b), '#phat-trien');
  });

  // nhắc ghi sổ buổi tối
  if (pref.daily) for (let i = 0; i < 14; i++) add('dl' + i, at(dk(now + i * 864e5), '20:30'), 'Ghi sổ hôm nay', 'Đã ghi đủ ăn, ngủ, đi ị cho ' + bn('mi') + ' và ' + bn('muoi') + ' chưa?', '#hom-nay');

  out.sort((a, b) => a.schedule.at - b.schedule.at);
  const list = out.slice(0, 60);
  const pend = await LN.getPending();
  if (pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
  if (list.length) await LN.schedule({ notifications: list });
}

// báo ngay khi mình được giao việc mới (khi app đang mở hoặc vừa mở lại)
export async function notifyAssigned(LN, cache, me) {
  let seen; try { seen = JSON.parse(localStorage.getItem(SEEN) || 'null'); } catch (e) { seen = null; }
  const first = !seen; seen = seen || {};
  const fresh = [];
  for (const [p, t] of cache) {
    if (!p.startsWith('todo/') || !t || t.who !== me) continue;
    const id = p.slice(5);
    if (seen[id]) continue;
    seen[id] = 1;
    if (t.done || t.by === me) continue;
    if (first && Date.now() - (t.t || 0) > 2 * 864e5) continue;
    fresh.push(Object.assign({ id }, t));
  }
  localStorage.setItem(SEEN, JSON.stringify(seen));
  if (!fresh.length) return;
  await LN.schedule({ notifications: fresh.slice(0, 5).map(t => ({ id: hash('as' + t.id), title: (t.urg ? 'GẤP · ' : '') + 'Bạn được giao việc', body: t.title + (t.due ? ' · hạn ' + ddmm(t.due) + (t.dueT ? ' ' + t.dueT : '') : ''), schedule: { at: new Date(Date.now() + 1500) }, extra: { hash: '#viec' }, smallIcon: 'ic_stat_notify', channelId: 'giao' })) });
}
