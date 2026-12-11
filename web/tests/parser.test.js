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
    text: "Statement for policy 88. Premium $120.00. Coverage period Dec 15, 2026 to Jan 15, 2027." });
  assert.equal(r.date, "2026-12-15");
  assert.equal(r.dateGuessed, true);
});

test("store ads with dollar amounts are skipped", () => {
  const ad = parseEmail({ id: "ad1", from: "Big Store <deals@store.example>", subject: "Flash sale: $20 off your bill-sized cart!", received: recv,
    text: "Shop now and save up to $50. Limited time offer, use promo code SAVE20. Free shipping on orders over $35. Sale ends Dec 20." });
  assert.equal(ad, null);
  const card = parseEmail({ id: "ad2", from: "Bank <offers@bank.example>", subject: "You're pre-approved!", received: recv,
    text: "Apply now for a card with a $200 bonus. Exclusive offer, as low as 0% intro APR." });
  assert.equal(card, null);
});

test("an amount without bill wording isn't treated as a bill", () => {
  const r = parseEmail({ id: "n1", from: "News <n@x.com>", subject: "This week's statement from our CEO", received: recv,
    text: "We raised $5,000,000 for charity this year." });
  assert.equal(r, null);
});

test("Outlook's Other tab needs strong bill wording", () => {
  const e = { id: "o1", from: "Shop <s@x.com>", subject: "Your bill", received: recv, text: "Bill of $45.00 for your membership.", promo: true };
  assert.equal(parseEmail(e), null);
  assert.ok(parseEmail({ ...e, text: "Your bill of $45.00 is ready. Amount due $45.00, due date Dec 28." }));
});

import { parseDocument } from "../src/email/parser.js";
test("paper bill text from a scan", () => {
  const text = "LAKESIDE POWER & LIGHT\nPO Box 4410, Springfield\nAccount Number 0099-221-87\nStatement Date 12/02/2026\nThank you for your payment of $88.10\nAmount Due 96.12\nPayment Due Date Dec 22, 2026\n";
  const r = parseDocument(text, "scan001.pdf", new Date(2026, 11, 5));
  assert.equal(r.name, "LAKESIDE POWER & LIGHT");
  assert.equal(r.amount, 96.12);
  assert.equal(r.date, "2026-12-22");
  assert.equal(r.category, "Utilities");
  assert.equal(r.dateGuessed, false);
});

test("insurance notices with a scheduled payment are bills, not appointments", () => {
  const r = parseEmail({ id: "i1", from: "TFPA <noreply@tfpa.example>", subject: "Your policy payment", received: recv,
    text: "Policy number TX-88213. Your premium payment of $412.00 is scheduled for December 28, 2026. Call to schedule an inspection appointment if needed." });
  assert.equal(r.kind, "bill");
  assert.equal(r.category, "Insurance");
});
