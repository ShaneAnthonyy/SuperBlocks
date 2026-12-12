import type { CloudflareConfig } from "cf/config";

export default {
  worker: {
    "name": "super-blocks",
    "compatibilityDate": "2026-11-27",
    "observability": {
      "enabled": true,
      "traces": {
        "enabled": true
      }
    },
    "assets": {
      "notFoundHandling": "single-page-application"
    }
  }
} satisfies CloudflareConfig;
