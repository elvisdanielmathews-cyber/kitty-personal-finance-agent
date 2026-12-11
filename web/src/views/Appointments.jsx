import { useState } from "react";
import { Plus, ReceiptText, Trash2 } from "lucide-react";
import { useFinance } from "../store.jsx";
import { Panel, AppointmentRow, Modal } from "./parts.jsx";
import { ymd, today } from "../util.js";
import { categoryFor } from "../email/parser.js";
import { saveRule } from "../email/rules.js";
import BillForm from "./BillForm.jsx";

export default function Appointments() {
  const fin = useFinance();
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(null); // appointment being turned into a bill
  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1 className="page-title">Appointments</h1>
          <p className="page-sub" style={{ margin: 0 }}>Doctor, dentist, car service and anything else with a cost.</p>
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" />Add</button>
      </div>
      <Panel>
        <div className="list">
          {fin.appointments.map((a) => (
            <AppointmentRow key={a.id} appt={a}
              trailing={
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" title="This is a bill, not an appointment" onClick={() => setMoving(a)}>
                    <ReceiptText size={16} aria-hidden="true" /><span className="label">It's a bill</span><span className="sr-only">: move {a.title} to Bills</span>
                  </button>
                  <button className="btn sm" title="Delete" onClick={() => fin.deleteAppointment(a.id)}><Trash2 size={16} aria-hidden="true" /><span className="sr-only">Delete {a.title}</span></button>
                </div>} />
          ))}
        </div>
        {!fin.appointments.length && <p className="muted small">No upcoming appointments.</p>}
      </Panel>
      {moving && (
        <BillForm title="Move to Bills"
          note={<div className="notice small" style={{ marginBottom: 10 }}>Kitty will remove this from Appointments{moving.source === "email" ? ` and treat future emails from ${moving.title} as bills` : ""}.</div>}
          initial={{ name: moving.title, due_date: ymd(new Date(moving.starts_at)), amount: moving.expected_cost != null ? String(moving.expected_cost) : (moving.note?.match(/\$([\d,]+(?:\.\d{2})?)/)?.[1]?.replace(/,/g, "") ?? ""),
            category: categoryFor(moving.title.toLowerCase()) === "Other" ? "Insurance" : categoryFor(moving.title.toLowerCase()) }}
          onClose={() => setMoving(null)}
          onSave={async (form) => {
            const a = moving; setMoving(null);
            await fin.addBill({ ...form, source: a.source === "email" ? "email" : "manual", external_id: a.external_id || null });
            await fin.deleteAppointment(a.id);
            if (a.source === "email") await saveRule(a.title, { kind: "bill", category: form.category });
          }} />
      )}
      {adding && <AppointmentForm onClose={() => setAdding(false)} onSave={async (a) => { await fin.addAppointment(a); setAdding(false); }} />}
    </div>
  );
}

function AppointmentForm({ onSave, onClose }) {
  const [f, setF] = useState({ title: "", date: ymd(today()), time: "09:00", note: "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal title="Add an appointment" onClose={onClose}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        const [y, m, d] = f.date.split("-").map(Number);
        const [h, mi] = (f.time || "09:00").split(":").map(Number);
        onSave({ title: f.title.trim(), starts_at: new Date(y, m - 1, d, h, mi).toISOString(), note: f.note.trim() || null });
      }}>
        <label className="field">What<input autoFocus required value={f.title} onChange={set("title")} placeholder="e.g. Eye exam" /></label>
        <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label className="field">Date<input type="date" required value={f.date} onChange={set("date")} /></label>
          <label className="field">Time<input type="time" value={f.time} onChange={set("time")} /></label>
        </div>
        <label className="field">Note<input value={f.note} onChange={set("note")} placeholder="Copay, what to bring…" /></label>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!f.title.trim()}>Save</button>
        </div>
      </form>
    </Modal>
  );
}
