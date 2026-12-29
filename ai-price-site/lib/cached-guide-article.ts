import "server-only";
import { cache } from "react";
import { getPublishedArticleBySlug as readArticle } from "./articles";

// Share the same publication decision across metadata, page and header for this request only.
export const getPublishedArticleBySlug = cache(readArticle);
