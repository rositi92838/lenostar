import { makeBot } from "../lib/runtime.mjs"

export default async (req) => {
  const headers = new Headers({ "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Cache-Control": "no-store" })
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers })
  const query = Object.fromEntries(new URL(req.url).searchParams)
  let body = {}
  if (req.method === "POST") {
    const text = await req.text()
    try { body = JSON.parse(text) } catch { body = Object.fromEntries(new URLSearchParams(text)) }
  }
  const params = { ...body, ...query }
  let out
  const res = { set(k, v) { headers.set(k, v); return res }, json(v) { out = v } }
  await makeBot().apiRequest({ params, request: { query, body, params }, res })
  return Response.json(out, { headers })
}
export const config = { path: "/api" }
