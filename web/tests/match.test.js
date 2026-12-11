import test from "node:test";
import assert from "node:assert/strict";
import { confident, duplicate } from "../src/email/match.js";
import { ymd, addDays, today } from "../src/util.js";

const day = (n) => ymd(addDays(today(), n));

test("bills with an amount and an upcoming due date are added automatically", () => {
  assert.equal(confident({ kind: "bill", amount: 82.5, date: day(10) }), true);
  assert.equal(confident({ kind: "bill", amount: null, date: day(10) }), false);
  assert.equal(confident({ kind: "bill", amount: 40, date: null }), false);
  assert.equal(confident({ kind: "bill", amount: 40, date: day(-30) }), false, "long past due goes to review");
  assert.equal(confident({ kind: "appointment", date: day(3) }), true);
});

test("a second email about the same bill is a duplicate", () => {
  const bills = [{ name: "Lakeside Power", due_date: day(10), amount: 82.5 }];
  assert.equal(duplicate({ kind: "bill", name: "Lakeside power", date: day(10), amount: 82.5 }, bills, []), true);
  assert.equal(duplicate({ kind: "bill", name: "Lakeside Power", date: day(12), amount: 82.5 }, bills, []), true);
  assert.equal(duplicate({ kind: "bill", name: "Lakeside Power", date: day(40), amount: 82.5 }, bills, []), false, "next month's bill is new");
  assert.equal(duplicate({ kind: "bill", name: "City Water", date: day(10), amount: 82.5 }, bills, []), false);
});
