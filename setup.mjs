import { tg } from "../lib/run.mjs"
export default async (req) => {
  const secret = process.env.WEBHOOK_SECRET
  if (!secret || new URL(req.url).searchParams.get("key") !== secret) return new Response("no", { status: 403 })
  return Response.json(await tg("setWebhook", { url: process.env.URL + "/bot", secret_token: secret, max_connections: 1,
    allowed_updates: ["message", "callback_query", "pre_checkout_query"] }))
}
export const config = { path: "/setup" }
