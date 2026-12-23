import type { GenericContentBlock as Block } from "@workspace/api-client-react";
// Only new questions have this symbol; it is never serialized to JSON.
export const autoKey = Symbol("automatic key");
export function editedKey(
  item: object,
  wording: string | undefined,
  manual: string | undefined,
  blocks: Block[],
) {
  if (manual !== undefined) return { [autoKey]: false };
  if (wording === undefined || !(item as { [autoKey]?: boolean })[autoKey])
    return {};
  const taken = new Set(["notes"]);
  for (const b of blocks) {
    for (const q of [b, ...(b.fields ?? []), ...(b.questions ?? [])])
      if (q !== item) {
        const key = "questionKey" in q ? q.questionKey : q.fieldKey;
        if (key) taken.add(key);
      }
  }
  const base =
    wording
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^\p{L}\d]+/gu, "-")
      .slice(0, 180)
      .replace(/^-|-$/g, "") || "question";
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}-${i}`;
  return "questionKey" in item ? { questionKey: key } : { fieldKey: key };
}
