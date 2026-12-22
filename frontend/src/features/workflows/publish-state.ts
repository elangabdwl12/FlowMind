import type { Workflow } from '@/lib/types';

/** Drafnya sudah berbeda dari versi yang sedang dijalankan webhook atau jadwal. */
export const hasUnpublishedChanges = ({ publishedRevision, draftRevision }: Workflow) =>
  publishedRevision !== null && publishedRevision !== draftRevision;
