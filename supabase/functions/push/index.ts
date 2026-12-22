// Gửi thông báo đẩy (FCM) cho app Mì Muối khi app đang tắt:
//  - BÁO ĐỘNG (alert/*) tới mọi máy trừ người bấm
//  - được giao việc (todo/* đổi người làm) tới người được giao
//  - nội dung bảng Hôm nay cho widget (days/<hôm nay>, meta/profile, hoặc lượt làm mới 15 phút)
// Secret cần có: FCM_SERVICE_ACCOUNT (JSON service account Firebase). Khóa gọi hook nằm trong bảng public.mm_secrets (k='hook').
import { createClient } from "npm:@supabase/supabase-js@2";
import { widgetData } from "./widget.js";

const VN = 420;
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

let HOOK: string | null = null;
let SA: { client_email: string; private_key: string; project_id: string } | null = null;
let tok: { v: string; exp: number } | null = null;
const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const u = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b as ArrayBuffer);
  let s = ""; u.forEach((c) => s += String.fromCharCode(c));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function accessToken() {
  if (tok && tok.exp > Date.now() + 60000) return tok.v;
  if (!SA) SA = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT") || "null");
  if (!SA) throw new Error("no_fcm_service_account");
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64u(JSON.stringify({ iss: SA.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = SA.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + claim));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + claim + "." + b64u(sig) }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error("oauth_failed " + JSON.stringify(j).slice(0, 200));
  tok = { v: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return tok.v;
}

async function send(tokens: string[], message: Record<string, unknown>) {
  if (!tokens.length) return 0;
  const at = await accessToken();
  let ok = 0;
  await Promise.all(tokens.map(async (t) => {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${SA!.project_id}/messages:send`, {
      method: "POST", headers: { Authorization: "Bearer " + at, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { ...message, token: t } }),
    });
    if (r.ok) { ok++; return; }
    const e = await r.text();
    if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT.*registration/i.test(e)) await sb.from("push_tokens").delete().eq("token", t);
    else console.warn("fcm", r.status, e.slice(0, 200));
  }));
  return ok;
}

async function tokensOf(filter?: (u: string) => boolean) {
  const { data } = await sb.from("push_tokens").select("token,user_id");
  return (data || []).filter((r) => !filter || filter(r.user_id)).map((r) => r.token);
}
const vnToday = () => { const d = new Date(Date.now() + VN * 60000); return d.toISOString().slice(0, 10); };
async function memberName(uid?: string) {
  if (!uid) return "Một người";
  const { data } = await sb.from("members").select("name,contact").eq("user_id", uid).maybeSingle();
  return (data && (data.name || String(data.contact || "").split("@")[0])) || "Một người";
}
async function getDoc(path: string) { const { data } = await sb.from("docs").select("data").eq("path", path).maybeSingle(); return data?.data; }

async function pushWidget() {
  const d = vnToday();
  const cache = new Map<string, unknown>();
  const [prof, day] = await Promise.all([getDoc("meta/profile"), getDoc("days/" + d)]);
  if (prof) cache.set("meta/profile", prof);
  if (day) cache.set("days/" + d, day);
  const w: Record<string, unknown> = widgetData(cache, VN);
  // FCM chỉ nhận tối đa 4096 byte: quá cỡ thì bỏ hai đoạn HTML của bản app cũ
  if (new TextEncoder().encode(JSON.stringify(w)).length > 3900) { delete w.mi; delete w.muoi; }
  return send(await tokensOf(), { data: { type: "widget", payload: JSON.stringify(w) }, android: { priority: "high" } });
}

Deno.serve(async (req) => {
  if (!HOOK) { const { data } = await sb.from("mm_secrets").select("v").eq("k", "hook").maybeSingle(); HOOK = data?.v || null; }
  if (!HOOK || req.headers.get("x-mm-hook") !== HOOK) return json({ code: "forbidden" }, 403);
  let b: { type?: string; path?: string; old?: any; new?: any };
  try { b = await req.json(); } catch { return json({ code: "bad_request" }, 400); }
  try {
    if (b.type === "tick") return json({ widget: await pushWidget() });
    if (b.type === "selftest") { await accessToken(); return json({ ok: true, project: SA!.project_id }); }
    const p = String(b.path || ""), n = b.new || null, o = b.old || null;
    const out: Record<string, number> = {};
    if (p.startsWith("alert/") && n && !o && !n.end) {
      const prof: any = (await getDoc("meta/profile")) || {};
      const names = prof.names || {};
      const baby = n.b === "mi" ? (names.mi || "Mì") : n.b === "muoi" ? (names.muoi || "Muối") : "";
      const who = n.byName || await memberName(n.by);
      out.alert = await send(await tokensOf((u) => u !== n.by), {
        notification: { title: "🚨 BÁO ĐỘNG", body: [who, n.why, baby].filter(Boolean).join(" · ") },
        data: { type: "alert", hash: "#hom-nay" },
        android: { priority: "high", notification: { channel_id: "baodong", sound: "siren", icon: "ic_stat_notify", default_vibrate_timings: true, visibility: "PUBLIC" } },
      });
    }
    if (p.startsWith("todo/") && n && n.who && !String(n.who).startsWith("n:") && !n.done && (!o || o.who !== n.who) && n.who !== n.by) {
      const due = n.due ? " · hạn " + n.due.slice(8, 10) + "/" + n.due.slice(5, 7) + (n.dueT ? " " + n.dueT : "") : "";
      out.todo = await send(await tokensOf((u) => u === n.who), {
        notification: { title: (n.urg ? "GẤP · " : "") + "Bạn được giao việc", body: String(n.title || "") + due },
        data: { type: "todo", hash: "#lich" },
        android: { priority: "high", notification: { channel_id: "giao", icon: "ic_stat_notify" } },
      });
    }
    if (p === "days/" + vnToday() || p === "meta/profile") out.widget = await pushWidget();
    return json(out);
  } catch (e) {
    console.error(e);
    return json({ code: "error", message: String((e as Error).message || e).slice(0, 200) }, 500);
  }
});
