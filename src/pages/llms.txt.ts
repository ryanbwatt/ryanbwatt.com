import type { APIRoute } from "astro";
import { allPages } from "../lib/pages";

// /llms.txt (https://llmstxt.org): a plain-text map of the site for AI agents.
// Built from each page's own title and description, so it can't drift from
// the pages. The facts live on the pages; edit them there.
export const GET: APIRoute = async ({ site }) => {
  const base = (site?.toString() ?? "https://ryanwatt.ca/").replace(/\/$/, "");
  const pages = await allPages();
  const about = pages.find((p) => p.id === "about");
  const lines = pages
    .filter((p) => p.id !== "about")
    .map((p) => `- [${p.data.title}](${base}/${p.id})${p.data.description ? `: ${p.data.description}` : ""}`);
  const body = [
    "# Ryan Watt",
    "",
    `> ${about?.data.description ?? "Ryan Watt's personal site."}`,
    "",
    "Email: ryanbwatt@gmail.com",
    "",
    "## About",
    "",
    `- [About](${base}/): who Ryan is, selected work and how to reach him.`,
    "",
    "## AI work",
    "",
    "- [Account Command Center](https://github.com/ryanbwatt/account-command-center): Python MCP server that runs account work as scheduled agent workflows with an approval step.",
    `- [The Diffusion Gap](${base}/diffusion-gap)`,
    `- [Workflows](${base}/workflows)`,
    `- [Prompts](${base}/prompts)`,
    "",
    "## Pages",
    "",
    ...lines,
    "",
    "## Elsewhere",
    "",
    "- [LinkedIn](https://www.linkedin.com/in/ryanwattny/)",
    "- [GitHub](https://github.com/ryanbwatt)",
    "- [Instagram](https://www.instagram.com/ryanwatt.ca/)",
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
