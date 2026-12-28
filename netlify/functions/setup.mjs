import { tg, token, secret, siteUrl } from "../lib/runtime.mjs"

// Откройте /setup один раз: подключает Telegram к этому сайту
export default async () => {
  if (!token()) return new Response("Сначала добавьте переменную BOT_TOKEN в Netlify и передеплойте сайт.", { status: 500 })
  const r = await tg("setWebhook", {
    url: siteUrl() + "/telegram", secret_token: secret(), max_connections: 1,
    allowed_updates: ["message", "callback_query", "pre_checkout_query"],
  })
  return new Response(r.ok ? "Готово: бот подключён к Netlify." : "Ошибка Telegram: " + r.description, { status: r.ok ? 200 : 500 })
}
export const config = { path: "/setup" }
