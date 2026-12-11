// Reminders on the web: (1) a browser notification while Kitty is open, and
// (2) a calendar file with alerts, which works on any phone or computer even when the site is closed.
import { useEffect } from "react";
import { daysFromToday, money, parseYmd } from "./util.js";

const SHOWN = "kitty.notified";

export function notificationsOn() {
  return "Notification" in window && Notification.permission === "granted" && localStorage.getItem("kitty.notify") === "1";
}

export async function enableNotifications() {
  if (!("Notification" in window)) throw new Error("This browser doesn't support notifications.");
  const p = await Notification.requestPermission();
  if (p !== "granted") throw new Error("Notifications are blocked for this site in your browser settings.");
  localStorage.setItem("kitty.notify", "1");
}
export function disableNotifications() { localStorage.removeItem("kitty.notify"); }

/** Once a day, notify about bills due within the reminder window (or overdue). */
export function useReminders(fin) {
  useEffect(() => {
    if (!fin.data || !notificationsOn()) return;
    const today = new Date().toDateString();
    let shown = {};
    try { shown = JSON.parse(localStorage.getItem(SHOWN)) || {}; } catch { /* ignore */ }
    if (shown.day !== today) shown = { day: today, ids: [] };
    const due = fin.openBills.filter((b) => (b.remind || daysFromToday(b.due_date) < 0) && !b.autopay && daysFromToday(b.due_date) <= fin.data.reminderDays);
    for (const b of due) {
      if (shown.ids.includes(b.id)) continue;
      const n = daysFromToday(b.due_date);
      new Notification(n < 0 ? `Overdue: ${b.name}` : `${b.name} is due ${n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`}`, { body: money(b.amount), tag: b.id });
      shown.ids.push(b.id);
    }
    localStorage.setItem(SHOWN, JSON.stringify(shown));
  }, [fin.data, fin.openBills]);
}

/** An .ics file with one all-day event per open bill, each with an alert `days` before at 9 AM. */
export function calendarFile(bills, appointments, days) {
  const esc = (s) => String(s).replace(/[\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const d8 = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const utc = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const stamp = utc(new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kitty//Bills//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Kitty bills"];
  for (const b of bills) {
    const start = parseYmd(b.due_date);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    lines.push("BEGIN:VEVENT", `UID:kitty-bill-${b.id}`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d8(start)}`, `DTEND;VALUE=DATE:${d8(end)}`,
      `SUMMARY:${esc(`${b.name} due: ${money(b.amount)}${b.autopay ? " (autopay)" : ""}`)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`${b.name} is due`)}`, `TRIGGER:-P${Math.max(days - 1, 0)}DT15H`, "END:VALARM", "END:VEVENT");
  }
  for (const a of appointments) {
    const start = new Date(a.starts_at);
    lines.push("BEGIN:VEVENT", `UID:kitty-appt-${a.id}`, `DTSTAMP:${stamp}`, `DTSTART:${utc(start)}`, `DTEND:${utc(new Date(start.getTime() + 3600e3))}`,
      `SUMMARY:${esc(a.title)}`, ...(a.note ? [`DESCRIPTION:${esc(a.note)}`] : []),
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(a.title)}`, "TRIGGER:-P1D", "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadCalendar(fin) {
  const blob = new Blob([calendarFile(fin.openBills, fin.appointments, fin.data.reminderDays)], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "kitty-bills.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
