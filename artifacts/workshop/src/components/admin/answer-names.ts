import type {
  AdminGenericSection as Section,
  GenericContentBlock as Block,
} from "@workspace/api-client-react";
import { answerPattern } from "../../../../../lib/answer-links.mjs";
export type Source = Pick<Section, "id" | "title" | "contentBlocks" | "slug">;
export function answerFields(blocks: Block[]) {
  return blocks
    .flatMap<
      Pick<Block, "fieldKey" | "label">
    >((b) => (b.type === "field" ? [b] : (b.fields ?? [])))
    .filter((f) => f.fieldKey);
}
export function shortQuestion(text: string) {
  return text.replace(
    answerPattern,
    (_, ref, key) => `[${key.replaceAll("-", " ")}]`,
  );
}
export function answerName(library: Source[], ref: string, key: string) {
  const s = library.find((s) => `generic_${s.id}` === ref || s.slug === ref);
  const label = answerFields(s?.contentBlocks ?? []).find(
    (f) => f.fieldKey === key,
  )?.label;
  return `${s?.title || ref}: ${shortQuestion(label || key)}`;
}
// Text controls keep a reversible display name for each distinct saved token.
export function displayLinks(value: string, library: Source[]) {
  const names = new Map<string, string>();
  const show = (code: string) =>
    code.replace(answerPattern, (token, ref, key) => {
      const base = answerName(library, ref, key).replace(/[⟦⟧\r\n]/g, " ");
      let name = `⟦${base}⟧`;
      for (let i = 2; names.has(name) && names.get(name) !== token; i++)
        name = `⟦${base} (${i})⟧`;
      names.set(name, token);
      return name;
    });
  const text = show(value);
  return {
    text,
    show,
    save: (input: string) =>
      input.replace(/⟦[^⟦⟧]+⟧/g, (m) => names.get(m) ?? m),
  };
}
// New sections have no numeric id yet; the create transaction binds @self.
export function duplicateLinks(
  blocks: Block[],
  id: string,
  slug?: string | null,
) {
  const remap = (value?: string) =>
    value?.replace(answerPattern, (code, ref, key) =>
      ref === id || ref === slug ? `{{@self:${key}}}` : code,
    );
  const question = <T extends { label?: string; helpText?: string }>(f: T) => ({
    ...f,
    label: remap(f.label),
    helpText: remap(f.helpText),
  });
  return blocks.map((b) => {
    if (b.type === "text" || b.type === "prompt")
      return { ...b, content: remap(b.content) };
    if (b.type === "field")
      return { ...question(b), prefill: remap(b.prefill) };
    if (b.type === "form")
      return {
        ...b,
        fields: b.fields?.map(question),
        template: remap(b.template),
      };
    if (
      b.type === "recap" &&
      (b.source === id || (!!slug && b.source === slug))
    )
      return { ...b, source: "@self" };
    return b;
  });
}
