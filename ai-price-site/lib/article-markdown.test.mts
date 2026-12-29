import assert from "node:assert/strict";
import test from "node:test";
import { renderArticleMarkdown, safeArticleImageUrl } from "./article-markdown.ts";
import { sanitizeArticleHtml } from "./content-safety.ts";

const render = (source: string) => sanitizeArticleHtml(renderArticleMarkdown(source));
const url = "/media/articles/0fd98ec7-3465-42ca-a3f9-bd253a257c84.webp";

test("standalone article image has accessible alt, caption, and authenticated preview URL", () => {
  const source = '![媒体\\]与购买](' + url + ' "使用 \\"检查\\" & <继续>")';
  const html = render(source);
  assert.match(html, /^<figure><img .*alt="媒体\]与购买"/);
  assert.match(html, /<figcaption>使用 "检查" &amp; &lt;继续&gt;<\/figcaption>/);
  const sources = new Set<string>();
  sanitizeArticleHtml(html, false, sources);
  assert.deepEqual([...sources], [url]);
  const preview = sanitizeArticleHtml(html, true);
  assert.match(preview, /src="\/admin\/articles\/images\//);
  assert.doesNotMatch(preview, /src="\/media/);
});

test("article inline images work without creating images inside code or arbitrary HTML", () => {
  const inline = render("先看 ![设置](https://example.com/1.png) 再看 ![地区](/images/2.png)");
  const images = inline.match(/<img\b[^>]*>/g) ?? [];
  assert.deepEqual(images.map(tag => tag.match(/\salt="([^"]*)"/)?.[1]), ["设置", "地区"]);
  assert.doesNotMatch(inline, /figure/);
  assert.match(render("在 `设置 页见 ![图标](/icon.png)"), /<img src="\/icon.png"/);
  for (const input of ["\`![文字](" + url + ")\`", "<img src=" + url + ">", "[链接](" + url + ")", "![ ](" + url + ")"]) {
    assert.doesNotMatch(render(input), /<img/);
  }
});

test("unsafe image sources and active HTML do not survive either rendering path", () => {
  for (const src of ["//host/file", "http://host/file", "data:image/svg+xml,x", "javascript:bad", "blob:bad", "/\\host/a", "https://user:pwd@host/a"]) {
    assert.equal(safeArticleImageUrl(src), false);
    assert.doesNotMatch(render("![a](" + src + ")"), /<img/);
    assert.doesNotMatch(sanitizeArticleHtml('<img src="' + src + '">'), /<img/);
  }
  const attack = render('![a" onerror="x](/a.png "<script>1</script>")');
  assert.doesNotMatch(attack, /<script| onerror="x/);
});

test("tables support links, emphasis, CRLF, escaped pipes, and preserve surrounding blocks", () => {
  const html = render(["## 比价", "| 地区 | 详情 |", "| :--- | ---: |", "| **美区** | [套餐](/zh/ai-pricing/chatgpt/plus) |",
    "| A\\|B | <script> |", "- 注意", "", "A | B"].join("\r\n"));
  assert.match(html, /<h2>比价<\/h2>\s*<table><thead><tr><th scope="col">地区/);
  assert.match(html, /<td><strong>美区<\/strong><\/td><td><a href="\/zh\/ai-pricing\/chatgpt\/plus">套餐/);
  assert.match(html, /<td>A\|B<\/td><td>&lt;script&gt;/);
  assert.match(html, /<\/table>\s*<ul><li>注意<\/li><\/ul>\s*<p>A \| B<\/p>/);
  assert.doesNotMatch(render("A | B\n--- | --- | ---\nx | y"), /table/);
  assert.match(render("A | B\n--- | ---\nx | y"), /<tbody><tr><td>x/);
});
