import { makeBot, secret } from "../lib/runtime.mjs"

export default async (req) => {
  if (req.headers.get("x-telegram-bot-api-secret-token") !== secret()) return new Response("forbidden", { status: 403 })
  const update = await req.json()
  const bot = makeBot()
  try {
    if (update.pre_checkout_query) await bot.onPreCheckout(update.pre_checkout_query)
    else if (update.callback_query) await bot.onCallback(update.callback_query)
    else if (update.message) await bot.onMessage(update.message)
    await bot.remind()
  } catch (e) {
    console.error(e)
    await bot.send(bot.ADMIN, "Ошибка бота: " + String(e?.message || e).slice(0, 1000))
  }
  return new Response("ok")
}
export const config = { path: "/telegram" }
