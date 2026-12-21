// Sổ tay Mì Muối: lớp thay thế window.claude (artifact runtime) bằng Supabase.
// Cùng một file chạy cho bản web và bản Android (Capacitor).
import { createClient } from '@supabase/supabase-js';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { scheduleReminders, notifyAssigned } from './reminders.js';
import { widgetData } from './widget.js';

const CFG = Object.assign({
  url: 'https://vtfzkzvbmbnzfuwibeuh.supabase.co',
  key: 'sb_publishable_1Rn1gz1Ujllj3q2j5wCzvg_rky3QYrq',
  scheme: 'vn.mimuoi.app'
}, window.MM_CONFIG || {});
const NATIVE = Capacitor.isNativePlatform();
const REDIRECT = NATIVE ? CFG.scheme + '://auth' : location.origin + location.pathname;

const sb = createClient(CFG.url, CFG.key, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: !NATIVE, storageKey: 'mm-auth' },
  realtime: { params: { eventsPerSecond: 20 } }
});
window.__mmSupabase = sb;

const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
const err = (code, message) => Object.assign(new Error(message || code), { code });
const mapErr = e => {
  if (!e) return err('unknown');
  if (e.code === 'P0002') return err('invalid_argument', 'not_found');
  if (e.code === '42501' || /row-level security/i.test(e.message || '')) return err('invalid_argument', 'permission');
  if (/fetch|network|Failed to fetch/i.test(e.message || '')) return err('unavailable', e.message);
  return err(e.code || 'unknown', e.message);
};

/* ---------------- đăng nhập ---------------- */
let session = null, member = null, members = [];
let readyResolve; const ready = new Promise(r => readyResolve = r);

const css = `
#mmAuth{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:light-dark(#f4faf7,#0f1a16);font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:light-dark(#173d31,#e3fbf1);color-scheme:light dark}
#mmAuth .box{width:100%;max-width:380px;background:light-dark(#fff,#16241f);border-radius:18px;padding:26px 22px;box-shadow:0 8px 30px #0002}
#mmAuth h1{margin:0 0 4px;font-size:26px}#mmAuth p{margin:0 0 16px;opacity:.8;font-size:15px}
#mmAuth button,#mmAuth input{font:inherit;width:100%;box-sizing:border-box;border-radius:12px;padding:12px 14px;margin:0 0 10px}
#mmAuth input{border:1px solid light-dark(#cfe3da,#2c4a3f);background:light-dark(#fff,#0f1a16);color:inherit}
#mmAuth .pri{background:light-dark(#2f8f6c,#7fd8b8);color:light-dark(#fff,#0f1a16);border:0;font-weight:600}
#mmAuth .sec{background:transparent;border:1px solid light-dark(#cfe3da,#2c4a3f);color:inherit}
#mmAuth .gg{background:#fff;color:#222;border:1px solid #ddd;font-weight:600;display:flex;gap:10px;align-items:center;justify-content:center}
#mmAuth .or{display:flex;align-items:center;gap:10px;margin:6px 0 14px;opacity:.6;font-size:13px}#mmAuth .or:before,#mmAuth .or:after{content:"";flex:1;border-top:1px solid currentColor}
#mmAuth .msg{min-height:20px;font-size:14px;color:#d1495b;margin:0 0 8px}#mmAuth .ok{color:light-dark(#2f8f6c,#7fd8b8)}
#mmAuth .lnk{background:none;border:0;color:inherit;text-decoration:underline;opacity:.75;padding:6px;margin:0;font-size:14px}
`;
function authUI(state, info) {
  if (!document.body) { document.addEventListener('DOMContentLoaded', () => authUI(state, info), { once: true }); return; }
  let el = document.getElementById('mmAuth');
  if (state === 'hide') { if (el) el.remove(); return; }
  if (!document.getElementById('mmAuthCss')) { const s = document.createElement('style'); s.id = 'mmAuthCss'; s.textContent = css; document.head.appendChild(s); }
  if (!el) { el = document.createElement('div'); el.id = 'mmAuth'; document.body.appendChild(el); }
  const G = '<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  if (state === 'login' || state === 'signup') {
    const up = state === 'signup';
    el.innerHTML = '<div class="box"><h1>Mì &amp; Muối</h1><p>' + (up ? 'Tạo tài khoản mới cho người nhà.' : 'Đăng nhập để xem và ghi sổ của hai bé.') + '</p>' +
      (CFG.google !== false ? '<button class="gg" id="mmG">' + G + 'Đăng nhập bằng Google</button><div class="or">hoặc dùng email</div>' : '') +
      '<form id="mmF">' + (up ? '<input name="name" placeholder="Tên của bạn (vd: Bà ngoại)" autocomplete="name">' : '') +
      '<input name="email" type="email" placeholder="Email" autocomplete="email" required>' +
      '<input name="pw" type="password" placeholder="Mật khẩu (ít nhất 6 ký tự)" autocomplete="' + (up ? 'new-password' : 'current-password') + '" required minlength="6">' +
      '<div class="msg" id="mmMsg">' + (info || '') + '</div>' +
      '<button class="pri" type="submit">' + (up ? 'Tạo tài khoản' : 'Đăng nhập') + '</button></form>' +
      '<button class="lnk" id="mmSw">' + (up ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Tạo mới') + '</button>' +
      (up ? '' : ' <button class="lnk" id="mmFg">Quên mật khẩu</button>') + '</div>';
    const msg = (t, ok) => { const m = el.querySelector('#mmMsg'); m.textContent = t; m.className = 'msg' + (ok ? ' ok' : ''); };
    el.querySelector('#mmSw').onclick = () => authUI(up ? 'login' : 'signup');
    const fg = el.querySelector('#mmFg'); if (fg) fg.onclick = async () => {
      const em = el.querySelector('[name=email]').value.trim(); if (!em) { msg('Nhập email trước nhé'); return; }
      const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: REDIRECT });
      msg(error ? 'Chưa gửi được: ' + error.message : 'Đã gửi thư đặt lại mật khẩu, mở email để làm tiếp', !error);
    };
    const g = el.querySelector('#mmG'); if (g) g.onclick = googleLogin;
    el.querySelector('#mmF').onsubmit = async e => {
      e.preventDefault(); const f = e.target, b = f.querySelector('.pri'); b.disabled = true; msg('');
      const email = f.email.value.trim(), password = f.pw.value;
      try {
        if (up) {
          const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: (f.name.value || '').trim() || email.split('@')[0] }, emailRedirectTo: REDIRECT } });
          if (error) throw error;
          if (!data.session) msg('Đã tạo tài khoản. Mở email để xác nhận rồi đăng nhập nhé.', true);
        } else {
          const { error } = await sb.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
      } catch (x) {
        const m = String(x.message || x);
        msg(/Invalid login/i.test(m) ? 'Sai email hoặc mật khẩu' : /already registered/i.test(m) ? 'Email này đã có tài khoản, chọn Đăng nhập' : /not confirmed/i.test(m) ? 'Email chưa được xác nhận, mở thư xác nhận trước nhé' : 'Lỗi: ' + m);
      }
      b.disabled = false;
    };
  } else if (state === 'notmember') {
    el.innerHTML = '<div class="box"><h1>Chưa được mời</h1><p>Tài khoản <b>' + escH(info || '') + '</b> chưa có trong sổ. Nhờ người quản lý vào <b>Cài đặt → Thành viên &amp; phân quyền</b> và thêm email này, rồi bấm Thử lại.</p><div class="msg" id="mmMsg"></div><button class="pri" id="mmR">Thử lại</button><button class="sec" id="mmO">Đăng xuất</button></div>';
    el.querySelector('#mmR').onclick = () => checkMember(true);
    el.querySelector('#mmO').onclick = () => sb.auth.signOut();
  } else if (state === 'wait') {
    el.innerHTML = '<div class="box"><h1>Mì &amp; Muối</h1><p>' + (info || 'Đang mở sổ…') + '</p></div>';
  }
}
const escH = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function googleLogin() {
  if (!NATIVE) { await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: REDIRECT } }); return; }
  const { data, error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: REDIRECT, skipBrowserRedirect: true } });
  if (error) { authUI('login', 'Chưa đăng nhập Google được: ' + error.message); return; }
  await Browser.open({ url: data.url, windowName: '_self' });
}
if (NATIVE) {
  App.addListener('appUrlOpen', async ({ url }) => {
    if (!url || !url.startsWith(CFG.scheme + '://')) return;
    try { await Browser.close(); } catch (e) {}
    const u = new URL(url.replace(CFG.scheme + '://', 'https://x/'));
    const code = u.searchParams.get('code');
    const hp = new URLSearchParams(u.hash.slice(1));
    if (code) { const { error } = await sb.auth.exchangeCodeForSession(code); if (error) authUI('login', 'Lỗi đăng nhập: ' + error.message); }
    else if (hp.get('access_token')) await sb.auth.setSession({ access_token: hp.get('access_token'), refresh_token: hp.get('refresh_token') });
  });
  App.addListener('backButton', () => {
    const lb = document.getElementById('lb'); if (lb && !lb.hidden) { lb.hidden = true; return; }
    const v = document.getElementById('veil'); if (v && v.classList.contains('open')) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); if (v.classList.contains('open')) v.classList.remove('open'); return; }
    const p = document.getElementById('play'); if (p && getComputedStyle(p).display !== 'none' && p.offsetParent !== null) return; // trò chơi: dùng nút Giữ để thoát
    if (location.hash && location.hash !== '#hom-nay') { location.hash = 'hom-nay'; return; }
    App.minimizeApp();
  });
}

async function loadMembers() {
  const { data } = await sb.from('members').select('user_id,name,contact,is_owner').order('created_at');
  members = data || [];
}
async function checkMember(retry) {
  if (!session) return;
  const uid = session.user.id;
  let { data } = await sb.from('members').select('user_id,name,contact,is_owner').eq('user_id', uid).maybeSingle();
  if (!data) { const r = await sb.rpc('join_family'); if (r.data) ({ data } = await sb.from('members').select('user_id,name,contact,is_owner').eq('user_id', uid).maybeSingle()); }
  if (!data) { authUI('notmember', session.user.email || session.user.phone); if (retry) { const m = document.getElementById('mmMsg'); if (m) m.textContent = 'Vẫn chưa thấy lời mời cho tài khoản này'; } return; }
  member = data; await loadMembers();
  authUI('hide');
  readyResolve(true);
  if (NATIVE) setupNotifications();
}
let started = false;
sb.auth.onAuthStateChange((ev, s) => {
  const prev = session; session = s;
  if (!s) { if (member) { location.reload(); return; } authUI('login'); return; }
  if (ev === 'PASSWORD_RECOVERY') { const pw = prompt('Mật khẩu mới (ít nhất 6 ký tự):'); if (pw) sb.auth.updateUser({ password: pw }); }
  if (!started || (prev && prev.user.id !== s.user.id)) { started = true; setTimeout(() => checkMember(), 0); }
});
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { if (!session && !member) authUI('wait'); });
else authUI('wait');

/* ---------------- db (giống API db của artifact) ---------------- */
const CK = 'mm-sb-cache';
const cache = new Map();
try { const o = JSON.parse(localStorage.getItem(CK) || '{}'); Object.entries(o).forEach(([k, v]) => cache.set(k, v)); } catch (e) {}
let saveT = 0; const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(CK, JSON.stringify(Object.fromEntries(cache))); } catch (e) {} }, 800); };
const subs = new Set();
const collOf = p => p.split('/')[0], idOf = p => p.slice(p.indexOf('/') + 1);

function snapColl(sub, fromCache) {
  let rows = [...cache.entries()].filter(([p]) => collOf(p) === sub.coll);
  if (sub.order) { const [f, dir] = sub.order; rows.sort((a, b) => { const x = a[1][f], y = b[1][f]; const c = x < y ? -1 : x > y ? 1 : 0; return dir === 'desc' ? -c : c; }); }
  if (sub.limit) rows = rows.slice(0, sub.limit);
  const docs = rows.map(([p, d]) => ({ id: idOf(p), ref: { path: p }, exists: true, data: () => clone(d) }));
  return { docs, size: docs.length, empty: !docs.length, forEach: f => docs.forEach(f), metadata: { fromCache: !!fromCache } };
}
function snapDoc(path, fromCache) {
  const d = cache.get(path);
  return { id: idOf(path), ref: { path }, exists: d !== undefined, data: () => clone(d), metadata: { fromCache: !!fromCache } };
}
function emit(sub, fromCache) { try { sub.cb(sub.coll ? snapColl(sub, fromCache) : snapDoc(sub.path, fromCache)); } catch (e) { console.error(e); } }
let notifyT = 0; const dirty = new Set();
function notify(path) {
  const c = collOf(path);
  subs.forEach(s => { if ((s.coll && s.coll === c) || s.path === path) dirty.add(s); });
  clearTimeout(notifyT); notifyT = setTimeout(() => { const L = [...dirty]; dirty.clear(); L.forEach(s => s.live && emit(s, false)); }, 30);
  persist(); remindSoon(); widgetSoon();
}
async function fetchSub(sub) {
  let q;
  if (sub.coll) {
    q = sb.from('docs').select('path,data').eq('coll', sub.coll);
    if (sub.order) q = q.order('data->>' + sub.order[0], { ascending: sub.order[1] !== 'desc' });
    if (sub.limit) q = q.limit(sub.limit); else q = q.limit(5000);
  } else q = sb.from('docs').select('path,data').eq('path', sub.path);
  const { data, error } = await q;
  if (error) throw error;
  if (sub.coll) {
    const got = new Set(data.map(r => r.path));
    // bỏ những doc đã bị xóa trên máy chủ (chỉ khi lấy hết, không giới hạn)
    if (!sub.limit) [...cache.keys()].forEach(p => { if (collOf(p) === sub.coll && !got.has(p)) cache.delete(p); });
    else { const all = data.map(r => r.data[sub.order[0]]); const min = all.length ? all.reduce((a, b) => a < b ? a : b) : null;
      [...cache.keys()].forEach(p => { if (collOf(p) === sub.coll && !got.has(p) && min != null && cache.get(p)[sub.order[0]] >= min) cache.delete(p); }); }
  } else if (!data.length) cache.delete(sub.path);
  data.forEach(r => cache.set(r.path, r.data));
  persist();
  sub.live = true; emit(sub, false);
}
async function load(sub) {
  for (let i = 0; ; i++) {
    try { await fetchSub(sub); return; } catch (e) { setSync('Mất kết nối, đang thử lại…'); await new Promise(r => setTimeout(r, Math.min(30000, 2000 * (i + 1)))); }
  }
}
function setSync(t) { const s = document.getElementById('sync'); if (s) s.textContent = t; }
let channel = null, chanUp = false;
function ensureChannel() {
  if (channel) return;
  channel = sb.channel('docs-all')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
      if (p.eventType === 'DELETE') { const path = p.old && p.old.path; if (path && cache.has(path)) { cache.delete(path); notify(path); } }
      else if (p.new && p.new.path) { cache.set(p.new.path, p.new.data); notify(p.new.path); }
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'members' }, () => loadMembers())
    .subscribe(st => {
      if (st === 'SUBSCRIBED') { if (chanUp === 'lost') { subs.forEach(s => load(s)); setSync('Đã đồng bộ'); } chanUp = true; }
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { if (chanUp) chanUp = 'lost'; }
    });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && member) subs.forEach(s => load(s)); });

function query(coll, order, limit) {
  return {
    orderBy: (f, dir) => query(coll, [f, dir || 'asc'], limit),
    limit: n => query(coll, order, n),
    onSnapshot(cb, onErr) {
      const sub = { coll, order, limit, cb, onErr, live: false };
      subs.add(sub); ensureChannel();
      if ([...cache.keys()].some(p => collOf(p) === coll)) emit(sub, true);
      load(sub);
      return () => subs.delete(sub);
    }
  };
}
function docRef(path) {
  return {
    id: idOf(path), path,
    onSnapshot(cb, onErr) {
      const sub = { path, cb, onErr, live: false };
      subs.add(sub); ensureChannel();
      if (cache.has(path)) emit(sub, true);
      load(sub);
      return () => subs.delete(sub);
    },
    async get() { const sub = { path, cb() {} }; await fetchSub(sub); return snapDoc(path, false); },
    async set(data) {
      const v = clone(data), old = cache.get(path);
      cache.set(path, v); notify(path);
      const { error } = await sb.from('docs').upsert({ path, data: v });
      if (error) { if (old === undefined) cache.delete(path); else cache.set(path, old); notify(path); throw mapErr(error); }
    },
    async update(patch) {
      const v = clone(patch), old = cache.get(path);
      const { data, error } = await sb.rpc('doc_update', { p_path: path, p_patch: v });
      if (error) throw mapErr(error);
      cache.set(path, data); notify(path);
      void old;
    },
    async delete() {
      const old = cache.get(path);
      cache.delete(path); notify(path);
      const { error } = await sb.from('docs').delete().eq('path', path);
      if (error) { if (old !== undefined) { cache.set(path, old); notify(path); } throw mapErr(error); }
    }
  };
}
const db = { collection: c => query(c), doc: p => docRef(p) };

/* ---------------- user ---------------- */
const nameOf = m => (m && (m.name || (m.contact || '').split('@')[0])) || '';
const user = {
  id: async () => session.user.id,
  isOwner: async () => !!(member && member.is_owner),
  canEdit: async () => !!(member && member.is_owner),
  me: async () => ({ id: session.user.id, name: nameOf(member) }),
  search: async () => { await loadMembers(); return members.map(m => ({ id: m.user_id, name: nameOf(m) })); },
  profiles: async ids => { const o = {}; ids.forEach(i => { const m = members.find(x => x.user_id === i); o[i] = m ? { name: nameOf(m) } : null; }); return o; }
};

/* ---------------- ảnh ---------------- */
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const assets = {
  async upload(blob, opts) {
    const type = (opts && opts.type) || blob.type || 'image/jpeg';
    if (blob.size > 10 * 1024 * 1024) throw err('too_large');
    if (!EXT[type]) throw err('unsupported_type');
    const id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)) + '.' + EXT[type];
    const { error } = await sb.storage.from('photos').upload(id, blob, { contentType: type, upsert: false });
    if (error) throw mapErr(error);
    return { id, url: '/_blob/' + id };
  },
  async url(id) { return signed(id); }
};
const urlCache = new Map();
async function signed(id) {
  const c = urlCache.get(id); if (c && c.exp > Date.now()) return c.url;
  const { data, error } = await sb.storage.from('photos').createSignedUrl(id, 86400);
  if (error) throw error;
  urlCache.set(id, { url: data.signedUrl, exp: Date.now() + 82800e3 });
  return data.signedUrl;
}
function fixImg(img) {
  const s = img.getAttribute('src') || ''; if (!s.startsWith('/_blob/')) return;
  const id = decodeURIComponent(s.slice(7)); img.removeAttribute('src'); img.dataset.blob = id;
  ready.then(() => signed(id)).then(u => { if (img.dataset.blob === id) img.src = u; }).catch(() => { img.alt = 'Không tải được ảnh'; });
}
new MutationObserver(ms => ms.forEach(m => {
  if (m.type === 'attributes') { if (m.target.tagName === 'IMG') fixImg(m.target); return; }
  m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') fixImg(n); else n.querySelectorAll && n.querySelectorAll('img[src^="/_blob/"]').forEach(fixImg); });
})).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });

/* ---------------- đọc ảnh (Claude qua edge function) ---------------- */
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
async function shrinkFor(file) {
  try {
    const bm = await createImageBitmap(file); const s = Math.min(1, 1800 / Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
    c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .88)); return b || file;
  } catch (e) { return file; }
}
const sample = {
  async json(prompt, opts) { return ask(prompt, opts, true); },
  async text(prompt, opts) { return ask(prompt, opts, false); }
};
async function ask(prompt, opts, json) {
  const images = [];
  for (const f of (opts && opts.images) || []) { const b = await shrinkFor(f); images.push({ media_type: b.type || 'image/jpeg', data: await b64(b) }); }
  const { data, error } = await sb.functions.invoke('read-photo', { body: { prompt, images, json } });
  if (error) {
    let code = 'unavailable'; try { const j = await error.context.json(); code = j.code || code; } catch (e) {}
    if (code === 'no_key') throw err('unavailable', 'Chưa cài API key để đọc ảnh');
    throw err(code);
  }
  if (data && data.code) throw err(data.code);
  return json ? data.result : data.text;
}

// chỉ bật nút chụp ảnh khi máy chủ đã có API key
const sampleOk = ready.then(() => sb.functions.invoke('read-photo', { body: { ping: true } })).then(r => (r.data && r.data.ok) ? sample : null, () => null);

/* ---------------- tải file ---------------- */
const downloads = {
  async save({ filename, data, mimeType }) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType || 'application/octet-stream' });
    if (!NATIVE) {
      const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
      return { ok: true };
    }
    const w = await Filesystem.writeFile({ path: filename, data: await b64(blob), directory: Directory.Cache });
    try { await Filesystem.writeFile({ path: 'Mi-Muoi/' + filename, data: await b64(blob), directory: Directory.Documents, recursive: true }); } catch (e) {}
    await Share.share({ title: filename, files: [w.uri] });
    return { ok: true };
  }
};

/* ---------------- đọc tiếng ---------------- */
const tts = NATIVE ? {
  async speak(text, o) { await TextToSpeech.stop().catch(() => {}); await TextToSpeech.speak({ text, lang: (o && o.language) === 'en' ? 'en-US' : 'vi-VN', rate: (o && o.rate) || .9, pitch: 1.15, volume: 1, category: 'playback' }); }
} : null;

/* ---------------- thông báo nhắc ---------------- */
let remT = 0;
function remindSoon() { if (!NATIVE || !member) return; clearTimeout(remT); remT = setTimeout(() => { const me = session.user.id; notifyAssigned(LocalNotifications, cache, me).catch(e => console.warn('giao', e)); scheduleReminders(LocalNotifications, cache, me).catch(e => console.warn('nhắc', e)); }, 3000); }
async function setupNotifications() {
  try {
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    await LocalNotifications.createChannel({ id: 'nhac', name: 'Nhắc việc', description: 'Việc cần làm, lịch, vaccine, cân đo', importance: 4, visibility: 1, vibration: true });
    await LocalNotifications.createChannel({ id: 'baodong', name: 'BÁO ĐỘNG', description: 'Khi người nhà bấm nút báo động', importance: 5, visibility: 1, vibration: true, sound: 'siren.wav', lights: true, lightColor: '#FF0000' });
    await LocalNotifications.createChannel({ id: 'giao', name: 'Việc được giao', description: 'Khi có người giao việc cho bạn', importance: 5, visibility: 1, vibration: true });
    LocalNotifications.addListener('localNotificationActionPerformed', a => { const h = a.notification && a.notification.extra && a.notification.extra.hash; if (h) location.hash = h; });
    remindSoon();
  } catch (e) { console.warn(e); }
}

/* ---------------- thành viên: mời bằng email ---------------- */
const ROLEN = { ql: 'Quản lý', cham: 'Người chăm', xem: 'Chỉ xem' };
async function rolesPanel(sheet) {
  if (sheet.querySelector('#mmInv')) return;
  sheet.querySelectorAll('p').forEach(p => { if (/tài khoản Claude/.test(p.textContent)) p.textContent = 'Mỗi người đăng nhập bằng Google hoặc email của họ. Thêm email của người nhà ở ô bên dưới, họ đăng nhập là vào được sổ. Ở đây bạn chọn họ được làm gì trong app.'; });
  const box = document.createElement('div'); box.id = 'mmInv';
  box.style.cssText = 'margin:0 0 14px;padding:12px;border:1px solid var(--line);border-radius:12px';
  const isAdmin = member.is_owner || (cache.get('meta/roles') || { m: {} }).m?.[session.user.id] === 'ql';
  const draw = async () => {
    let inv = []; if (isAdmin) { const r = await sb.from('invites').select('contact,name,role').order('created_at'); inv = r.data || []; }
    box.innerHTML = '<b>Mời người nhà</b>' + (isAdmin ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><input id="mmIE" type="email" placeholder="Email (Gmail…)" style="flex:2 1 160px"><input id="mmIN" placeholder="Tên (vd: Bà nội)" style="flex:1 1 100px"><select id="mmIR">' + Object.entries(ROLEN).map(([k, v]) => '<option value="' + k + '"' + (k === 'cham' ? ' selected' : '') + '>' + v + '</option>').join('') + '</select><button type="button" class="btn" id="mmIA">Mời</button></div>' : '<div style="color:var(--mute);font-size:14px;margin-top:6px">Chỉ Quản lý mới mời được người mới.</div>') +
      (inv.length ? '<div style="font-size:14px;color:var(--mute);margin-top:4px">Đang chờ đăng nhập:</div>' + inv.map(i => '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0">' + escH((i.name ? i.name + ' · ' : '') + i.contact) + ' <span>' + ROLEN[i.role] + ' <button type="button" class="btn ghost" data-mmdel="' + escH(i.contact) + '" style="padding:2px 8px">✕</button></span></div>').join('') : '') +
      '<div style="margin-top:10px;font-size:14px;color:var(--mute)">Bạn: ' + escH(session.user.email || session.user.phone || '') + ' <button type="button" class="btn ghost" id="mmOut" style="padding:2px 10px;margin-left:6px">Đăng xuất</button></div>';
    const a = box.querySelector('#mmIA'); if (a) a.onclick = async () => {
      const em = box.querySelector('#mmIE').value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { box.querySelector('#mmIE').focus(); return; }
      a.disabled = true; const { error } = await sb.from('invites').upsert({ contact: em, name: box.querySelector('#mmIN').value.trim() || null, role: box.querySelector('#mmIR').value }); a.disabled = false;
      if (error) alert('Chưa mời được: ' + error.message); else draw();
    };
    box.querySelectorAll('[data-mmdel]').forEach(b => b.onclick = async () => { await sb.from('invites').delete().eq('contact', b.dataset.mmdel); draw(); });
    box.querySelector('#mmOut').onclick = () => { if (confirm('Đăng xuất khỏi sổ trên máy này?')) { localStorage.removeItem(CK); sb.auth.signOut(); } };
  };
  const h2 = sheet.querySelector('h2'); (h2 ? h2.nextElementSibling || h2 : sheet.firstChild).after(box);
  draw();
}
new MutationObserver(() => { const s = document.getElementById('sheet'); if (s && s.dataset.k === 'roles' && member) rolesPanel(s); })
  .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-k'] });

/* ---------------- window.claude ---------------- */
const CAPS = { db, user, assets, sample, downloads, tts };
window.claude = {
  native: NATIVE,
  async use(name) {
    await ready;
    if (name === 'sample') return sampleOk;
    return name in CAPS ? CAPS[name] : null;
  }
};

/* ---------------- nút BÁO ĐỘNG (gửi tới mọi tài khoản) ---------------- */
const WHY = ['Sặc / hóc', 'Khó thở', 'Sốt cao', 'Co giật', 'Bị ngã', 'Bỏng', 'Khác'];
const acss = `
#mmAlarmBtn{color:#fff;background:#b3001b;border-color:#b3001b;font-weight:800;font-size:13px;padding:0 10px;width:auto;letter-spacing:.3px}
#mmAlarm{position:fixed;inset:0;z-index:99998;background:#b3001b;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;font:17px/1.4 system-ui,sans-serif;animation:mmPulse 1s infinite}
@keyframes mmPulse{50%{background:#7a0012}}
#mmAlarm h1{font-size:34px;margin:0 0 8px}#mmAlarm .who{font-size:22px;margin:0 0 6px}#mmAlarm .meta{opacity:.85;margin:0 0 20px}
#mmAlarm button,#mmAlarm a{display:block;width:100%;max-width:340px;box-sizing:border-box;font:inherit;font-weight:700;border-radius:14px;padding:14px;margin:6px auto;border:0;text-decoration:none;text-align:center}
#mmAlarm .w{background:#fff;color:#b3001b}#mmAlarm .g{background:transparent;color:#fff;border:2px solid #fff}
#mmAlarm .acks{margin-top:14px;font-size:15px;opacity:.95}
#mmAsk{position:fixed;inset:0;z-index:99997;background:#0008;display:flex;align-items:flex-end;justify-content:center;font:16px/1.4 system-ui,sans-serif}
#mmAsk .bx{background:light-dark(#fff,#16241f);color:light-dark(#222,#eee);width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:18px}
#mmAsk h2{margin:0 0 10px;color:#b3001b}#mmAsk .row{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
#mmAsk .row button{font:inherit;border:1px solid #b3001b55;background:transparent;color:inherit;border-radius:999px;padding:8px 14px}
#mmAsk .row button.on{background:#b3001b;color:#fff;border-color:#b3001b}
#mmAsk .go{width:100%;font:inherit;font-weight:800;font-size:19px;background:#b3001b;color:#fff;border:0;border-radius:14px;padding:16px;margin:4px 0 8px}
#mmAsk .no{width:100%;font:inherit;background:transparent;border:0;color:inherit;opacity:.7;padding:8px}
`;
let shownAlarm = null, siren = null;
function sirenOn() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; g.gain.value = .25; o.connect(g).connect(ac.destination); o.start();
    let up = true; const iv = setInterval(() => { o.frequency.linearRampToValueAtTime(up ? 1250 : 650, ac.currentTime + .45); up = !up; }, 450);
    siren = { stop() { clearInterval(iv); try { o.stop(); ac.close(); } catch (e) {} } };
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([600, 300, 600, 300, 600, 300, 600]); } catch (e) {}
}
function sirenOff() { if (siren) siren.stop(); siren = null; try { navigator.vibrate && navigator.vibrate(0); } catch (e) {} }
const pnm = id => { const m = members.find(x => x.user_id === id); return m ? nameOf(m) : 'Một người'; };
const bName = b => { const n = (cache.get('meta/profile') || {}).names || {}; return b === 'mi' ? (n.mi || 'Mì') : b === 'muoi' ? (n.muoi || 'Muối') : 'Cả hai bé'; };
function alarmScreen(id, a, mine) {
  let el = document.getElementById('mmAlarm');
  if (!el) { el = document.createElement('div'); el.id = 'mmAlarm'; document.body.appendChild(el); }
  const ack = Object.keys(a.ack || {}).filter(u => u !== a.by).map(pnm);
  const tel = ((cache.get('meta/profile') || {}).contacts || '').match?.(/(\+?\d[\d .]{7,}\d)/);
  el.innerHTML = '<h1>🚨 BÁO ĐỘNG</h1><div class="who">' + escH(bName(a.b)) + (a.why ? ' · ' + escH(a.why) : '') + '</div>' +
    '<div class="meta">' + (mine ? 'Bạn vừa gửi' : escH(a.byName || pnm(a.by)) + ' gửi') + ' lúc ' + new Date(a.t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
    (mine ? '' : '<button class="w" id="mmAck">Tôi đã nhận, đang tới</button>') +
    '<button class="w" id="mmAid">Mở hướng dẫn Sơ cứu</button>' +
    '<a class="g" href="tel:115">Gọi cấp cứu 115</a>' + (tel ? '<a class="g" href="tel:' + tel[1].replace(/[ .]/g, '') + '">Gọi ' + escH(tel[1]) + '</a>' : '') +
    (mine ? '<button class="g" id="mmEnd">Đã ổn, tắt báo động</button>' : '<button class="g" id="mmHide">Ẩn màn hình này</button>') +
    '<div class="acks">' + (ack.length ? '✓ Đã nhận: ' + escH(ack.join(', ')) : 'Chưa ai xác nhận') + '</div>';
  const close = () => { sirenOff(); el.remove(); };
  const q = s => el.querySelector(s);
  if (q('#mmAck')) q('#mmAck').onclick = async () => { sirenOff(); q('#mmAck').disabled = true; await docRef('alert/' + id).update({ ack: { [session.user.id]: Date.now() } }).catch(() => {}); };
  q('#mmAid').onclick = () => { close(); document.getElementById('aidBtn')?.click(); };
  if (q('#mmEnd')) q('#mmEnd').onclick = async () => { close(); await docRef('alert/' + id).update({ end: Date.now() }).catch(() => {}); };
  if (q('#mmHide')) q('#mmHide').onclick = () => { localStorage.setItem('mm-alarm-hid-' + id, '1'); close(); };
}
function checkAlarms() {
  if (!member) return;
  const me = session.user.id, now = Date.now();
  const L = [...cache.entries()].filter(([p, a]) => p.startsWith('alert/') && a && !a.end && now - a.t < 30 * 60e3).sort((x, y) => y[1].t - x[1].t);
  const top = L[0];
  if (!top) { if (shownAlarm) { sirenOff(); document.getElementById('mmAlarm')?.remove(); shownAlarm = null; } return; }
  const [p, a] = top, id = p.slice(6), mine = a.by === me;
  if (!mine && localStorage.getItem('mm-alarm-hid-' + id)) return;
  const fresh = shownAlarm !== id; shownAlarm = id;
  alarmScreen(id, a, mine);
  if (fresh && !mine && !(a.ack || {})[me]) {
    sirenOn();
    if (NATIVE) LocalNotifications.schedule({ notifications: [{ id: 999000 + (Math.abs([...id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 0)) % 900), title: '🚨 BÁO ĐỘNG: ' + bName(a.b), body: (a.why ? a.why + ' · ' : '') + (a.byName || pnm(a.by)) + ' cần giúp ngay', channelId: 'baodong', smallIcon: 'ic_stat_notify', extra: { hash: '#suc-khoe' }, ongoing: false, autoCancel: true }] }).catch(() => {});
  }
}
function alarmAsk() {
  if (document.getElementById('mmAsk')) return;
  const el = document.createElement('div'); el.id = 'mmAsk'; let b = 'both', why = '';
  el.innerHTML = '<div class="bx"><h2>🚨 Báo động cho cả nhà</h2><div style="margin:0 0 6px">Bé nào?</div><div class="row" id="mmAB">' +
    [['mi', bName('mi')], ['muoi', bName('muoi')], ['both', 'Cả hai']].map(([k, v]) => '<button data-b="' + k + '"' + (k === b ? ' class="on"' : '') + '>' + escH(v) + '</button>').join('') +
    '</div><div style="margin:0 0 6px">Chuyện gì? (không bắt buộc)</div><div class="row" id="mmAW">' + WHY.map(w => '<button data-w="' + escH(w) + '">' + escH(w) + '</button>').join('') + '</div>' +
    '<button class="go" id="mmGo">GỬI BÁO ĐỘNG</button><button class="no" id="mmNo">Hủy</button></div>';
  document.body.appendChild(el);
  el.onclick = e => {
    const t = e.target;
    if (t === el || t.id === 'mmNo') { el.remove(); return; }
    if (t.dataset.b) { b = t.dataset.b; el.querySelectorAll('[data-b]').forEach(x => x.classList.toggle('on', x === t)); }
    if (t.dataset.w) { why = why === t.dataset.w ? '' : t.dataset.w; el.querySelectorAll('[data-w]').forEach(x => x.classList.toggle('on', x.dataset.w === why)); }
    if (t.id === 'mmGo') {
      t.disabled = true; t.textContent = 'Đang gửi…';
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const a = { t: Date.now(), by: session.user.id, byName: nameOf(member), b, why, ack: { [session.user.id]: Date.now() } };
      docRef('alert/' + id).set(a).then(() => { el.remove(); }, () => { t.disabled = false; t.textContent = 'Chưa gửi được, bấm lại'; });
    }
  };
}
function alarmButton() {
  if (document.getElementById('mmAlarmBtn')) return;
  const aid = document.getElementById('aidBtn'); if (!aid) return;
  if (!document.getElementById('mmACss')) { const s = document.createElement('style'); s.id = 'mmACss'; s.textContent = acss; document.head.appendChild(s); }
  const b = document.createElement('button'); b.type = 'button'; b.className = 'bell'; b.id = 'mmAlarmBtn'; b.title = 'Báo động cho cả nhà'; b.setAttribute('aria-label', 'Báo động cho cả nhà'); b.textContent = 'SOS';
  b.onclick = alarmAsk; aid.before(b);
}
ready.then(() => {
  alarmButton(); subs.add({ coll: 'alert', cb: checkAlarms, live: true });
  load({ coll: 'alert', order: ['t', 'desc'], limit: 20, cb: checkAlarms, live: true });
  setInterval(checkAlarms, 60e3);
});

/* ---------------- giao diện riêng cho app (không đổi bản artifact) ---------------- */
const ucss = `
header{padding-top:calc(14px + max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px)))!important}
body::before{content:'';position:fixed;top:0;left:0;right:0;height:max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px));background:var(--head,#7fd8b8);z-index:99990;pointer-events:none}
.top{align-items:center!important}
.top h1{white-space:nowrap;font-size:clamp(26px,7.4vw,52px)!important;line-height:1.1}
#sync,#acct{display:none}
header.mm-off #sync{display:inline-block;background:#d1495b;color:#fff;border-radius:99px;padding:2px 10px;opacity:1;margin-top:4px}
#mmAlarmBtn{width:44px!important;padding:0!important;font-size:12px!important;letter-spacing:0!important}
#mmAcct{margin:0 0 14px;padding:10px 12px;border:1px solid var(--line);border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px}
#mmAcct b{display:block;font-size:15px}
`;
function uiPatch() {
  if (!document.getElementById('mmUiCss')) { const s = document.createElement('style'); s.id = 'mmUiCss'; s.textContent = ucss; document.head.appendChild(s); }
  const b = document.getElementById('mmAlarmBtn'); if (b && b.textContent !== 'SOS') b.textContent = 'SOS';
  const sy = document.getElementById('sync'), hd = document.querySelector('header');
  if (sy && hd) {
    const upd = () => hd.classList.toggle('mm-off', !/Đã đồng bộ|Đang đồng bộ|Đang kết nối/.test(sy.textContent));
    new MutationObserver(upd).observe(sy, { childList: true, characterData: true, subtree: true }); upd();
  }
}
function acctBox(sheet) {
  if (sheet.querySelector('#mmAcct')) return;
  const sy = (document.getElementById('sync') || {}).textContent || '';
  const ac = ((document.getElementById('acct') || {}).textContent || '').replace(/^\s*·\s*/, '');
  const d = document.createElement('div'); d.id = 'mmAcct';
  d.innerHTML = '<div><b>' + escH(ac || nameOf(member)) + '</b>' + escH((session.user.email || '') + ' · ' + sy) + '</div><button type="button" class="btn ghost" id="mmOut2">Đăng xuất</button>';
  d.querySelector('#mmOut2').onclick = () => { if (confirm('Đăng xuất khỏi sổ trên máy này?')) { localStorage.removeItem(CK); sb.auth.signOut(); } };
  const h2 = sheet.querySelector('h2'); if (h2) h2.after(d); else sheet.prepend(d);
}
new MutationObserver(() => { const s = document.getElementById('sheet'); if (s && s.dataset.k === 'set' && member) acctBox(s); })
  .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-k'] });
ready.then(() => setTimeout(uiPatch, 0));

/* ---------------- widget màn hình chính (Android) ---------------- */
const MMWidget = NATIVE ? registerPlugin('MMWidget') : null;
let widT = 0;
function widgetSoon() { if (!MMWidget) return; clearTimeout(widT); widT = setTimeout(() => { try { MMWidget.update(widgetData(cache)).catch(() => {}); } catch (e) { console.warn('widget', e); } }, 1500); }
window.mmKidLock = on => { if (MMWidget) MMWidget.kidLock({ on: !!on }).catch(() => {}); };
if (MMWidget) { setInterval(widgetSoon, 60000); document.addEventListener('visibilitychange', widgetSoon); ready.then(widgetSoon); }

/* ---------------- thông báo đẩy Firebase (khi app tắt) ---------------- */
let pushDone = false;
async function setupPush() {
  if (!NATIVE || pushDone || !session) return; pushDone = true;
  try {
    const f = await MMWidget.hasFirebase(); if (!f || !f.ok) return;   // chưa build kèm google-services.json
    PushNotifications.addListener('registration', async t => { try { await sb.rpc('save_push_token', { p_token: t.value, p_platform: 'android' }); } catch (e) { console.warn('push token', e); } });
    PushNotifications.addListener('registrationError', e => console.warn('push reg', e));
    PushNotifications.addListener('pushNotificationActionPerformed', a => { const h = a.notification && a.notification.data && a.notification.data.hash; if (h) location.hash = h; });
    let st = await PushNotifications.checkPermissions();
    if (st.receive === 'prompt' || st.receive === 'prompt-with-rationale') st = await PushNotifications.requestPermissions();
    if (st.receive === 'granted') await PushNotifications.register();
  } catch (e) { console.warn('push', e); pushDone = false; }
}
if (NATIVE) ready.then(() => setTimeout(setupPush, 2500));
