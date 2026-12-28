import { run } from "../lib/run.mjs"
export default async (req) => {
  let out
  try { out = await run(null, Object.fromEntries(new URL(req.url).searchParams)) }
  catch (e) { out = { error: String(e.message || e).slice(0, 300) } }
  return Response.json(out, { headers: { "Cache-Control": "no-store" } })
}
export const config = { path: "/api" }
