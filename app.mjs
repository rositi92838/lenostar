export default async function app(db, Api, HTTP, Webapp, update, params, request, res, process) {


// LenoStar: один код для /start, *, /handle_message, /handle_callback_query
const ADMIN = 8236264311            // ваш числовой ID (бот покажет его по команде /id)
const CARD = "4441 1111 6960 7565"            // номер вашей карты
const CARD_OWNER = "Ростислав Г."      // имя получателя
const SUPPORT = "@LenorGarant"
const REVIEWS = "https://t.me/lenostar_reviews"
const CHANNEL = ""         // @канал обязательной подписки (бот должен быть админом), можно пусто
const REVIEW_CHANNEL = "@lenostar_reviews"  // бот должен быть админом этого канала
const REVIEW_CHECK = false  // true = отзыв сначала приходит вам на проверку
const BOT_LINK = ""         // https://t.me/ваш_бот — кнопка под отзывом
const RATE = 0.824          // грн за 1 звезду
const PACKS = [50, 100, 200, 500]
const PREMIUM = { 1: 169, 3: 599, 6: 850, 12: 1499 }  // ваши цены в грн, 0 = скрыто
const PREMIUM_XTR = { 3: 0, 6: 0, 12: 0 }  // цена Premium в звёздах, 0 = оплата звёздами скрыта
const CRYPTO = "UQBaqY5KQVW6iMNlQ_G0FucDrkU4Bix3qAzAr5lWgZ8zrO3C"  // TON-кошелёк
const GRAM_UAH = 32.5      // ваш курс: грн за 1 GRAM, 0 = GRAM скрыт
const USDT_UAH = 45        // ваш курс: сколько грн за 1 USDT, 0 = крипта скрыта
const CRYPTO_RAW = "0:5aa98e4a4155ba88c36543f1b416e703ae4538062c77a80cc0af9956819f33ac"  // тот же кошелёк; меняете CRYPTO — меняйте и это
const USDT_MASTER = "0:b113a994b5024a16719f69139328eb759596c38a25f59028b146fecdc3621dfe"  // настоящий USDT в сети TON
const TONAPI_KEY = ""      // необязательно, ключ с tonconsole.com
const MIN = 50, MAX = 100000

const WEBAPP = process.env.URL + "/"
const kb = async (id) => {
  const u = await load(id), s = await stats(), h = []
  for (const num of (u.hist || []).slice().reverse()) {
    const o = await get("o_" + num, null)
    if (o) h.push([o.n, o.kind, o.qty, o.price, o.date, o.status])
  }
  const d = { i: id, n: u.name || "", r: u.reg, s: u.stars, m: u.months, h: h, a: s.feed || [] }
  if (id === ADMIN) d.x = await adminData(s)
  if (await isSeller(id)) { d.sp = await sellerList(); d.ss = await sellerStats() }
  let live = ""
  try {
    const rnd = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
    if (!u.key) { u.key = rnd(); await save(id, u) }
    live = "#u=" + id + "&t=" + u.key + "&api=" + encodeURIComponent(Webapp.getUrl("api"))
    if (id === ADMIN) {
      let key = await get("akey", "")
      if (!key) { key = rnd(); await set("akey", key) }
      live += "&k=" + key
    }
  } catch (e) {}
  return { resize_keyboard: true, keyboard: [[{ text: "✨ Открыть магазин", web_app: { url: WEBAPP + "?cur=" + (u.cur || "") + "&d=" + encodeURIComponent(JSON.stringify(d)) + live } }]] }
}

// monobank: токен хранится только в переменной MONO_TOKEN, не в коде
const MONO_KEY = ""
let monoNote = ""
async function monoCheck(num, id, u) {
  const o = await get("o_" + num, null)
  if (!o || o.uid !== id || (o.status !== "new" && o.status !== "review") || o.coin || !o.ts) return false
  const token = process.env.MONO_TOKEN || MONO_KEY
  if (!token) return false
  const now = Math.floor(Date.now() / 1000)
  let c = await get("mono", { at: 0, list: [], used: [] })
  if (now - c.at >= 61) {
    c.at = now
    try {
      const r = await HTTP.get({ url: "https://api.monobank.ua/personal/statement/" + (await get("monoacc", "0")) + "/" + (now - 86400), headers: { "X-Token": token } })
      let data = r && r.data !== undefined ? r.data : r
      if (typeof data === "string") data = JSON.parse(data)
      if (!Array.isArray(data)) throw new Error((data && data.errorDescription) || "непонятный ответ банка")
      c.list = data.filter((t) => t.amount > 0 && t.currencyCode === 980).slice(0, 100).map((t) => [t.id, t.time, t.amount])
      c.err = ""
    } catch (e) {
      c.err = String((e && e.message) || e).slice(0, 150)
      await send(ADMIN, "⚠️ monobank не отдаёт выписку: " + c.err)
    }
    await set("mono", c)
  }
  if (c.err) { monoNote = "Не удалось проверить банк. Отправьте чек в чат с ботом."; return null }
  monoNote = "Платёж на " + o.pay + " грн пока не найден. Если вы перевели, подождите 1–2 минуты или отправьте чек в чат."
  const s = await stats()
  // две неоплаченные заявки с одной суммой: решает админ вручную
  for (const other of (s.open || []).concat(s.review)) {
    if (other === num) continue
    const x = await get("o_" + other, null)
    if (x && x.pay === o.pay && !x.coin && (x.status === "review" || (x.status === "new" && now - x.ts < 3600))) { monoNote = "Эту сумму проверит администратор. Отправьте чек в чат с ботом."; return false }
  }
  const hit = c.list.find((t) => t[2] === Math.round(Number(o.pay) * 100) && t[1] >= o.ts - 1800 && !c.used.includes(t[0]))
  if (!hit) return false
  c.used = c.used.concat(hit[0]).slice(-200)
  await set("mono", c)
  o.status = "review"
  await set("o_" + num, o)
  s.review = s.review.filter((x) => x !== num).concat(num)
  await set("stats", s)
  u.state = null
  await save(id, u)
  await adminCallback("adm:paid:" + num)
  return true
}

// /mono: показывает админу, что отвечает банк (токен не выводится)
async function monoDiag() {
  const env = typeof process !== "undefined" && process.env && process.env.MONO_TOKEN
  const token = env || MONO_KEY
  const out = ["🔍 Проверка monobank", "Токен: " + (env ? "из переменной MONO_TOKEN" : token ? "из кода (MONO_KEY)" : "НЕ ЗАДАН")]
  if (!token) return send(ADMIN, out.join("\n"))
  const ask = async (path) => {
    try {
      const r = await HTTP.get({ url: "https://api.monobank.ua/personal/" + path, headers: { "X-Token": token } })
      let data = r && r.data !== undefined ? r.data : r
      if (typeof data === "string") { try { data = JSON.parse(data) } catch (e) {} }
      return { status: (r && r.status) || "?", data: data }
    } catch (e) { return { status: "сбой запроса", data: { errorDescription: String((e && e.message) || e).slice(0, 150) } } }
  }
  const why = (r) => "HTTP " + r.status + ": " + String((r.data && r.data.errorDescription) || r.data).slice(0, 150)
  const info = await ask("client-info")
  if (info.data && Array.isArray(info.data.accounts)) {
    const last = CARD.replace(/\s/g, "").slice(-4)
    const acc = info.data.accounts.find((a) => (a.maskedPan || []).some((p) => p.endsWith(last)))
    out.push(acc ? "Карта *" + last + " найдена (" + acc.type + ", валюта " + acc.currencyCode + ")" : "❌ Карты *" + last + " нет у владельца этого токена")
    if (acc) await set("monoacc", acc.id)
  } else out.push("Счета: " + why(info))
  const now = Math.floor(Date.now() / 1000)
  const st = await ask("statement/" + (await get("monoacc", "0")) + "/" + (now - 7 * 86400))
  let rows = []
  if (Array.isArray(st.data)) {
    // время по Киеву: летнее с последнего воскресенья марта по последнее воскресенье октября
    const sunday = (y, m) => Date.UTC(y, m, 31 - new Date(Date.UTC(y, m, 31)).getUTCDay(), 1)
    const kyiv = (sec) => {
      const t = sec * 1000, y = new Date(t).getUTCFullYear()
      const d = new Date(t + (t >= sunday(y, 2) && t < sunday(y, 9) ? 3 : 2) * 3600000).toISOString()
      return d.slice(8, 10) + "." + d.slice(5, 7) + " " + d.slice(11, 16)
    }
    const sum = (list) => (list.reduce((n, t) => n + t.amount, 0) / 100).toFixed(2)
    const inc = st.data.filter((t) => t.amount > 0), exp = st.data.filter((t) => t.amount < 0)
    out.push("✅ Выписка за 7 дней. Операций: " + st.data.length, "Пришло: +" + sum(inc), "Ушло: " + sum(exp))
    if (st.data.length >= 500) out.push("⚠️ Банк отдаёт не больше 500 операций, это не вся неделя")
    rows = st.data.map((t) => kyiv(t.time) + "  " + (t.amount > 0 ? "+" : "") + (t.amount / 100).toFixed(2) + "  " + String(t.description || "").replace(/\s+/g, " ").slice(0, 60))
  } else out.push("❌ Выписка: " + why(st))
  const s = await stats()
  for (const num of Array.from(new Set((s.open || []).concat(s.review))).slice(-10)) {
    const o = await get("o_" + num, null)
    if (o && !o.coin && (o.status === "new" || o.status === "review")) out.push("Ждёт: №" + o.n + " на " + o.pay + " грн (" + o.status + ")")
  }
  await send(ADMIN, out.join("\n"))
  // лимит Telegram 4096 символов, поэтому шлём по 40 операций
  for (let i = 0; i < rows.length; i += 40) await send(ADMIN, rows.slice(i, i + 40).join("\n"))
}

// напоминание о заказе, который ждёт выдачи больше 15 минут
async function remind() {
  const s = await stats(), now = Date.now()
  for (const num of s.paid.slice(0, 6)) {
    const o = await get("o_" + num, null)
    if (!o || o.reminded) continue
    if (!o.seen) o.seen = now
    else if (now - o.seen > 900000) {
      o.reminded = true
      await send(ADMIN, "⏰ Заказ №" + o.n + " ждёт выдачи: @" + o.target + ", " + item(o) + "\nОткройте админку → «Выдать».")
    } else continue
    await set("o_" + num, o)
  }
}

const get = async (k, d) => (await db.bot.get(k, null)) || d
const set = async (k, v) => {
  await db.bot.set(k, v)
  if (String(k).startsWith("o_")) await logOrder(k.slice(2), v)
}
// журнал для админки: последние 500 заказов [num, n, username, товар, кол-во, сумма, дата, статус, цена, способ]
async function logOrder(num, o) {
  const log = ((await db.bot.get("log", null)) || []).filter((r) => r[0] !== num)
  if (o) log.push([num, o.n || 0, o.target, o.kind, o.qty, o.pay || o.price, o.date, o.status, o.price, o.coin || (o.xtr ? "XTR" : "Карта")])
  log.sort((a, c) => a[1] - c[1])
  await db.bot.set("log", log.slice(-500))
}
// переносит в журнал старые заказы, по 25 пользователей за запрос
async function fillLog() {
  const ids = Object.keys(await get("users", {})), from = await get("logpos", 0)
  for (const id of ids.slice(from, from + 25)) {
    for (const num of (await load(id)).hist || []) {
      const o = await get("o_" + num, null)
      if (o) await logOrder(num, o)
    }
  }
  const next = Math.min(ids.length, from + 25)
  if (next !== from) await set("logpos", next)
  return ids.length - next
}
const send = (id, text, extra) => Api.sendMessage(Object.assign({ chat_id: id, text: text }, extra || {}))
const inline = (rows) => ({ reply_markup: { inline_keyboard: rows } })
const b = (text, data) => ({ text: text, callback_data: data })
const load = (id) => get("u_" + id, { state: null, stars: 0, months: 0, spent: 0, reg: new Date().toISOString().slice(0, 10), isNew: true })
const save = async (id, u) => {
  if (u.isNew) {
    delete u.isNew
    const s = await stats()
    s.users += 1
    await set("stats", s)
  }
  await set("u_" + id, u)
}
const stats = () => get("stats", { users: 0, total: 0, days: {}, stars: 0, months: 0, review: [], paid: [], top: {} })
const item = (o) => (o.kind === "num" ? "Телеграм-аккаунт " + o.country : o.kind === "stars" ? o.qty + " звёзд" : "Premium " + o.qty + " мес.")

// ===== валюта показа цен: сколько грн за 1 единицу =====
const CUR = {
  UAH: { rate: 1, sign: "грн", d: 0, btn: "🇺🇦 Гривны", ask: "гривнах" },
  RUB: { rate: 0.55, sign: "₽", d: 0, btn: "🇷🇺 Рубли", ask: "рублях" },
  TON: { rate: GRAM_UAH, sign: "TON", d: 2, btn: "💎 TON", ask: "TON" },
  USD: { rate: USDT_UAH, sign: "$", d: 2, btn: "💵 Доллары", ask: "долларах" } }
const curOf = (c) => (CUR[c] && CUR[c].rate ? c : "UAH")
const money = (uah, c) => c === "UAH" ? uah + " грн" : "≈ " + (uah / CUR[c].rate).toFixed(CUR[c].d) + " " + CUR[c].sign

// ===== пользователи, бан, рассылка =====
const banned = async (id) => id !== ADMIN && !!(await get("ban_" + id, false))
async function remember(from) {
  const all = await get("users", {})
  const name = from.username ? "@" + from.username : (from.first_name || String(from.id)).slice(0, 30)
  if (all[from.id] === name) return
  all[from.id] = name
  await set("users", all)
}
async function userList(page) {
  const all = await get("users", {})
  const ids = Object.keys(all)
  if (!ids.length) return send(ADMIN, "Пока пусто.")
  const rows = []
  for (const x of ids.slice(page * 10, page * 10 + 10))
    rows.push([b(((await get("ban_" + x, false)) ? "🚫 " : "👤 ") + all[x], "usr:show:" + x + ":" + page)])
  const nav = []
  if (page > 0) nav.push(b("◀️", "usr:page:" + (page - 1)))
  if ((page + 1) * 10 < ids.length) nav.push(b("▶️", "usr:page:" + (page + 1)))
  if (nav.length) rows.push(nav)
  return send(ADMIN, "👥 Пользователи: " + ids.length + ", стр. " + (page + 1), inline(rows))
}
async function userCard(uid, page) {
  const all = await get("users", {})
  const u = await load(Number(uid))
  const ban = await get("ban_" + uid, false)
  return send(ADMIN, "👤 " + (all[uid] || uid) + "\n🆔 " + uid + "\n⭐ Куплено звёзд: " + u.stars + "\n" + (ban ? "🚫 Забанен" : "✅ Активен"),
    inline([[b(ban ? "✅ Разбанить" : "🚫 Забанить", "usr:" + (ban ? "unban" : "ban") + ":" + uid + ":" + page)],
      [b("⬅️ К списку", "usr:page:" + page)]]))
}
async function sendBatch(quiet) {
  const bc = await get("bc", null)
  if (!bc || !bc.ids.length) return send(ADMIN, "Нет активной рассылки.")
  const part = bc.ids.splice(0, 25)
  await set("bc", bc)
  for (const x of part) {
    if (await get("ban_" + x, false)) continue
    try {
      const r = await send(Number(x), bc.text)
      if (!r || r.ok !== false) bc.ok += 1
    } catch (e) {}
  }
  await set("bc", bc)
  if (quiet) return
  return bc.ids.length
    ? send(ADMIN, "Отправлено: " + bc.ok + ". Осталось: " + bc.ids.length, inline([[b("▶️ Продолжить", "bc:go")]]))
    : send(ADMIN, "✅ Рассылка завершена. Доставлено: " + bc.ok)
}
async function adminTools(data) {
  const p = data.split(":")
  if (p[0] === "usr") {
    if (p[1] === "page") return userList(Number(p[2]))
    if (p[1] === "ban" || p[1] === "unban") await set("ban_" + p[2], p[1] === "ban" && Number(p[2]) !== ADMIN)
    return userCard(p[2], Number(p[3]))
  }
  if (p[1] === "go") return sendBatch()
  const u = await load(ADMIN)
  u.state = p[1] === "new" ? { step: "bc" } : null
  await save(ADMIN, u)
  if (p[1] === "new") return send(ADMIN, "✍️ Напишите текст рассылки одним сообщением:", inline([[b("✖️ Отмена", "bc:stop")]]))
  await set("bc", null)
  return send(ADMIN, "Рассылка отменена.")
}

async function adminData(s, max = 6, people = 10) {
  const day = new Date().toISOString().slice(0, 10)
  const month = Object.keys(s.days).filter((k) => k.startsWith(day.slice(0, 7))).reduce((a, k) => a + s.days[k], 0)
  const list = async (nums) => {
    const out = []
    for (const num of nums.slice(0, max)) {
      const o = await get("o_" + num, null)
      if (o) out.push([num, o.n || 0, o.target, o.kind, o.qty, o.pay || o.price, o.coin || (o.xtr ? "XTR" : "Карта")])
    }
    return out
  }
  const all = await get("users", {}), u = []
  for (const x of Object.keys(all).slice(-people).reverse()) u.push([x, all[x], (await get("ban_" + x, false)) ? 1 : 0])
  return { sum: [s.days[day] || 0, month, s.total], cnt: s.users, r: await list(s.review), p: await list(s.paid),
    t: Object.entries(s.top).sort((a, c) => c[1] - a[1]).slice(0, 5), u: u }
}

// действия из админки мини-приложения, только для ADMIN
async function webAdmin(x) {
  if (x.adm === "paid" || x.adm === "rejected" || x.adm === "done") await adminCallback("adm:" + x.adm + ":" + x.num)
  if ((x.adm === "ban" || x.adm === "unban") && Number(x.uid) !== ADMIN) await set("ban_" + Number(x.uid), x.adm === "ban")
  const text = String(x.text || "").trim()
  if (x.adm === "bc" && text) {
    await set("bc", { text: text, ids: Object.keys(await get("users", {})), ok: 0 })
    await sendBatch()
  }
  return send(ADMIN, "Админка обновлена. Откройте магазин снова.", { reply_markup: await kb(ADMIN) })
}

async function menu(id) {
  const markup = await kb(id)
  const text = "⭐ LenoStar — Telegram Stars\n\n💳 Карта · 💎 Крипта\n⚡ Оплата и статус заказа прямо в приложении\n🛟 Поддержка: " + SUPPORT + "\n\nНажмите «Открыть магазин» 👇"
  const banner = await get("banner", "")
  if (banner) return Api.sendPhoto({ chat_id: id, photo: banner, caption: text, reply_markup: markup })
  return send(id, text, { reply_markup: markup })
}

// заказ и оплата приходят из мини-приложения, цена считается только здесь
async function webOrder(m, u, x) {
  if (x.adm) return m.from.id === ADMIN ? webAdmin(x) : null
  const id = m.from.id, qty = Number(x.qty), prem = x.kind === "premium", isNum = x.kind === "num", num = String(x.num || "")
  const target = String((!isNum && x.target) || m.from.username || "")
  if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(target)) return send(id, "Нужен username: задайте его в настройках Telegram.")
  if (isNum ? !NUMBERS[qty] : prem ? !PREMIUM[qty] : !(x.kind === "stars" && Number.isInteger(qty) && qty >= MIN && qty <= MAX)) return send(id, "Неверный заказ, попробуйте ещё раз.")
  if (!num.startsWith(id + "-") || !/^\d+-\d{10,14}$/.test(num) || (await get("o_" + num, null))) return send(id, "Этот заказ уже отправлен или устарел. Нажмите /start.")
  const price = isNum ? NUMBERS[qty][1] : prem ? PREMIUM[qty] : Math.round(qty * RATE * 10) / 10
  const s = await stats()
  s.seq = (s.seq || 0) + 1
  await set("stats", s)
  const o = { uid: id, target: target, kind: x.kind, qty: qty, price: price, status: "new", n: s.seq, date: new Date().toISOString().slice(0, 10) }
  if (isNum) o.country = NUMBERS[qty][0]
  const coin = x.method
  if (coin === "USDT" || coin === "GRAM") {
    const rate = coin === "USDT" ? USDT_UAH : GRAM_UAH
    if (!CRYPTO || !rate) return send(id, "Этот способ оплаты недоступен.")
    o.coin = coin
    o.units = Math.ceil(price / rate * 100) * (coin === "USDT" ? 10000 : 10000000)
    u.state = { step: "receipt", num: num, method: coin }
  } else {
    const pay = Number(x.pay)
    if (!(pay > price && pay < price + 1)) return send(id, "Неверная сумма. Если вы уже перевели деньги, напишите в поддержку.")
    o.pay = pay.toFixed(2)
    o.ts = Math.floor(Date.now() / 1000)
    // только одна неоплаченная заявка картой на человека
    for (const old of u.hist || []) {
      const x = await get("o_" + old, null)
      if (x && x.status === "new" && !x.coin) await set("o_" + old, Object.assign(x, { status: "cancel" }))
    }
    u.state = { step: "receipt", num: num }
  }
  u.hist = (u.hist || []).concat(num).slice(-8)
  const st = await stats()
  st.open = (st.open || []).concat(num).slice(-300)
  await set("stats", st)
  if (CUR[x.cur]) u.cur = x.cur
  await set("o_" + num, o)
  await save(id, u)
  const markup = await kb(id)
  if (!o.coin && (process.env.MONO_TOKEN || MONO_KEY)) {
    if (await monoCheck(num, id, u)) return
    return send(id, "⏳ Заказ №" + o.n + " на " + o.pay + " грн. Через 1–2 минуты нажмите кнопку проверки. Если платёж не найдётся, пришлите сюда чек.", inline([[b("🔄 Проверить оплату", "check:" + num)]]))
  }
  if (!o.coin) return send(id, "📎 Заказ №" + o.n + " на " + o.pay + " грн. Пришлите сюда чек: скриншот или файл. Проверка до 30 минут.", { reply_markup: markup })
  await send(id, "⏳ Заказ №" + o.n + " создан.", { reply_markup: markup })
  return send(id, "Нажмите, чтобы проверить перевод:", inline([[b("🔄 Проверить оплату", "check:" + num)], [b("✖️ Отмена", "cancel:" + num)]]))
}

const adminButtons = (num, status) => (status === "review"
  ? [[b("✅ Деньги пришли", "adm:paid:" + num), b("❌ Отклонить", "adm:rejected:" + num)]]
  : [[b("📤 Товар отправлен", "adm:done:" + num)]])

async function panel() {
  const s = await stats()
  const day = new Date().toISOString().slice(0, 10)
  const month = Object.keys(s.days).filter((d) => d.startsWith(day.slice(0, 7))).reduce((a, d) => a + s.days[d], 0)
  return send(ADMIN, "❄️ Админ-панель LenoStar\n\n💰 Сегодня: " + Math.round((s.days[day] || 0) * 100) / 100 + " грн\n📅 За месяц: " + Math.round(month * 100) / 100 +
    " грн\n🏦 Всего: " + Math.round(s.total * 100) / 100 + " грн\n👥 Пользователей: " + s.users + "\n⏳ Ждут проверки: " + s.review.length +
    "\n📤 Ждут отправки: " + s.paid.length + "\n🌟 Получено оплат звёздами: " + (s.xtr || 0) + "\n⭐ Отправлено звёзд: " + s.stars + "\n💎 Месяцев Premium: " + s.months,
    inline([[b("⏳ Проверить", "list:review"), b("📤 Отправить", "list:paid")], [b("🏆 Топ покупателей", "list:top")],
      [b("👥 Пользователи", "usr:page:0"), b("📢 Рассылка", "bc:new")]]))
}

const NUMBERS = {"1": ["🇮🇩 Индонезия (+62)", 60], "2": ["🇨🇦 Канада (+1)", 70], "3": ["🇮🇳 Индия (+91)", 70], "4": ["🇨🇴 Колумбия (+57)", 70], "5": ["🇧🇩 Бангладеш (+880)", 70], "6": ["🇨🇱 Чили (+56)", 70], "7": ["🇺🇸 США (+1)", 80], "8": ["🇵🇭 Филиппины (+63)", 80], "9": ["🇧🇷 Бразилия (+55)", 80], "10": ["🇺🇿 Узбекистан (+998)", 90], "11": ["🇪🇬 Египет (+20)", 90], "12": ["🇵🇰 Пакистан (+92)", 100], "13": ["🇻🇳 Вьетнам (+84)", 110], "14": ["🇹🇭 Таиланд (+66)", 120], "15": ["🇿🇦 ЮАР (+27)", 130], "16": ["🇦🇷 Аргентина (+54)", 130], "17": ["🇮🇱 Израиль (+972)", 140], "18": ["🇹🇷 Турция (+90)", 140], "19": ["🇬🇧 Великобритания (+44)", 150], "20": ["🇲🇩 Молдова (+373)", 150], "21": ["🇲🇷 Мавритания (+222)", 160], "22": ["🇺🇦 Украина (+380)", 160], "23": ["🇸🇰 Словакия (+421)", 180], "24": ["🇯🇵 Япония (+81)", 180], "25": ["🇰🇿 Казахстан (+7)", 190], "26": ["🇷🇴 Румыния (+40)", 190], "27": ["🇵🇱 Польша (+48)", 200], "28": ["🇬🇷 Греция (+30)", 220], "29": ["🇩🇪 Германия (+49)", 290], "30": ["🇪🇸 Испания (+34)", 290], "31": ["🇨🇳 Китай (+86)", 810]}
const PAVEL = "drevack_adm"
const PAVEL_URL = { text: "✍️ Написать @" + PAVEL, url: "https://t.me/" + PAVEL }
async function sellerList() {
  const s = await stats(), out = []
  for (const num of (s.accs || []).slice(0, 15)) {
    const o = await get("o_" + num, null)
    if (o && o.status === "paid") out.push([num, o.n, o.target, o.country, o.price])
  }
  return out
}
async function sellerStats() {
  const a = (await stats()).acc || { days: {}, all: [0, 0], top: {} }
  const day = new Date().toISOString().slice(0, 10), month = [0, 0]
  for (const d of Object.keys(a.days)) if (d.startsWith(day.slice(0, 7))) { month[0] += a.days[d][0]; month[1] += a.days[d][1] }
  return { d: a.days[day] || [0, 0], m: month, a: a.all, t: Object.entries(a.top).sort((x, y) => y[1] - x[1]).slice(0, 5), l: (a.log || []).slice(0, 20) }
}
const isSeller = async (id) => id === (await get("sellerid", 0))
async function fulfilNum(num, o, head) {
  const s0 = await stats()
  s0.paid = s0.paid.filter((x) => x !== num)
  s0.accs = (s0.accs || []).filter((x) => x !== num).concat(num)
  await set("stats", s0)
  const pid = await get("sellerid", 0)
  if (head) await send(o.uid, "✅ Заказ №" + o.n + " оплачен.\nОтпишите @" + PAVEL + ", он выдаст аккаунт.", inline([[PAVEL_URL]]))
  if (pid) await send(pid, "💰 Телеграм-аккаунт оплачен\n" + item(o) + "\nКто: @" + o.target + "\n" + o.price + " грн, заказ №" + o.n + "\nНапишите в ЛС и выдайте.",
    inline([[{ text: "✍️ Написать покупателю", url: "https://t.me/" + o.target }], [b("✅ Аккаунт выдан", "pv:done:" + num)]]))
  return send(ADMIN, "📱 Оплачен " + item(o) + " (@" + o.target + "), №" + o.n + (pid ? "\nПродавцу отправлено." : "\n⚠️ @" + PAVEL + " ещё не нажал /start в боте, сообщите ему."))
}
async function numPanel(id) {
  const s = await stats(), wait = []
  for (const num of s.accs || []) {
    const o = await get("o_" + num, null)
    if (o && o.status === "paid") wait.push([num, o])
  }
  await send(id, "📱 Панель телеграм-аккаунтов\nЖдут выдачи: " + wait.length + "\nВыдано всего: " + (s.nums || 0))
  for (const [num, o] of wait.slice(0, 10)) await send(id, "№" + o.n + " " + item(o) + "\n@" + o.target + ", " + o.price + " грн",
    inline([[{ text: "✍️ Написать", url: "https://t.me/" + o.target }, b("✅ Выдан", "pv:done:" + num)]]))
}
async function numCallback(id, data) {
  if (!(await isSeller(id))) return null
  const num = data.split(":")[2], o = await get("o_" + num, null)
  if (!o || o.kind !== "num" || o.status !== "paid") return send(id, "Уже обработано.")
  await adminCallback("adm:done:" + num)
  if (id !== ADMIN) return send(id, "Готово ✅")
}

// полуавтомат: всё готово для покупки на Fragment
const fulfil = (num, o, head) => {
  if (o.kind === "num") return fulfilNum(num, o, head)
  const stars = o.kind === "stars"
  const copy = [{ text: "📋 Username", copy_text: { text: o.target } }]
  if (stars) copy.push({ text: "📋 Количество", copy_text: { text: String(o.qty) } })
  const rows = [[{ text: "💠 Открыть Fragment", url: stars ? "https://fragment.com/stars/buy" : "https://fragment.com/premium/gift" }], copy]
    .concat(adminButtons(num, "paid"))
  return send(ADMIN, (head ? head + "\n\n" : "") + "Выдать: " + item(o) + "\nUsername: <code>" + o.target + "</code>" +
    (stars ? "\nКоличество: <code>" + o.qty + "</code>" : "") + "\nЗаказ №" + num +
    "\n\nПроверьте username на Fragment, оплатите, затем отметьте заказ выполненным.",
    Object.assign({ parse_mode: "HTML" }, inline(rows)))
}

async function adminCallback(data) {
  const p = data.split(":")
  const s = await stats()
  if (p[0] === "list") {
    if (p[1] === "top") {
      const top = Object.entries(s.top).sort((x, y) => y[1] - x[1]).slice(0, 10)
      return send(ADMIN, top.map((e, i) => (i + 1) + ". " + e[0] + " — " + e[1] + " грн").join("\n") || "Пока пусто.")
    }
    if (!s[p[1]].length) return send(ADMIN, "Заказов нет ❄️")
    for (const num of s[p[1]].slice(0, 10)) {
      const o = await get("o_" + num, null)
      if (p[1] === "paid") await fulfil(num, o)
      else await send(ADMIN, "@" + o.target + ": " + item(o) + "\n" + o.price + " грн\n№" + num, inline(adminButtons(num, p[1])))
    }
    return
  }
  const next = p[1], num = p[2]
  const o = await get("o_" + num, null)
  if (!o || o.status !== (next === "done" ? "paid" : "review")) return send(ADMIN, "Уже обработано.")
  o.status = next
  await set("o_" + num, o)
  s.review = s.review.filter((x) => x !== num)
  s.paid = s.paid.filter((x) => x !== num)
  s.accs = (s.accs || []).filter((x) => x !== num)
  if (next === "paid") {
    s.paid.push(num)
    const day = new Date().toISOString().slice(0, 10)
    s.days[day] = (s.days[day] || 0) + o.price
    s.total += o.price
  }
  if (next === "done") {
    const u = await load(o.uid)
    const field = o.kind === "stars" ? "stars" : o.kind === "num" ? "nums" : "months"
    const add = o.kind === "num" ? 1 : o.qty
    if (o.kind === "num") {
      const a = s.acc || { days: {}, all: [0, 0], top: {} }, day = new Date().toISOString().slice(0, 10)
      const d = a.days[day] || [0, 0]
      a.days[day] = [d[0] + 1, d[1] + o.price]
      a.all = [a.all[0] + 1, a.all[1] + o.price]
      a.top[o.country] = (a.top[o.country] || 0) + 1
      a.log = [[o.n, o.target, o.country, o.price, day]].concat(a.log || []).slice(0, 40)
      s.acc = a
    }
    u[field] = (u[field] || 0) + add
    s[field] = (s[field] || 0) + add
    await save(o.uid, u)
    const name = u.name || String(o.uid)
    s.top[name] = (s.top[name] || 0) + o.price
    s.feed = [[o.n, o.kind, o.qty, o.price, o.date, "done"]].concat(s.feed || []).slice(0, 8)
  }
  await set("stats", s)
  await send(o.uid, { paid: "✅ Оплата подтверждена, отправляем заказ.", rejected: "❌ Оплата не подтверждена. Поддержка: " + SUPPORT, done: "🎉 Заказ выполнен. Спасибо!" }[next])
  if (next !== "paid") await send(o.uid, "Статус заказа обновлён в магазине.", { reply_markup: await kb(o.uid) })
  if (next === "done") await send(o.uid, "❄️ Оцените заказ. Отзыв с вашим @username появится в " + REVIEW_CHANNEL,
    inline([[1, 2, 3, 4, 5].map((n) => b(n + "⭐", "rate:" + num + ":" + n))]))
  if (next === "paid") return fulfil(num, o, "Оплата принята.")
  return send(ADMIN, "Готово.")
}

async function postReview(num) {
  const o = await get("o_" + num, null)
  if (!o || o.posted || !o.review) return false
  const s = await stats()
  const n = (s.reviews || 0) + 1
  const r = o.review
  const text = "❄️ LenoStar | Отзыв №" + n + "\n━━━━━━━━━━━━━━\n" +
    "⭐️".repeat(r.rating) + "  " + r.rating + "/5\n\n" +
    "👤 Клиент: " + r.name + "\n" + (r.comment ? "💬 «" + r.comment + "»\n" : "") +
    "\n🎁 Получено: " + (o.kind === "stars" ? o.qty + " ⭐️" : item(o)) +
    "\n🏆 Всего у клиента: " + r.total + " ⭐️\n📅 " + r.date +
    "\n━━━━━━━━━━━━━━\n☃️ LenoStar — звёзды быстро и надёжно 🚀"
  const res = await Api.sendMessage(Object.assign({ chat_id: REVIEW_CHANNEL, text: text },
    BOT_LINK ? inline([[{ text: "⭐ Купить звёзды", url: BOT_LINK }]]) : {}))
  if (res && res.ok === false) {
    await send(ADMIN, "Отзыв не опубликован. Проверьте, что бот админ канала " + REVIEW_CHANNEL)
    return false
  }
  o.posted = true
  await set("o_" + num, o)
  s.reviews = n
  await set("stats", s)
  return true
}

async function finishReview(from, num, rating, comment) {
  const o = await get("o_" + num, null)
  if (!o || o.uid !== from.id || o.status !== "done" || o.review) return send(from.id, "Отзыв по этому заказу уже отправлен.")
  const u = await load(from.id)
  u.state = null
  await save(from.id, u)
  o.review = { rating: rating, comment: comment, name: from.username ? "@" + from.username : "скрыт",
    total: u.stars, date: new Date().toISOString().slice(0, 10).split("-").reverse().join(".") }
  await set("o_" + num, o)
  if (REVIEW_CHECK) {
    await send(ADMIN, "Отзыв на проверку\n" + o.review.name + ", " + rating + "/5\n" + (comment || "без комментария"),
      inline([[b("✅ Опубликовать", "rv:pub:" + num), b("❌ Отклонить", "rv:no:" + num)]]))
    return send(from.id, "❄️ Спасибо! Отзыв отправлен на проверку.")
  }
  const ok = await postReview(num)
  return send(from.id, ok ? "❄️ Спасибо! Отзыв опубликован в " + REVIEW_CHANNEL : "❄️ Спасибо за отзыв!")
}

// true = платёж найден, false = нет, null = сервис не ответил
async function findPayment(num, o) {
  if (!o.coin) return false
  let res
  try {
    res = await HTTP.get({ url: "https://tonapi.io/v2/accounts/" + CRYPTO_RAW + "/events?limit=100",
      headers: TONAPI_KEY ? { Authorization: "Bearer " + TONAPI_KEY } : {} })
  } catch (e) { return null }
  if (!res || !res.ok || !res.data || !res.data.events) return null
  return res.data.events.some((ev) => !ev.in_progress && !ev.is_scam && ev.actions.some((a) => {
    const t = a.status === "ok" && a.type === (o.coin === "USDT" ? "JettonTransfer" : "TonTransfer") && a[a.type]
    return !!t && !!t.recipient && t.recipient.address === CRYPTO_RAW && t.comment === "LS" + num &&
      Number(t.amount) >= o.units && (o.coin !== "USDT" || t.jetton.address === USDT_MASTER)
  }))
}

async function subscribed(id) {
  if (!CHANNEL) return true
  const r = await Api.getChatMember({ chat_id: CHANNEL, user_id: id })
  const status = r && (r.status || (r.result && r.result.status))
  return ["creator", "administrator", "member"].includes(status)
}

async function onPreCheckout(q) {
  const o = await get("o_" + q.invoice_payload, null)
  const ok = !(await banned(q.from.id)) && !!o && o.status === "new" && o.uid === q.from.id && q.currency === "XTR" && q.total_amount === o.xtr
  return Api.answerPreCheckoutQuery(Object.assign({ pre_checkout_query_id: q.id, ok: ok }, ok ? {} : { error_message: "Заказ уже недоступен." }))
}

async function onStarsPaid(m) {
  const pay = m.successful_payment, num = pay.invoice_payload
  const o = await get("o_" + num, null)
  if (!o || o.status === "paid" || o.status === "done") return
  o.status = "paid"
  o.charge = pay.telegram_payment_charge_id
  await set("o_" + num, o)
  const s = await stats()
  s.paid.push(num)
  s.xtr = (s.xtr || 0) + pay.total_amount
  await set("stats", s)
  await send(m.from.id, "✅ Оплата получена, отправляем заказ.")
  return fulfil(num, o, "⭐ Оплачено звёздами: " + pay.total_amount)
}

async function onCallback(q) {
  const id = q.from.id, data = q.data
  await Api.answerCallbackQuery({ callback_query_id: q.id })
  if (data.startsWith("rv:")) {
    if (id !== ADMIN) return
    const x = data.split(":")
    if (x[1] === "pub") return send(ADMIN, (await postReview(x[2])) ? "Опубликовано." : "Не опубликовано.")
    return send(ADMIN, "Отклонено.")
  }
  if (data.startsWith("usr:") || data.startsWith("bc:")) return id === ADMIN ? adminTools(data) : null
  if (await banned(id)) return send(id, "🚫 Доступ заблокирован.")
  if (data.startsWith("pv:")) return numCallback(id, data)
  if (data.startsWith("adm:") || data.startsWith("list:")) return id === ADMIN ? adminCallback(data) : null
  if (!(await subscribed(id))) return send(id, "Подпишитесь на " + CHANNEL + " и нажмите /start")
  const u = await load(id)
  const p = data.split(":")
  if (p[0] === "rate") {
    u.state = { step: "comment", num: p[1], rating: Math.min(5, Math.max(1, Number(p[2]) || 5)) }
    await save(id, u)
    return send(id, "Напишите пару слов о заказе:", inline([[b("Пропустить", "skip:" + p[1])]]))
  }
  if (p[0] === "skip") {
    if (!u.state || u.state.num !== p[1]) return
    return finishReview(q.from, p[1], u.state.rating, "")
  }
  const o = await get("o_" + p[1], null)
  if (!o || o.uid !== id || (o.status !== "new" && !(p[0] === "check" && o.status === "review" && !o.coin))) return send(id, "Этот заказ уже недоступен.")
  if (p[0] === "cancel") {
    o.status = "cancel"
    await set("o_" + p[1], o)
    u.state = null
    await save(id, u)
    return send(id, "Заказ отменён.")
  }
  if (p[0] === "check") {
    if (!o.coin) {
      const ok = await monoCheck(p[1], id, u)
      if (ok) return
      return send(id, "⏳ Платёж пока не подтверждён автоматически. Проверьте снова через минуту или пришлите чек.")
    }
    const found = await findPayment(p[1], o)
    if (found === null) return send(id, "Сеть сейчас не отвечает. Нажмите «Проверить оплату» через минуту.")
    if (!found) return send(id, "⏳ Платёж пока не найден. Подождите 1–2 минуты и проверьте снова. Проверьте сумму и комментарий LS" + p[1] + ". Если всё верно, пришлите скриншот или файл чека сюда.")
    const fresh = await get("o_" + p[1], null)
    if (fresh.status !== "new") return
    fresh.status = "paid"
    await set("o_" + p[1], fresh)
    const s = await stats()
    const day = new Date().toISOString().slice(0, 10)
    s.days[day] = (s.days[day] || 0) + fresh.price
    s.total += fresh.price
    s.paid.push(p[1])
    await set("stats", s)
    u.state = null
    await save(id, u)
    await send(id, "✅ Оплата найдена, отправляем заказ.")
    return fulfil(p[1], fresh, "🪙 Крипта получена автоматически (" + fresh.coin + ")")
  }
}

async function onMessage(m) {
  if (m.chat.type !== "private") return
  const id = m.from.id, t = (m.text || "").trim()
  if (t === "/id") return send(id, String(id))
  if (id === ADMIN && t === "/mono") return monoDiag()
  if (id === ADMIN && t === "/worker") return send(id, "Ссылка для config.json. Никому не показывайте:\n" + Webapp.getUrl("api", { params: { k: await get("akey", "") } }))
  if (id === ADMIN && t === "/admin") {
    await send(id, "Админка есть и в магазине.", { reply_markup: await kb(id) })
    return panel()
  }
  // баннер: админ отправляет боту фото с подписью /banner
  if (id === ADMIN && m.photo && m.caption === "/banner") {
    await set("banner", m.photo[m.photo.length - 1].file_id)
    return send(id, "Баннер сохранён ❄️")
  }
  if (m.successful_payment) return onStarsPaid(m)
  if (await banned(id)) return send(id, "🚫 Доступ заблокирован.")
  await remember(m.from)
  const isPavel = String(m.from.username || "").toLowerCase() === PAVEL.toLowerCase()
  if (isPavel) await set("sellerid", id)
  if (isPavel && t === "/numbers") return numPanel(id)
  const u = await load(id)
  u.name = m.from.username ? "@" + m.from.username : String(id)
  const d = u.state
  if (t.startsWith("/start")) u.state = null
  await save(id, u)
  if (!(await subscribed(id))) return send(id, "Подпишитесь на " + CHANNEL + " и нажмите /start")
  if (id === ADMIN && d && d.step === "bc" && !t.startsWith("/")) {
    if (!t) return send(id, "Нужен текст.")
    const ids = Object.keys(await get("users", {}))
    await set("bc", { text: t, ids: ids, ok: 0 })
    u.state = null
    await save(id, u)
    await send(id, t)
    return send(id, "⬆️ Так увидят " + ids.length + " чел. Отправить?", inline([[b("✅ Отправить", "bc:go"), b("✖️ Отмена", "bc:stop")]]))
  }
  if (m.web_app_data) {
    let x
    try { x = JSON.parse(m.web_app_data.data) } catch (e) { return }
    if (!x) return
    return webOrder(m, u, x)
  }
  if (t.startsWith("/start") || !d) return menu(id)
  if (d.step === "comment") {
    if (!t || /(https?:|t\.me|www\.|@)/i.test(t)) return send(id, "Напишите текстом, без ссылок и @username.")
    return finishReview(m.from, d.num, d.rating, t.slice(0, 300))
  }
  if (d.step === "receipt") {
    const doc = m.document && /^(image\/|application\/pdf)/.test(m.document.mime_type || "") ? m.document : null
    if (!m.photo && !doc) return send(id, "Пришлите чек скриншотом или файлом (PDF, изображение).")
    const o = await get("o_" + d.num, null)
    if (!o || o.status !== "new") return send(id, "Этот заказ уже недоступен.")
    const file = m.photo ? { photo: m.photo[m.photo.length - 1].file_id } : { document: doc.file_id }
    await Api[m.photo ? "sendPhoto" : "sendDocument"](Object.assign(file, { chat_id: ADMIN,
      caption: "Новый чек (" + (d.method || "карта") + ")\n@" + o.target + ": " + item(o) + "\n" + (!d.method && o.pay ? o.pay : o.price) + " грн\n№" + d.num + "\n\nПроверьте поступление в банке или кошельке.",
      reply_markup: { inline_keyboard: adminButtons(d.num, "review") } }))
    o.status = "review"
    await set("o_" + d.num, o)
    const s = await stats()
    s.review.push(d.num)
    await set("stats", s)
    u.state = null
    await save(id, u)
    if (!d.method && (await monoCheck(d.num, id, u))) return
    return send(id, "⏳ Чек отправлен на проверку." + (d.method ? "" : " Проверка занимает до 30 минут."), { reply_markup: await kb(id) })
  }
}

// удаляет отменённые, отклонённые и брошенные (старше 2 дней) заявки. Оплаченные и выполненные не трогает
async function cleanDb() {
  const s = await stats(), users = await get("users", {})
  let nums = (s.open || []).slice()
  for (const id of Object.keys(users).slice(-50)) nums = nums.concat((await load(id)).hist || [])
  const old = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10)
  const keep = []
  let count = 0
  for (const num of Array.from(new Set(nums))) {
    const o = await get("o_" + num, null)
    if (!o) continue
    if (o.status === "cancel" || o.status === "rejected" || (o.status === "new" && (!o.date || o.date < old))) {
      await set("o_" + num, null)
      count += 1
    } else if (o.status !== "done") keep.push(num)
  }
  s.open = keep.slice(-300)
  await set("stats", s)
  return count
}

if (update && update.cron) {
  const s = await stats(), now = Math.floor(Date.now() / 1000)
  for (const num of (s.open || []).slice(-30)) {
    const o = await get("o_" + num, null)
    if (o && o.status === "new" && !o.coin && o.ts && now - o.ts < 3600) await monoCheck(num, o.uid, await load(o.uid))
  }
  await remind()
} else if (update) {
  try {
    if (update.pre_checkout_query) await onPreCheckout(update.pre_checkout_query)
    else if (update.callback_query) await onCallback(update.callback_query)
    else if (update.message) await onMessage(update.message)
    await remind()
  } catch (e) { await send(ADMIN, "Ошибка бота: " + String((e && e.message) || e).slice(0, 1000)) }
} else {
// параметры запроса: из params, а если там пусто, из request
const pick = (v) => (v && typeof v === "object" && (v.u || v.k) ? v : null)
const rq = typeof request !== "undefined" && request ? request : {}
const P = pick(typeof params !== "undefined" ? params : null) || pick(rq.query) || pick(rq.params) || pick(rq.body) || {}
const seen = () => " [пришло: " + (Object.keys(P).join(",") || "ничего") + "; params: " + typeof params + "]"

// API живой админки для мини-приложения
async function client() {
  const id = Number(P.u)
  let u = await load(id)
  if (!u.key || P.t !== u.key || (await get("ban_" + id, false))) return { error: "Нет доступа. Отправьте боту /start (ключ в базе: " + (u.key ? "есть, не совпал" : "нет") + ")" + seen() }
  const x = JSON.parse(P.do || "{}")
  let num = String(x.num || "")
  if (x.act === "acc") {
    if (!(await isSeller(id))) return { error: "Нет доступа" }
    const a = await get("o_" + num, null)
    if (a && a.kind === "num" && a.status === "paid") await adminCallback("adm:done:" + num)
    return { me: { sp: await sellerList(), ss: await sellerStats() } }
  }
  if (x.act === "create") {
    if (!(await get("o_" + num, null))) {
      const name = String(u.name || "")
      await webOrder({ from: { id: id, username: name.startsWith("@") ? name.slice(1) : "" }, chat: { id: id, type: "private" } }, u, x)
    }
  }
  let o = num ? await get("o_" + num, null) : null
  if (o && o.uid !== id) return { error: "Чужой заказ" }
  if (o && o.status === "new" && x.act === "cancel") {
    o.status = "cancel"
    await set("o_" + num, o)
  }
  if (o && (o.status === "new" || (o.status === "review" && !o.coin)) && x.act === "check") {
    u = await load(id)
    if (!o.coin) await monoCheck(num, id, u)
    else if (await findPayment(num, o)) {
      const fresh = await get("o_" + num, null)
      if (fresh.status === "new") {
        fresh.status = "paid"
        await set("o_" + num, fresh)
        const s = await stats(), day = new Date().toISOString().slice(0, 10)
        s.days[day] = (s.days[day] || 0) + fresh.price
        s.total += fresh.price
        s.paid.push(num)
        await set("stats", s)
        u.state = null
        await save(id, u)
        await send(id, "✅ Оплата найдена, отправляем заказ.")
        await fulfil(num, fresh, "🪙 Крипта получена (" + fresh.coin + ")")
      }
    }
    o = await get("o_" + num, null)
  }
  if (x.act === "create" && !o) return { error: "Заказ не создан, причина в чате с ботом" }
  u = await load(id)
  const s = await stats(), h = []
  for (const k of (u.hist || []).slice().reverse()) {
    const r = await get("o_" + k, null)
    if (r) h.push([r.n, r.kind, r.qty, r.price, r.date, r.status])
  }
  await remind()
  const me = { h: h, a: s.feed || [], s: u.stars, m: u.months }
  if (await isSeller(id)) { me.sp = await sellerList(); me.ss = await sellerStats() }
  return { note: monoNote, st: o ? o.status : "", n: o ? o.n : 0, me: me }
}

let out = null
const key = await get("akey", "")
if (P.u && P.t) {
  try { out = await client() } catch (e) { out = { error: String((e && e.message) || e).slice(0, 300) } }
} else if (key && P.k === key) {
  try {
    const x = JSON.parse(P.do || "{}")
    let note = ""
    if (x.adm === "paid" || x.adm === "rejected" || x.adm === "done") await adminCallback("adm:" + x.adm + ":" + x.num)
    if ((x.adm === "ban" || x.adm === "unban") && Number(x.uid) !== ADMIN) await set("ban_" + Number(x.uid), x.adm === "ban")
    const text = String(x.text || "").trim()
    if (x.adm === "bc" && text) {
      await set("bc", { text: text, ids: Object.keys(await get("users", {})), ok: 0 })
      await sendBatch(true)
    }
    if (x.adm === "more") await sendBatch(true)
    if (x.adm === "clean") note = "Удалено заявок: " + (await cleanDb())
    const bc = await get("bc", null)
    const rest = await fillLog()
    const st = await stats()
    const data = Object.assign(await adminData(st, 30, 50), { days: st.days, today: new Date().toISOString().slice(0, 10), log: (await get("log", [])), rest: rest })
    out = { x: data, note: note, left: bc ? bc.ids.length : 0, ok: bc ? bc.ok : 0 }
  } catch (e) {
    out = { error: String((e && e.message) || e).slice(0, 300) }
  }
}
if (!out) out = { error: "Нет доступа (админ-ключ в базе: " + (key ? "есть, не совпал" : "нет") + ")" + seen() }
res.set("Access-Control-Allow-Origin", "*").set("Cache-Control", "no-store").json(out)

}
}
