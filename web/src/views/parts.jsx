import { ShieldPlus, House, Landmark, Zap, CreditCard, Car, CalendarClock, Repeat, FileText, ChevronRight } from "lucide-react";
import { money, relDue, daysFromToday, parseYmd } from "../util.js";

export const CATEGORY_ICON = {
  Insurance: ShieldPlus, Housing: House, Tax: Landmark, Utilities: Zap, "Credit cards": CreditCard,
  Auto: Car, Installments: CalendarClock, Subscriptions: Repeat, Other: FileText,
};

export function Panel({ title, action, children, style }) {
  return (
    <section className="panel" style={style}>
      {(title || action) && <div className="panel-head"><h2>{title}</h2>{action}</div>}
      {children}
    </section>
  );
}

export function BillRow({ bill, onClick, trailing }) {
  const Icon = CATEGORY_ICON[bill.category] ?? FileText;
  const late = !bill.paid_at && daysFromToday(bill.due_date) < 0;
  return (
    <div className="item" onClick={onClick} style={onClick ? { cursor: "pointer" } : undefined}>
      <div className={"icon-badge" + (late ? " hot" : "")}><Icon size={18} aria-hidden="true" /></div>
      <div className="grow">
        <div className="title">{bill.name}{bill.autopay && <span className="pill">Autopay</span>}</div>
        <div className={"small " + (late ? "alert-text" : "muted")}>{bill.paid_at ? "Paid" : relDue(bill.due_date)} · {bill.category}</div>
      </div>
      <div className="amount num">{money(bill.amount)}</div>
      {trailing}
    </div>
  );
}

export function AppointmentRow({ appt, trailing }) {
  const d = new Date(appt.starts_at);
  return (
    <div className="item" style={{ alignItems: "flex-start" }}>
      <div className="datebox" aria-hidden="true">
        <span>{d.toLocaleDateString("en-US", { month: "short" })}</span>
        <b>{d.getDate()}</b>
      </div>
      <div className="grow">
        <div className="title">{appt.title}</div>
        <div className="small muted">{d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</div>
        {appt.note && <div className="small muted">{appt.note}</div>}
      </div>
      {trailing}
    </div>
  );
}

export function Bar({ fraction, hot, pace, label }) {
  return (
    <div className={"bar" + (hot ? " hot" : "")} role="img" aria-label={label}>
      <i style={{ width: `${Math.min(Math.max(fraction, 0), 1) * 100}%` }} />
      {pace != null && <span className="pace" style={{ left: `calc(${pace * 100}% - 1px)` }} />}
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} onKeyDown={(e) => e.key === "Escape" && onClose()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export { ChevronRight, parseYmd };
