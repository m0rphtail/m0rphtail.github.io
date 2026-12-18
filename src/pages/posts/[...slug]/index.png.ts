import type { APIRoute } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import config from "@/config";
import { renderOgCard } from "@/utils/og-card";
import { getPostSlug } from "@/utils/getPostPaths";

export async function getStaticPaths() {
  if (!config.features.dynamicOgImage) {
    return [];
  }

  const posts = await getCollection("posts").then(p =>
    p.filter(({ data }) => !data.draft && !data.ogImage)
  );

  return posts.map(post => ({
    params: { slug: getPostSlug(post.id, post.filePath) },
    props: post,
  }));
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: config.site.timezone,
  }).format(date);
}

export const GET: APIRoute = async ({ props, url }) => {
  if (!config.features.dynamicOgImage) {
    return new Response(null, { status: 404, statusText: "Not found" });
  }

  const post = props as CollectionEntry<"posts">;
  const byline = `${config.site.author} · ${formatDate(post.data.pubDatetime)}`;

  return renderOgCard({ title: post.data.title, byline }, url);
};
