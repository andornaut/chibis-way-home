import { defineConfig } from "@cloudflare/config/public";

// Static assets only: there is no Worker script, so every request is served from the Vite build
// output, which is free and unmetered.
export default defineConfig({
  // Pinned so a deploy cannot land in another account.
  accountId: "90f23a78b62eb9571a3fd6c296d15f30",
  worker: {
    compatibilityDate: "2026-11-10",
    // Served at the custom domain; Cloudflare creates its DNS record and certificate.
    domains: ["chibi.adabekele.com"],
    name: "chibis-way-home",
    // No per-version preview addresses: delivery deploys only.
    previewUrls: false,
    // Served only at the custom domain: no workers.dev address.
    workersDev: false,
  },
});
