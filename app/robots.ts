import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/config/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Nothing here is secret, but there is no reason to index checkout flows,
      // one-time download links or the dashboard.
      disallow: ["/admin", "/api/", "/checkout/", "/download/", "/success", "/orders/lookup"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
