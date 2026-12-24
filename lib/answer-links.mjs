// Resolve only text nodes in sanitized editor markup. Never reparse an answer
// as markup or as another template. A missing item is scoped to its own list.
export const answerPattern = /\{\{\s*([^:{}\s]+)\s*:\s*([^{}]*?)\s*\}\}/g;
export function escapeText(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
export function richAnswers(html, lookup) {
  if (!html.includes("{{")) return html;
  if (!/<\/?[a-z][^>]*>/i.test(html))
    html = html
      .split(/\n\s*\n/)
      .map((p) => `<p>${escapeText(p).replaceAll("\n", "<br>")}</p>`)
      .join("");
  const root = { tag: "", body: "", hidden: false };
  const stack = [root];
  for (const token of html.split(/(<[^>]+>)/g)) {
    const parent = stack.at(-1);
    const tag = token.match(/^<(\/?)(p|li|h[1-4]|blockquote|pre|ul|ol)>$/i);
    if (tag) {
      if (!tag[1]) stack.push({ tag: tag[2], body: "", hidden: false });
      else if (parent.tag === tag[2]) {
        stack.pop();
        if (!parent.hidden && parent.body.trim())
          stack.at(-1).body += `<${parent.tag}>${parent.body}${token}`;
      }
      continue;
    }
    if (token.startsWith("<")) {
      parent.body += token;
      continue;
    }
    parent.body += token.replace(answerPattern, (_, ref, key) => {
      const value = lookup(ref, key);
      if (!value?.trim()) {
        const item = stack.findLast((n) => n.tag === "li") ?? parent;
        item.hidden = true;
        return "";
      }
      return `<span style="white-space:pre-wrap;text-transform:none;overflow-wrap:anywhere">${escapeText(value)}</span>`;
    });
  }
  return root.hidden ? "" : root.body;
}
