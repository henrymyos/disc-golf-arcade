import type { MetadataRoute } from "next";

// One page: every mode lives behind the home screen or a ?ch= link.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: "https://discgolfarcade.com/", changeFrequency: "weekly", priority: 1 }];
}
