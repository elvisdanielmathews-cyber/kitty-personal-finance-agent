import { useState } from "react";
import { useFinance } from "../store.jsx";
import { addDays, daysFromToday, money, money0, sum, today } from "../util.js";
import { Panel, Bar } from "./parts.jsx";

export default function Insights() {
  const fin = useFinance();
  const d14 = fin.dueWithin(14);
  const now = new Date();
  const pace = now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const budgeted = fin.data.spending.filter((s) => s.budget > 0 || s.spent > 0);
  return (
    <div className="stack">
      <h1 className="page-title">Insights</h1>
      <Panel>
        <div className="figures">
          <Figure v={money(sum(fin.overdue, (b) => b.amount))} k="Overdue now" hot={fin.overdue.length > 0} />
          <Figure v={money0(sum(d14, (b) => b.amount))} k={`${d14.length} bills in 14 days`} />
          <Figure v={money0(fin.totalCardBalance)} k={fin.totalCardLimit ? `Card balances, ${Math.round((fin.totalCardBalance / fin.totalCardLimit) * 100)}% of limits` : "Card balances"} />
          <Figure v={money0(fin.totalSpent)} k={fin.totalBudget ? `Spent of ${money0(fin.totalBudget)} budget` : "Spent this month"} />
        </div>
      </Panel>

      <Panel title="Due over the next 30 days">
        <DueChart bills={fin.openBills} />
      </Panel>

      <div className="grid2">
        <Panel title="Spending this month">
          <p className="small muted" style={{ marginTop: 0 }}>The line on each bar is where you'd be by today if you spent evenly.</p>
          <div className="stack" style={{ gap: 12 }}>
            {budgeted.map((s) => (
              <div key={s.name}>
                <div className="spread small"><span>{s.name}</span>
                  <span className={"num" + (s.budget && s.spent > s.budget ? " alert-text" : "")}>{money0(s.spent)}{s.budget ? ` / ${money0(s.budget)}` : ""}</span></div>
                <Bar fraction={s.budget ? s.spent / s.budget : 0} hot={s.budget > 0 && s.spent > s.budget} pace={s.budget ? pace : null}
                  label={`${s.name}: ${money0(s.spent)} of ${money0(s.budget)}`} />
              </div>
            ))}
            {!budgeted.length && <p className="muted small">Link a bank in Settings to see spending by category.</p>}
          </div>
        </Panel>

        <Panel title="What to focus on">
          <ol className="list" style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {fin.advice.map((a, i) => (
              <li key={i} className="item" style={{ alignItems: "flex-start" }}>
                <span className={"icon-badge" + (a.urgent ? " hot" : "")} style={{ width: 28, height: 28, borderRadius: 999, fontWeight: 700, fontSize: 14 }}>{i + 1}</span>
                <div className="grow"><div style={{ fontWeight: 600 }}>{a.title}</div><div className="small muted">{a.detail}</div></div>
              </li>
            ))}
          </ol>
          {!fin.advice.length && <p className="muted small">All clear. Nothing needs attention.</p>}
        </Panel>
      </div>
    </div>
  );
}

const Figure = ({ v, k, hot }) => <div className="figure"><b className={"num" + (hot ? " alert-text" : "")}>{v}</b><span className="small muted">{k}</span></div>;

/** One bar per day for the next 30 days. Overdue bills are counted on today's bar, shown in red. */
function DueChart({ bills }) {
  const [hover, setHover] = useState(null);
  const days = Array.from({ length: 31 }, (_, i) => {
    const inDay = bills.filter((b) => { const n = daysFromToday(b.due_date); return i === 0 ? n <= 0 : n === i; });
    return { i, date: addDays(today(), i), total: sum(inDay, (b) => b.amount), bills: inDay, overdue: inDay.some((b) => daysFromToday(b.due_date) < 0) };
  });
  const W = 640, H = 200, L = 44, B = 22, T = 8;
  const max = Math.max(100, ...days.map((d) => d.total));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / step) * step;
  const ticks = [0, top / 2, top];
  const bw = (W - L) / 31;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  return (
    <div style={{ position: "relative" }}>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Bar chart of bills due each day for the next 30 days">
        {ticks.map((t) => (
          <g key={t}>
            <line className="gridline" x1={L} x2={W} y1={y(t)} y2={y(t)} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end">{money0(t)}</text>
          </g>
        ))}
        {days.map((d) => (
          <g key={d.i} onMouseEnter={() => setHover(d)} onMouseLeave={() => setHover(null)} onClick={() => setHover(d)}>
            <rect className="hit" x={L + d.i * bw} y={T} width={bw} height={H - T - B} />
            {d.total > 0 && (() => {
              const h = Math.max(3, y(0) - y(d.total));
              const x = L + d.i * bw + 1, w = bw - 2, r = Math.min(4, w / 2, h);
              return <path className={"barmark" + (d.overdue ? " hot" : "")} d={`M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + w - r} Q${x + w},${y(0) - h} ${x + w},${y(0) - h + r} V${y(0)} Z`} />;
            })()}
            {d.i % 7 === 0 && <text x={L + d.i * bw + bw / 2} y={H - 6} textAnchor="middle">{d.i === 0 ? "Today" : d.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</text>}
          </g>
        ))}
      </svg>
      {hover && hover.total > 0 && (
        <div className="tooltip" style={{ left: `${((L + hover.i * bw + bw / 2) / W) * 100}%`, top: `${(y(hover.total) / H) * 100}%` }}>
          <b>{hover.i === 0 ? "Today" : hover.date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}: {money(hover.total)}</b>
          {hover.bills.slice(0, 4).map((b) => <div key={b.id}>{b.name}{daysFromToday(b.due_date) < 0 ? " (overdue)" : ""}</div>)}
        </div>
      )}
      <div className="small muted row" style={{ gap: 14, marginTop: 6 }}>
        <span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: "var(--accent)", display: "inline-block" }} />Due</span>
        <span className="row" style={{ gap: 6 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: "var(--alert)", display: "inline-block" }} />Includes overdue</span>
      </div>
    </div>
  );
}
