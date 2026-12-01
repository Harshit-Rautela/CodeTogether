import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Enable DevTools only during development.
    apply: "serve",
  },

  plugins: [react()],

  resolve: {
    alias: [
      {
        find: "monaco-editor/esm/vs/editor/editor.api.js",
        replacement: fileURLToPath(
          new URL(
            "./node_modules/monaco-editor/esm/vs/editor/editor.api.js",
            import.meta.url
          )
        ),
      },
    ],
  },
});