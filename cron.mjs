import { run } from "../lib/run.mjs"
export default async () => { await run({ cron: true }); return new Response("ok") }
export const config = { schedule: "*/2 * * * *" }
