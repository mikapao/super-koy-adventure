import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { fs: { allow: [".."] } }, // proto/spec.json lives one level up
  build: { target: "es2020", chunkSizeWarningLimit: 4000 },
});
