import { addDays, today, ymd, uid } from "./util.js";

const d = (n) => ymd(addDays(today(), n));
const at = (n, h, m = 0) => {
  const x = addDays(today(), n);
  x.setHours(h, m, 0, 0);
  return x.toISOString();
};
const bill = (name, category, amount, n, autopay = false) =>
  ({ id: uid(), name, category, amount, due_date: d(n), autopay, paid_at: null, remind: !autopay, source: "manual" });

/** Sample data, dated relative to today. Matches the iPhone app's sample set. */
export function sampleData() {
  return {
    bills: [
      bill("Electricity", "Utilities", 118.4, -1),
      bill("Streaming video", "Subscriptions", 15.49, 2, true),
      bill("Medical insurance premium", "Insurance", 412, 3),
      bill("Dental insurance", "Insurance", 38, 3),
      bill("Vision insurance", "Insurance", 14, 3),
      bill("Mortgage", "Housing", 2140, 5, true),
      bill("Laptop pay-later, 3 of 6", "Installments", 216.5, 6),
      bill("Water and sewer", "Utilities", 64.2, 8),
      bill("HOA dues", "Housing", 185, 9),
      bill("Travel card statement", "Credit cards", 1284.33, 10),
      bill("Music streaming", "Subscriptions", 11.99, 11, true),
      bill("Car payment, 29 of 60", "Auto", 489, 12, true),
      bill("Internet", "Utilities", 70, 14, true),
      bill("Cloud storage", "Subscriptions", 2.99, 16, true),
      bill("Auto insurance", "Insurance", 156, 17),
      bill("Cashback card statement", "Credit cards", 642.1, 19),
      bill("Phone installment, 14 of 24", "Installments", 41.67, 20),
      bill("Gym membership", "Subscriptions", 39.99, 22, true),
      bill("Estimated tax, Q4", "Tax", 1200, 28),
      bill("Property tax, 2nd half", "Tax", 2310, 45),
    ],
    cards: [
      { id: uid(), name: "Travel card", mask: "4821", limit: 12000, balance: 3420, statement: 1284.33, minimum: 35, due_date: d(10), spent_month: 1980, apr: 24.99 },
      { id: uid(), name: "Cashback card", mask: "0937", limit: 6000, balance: 4410, statement: 642.1, minimum: 45, due_date: d(19), spent_month: 1310, apr: 27.49 },
      { id: uid(), name: "Store card", mask: "2210", limit: 2500, balance: 180, statement: 0, minimum: 0, due_date: d(24), spent_month: 180, apr: 29.99 },
    ],
    appointments: [
      { id: uid(), title: "Dental cleaning", starts_at: at(4, 9, 30), note: "Dental plan, $25 copay expected" },
      { id: uid(), title: "Car service, 30k miles", starts_at: at(9, 8), note: "Dealer estimate about $140" },
      { id: uid(), title: "Eye exam", starts_at: at(15, 16, 15), note: "Vision plan, $10 copay; $150 frames allowance" },
      { id: uid(), title: "Annual physical", starts_at: at(27, 11), note: "Preventive visit, $0 expected" },
      { id: uid(), title: "Tax prep with accountant", starts_at: at(40, 14), note: "Bring 1099s and mortgage interest statement" },
    ],
    spending: [
      { name: "Groceries", spent: 612, budget: 700 },
      { name: "Dining out", spent: 488, budget: 300 },
      { name: "Gas", spent: 164, budget: 220 },
      { name: "Shopping", spent: 530, budget: 400 },
      { name: "Entertainment", spent: 96, budget: 150 },
      { name: "Health", spent: 80, budget: 150 },
      { name: "Household", spent: 142, budget: 200 },
    ],
    reminderDays: 3,
  };
}

/** A few made-up emails so the import screen can be tried without connecting a mailbox. */
export function sampleEmails() {
  const fmt = (n) => addDays(today(), n).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return [
    { id: "sample:1", from: "Lakeside Power <billing@lakesidepower.example>", subject: "Your December electric bill is ready",
      received: addDays(today(), -3), text: `Hello, your bill is ready. Amount due: $96.12. Payment due date: ${fmt(9)}. Thank you for being a customer.` },
    { id: "sample:2", from: "BrightSmile Dental <frontdesk@brightsmile.example>", subject: "Appointment reminder",
      received: addDays(today(), -1), text: `This is a reminder of your appointment scheduled for ${fmt(6)} at 2:30 PM with Dr. Lee. Expected copay $25.` },
    { id: "sample:3", from: "Summit Auto Finance <noreply@summitauto.example>", subject: "Your auto loan payment",
      received: addDays(today(), -2), text: `Your car payment of $489.00 will be withdrawn on ${fmt(12)} by automatic payment.` },
    { id: "sample:4", from: "Maple Grove HOA <board@maplegrovehoa.example>", subject: "Q1 association dues invoice",
      received: addDays(today(), -4), text: `Homeowners association dues invoice. Total due $185.00, pay by ${fmt(25)}.` },
    { id: "sample:5", from: "Weekly Deals <news@shop.example>", subject: "Our biggest sale of the year",
      received: addDays(today(), -1), text: "Save 40% on everything this weekend only." },
  ];
}
