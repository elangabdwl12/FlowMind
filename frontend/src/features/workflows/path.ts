import type { WorkflowGraph } from '@/lib/types';

/** Jalur dari pemicu sampai langkah terakhir untuk satu pilihan cabang. Berhenti jika bertemu lingkaran. */
export function walkPath({ nodes, edges }: WorkflowGraph, branch: 'yes' | 'no') {
  const path: { nodeId: string; edgeId?: string }[] = [];
  const seen = new Set<string>();
  let nodeId = nodes.find((n) => n.type.startsWith('trigger.'))?.id;
  let edgeId: string | undefined;
  while (nodeId && !seen.has(nodeId)) {
    seen.add(nodeId);
    path.push({ nodeId, edgeId });
    const next = edges.find((e) => e.source === nodeId && (!e.branch || e.branch === branch));
    nodeId = next?.target;
    edgeId = next?.id;
  }
  return path;
}
