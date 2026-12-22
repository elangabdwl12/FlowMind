import { TRIGGER_NODES, type WorkflowGraph } from './graph.js';

/**
 * Periksa apakah graf bisa dijalankan. Mengembalikan pesan masalah pertama, atau null jika sah.
 * Lingkaran ditolak di sini, sehingga setiap eksekusi pasti berakhir.
 */
export function graphProblem({ nodes, edges }: WorkflowGraph): string | null {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (byId.size !== nodes.length) return 'Two steps have the same id';

  const triggers = nodes.filter((n) => n.type in TRIGGER_NODES);
  if (triggers.length !== 1) return 'A workflow needs exactly one trigger';

  const outgoing = new Set<string>();
  for (const { source, target, branch } of edges) {
    const from = byId.get(source);
    if (!from || !byId.has(target)) return 'A connection points to a step that does not exist';
    if (target === triggers[0].id) return 'Nothing can run before the trigger';
    if ((from.type === 'logic.condition') !== !!branch) return 'Only conditions can have Yes and No branches';
    // Satu jalan keluar per langkah, atau satu per cabang pada kondisi: tidak ada cabang paralel.
    const exit = `${source}:${branch ?? ''}`;
    if (outgoing.has(exit)) return 'A step can only lead to one next step';
    outgoing.add(exit);
  }

  return hasCycle({ nodes, edges }) ? 'The steps form a loop' : null;
}

/** Algoritma Kahn: lepaskan langkah tanpa sambungan masuk satu per satu. Yang tersisa pasti lingkaran. */
function hasCycle({ nodes, edges }: WorkflowGraph) {
  const incoming = new Map(nodes.map((n) => [n.id, 0]));
  for (const e of edges) incoming.set(e.target, incoming.get(e.target)! + 1);
  const free = nodes.filter((n) => incoming.get(n.id) === 0).map((n) => n.id);
  let released = 0;
  while (free.length) {
    const id = free.pop()!;
    released += 1;
    for (const e of edges) {
      if (e.source !== id) continue;
      const left = incoming.get(e.target)! - 1;
      incoming.set(e.target, left);
      if (left === 0) free.push(e.target);
    }
  }
  return released < nodes.length;
}
