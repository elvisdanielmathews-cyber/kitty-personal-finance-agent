// Copies the text-recognition (OCR) engine into public/ocr so the site serves it itself, with no outside CDN.
// It's only downloaded by a visitor's browser when they scan a paper bill.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const out = new URL("../public/ocr/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const tess = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(require.resolve("tesseract.js-core/package.json"));
const eng = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
copyFileSync(join(tess, "dist/worker.min.js"), join(out, "worker.min.js"));
for (const f of ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"]) copyFileSync(join(core, f), join(out, f));
copyFileSync(join(eng, "4.0.0_best_int/eng.traineddata.gz"), join(out, "eng.traineddata.gz"));
console.log("OCR files copied to public/ocr");
