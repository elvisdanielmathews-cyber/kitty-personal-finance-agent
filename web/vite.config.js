import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// `npm run build:demo` makes one self-contained HTML file that runs on sample data only.
export default defineConfig(({ mode }) => ({
  plugins: mode === "demo" ? [react(), viteSingleFile()] : [react()],
  build: mode === "demo" ? { outDir: "dist-demo" } : {},
  define: mode === "demo" ? { "import.meta.env.VITE_DEMO_ONLY": JSON.stringify("1") } : {},
}));
