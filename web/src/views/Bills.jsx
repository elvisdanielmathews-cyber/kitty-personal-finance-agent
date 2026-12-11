import { useEffect, useState } from "react";
import { Check, Plus, ScanLine, Undo2 } from "lucide-react";
import { useFinance } from "../store.jsx";
import { CATEGORIES, daysFromToday, money, sum } from "../util.js";
import { Panel, BillRow } from "./parts.jsx";
import BillForm from "./BillForm.jsx";
import ScanUpload from "./ScanUpload.jsx";

export default function Bills() {
  const fin = useFinance();
  const [cat, setCat] = useState("All");
  const [showPaid, setShowPaid] = useState(false);
  const [editing, setEditing] = useState(null); // null | "new" | bill
  const [scanning, setScanning] = useState(false);
  useEffect(() => {
    if (window.location.hash.includes("add=1")) setEditing("new");
    if (window.location.hash.includes("scan=1")) setScanning(true);
  }, []);

  const match = (b) => cat === "All" || b.category === cat;
  const open = fin.openBills.filter(match);
  const groups = [
    ["Overdue", open.filter((b) => daysFromToday(b.due_date) < 0)],
    ["Next 7 days", open.filter((b) => { const n = daysFromToday(b.due_date); return n >= 0 && n <= 7; })],
    ["Next 30 days", open.filter((b) => { const n = daysFromToday(b.due_date); return n > 7 && n <= 30; })],
    ["Later", open.filter((b) => daysFromToday(b.due_date) > 30)],
  ].filter(([, xs]) => xs.length);
  const paid = fin.data.bills.filter((b) => b.paid_at && match(b)).sort((a, b) => (a.paid_at < b.paid_at ? 1 : -1));
  const used = CATEGORIES.filter((c) => fin.data.bills.some((b) => b.category === c));

  const save = async (form) => {
    if (editing === "new") await fin.addBill(form);
    else await fin.updateBill(editing.id, form);
    setEditing(null);
  };

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1 className="page-title">Bills</h1>
          <p className="page-sub" style={{ margin: 0 }}>{open.length} open · {money(sum(open, (b) => b.amount))}</p>
        </div>
        <div className="row" style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
          <button className="btn" onClick={() => setScanning(true)}><ScanLine size={18} aria-hidden="true" />Scan or upload</button>
          <button className="btn primary" onClick={() => setEditing("new")}><Plus size={18} aria-hidden="true" />Add bill</button>
        </div>
      </div>

      <div className="chips" role="group" aria-label="Filter by type">
        {["All", ...used].map((c) => <button key={c} className="chip" aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>)}
      </div>

      {groups.map(([label, bills]) => (
        <Panel key={label} title={<span className={label === "Overdue" ? "alert-text" : undefined}>{label}</span>} action={<span className="small muted num">{money(sum(bills, (b) => b.amount))}</span>}>
          <div className="list">
            {bills.map((b) => (
              <BillRow key={b.id} bill={b} onClick={() => setEditing(b)}
                trailing={<button className="btn sm" title="Mark paid" aria-label={`Mark ${b.name} paid`} onClick={(e) => { e.stopPropagation(); fin.markPaid(b.id); }}><Check size={16} aria-hidden="true" /><span className="label">Paid</span></button>} />
            ))}
          </div>
        </Panel>
      ))}
      {!groups.length && <p className="muted">No open bills{cat !== "All" ? ` in ${cat}` : ""}.</p>}

      {paid.length > 0 && (
        <div>
          <button className="linkbtn" onClick={() => setShowPaid(!showPaid)}>{showPaid ? "Hide" : "Show"} paid ({paid.length})</button>
          {showPaid && (
            <Panel style={{ marginTop: 10 }}>
              <div className="list">
                {paid.map((b) => (
                  <BillRow key={b.id} bill={b}
                    trailing={<button className="btn sm" title="Mark not paid" onClick={() => fin.markPaid(b.id, false)}><Undo2 size={16} aria-hidden="true" /><span className="sr-only">Mark not paid</span></button>} />
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}

      {scanning && <ScanUpload onClose={() => { setScanning(false); if (window.location.hash.includes("scan=1")) window.history.replaceState(null, "", "#/bills"); }} />}
      {editing && (
        <BillForm bill={editing === "new" ? null : editing} onClose={() => { setEditing(null); if (window.location.hash.includes("add=1")) window.history.replaceState(null, "", "#/bills"); }}
          onSave={save} onDelete={editing !== "new" ? () => { fin.deleteBill(editing.id); setEditing(null); } : null} />
      )}
    </div>
  );
}
