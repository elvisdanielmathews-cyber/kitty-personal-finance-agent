// Reads a scanned or photographed paper bill: Claude reads it when the site has an API key,
// otherwise the browser reads the text itself (PDF text, or OCR for pictures and scanned PDFs).
import { accessToken } from "../supabase.js";
import { parseDocument } from "../email/parser.js";

const MAX_SIDE = 2000;       // pixels; enough to read small print, small enough to upload quickly
const MAX_UPLOAD = 3.2e6;    // bytes before base64 (the server accepts about 4.5 MB)

let aiOn;
async function aiEnabled() {
  if (aiOn !== undefined) return aiOn;
  try { aiOn = !!(await (await fetch("/api/read-bill")).json()).enabled; } catch { aiOn = false; }
  return aiOn;
}

const isPdf = (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Couldn't open ${file.name}. Try a JPG, PNG or PDF.`));
    img.src = URL.createObjectURL(file);
  });
}

function toCanvas(source, w, h) {
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

const canvasBlob = (c) => new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
async function base64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function pdfjs() {
  const lib = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  lib.GlobalWorkerOptions.workerSrc = worker;
  return lib;
}

/** First pages of a PDF: their text, and each page drawn on a canvas (for preview and OCR). */
async function readPdf(file, pages = 2) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  let text = "";
  const canvases = [];
  for (let n = 1; n <= Math.min(pages, doc.numPages); n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    text += content.items.map((it) => it.str + (it.hasEOL ? "\n" : " ")).join("") + "\n";
    const vp = page.getViewport({ scale: 1 });
    const scale = Math.min(2.5, MAX_SIDE / Math.max(vp.width, vp.height));
    const view = page.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = view.width; c.height = view.height;
    await page.render({ canvasContext: c.getContext("2d"), viewport: view }).promise;
    canvases.push(c);
  }
  return { text, canvases };
}

let workerPromise;
async function ocr(canvases, onProgress) {
  workerPromise ??= (async () => {
    const { createWorker } = await import("tesseract.js");
    return createWorker("eng", 1, {
      workerPath: "/ocr/worker.min.js", corePath: "/ocr/", langPath: "/ocr/",
      logger: (m) => { if (m.status === "recognizing text") onProgress?.(`Reading the page… ${Math.round(m.progress * 100)}%`); },
    });
  })();
  const worker = await workerPromise;
  let text = "";
  for (const c of canvases) text += (await worker.recognize(c)).data.text + "\n";
  return text;
}

/**
 * Returns { name, amount, date, category, autopay, dateGuessed, notBill, preview, via }.
 * preview is an image URL for showing the page next to the form.
 */
export async function readBill(file, onProgress) {
  onProgress?.(`Opening ${file.name}…`);
  let canvases, pdfText = "", upload;
  if (isPdf(file)) {
    ({ text: pdfText, canvases } = await readPdf(file));
    upload = file.size <= MAX_UPLOAD ? { mediaType: "application/pdf", blob: file } : { mediaType: "image/jpeg", blob: await canvasBlob(canvases[0]) };
  } else {
    const img = await loadImage(file);
    canvases = [toCanvas(img, img.naturalWidth, img.naturalHeight)];
    upload = { mediaType: "image/jpeg", blob: await canvasBlob(canvases[0]) };
  }
  const preview = canvases[0].toDataURL("image/jpeg", 0.7);

  // 1. Claude, when switched on.
  if (await aiEnabled()) {
    try {
      onProgress?.("Reading the bill with AI…");
      const token = await accessToken();
      const r = await fetch("/api/read-bill", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mediaType: upload.mediaType, data: await base64(upload.blob) }),
      });
      if (r.ok) {
        const x = await r.json();
        return { name: x.payee || "", amount: x.amount, date: x.due_date, category: x.category || "Other", autopay: !!x.autopay,
          dateGuessed: !x.sure, notBill: !x.is_bill, preview, via: "ai" };
      }
    } catch { /* fall through to reading it here */ }
  }

  // 2. In the browser: the PDF's own text, or OCR when it's a picture or a scanned PDF.
  let text = pdfText;
  if (text.replace(/\s/g, "").length < 40) {
    onProgress?.("Reading the page… (the first time takes a little longer)");
    text = await ocr(canvases, onProgress);
  }
  return { ...parseDocument(text, file.name), notBill: false, preview, via: "ocr" };
}
