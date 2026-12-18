import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import config from "@/config";
import { renderOgCard } from "@/utils/og-card";
import { getSortedPosts } from "@/utils/getSortedPosts";

type CardProps = {
  title: string;
  byline: string;
};

/**
 * OG cards for non-post pages: every content page (/about, /art, /music,
 * /resume), the paginated blog listing (/og/blogs.png, /og/blogs-2.png, …)
 * and /search.
 */
export async function getStaticPaths() {
  const pages = await getCollection("pages");
  const posts = getSortedPosts(
    await getCollection("posts", ({ data }) => !data.draft)
  );
  const totalPages = Math.max(
    1,
    Math.ceil(posts.length / config.posts.perPage)
  );

  const cards: { name: string; title: string; byline: string }[] = pages.map(
    page => ({
      name: page.id,
      title: page.data.title,
      byline: config.site.author,
    })
  );

  for (let n = 1; n <= totalPages; n++) {
    cards.push({
      name: n === 1 ? "blogs" : `blogs-${n}`,
      title: n === 1 ? "Blogs" : `Blogs (page ${n})`,
      byline: config.site.author,
    });
  }

  cards.push({ name: "search", title: "Search", byline: config.site.author });

  return cards.map(card => ({
    params: { name: card.name },
    props: { title: card.title, byline: card.byline },
  }));
}

export const GET: APIRoute = ({ props, url }) => {
  const { title, byline } = props as CardProps;
  return renderOgCard({ title, byline }, url);
};
