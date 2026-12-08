// @ts-check
import { defineConfig } from "astro/config";
import { satteri } from "@astrojs/markdown-satteri";

const OFFSITE = /^https?:\/\/(?!(www\.)?ryanwatt\.ca([/?#:]|$))/i;

export default defineConfig({
  site: "https://ryanwatt.ca",

  // No integrations. Astro's only job here is turning Markdown into HTML.

  // The floating dev toolbar is the only thing on screen that looks like a
  // 2020s web app. It never shipped to production anyway; this just keeps
  // the local view honest.
  devToolbar: { enabled: false },

  // Off-site links open in a new tab. Done at build time: no client script.
  markdown: {
    processor: satteri({
      hastPlugins: [
        {
          name: "external-links-new-tab",
          element: {
            filter: ["a"],
            visit(node, ctx) {
              if (!OFFSITE.test(String(node.properties.href || ""))) return;
              ctx.setProperty(node, "target", "_blank");
              ctx.setProperty(node, "rel", "noopener");
            },
          },
          // Hand-written <a> tags in the Markdown stay raw HTML.
          raw(node, ctx) {
            // Left alone if it already sets target or rel.
            const value = node.value.replace(
              /<a\s(?![^>]*(?<![\w-])(?:target|rel)\s*=)([^>]*(?<![\w-])href\s*=\s*(["']?)([^"'\s>]*)\2)/gi,
              (m, attrs, q, href) => (OFFSITE.test(href) ? `<a target="_blank" rel="noopener" ${attrs}` : m),
            );
            if (value !== node.value) ctx.setField(node, "value", value);
          },
        },
      ],
    }),
  },

  build: {
    // /about rather than /about/ — the filename is the URL.
    format: "file",
  },
});
