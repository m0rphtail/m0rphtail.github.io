import type { APIRoute } from "astro";
import config from "@/config";
import { renderOgCard } from "@/utils/og-card";

/** Default OG image — also the homepage card. */
export const GET: APIRoute = ({ url }) =>
  renderOgCard(
    {
      title: "Kshitij Chitnis",
      byline: `${new URL(config.site.url).hostname} · ${config.site.description}`,
    },
    url
  );
