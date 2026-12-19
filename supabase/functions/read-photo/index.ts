// Đọc ảnh (bảng ghi, hóa đơn) bằng Claude cho Sổ tay Mì Muối.
// Secret cần có: ANTHROPIC_API_KEY (Dashboard > Edge Functions > Secrets).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const out = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(t); } catch { /* tìm khối JSON đầu tiên */ }
  const s = t.search(/[\[{]/);
  const e = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1));
  throw new Error("invalid_json");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return out({ code: "no_key" }, 503);

  // chỉ thành viên trong sổ mới dùng được
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: ok } = await sb.rpc("is_member");
  if (!ok) return out({ code: "forbidden" }, 403);

  let body: { prompt?: string; images?: { media_type: string; data: string }[]; json?: boolean; ping?: boolean };
  try { body = await req.json(); } catch { return out({ code: "bad_request" }, 400); }
  if (body.ping) return out({ ok: true });
  const prompt = String(body.prompt ?? "");
  const images = (body.images ?? []).slice(0, 4);
  if (!prompt) return out({ code: "bad_request" }, 400);

  const client = new Anthropic({ apiKey: key });
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...images.map((im) => ({
      type: "image" as const,
      source: { type: "base64" as const, media_type: im.media_type as "image/jpeg", data: im.data },
    })),
    { type: "text" as const, text: prompt + (body.json !== false ? "\n\nTrả lời CHỈ bằng một đối tượng JSON hợp lệ, không thêm chữ nào khác." : "") },
  ];
  try {
    const r = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "medium" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content }],
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    if (r.stop_reason === "refusal") return out({ code: "refused" }, 422);
    const text = r.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    if (body.json === false) return out({ text });
    try { return out({ result: parseJson(text) }); } catch { return out({ code: "invalid_json" }, 422); }
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return out({ code: "bad_key" }, 503);
    if (e instanceof Anthropic.RateLimitError) return out({ code: "rate_limited" }, 429);
    if (e instanceof Anthropic.BadRequestError) return out({ code: "bad_request", message: e.message }, 400);
    if (e instanceof Anthropic.APIError) return out({ code: "unavailable", status: e.status }, 502);
    return out({ code: "unavailable" }, 502);
  }
});
