import { getStore } from "@netlify/blobs"
import { createHash } from "node:crypto"
import { createBot } from "./bot.mjs"

export const token = () => process.env.BOT_TOKEN
export const secret = () => createHash("sha256").update("hook:" + token()).digest("hex")
export const siteUrl = () => process.env.URL

export async function tg(method, body = {}) {
  const r = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  })
  return r.json()
}

export function makeBot() {
  const store = getStore({ name: "lenostar", consistency: "strong" })
  const db = { bot: {
    get: async (k, d) => (await store.get(String(k), { type: "json" })) ?? d,
    set: async (k, v) => (v == null ? store.delete(String(k)) : store.setJSON(String(k), v)),
  } }
  const Api = new Proxy({}, { get: (_, method) => (body) => tg(method, body) })
  const HTTP = { get: async ({ url, headers }) => {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
    const text = await r.text()
    let data = text
    try { data = JSON.parse(text) } catch {}
    return { ok: r.ok, status: r.status, data }
  } }
  const Webapp = { getUrl: (name, opt) => {
    const q = opt?.params ? "?" + new URLSearchParams(opt.params) : ""
    return `${siteUrl()}/${name}${q}`
  } }
  return createBot({ db, Api, HTTP, Webapp, process })
}
