import { safeArticleImageUrl } from "./article-markdown.ts";
import sanitizeHtml from "sanitize-html";

const articleTags = [
  ...sanitizeHtml.defaults.allowedTags,
  "figure",
  "figcaption",
  "img",
  "mark",
  "section",
];

export function sanitizeArticleHtml(value: string | null | undefined, adminPreview = false, imageSources?: Set<string>) {
  return sanitizeHtml(String(value || ""), {
    allowedTags: articleTags,
    exclusiveFilter: frame => {
      if (frame.tag !== "img") return false;
      if (!safeArticleImageUrl(frame.attribs.src)) return true;
      imageSources?.add(frame.attribs.src);
      return false;
    },
    allowedAttributes: {
      a: ["href", "name", "target", "rel", "aria-label"],
      blockquote: ["cite"],
      code: ["class"],
      h1: ["id"],
      h2: ["id"],
      h3: ["id"],
      h4: ["id"],
      img: ["src", "alt", "title", "width", "height", "loading", "decoding", { name: "aria-hidden", values: ["true"] }],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan", "scope"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attributes) => {
        const href = attributes.href || "";
        if (!/^https?:\/\//i.test(href)) {
          return { tagName, attribs: attributes };
        }

        return {
          tagName,
          attribs: {
            ...attributes,
            target: "_blank",
            rel: "nofollow noopener noreferrer",
          },
        };
      },
      img: (tagName, attributes) => ({
        tagName,
        attribs: {
          ...attributes,
          // Legacy HTML can omit alt. An explicit empty alt is intentional.
          alt: attributes.alt ?? (attributes["aria-hidden"] === "true" ? "" : attributes.title?.trim() ?? ""),
          src: adminPreview && attributes.src?.startsWith("/media/articles/")
            ? attributes.src.replace("/media/articles/", "/admin/articles/images/")
            : attributes.src || "",
          loading: attributes.loading === "eager" ? "eager" : "lazy",
          decoding: "async",
        },
      }),
    },
  });
}
