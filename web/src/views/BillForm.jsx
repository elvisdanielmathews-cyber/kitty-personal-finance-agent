import { useState } from "react";
import { CATEGORIES, ymd, today } from "../util.js";
import { Modal } from "./parts.jsx";

/** Add or edit a bill. `bill` is null when adding; `initial` pre-fills a new one (from a scan, say). */
export default function BillForm({ bill, initial, onSave, onDelete, onClose, title, note, cancelLabel = "Cancel" }) {
  const [f, setF] = useState(() => bill
    ? { name: bill.name, category: bill.category, amount: String(bill.amount), due_date: bill.due_date, autopay: !!bill.autopay, remind: !!bill.remind }
    : { name: "", category: "Utilities", amount: "", due_date: ymd(today()), autopay: false, remind: true, ...initial });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const valid = f.name.trim() && Number(f.amount) >= 0 && f.amount !== "" && f.due_date;

  return (
    <Modal title={title || (bill ? "Edit bill" : "Add a bill")} onClose={onClose}>
      {note}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) onSave({ ...f, name: f.name.trim(), amount: Number(f.amount) }); }}>
        <label className="field">Name<input autoFocus={!initial} value={f.name} onChange={set("name")} placeholder="e.g. Electricity" required /></label>
        <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label className="field">Amount<input type="number" inputMode="decimal" step="0.01" min="0" value={f.amount} onChange={set("amount")} required /></label>
          <label className="field">Due date<input type="date" value={f.due_date} onChange={set("due_date")} required /></label>
        </div>
        <label className="field">Type<select value={f.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="check"><input type="checkbox" checked={f.autopay} onChange={set("autopay")} />Paid automatically (autopay)</label>
        <label className="check"><input type="checkbox" checked={f.remind} onChange={set("remind")} />Remind me before it's due</label>
        <div className="spread" style={{ marginTop: 6 }}>
          {onDelete ? <button type="button" className="btn danger" onClick={onDelete}>Delete</button> : <span />}
          <div className="row">
            <button type="button" className="btn" onClick={onClose}>{cancelLabel}</button>
            <button className="btn primary" disabled={!valid}>Save</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
