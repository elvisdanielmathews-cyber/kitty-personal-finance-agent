import test from "node:test";
import assert from "node:assert/strict";
import { parseEmail, amountIn, categoryFor } from "../src/email/parser.js";

const recv = new Date(2026, 11, 10);

test("utility bill with amount and due date", () => {
  const r = parseEmail({ id: "1", from: "Lakeside Power <b@x.com>", subject: "Your bill", received: recv,
    text: "Amount due: $96.12. Payment due date: December 20, 2026." });
  assert.equal(r.kind, "bill");
  assert.equal(r.amount, 96.12);
  assert.equal(r.date, "2026-12-20");
  assert.equal(r.category, "Utilities");
  assert.equal(r.name, "Lakeside Power");
});

test("autopay car loan with numeric date", () => {
  const r = parseEmail({ id: "2", from: "Auto Finance <a@x.com>", subject: "Auto loan", received: recv,
    text: "Your car payment of $489.00 will be withdrawn on 12/22/2026." });
  assert.equal(r.amount, 489);
  assert.equal(r.date, "2026-12-22");
  assert.equal(r.autopay, true);
  assert.equal(r.category, "Auto");
});

test("appointment with time and no year rolls into next year when needed", () => {
  const r = parseEmail({ id: "3", from: "Dental <d@x.com>", subject: "Appointment reminder", received: recv,
    text: "Your appointment scheduled for Jan 6 at 2:30 PM." });
  assert.equal(r.kind, "appointment");
  assert.equal(r.date, "2027-01-06");
  assert.equal(new Date(r.startsAt).getHours(), 14);
});

test("marketing email is ignored", () => {
  assert.equal(parseEmail({ id: "4", from: "Deals <n@x.com>", subject: "Big sale", received: recv, text: "Save $40 this weekend" }), null);
});

test("amount prefers labels and handles thousands", () => {
  assert.equal(amountIn("Fee $5. Statement balance: $1,284.33"), 1284.33);
  assert.equal(categoryFor("your hoa dues"), "Housing");
});

test("payment receipts are skipped", () => {
  assert.equal(parseEmail({ id: "6", from: "Power <p@x.com>", subject: "Thank you for your payment", received: recv,
    text: "We received your payment of $96.12 on December 9, 2026." }), null);
});

test("renewal with debit wording", () => {
  const r = parseEmail({ id: "7", from: "Cloud Co <c@x.com>", subject: "Your plan renews soon", received: recv,
    text: "Your annual plan will renew on January 3, 2027. $119.00 will be debited from your card." });
  assert.equal(r.amount, 119);
  assert.equal(r.date, "2027-01-03");
  assert.equal(r.autopay, true);
});

test("due date in a table a little further from the label", () => {
  const r = parseEmail({ id: "t1", from: "City Water <billing@citywater.example>", subject: "Your bill is ready", received: new Date(2026, 11, 1),
    text: "Account summary\nAccount number   0012-3344\nPayment due date ...................................................................................   12-28-2026\nAmount due   $64.10" });
  assert.equal(r.date, "2026-12-28");
  assert.equal(r.amount, 64.1);
  assert.equal(r.dateGuessed, false);
});

test("no due wording: the next date mentioned is a guess", () => {
  const r = parseEmail({ id: "t2", from: "Shield Insurance <no-reply@shield.example>", subject: "Your statement", received: new Date(2026, 11, 1),
    text: "Statement for policy 88. Total $120.00. Coverage period Dec 15, 2026 to Jan 15, 2027." });
  assert.equal(r.date, "2026-12-15");
  assert.equal(r.dateGuessed, true);
});
