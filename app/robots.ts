import type { MetadataRoute } from "next";

// Everything is public, /og included: link-preview bots (X, Slack) honor robots.txt.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://discgolfarcade.com/sitemap.xml",
  };
}
