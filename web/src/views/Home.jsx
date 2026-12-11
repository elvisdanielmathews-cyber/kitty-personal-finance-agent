import { AlertCircle, ChevronRight } from "lucide-react";
import Kitty from "../Kitty.jsx";
import { useFinance } from "../store.jsx";
import { money, money0, sum } from "../util.js";
import { Panel, BillRow, AppointmentRow } from "./parts.jsx";

/** Home: one number, anything overdue, the next three bills and the next appointment. Details live on the other tabs. */
export default function Home() {
  const fin = useFinance();
  const due = fin.dueWithin(14);
  const next = fin.openBills.filter((b) => !fin.overdue.includes(b)).slice(0, 3);
  const appt = fin.appointments[0];
  const dateLine = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  if (!fin.data.bills.length) {
    return (
      <div className="hero stack" style={{ alignItems: "center" }}>
        <Kitty size={140} />
        <h1 className="page-title">No bills yet</h1>
        <p className="muted" style={{ maxWidth: 380 }}>Connect your email and Kitty will find bills, statements and appointments. For paper bills, scan or upload them. You can also add them by hand.</p>
        <div className="row"><a className="btn primary" href="#/settings">Connect email</a><a className="btn" href="#/bills?scan=1">Scan or upload</a><a className="btn" href="#/bills?add=1">Add a bill</a></div>
      </div>
    );
  }

  return (
    <div className="stack" style={{ maxWidth: 560, margin: "0 auto" }}>
      <div className="hero">
        <Kitty size={120} />
        <div className="muted small">{dateLine}</div>
        <div className="muted" style={{ marginTop: 8 }}>Due in the next two weeks</div>
        <div className="big num">{money0(sum(due, (b) => b.amount))}</div>
        <div className="muted small">{due.length} bill{due.length === 1 ? "" : "s"}</div>
      </div>

      {fin.overdue.length > 0 && (
        <a className="overdue-bar" href="#/bills">
          <AlertCircle size={20} aria-hidden="true" />
          <span>{fin.overdue.length} overdue · {money(sum(fin.overdue, (b) => b.amount))}</span>
          <ChevronRight className="chev" size={18} aria-hidden="true" />
        </a>
      )}

      <Panel title="Next up" action={<a href="#/bills">All bills</a>}>
        <div className="list">{next.map((b) => <BillRow key={b.id} bill={b} />)}</div>
        {!next.length && <p className="muted small">Nothing coming up. Nice.</p>}
      </Panel>

      {appt && (
        <Panel title="Next appointment" action={<a href="#/appointments">All</a>}>
          <div className="list"><AppointmentRow appt={appt} /></div>
        </Panel>
      )}
    </div>
  );
}
