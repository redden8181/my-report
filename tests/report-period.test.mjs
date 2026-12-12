import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import XLSX from "xlsx-js-style";

const { outputFiles } = await build({
  stdin: {
    contents: 'export { normalizeData, reducer } from "./src/store"; export { STORAGE_KEY, summarizePeriod } from "./src/utils"; export { buildWorkbook } from "./src/exportExcel";',
    resolveDir: fileURLToPath(new URL("..", import.meta.url)),
  },
  bundle: true,
  packages: "external",
  platform: "node",
  format: "cjs",
  define: { "import.meta.env": "{}" },
  write: false,
});
const mod = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(createRequire(import.meta.url), mod, mod.exports);
const { normalizeData, reducer, summarizePeriod, STORAGE_KEY, buildWorkbook } = mod.exports;

const tx = (id, type, category, amount, day, hasReceipt = false) => ({
  id, type, category, amount, hasReceipt, date: `2026-12-${day}T08:00:00Z`,
});
const archiveId = "real-old-archive";
const debt = tx("old-debt", "expense", "Долг с прошлого отчёта", 800, "08");
const parking = tx("parking", "expense", "Парковка", 150, "07", true);
const expense = tx("old-fuel", "expense", "ГСМ", 800, "06", true);
const fixture = {
  version: "2.0.0",
  balance: -950,
  transactions: [debt, parking],
  reports: [{
    id: archiveId, transactions: [expense], totalExpense: 800, totalTopup: 0,
    finalBalance: -800, startDate: expense.date, endDate: debt.date,
  }],
  quickCategories: ["Парковка", "ГСМ"],
  categoryHints: { "Парковка": [150, 380] },
};

test("current period, archive, IDs, dates, receipts and shortcuts survive a legacy reload", () => {
  assert.equal(STORAGE_KEY, "otchet_app_data");
  const input = JSON.stringify(fixture);
  const loaded = normalizeData(JSON.parse(input));
  assert.equal(JSON.stringify(fixture), input);
  assert.equal(loaded.balance, -950);
  assert.deepEqual(loaded.transactions.map(({ id, date, amount, hasReceipt }) => ({ id, date, amount, hasReceipt })), [
    { id: parking.id, date: parking.date, amount: 150, hasReceipt: true },
    { id: debt.id, date: debt.date, amount: 800, hasReceipt: false },
  ]);
  assert.equal(loaded.reports[0].id, archiveId);
  assert.equal(loaded.reports[0].transactions[0].id, expense.id);
  assert.equal(loaded.reports[0].endDate, debt.date);
  assert.deepEqual(loaded.quickCategories, fixture.quickCategories);
  assert.deepEqual(loaded.categoryHints, fixture.categoryHints);
  const period = summarizePeriod(loaded.transactions);
  assert.equal(period.openingBalance, -800);
  assert.equal(period.totalExpense, 150);
  assert.equal(period.activity.length, 1);
  assert.equal(period.activity[0].balanceAfter, -950);
});

test("positive carry is not a top-up; only real expenses require checks", () => {
  const opening = tx("opening-plus", "topup", "Остаток с прошлого отчёта", 800, "08");
  const p = summarizePeriod([opening, parking]);
  assert.equal(p.openingBalance, 800);
  assert.equal(p.totalTopup, 0);
  assert.equal(p.activity[0].balanceAfter, 650);
  assert.equal(p.activity.filter(t => t.type === "expense" && !t.hasReceipt).length, 0);
  const commonName = { ...parking, category: debt.category, carryOver: false };
  assert.equal(summarizePeriod([commonName]).totalExpense, 150);
});

test("archive and new period remain correct after closing and reopening", () => {
  const loaded = normalizeData(fixture);
  const closed = reducer(loaded, { type: "CLOSE_REPORT", carryOver: true });
  assert.equal(closed.reports.length, 2);
  assert.equal(closed.reports[0].totalExpense, 150);
  assert.equal(closed.reports[1].id, archiveId);
  assert.equal(closed.transactions[0].carryOver, true);
  assert.equal(closed.transactions[0].amount, 950);
  assert.equal(reducer(closed, { type: "CLOSE_REPORT", carryOver: true }), closed);
  const reopened = normalizeData(JSON.parse(JSON.stringify(closed)));
  assert.equal(reopened.balance, -950);
  assert.equal(reopened.reports[0].totalExpense, 150);
  assert.equal(reopened.reports[0].transactions.find(t => t.id === parking.id).hasReceipt, true);
  assert.equal(reopened.reports[1].transactions[0].amount, 800);
  assert.equal(reopened.transactions[0].carryOver, true);
});

test("Excel keeps the six columns and separates opening, expenses and ending", () => {
  const report = reducer(normalizeData(fixture), { type: "CLOSE_REPORT", carryOver: true }).reports[0];
  const bk = XLSX.read(buildWorkbook(report), { type: "array" });
  const rows = XLSX.utils.sheet_to_json(bk.Sheets["Отчёт"], { header: 1 });
  assert.deepEqual(rows[3], ["№", "Дата", "Категория", "Сумма, ₽", "Чек", "Баланс, ₽"]);
  assert.deepEqual(rows[4].slice(2), ["Парковка", -150, "Есть", -950]);
  for (const [label, value] of [["Долг на начало", -800], ["Потрачено", -150], ["Долг на конец", -950]]) {
    assert.equal(rows.find(row => row[0] === label)?.[3], value);
  }
  assert.ok(!rows.some(row => row[2] === debt.category));
});

test("optional top-up comment survives reload, archive and workbook; empty stays optional", () => {
  let state = reducer(normalizeData(fixture), { type: "ADD_TOPUP", amount: 1000, comment: "  Деньги дал шеф  " });
  const topup = state.transactions.at(-1);
  assert.equal(topup.comment, "Деньги дал шеф");
  state = reducer(state, { type: "ADD_TOPUP", amount: 10, comment: "  " });
  assert.equal(state.transactions.at(-1).comment, undefined);
  const closed = reducer(state, { type: "CLOSE_REPORT", carryOver: true });
  const reopened = normalizeData(JSON.parse(JSON.stringify(closed)));
  const report = reopened.reports[0];
  assert.equal(reopened.balance, 60);
  assert.equal(report.totalTopup, 1010);
  assert.equal(report.transactions.find(t => t.id === topup.id).comment, "Деньги дал шеф");
  const w = XLSX.read(buildWorkbook(report), { type: "array" });
  const rows = XLSX.utils.sheet_to_json(w.Sheets["Отчёт"], { header: 1 });
  assert.ok(rows.some(row => row[2] === "Пополнение\nДеньги дал шеф" && row[3] === 1000));
  assert.ok(rows.some(row => row[2] === "Пополнение" && row[3] === 10));
});
