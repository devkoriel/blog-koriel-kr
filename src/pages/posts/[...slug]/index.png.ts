import type { APIRoute } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import { SITE } from "@/config";
import { formatDate } from "@/utils/dates";
import { postCard } from "@/utils/og/cards";
import { renderOgPng } from "@/utils/og/render";

interface Props {
  post: CollectionEntry<"blog">;
}

/**
 * A card for every post page that names no image of its own. The pages are
 * built for every post that is not a draft, so the cards are too.
 */
export async function getStaticPaths() {
  if (!SITE.dynamicOgImage) return [];
  const posts = await getCollection(
    "blog",
    ({ data }) => !data.draft && !data.ogImage
  );
  return posts.map(post => ({ params: { slug: post.id }, props: { post } }));
}

export const GET: APIRoute<Props> = async ({ props: { post } }) => {
  const { title, tags, pubDatetime, timezone } = post.data;
  const date = formatDate(pubDatetime, timezone ?? SITE.timezone);
  return new Response(await renderOgPng(postCard({ title, tags, date })), {
    headers: { "Content-Type": "image/png" },
  });
};
