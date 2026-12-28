import { getStore } from "@netlify/blobs"
import app from "./app.mjs"

const tg = async (method, body) => (await fetch("https://api.telegram.org/bot" + process.env.BOT_TOKEN + "/" + method,
  { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json()
const Api = new Proxy({}, { get: (_, method) => (body) => tg(method, body) })
const HTTP = { get: async ({ url, headers }) => {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) })
  const text = await r.text()
  let data = text
  try { data = JSON.parse(text) } catch {}
  return { ok: r.ok, status: r.status, data }
} }
const Webapp = { getUrl: (name, o) => {
  const u = new URL("/api", process.env.URL)
  for (const [k, v] of Object.entries(o?.params || {})) u.searchParams.set(k, v)
  return u.toString()
} }

// запросы выполняются по очереди, чтобы два заказа не затёрли друг друга
async function locked(store, fn) {
  const until = Date.now() + 20000
  while (!(await store.set("_lock", String(Date.now()), { onlyIfNew: true })).modified) {
    const at = Number(await store.get("_lock"))
    if (at && Date.now() - at > 70000) await store.delete("_lock")
    if (Date.now() > until) throw new Error("Сервер занят, повторите")
    await new Promise((r) => setTimeout(r, 200))
  }
  try { return await fn() } finally { await store.delete("_lock") }
}

export async function run(update, params) {
  const store = getStore({ name: "lenostar", consistency: "strong" })
  const db = { bot: {
    get: async (k, d) => (await store.get(k, { type: "json" })) ?? d,
    set: async (k, v) => { await store.setJSON(k, v) }
  } }
  let out = { ok: true }
  const res = { set() { return this }, json(v) { out = v } }
  await locked(store, () => app(db, Api, HTTP, Webapp, update, params, {}, res, process))
  return out
}
export { tg }
