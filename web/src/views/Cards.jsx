import { useFinance } from "../store.jsx";
import { money, money0, relDue } from "../util.js";
import { Panel, Bar } from "./parts.jsx";

export default function Cards() {
  const fin = useFinance();
  const cards = fin.data.cards;
  const util = fin.totalCardLimit ? fin.totalCardBalance / fin.totalCardLimit : 0;
  return (
    <div className="stack">
      <div>
        <h1 className="page-title">Credit cards</h1>
        <p className="page-sub">{cards.length ? `${money0(fin.totalCardBalance)} owed across ${cards.length} cards, ${Math.round(util * 100)}% of your limits.` : "Link a bank in Settings to see card balances, spending and due dates."}</p>
      </div>
      <div className="grid2">
        {cards.map((c) => {
          const u = c.limit ? c.balance / c.limit : 0;
          return (
            <Panel key={c.id} title={<>{c.name} <span className="muted small">•••• {c.mask}</span></>}>
              <div className="spread" style={{ alignItems: "flex-end", marginBottom: 8 }}>
                <div><div className="small muted">Balance</div><div className="num" style={{ fontSize: 26, fontWeight: 750 }}>{money(c.balance)}</div></div>
                <div className="small muted num" style={{ textAlign: "right" }}>{Math.round(u * 100)}% of {money0(c.limit)}</div>
              </div>
              <Bar fraction={u} hot={u > 0.3} label={`${Math.round(u * 100)} percent of limit used`} />
              <div className="list" style={{ marginTop: 10 }}>
                <Line k="Spent this month" v={money(c.spent_month)} />
                <Line k="Statement balance" v={money(c.statement)} />
                <Line k="Minimum due" v={money(c.minimum)} />
                <Line k="Payment" v={c.due_date ? relDue(c.due_date) : "No date yet"} />
                <Line k="APR" v={`${c.apr}%`} />
              </div>
              {u > 0.3 && <p className="small alert-text" style={{ margin: "8px 0 0" }}>Above 30% of the limit, which can lower your credit score.</p>}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

const Line = ({ k, v }) => <div className="item" style={{ padding: "7px 0" }}><span className="grow muted small">{k}</span><span className="num small" style={{ fontWeight: 600 }}>{v}</span></div>;
