// Preloaded only by test-scheduled-fx in its disposable database child.
// Delay delivery of a real result, without holding a database transaction.
const fs = require("node:fs");
const { Client } = require("pg");
const { setTimeout: delay } = require("node:timers/promises");
const original = Client.prototype.query;
const gate = process.env.FX_TEST_GATE;
let held = false;

async function release(rows) {
  const quote = rows.find(row => (row.quote_currency ?? row[1]) === "CNY");
  fs.writeFileSync(gate, String(quote.rate ?? quote[2]));
  for (let i = 0; i < 1500 && !fs.existsSync(gate + ".release"); i++) await delay(20);
  if (!fs.existsSync(gate + ".release")) throw Error("FX gate timed out");
}

Client.prototype.query = function (...args) {
  const sql = typeof args[0] === "string" ? args[0] : args[0]?.text;
  if (!gate || this.database !== "fxpr_test" || !sql?.includes("DISTINCT ON (quote_currency)") ||
      !sql.includes("FROM exchange_rates")) return original.apply(this, args);
  fs.appendFileSync(gate + ".reads", "1");
  if (held || !fs.existsSync(gate + ".arm")) return original.apply(this, args);
  held = true;
  const callback = args.at(-1);
  if (typeof callback === "function") {
    args[args.length - 1] = (error, result) => error ? callback(error)
      : release(result.rows).then(() => callback(null, result), callback);
  }
  const result = original.apply(this, args);
  return result?.then ? result.then(async data => { await release(data.rows); return data; }) : result;
};
