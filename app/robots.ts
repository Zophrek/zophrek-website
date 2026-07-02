import type { MetadataRoute } from "next";
import { env } from "@/lib/config/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard/", "/admin/", "/api/", "/login", "/signup", "/kyc/", "/billing/"],
      },
    ],
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}
