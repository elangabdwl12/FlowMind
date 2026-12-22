import type { WorkspaceRole } from '../generated/prisma/enums.js';

/**
 * Siapa yang boleh mengubah atau menghapus sebuah workflow:
 * Owner dan Admin untuk semua workflow, Member hanya untuk workflow buatannya sendiri.
 * Melihat dan menduplikat boleh untuk semua anggota workspace.
 */
export function canManageWorkflow(
  actor: { userId: string; role: WorkspaceRole },
  workflow: { createdById: string | null },
) {
  return actor.role !== 'MEMBER' || workflow.createdById === actor.userId;
}

export const NAME_MAX = 80;

/** "Daily digest" → "Daily digest (copy)", tetap di dalam batas panjang nama. */
export function copyName(name: string) {
  const suffix = ' (copy)';
  return name.slice(0, NAME_MAX - suffix.length).trimEnd() + suffix;
}
