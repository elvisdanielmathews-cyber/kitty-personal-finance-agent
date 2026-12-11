import { useRef, useState } from "react";
import { Camera, FileUp } from "lucide-react";
import { useFinance } from "../store.jsx";
import { readBill } from "../scan/readBill.js";
import { ymd, today } from "../util.js";
import { Modal } from "./parts.jsx";
import BillForm from "./BillForm.jsx";

const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif";

/** Add bills from paper mail: pick or drop files (or take a photo), Kitty reads each one, you check and save. */
export default function ScanUpload({ onClose }) {
  const fin = useFinance();
  const [queue, setQueue] = useState([]);       // files still to do
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  const [current, setCurrent] = useState(null); // { file, result }
  const [dragging, setDragging] = useState(false);
  const pick = useRef(null), camera = useRef(null);

  const next = async (files) => {
    setCurrent(null);
    if (!files.length) { setQueue([]); setBusy(""); onClose(); return; }
    const [file, ...rest] = files;
    setQueue(rest); setError(null);
    try {
      const result = await readBill(file, setBusy);
      setBusy("");
      setCurrent({ file, result });
    } catch (e) {
      setBusy("");
      setError(`${file.name}: ${e.message || "couldn't be read"}`);
      setCurrent({ file, result: { preview: null, name: "", amount: null, date: null, category: "Other", dateGuessed: true } });
    }
  };

  const start = (list) => {
    const files = [...list].filter((f) => /pdf|image/.test(f.type) || /\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(f.name));
    if (!files.length) { setError("Choose a PDF or a picture (JPG or PNG)."); return; }
    setTotal(files.length);
    next(files);
  };

  const position = total > 1 ? ` (${total - queue.length} of ${total})` : "";

  if (current) {
    const r = current.result;
    const note = (
      <div className="stack" style={{ gap: 8, marginBottom: 10 }}>
        {r.preview && <img src={r.preview} alt={`Page from ${current.file.name}`} style={{ maxHeight: 220, objectFit: "contain", borderRadius: 8, border: "1px solid var(--line)", background: "#fff" }} />}
        {error ? <div className="notice error small">{error}. Fill it in by hand, or skip it.</div>
          : r.notBill ? <div className="notice small">This doesn't look like a bill. Skip it, or fill it in if it is one.</div>
          : <div className="notice small">Check what Kitty read{r.dateGuessed || r.amount == null ? ", especially the amount and due date" : ""}, then save.</div>}
      </div>
    );
    return (
      <BillForm key={current.file.name + queue.length} title={`Paper bill${position}`} note={note} cancelLabel={queue.length ? "Skip" : "Cancel"}
        initial={{ name: r.name || "", amount: r.amount != null ? String(r.amount) : "", due_date: r.date || ymd(today()),
          category: r.category || "Other", autopay: !!r.autopay, remind: !r.autopay }}
        onClose={() => next(queue)}
        onSave={async (form) => {
          await fin.addBill({ ...form, source: "manual", source_detail: `Paper bill: ${current.file.name}`.slice(0, 200) });
          next(queue);
        }} />
    );
  }

  return (
    <Modal title="Scan or upload a bill" onClose={() => onClose()}>
      <div className="stack">
        <div
          className="dropzone"
          data-dragging={dragging || undefined}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); start(e.dataTransfer.files); }}
          style={{ border: "2px dashed var(--line)", borderRadius: 12, padding: "22px 14px", textAlign: "center", background: dragging ? "var(--accent-soft)" : undefined }}
        >
          <FileUp size={28} aria-hidden="true" />
          <p style={{ margin: "8px 0 12px" }}>Drop PDFs or photos of your bills here</p>
          <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <button className="btn primary" disabled={!!busy} onClick={() => pick.current.click()}><FileUp size={18} aria-hidden="true" />Choose files</button>
            <button className="btn" disabled={!!busy} onClick={() => camera.current.click()}><Camera size={18} aria-hidden="true" />Take a photo</button>
          </div>
          <input ref={pick} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { start(e.target.files); e.target.value = ""; }} />
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { start(e.target.files); e.target.value = ""; }} />
        </div>
        {busy && <p className="small muted" role="status" style={{ margin: 0 }}>{busy}</p>}
        {error && !current && <div className="notice error small">{error}</div>}
        <p className="tiny muted" style={{ margin: 0 }}>
          <b>Using a scanner?</b> Websites can't control a scanner directly, so scan with your computer's app first: Windows Scan or Windows Fax and Scan on a PC, Image Capture on a Mac, or your printer's own app. Save it as a PDF or picture, then choose it here. Many scanners can also save straight to a folder.
        </p>
        <p className="tiny muted" style={{ margin: 0 }}>You check every bill before it's saved. The file itself isn't kept.</p>
      </div>
    </Modal>
  );
}
