import type { APIRoute } from "astro";
import { siteCard } from "@/utils/og/cards";
import { renderOgPng } from "@/utils/og/render";

/** The social card of every page that is not a post. */
export const GET: APIRoute = async () =>
  new Response(await renderOgPng(siteCard()), {
    headers: { "Content-Type": "image/png" },
  });
