type Entry = {
  id: number;
  title: string;
  topicId?: number | null;
  copyOf?: number | null;
  archived?: boolean;
  comparison?: string;
};

// Both relations are transitive. A display heading isn't a claim of ancestry.
export function families<T extends Entry>(all: T[]) {
  const index = new Map(all.map((row) => [row.id, row]));
  const links = new Map<number, number>();
  function find(id: number): number {
    let root = id;
    while (links.has(root)) root = links.get(root)!;
    if (root !== id) links.set(id, root);
    return root;
  }
  function join(a: number, b: number) {
    const x = find(a),
      y = find(b);
    if (x !== y) links.set(x, y);
  }
  const names = new Map<string, number>();
  for (const row of all) {
    const key = JSON.stringify([
      row.topicId ?? null,
      row.title.trim().toLowerCase(),
    ]);
    const peer = names.get(key);
    if (peer !== undefined) join(row.id, peer);
    else names.set(key, row.id);
    if (row.copyOf && index.has(row.copyOf)) join(row.id, row.copyOf);
  }
  const roots = new Map<number, number>(),
    children = new Map<number, T[]>(),
    heads = new Map<number, number>();
  const rank = (s: T) =>
    Number(!!s.archived) * 2 + Number(!!s.copyOf && index.has(s.copyOf));
  for (const row of [...all].sort((a, b) => rank(a) - rank(b) || a.id - b.id)) {
    const group = find(row.id),
      head = heads.get(group);
    if (head === undefined) {
      heads.set(group, row.id);
      continue;
    }
    roots.set(row.id, head);
    if (!children.has(head)) children.set(head, []);
    children.get(head)!.push(row);
  }
  return { roots, children, index };
}
