import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  assetsInclude: [/\.dat$/, /\.so$/, /\.la$/],
  optimizeDeps: { exclude: ["@php-wasm/web-8-4"] },
  worker: { format: "es" },
});
