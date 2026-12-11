import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useFinance } from "../store.jsx";
import { Panel, AppointmentRow, Modal } from "./parts.jsx";
import { ymd, today } from "../util.js";

export default function Appointments() {
  const fin = useFinance();
  const [adding, setAdding] = useState(false);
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
              trailing={<button className="btn sm" title="Delete" onClick={() => fin.deleteAppointment(a.id)}><Trash2 size={16} aria-hidden="true" /><span className="sr-only">Delete {a.title}</span></button>} />
          ))}
        </div>
        {!fin.appointments.length && <p className="muted small">No upcoming appointments.</p>}
      </Panel>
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
