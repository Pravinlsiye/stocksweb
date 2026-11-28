import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

export default defineConfig({
  base: process.env.VITE_BASE || "/",
  plugins: [solid()],
});
