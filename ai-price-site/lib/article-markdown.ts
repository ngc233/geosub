function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderText(value: string) {
  return escapeHtml(value)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="nofollow noopener" target="_blank">$1</a>')
    .replace(/\[([^\]]+)\]\((\/[^)\s]+)\)/g, '<a href="$2">$1</a>');
}

// Only recognize a complete image token. Never re-parse attributes as markup.
const imageToken = /!\[((?:\\.|[^\]\\\n]){1,500})\]\(([^)\s"<>]+)(?:[ \t]+"((?:\\.|[^"\\\n]){0,800})")?\)/g;

export function safeArticleImageUrl(value: string) {
  if (!value || /[\s\\<>"]/u.test(value) || [...value].some(c => c.charCodeAt(0) < 32)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (!/^https:\/\/[^/]/i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

function imageHtml(match: RegExpMatchArray, block: boolean) {
  const [, label, src, title] = match;
  const alt = escapeHtml(label.replace(/\\(.)/g, "$1").trim());
  if (!alt || !safeArticleImageUrl(src)) return block && alt ? "<p>" + alt + "</p>" : alt;
  const caption = escapeHtml((title ?? "").replace(/\\(.)/g, "$1"));
  const img = '<img src="' + escapeHtml(src) + '" alt="' + alt + '"' +
    (caption ? ' title="' + caption + '"' : "") + ' loading="lazy" decoding="async">';
  return block ? "<figure>" + img + (caption ? "<figcaption>" + caption + "</figcaption>" : "") + "</figure>" : img;
}

function renderInlineMarkdown(value: string) {
  if (!value.includes("![")) return renderText(value);
  let offset = 0;
  let html = "";
  let scanned = 0;
  let inCode = false;
  for (const match of value.matchAll(imageToken)) {
    const at = match.index!;
    for (; scanned < at; scanned++) {
      if (value.charCodeAt(scanned) === 96) {
        inCode = !inCode && value.indexOf("`", scanned + 1) !== -1;
      }
    }
    if (inCode) continue;
    scanned = at + match[0].length;
    html += renderText(value.slice(offset, at)) + imageHtml(match, false);
    offset = at + match[0].length;
  }
  return html + renderText(value.slice(offset));
}

// A delimiter row is mandatory. Unmatched pipes in ordinary prose stay text.
function cells(line: string) {
  return line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, "|"));
}

function tableAt(lines: string[], index: number) {
  if (!lines[index].includes("|") || !lines[index + 1]?.includes("|")) return;
  const headers = cells(lines[index]);
  const rule = cells(lines[index + 1]);
  if (headers.length !== rule.length || !rule.every(s => /^:?-{3,}:?$/.test(s))) return;

  const row = (items: string[], head = false) => "<tr>" + items.map(text => {
    const body = renderInlineMarkdown(text);
    return head ? '<th scope="col">' + body + "</th>" : "<td>" + body + "</td>";
  }).join("") + "</tr>";
  let end = index + 2;
  const body: string[] = [];
  while (end < lines.length && lines[end].includes("|")) {
    const data = cells(lines[end]);
    if (data.length !== headers.length) break;
    body.push(row(data));
    end++;
  }
  return { end, html: "<table><thead>" + row(headers, true) + "</thead><tbody>" + body.join("") + "</tbody></table>" };
}

export function renderArticleMarkdown(markdown: string | null | undefined) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];

  function flushParagraph() {
    if (paragraph.length === 0) return;
    html.push(`<p>${renderInlineMarkdown(paragraph.join(" "))}</p>`);
    paragraph = [];
  }

  function flushList() {
    if (listItems.length === 0) return;
    html.push(`<ul>${listItems.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ul>`);
    listItems = [];
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trim();
    const table = tableAt(lines, index);
    if (table) {
      flushParagraph();
      flushList();
      html.push(table.html);
      index = table.end - 1;
      continue;
    }

    if (line.startsWith("![")) {
      const image = line.matchAll(imageToken).next().value;
      if (image && image[0] === line) {
        flushParagraph();
        flushList();
        html.push(imageHtml(image, true));
        continue;
      }
    }

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^(#{2,4})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      html.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    const list = line.match(/^[-*]\s+(.+)$/);
    if (list) {
      flushParagraph();
      listItems.push(list[1]);
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();

  return html.join("\n");
}
