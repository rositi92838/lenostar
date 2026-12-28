import { run } from "../lib/run.mjs"
export default async (req) => {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return new Response("no", { status: 403 })
  await run(await req.json())
  return new Response("ok")
}
export const config = { path: "/bot" }
