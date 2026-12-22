import { useCallback, useEffect, useRef, useState } from 'react';
import { useSaveGraph } from '@/features/workflows/queries';
import { ApiError } from '@/lib/api';
import type { WorkflowDetail, WorkflowGraph } from '@/lib/types';

export type SaveState = 'saved' | 'saving' | 'error' | 'conflict';

const DELAY_MS = 800;

/**
 * Simpan otomatis setelah berhenti mengubah. Penyimpanan berjalan satu per satu: perubahan yang terjadi
 * saat menyimpan dikirim setelahnya, dengan nomor revisi dari jawaban sebelumnya.
 */
export function useAutosave(workflow: WorkflowDetail, graph: WorkflowGraph) {
  const save = useSaveGraph(workflow.id);
  const [failure, setFailure] = useState<{ graph: WorkflowGraph; state: 'error' | 'conflict' } | null>(null);
  const [savedGraph, setSavedGraph] = useState(workflow.graph);
  const saved = useRef(workflow.graph);
  const latest = useRef(graph);
  const revision = useRef(workflow.draftRevision);
  const running = useRef<Promise<number>>(undefined);

  useEffect(() => {
    latest.current = graph;
  }, [graph]);

  /** Simpan sekarang, tunggu sampai yang terbaru benar-benar tersimpan, lalu kembalikan nomor revisinya. */
  const flush = useCallback(() => {
    const run = async () => {
      while (saved.current !== latest.current) {
        const sending = latest.current;
        try {
          revision.current = (await save({ ...sending, revision: revision.current })).draftRevision;
        } catch (e) {
          setFailure({ graph: sending, state: e instanceof ApiError && e.status === 409 ? 'conflict' : 'error' });
          throw e;
        }
        saved.current = sending;
        setSavedGraph(sending);
        setFailure(null);
      }
      return revision.current;
    };
    running.current ??= run().finally(() => {
      running.current = undefined;
    });
    return running.current;
  }, [save]);

  const conflict = failure?.state === 'conflict';
  useEffect(() => {
    if (graph === saved.current || conflict) return;
    const timer = setTimeout(() => void flush().catch(() => undefined), DELAY_MS);
    return () => clearTimeout(timer);
  }, [graph, conflict, flush]);

  // Pindah halaman: kirim yang tersisa. Menutup tab: browser bertanya dulu.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saved.current !== latest.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      void flush().catch(() => undefined);
    };
  }, [flush]);

  const state: SaveState = conflict
    ? 'conflict'
    : graph === savedGraph
      ? 'saved'
      : failure?.graph === graph
        ? 'error'
        : 'saving';
  return { state, flush };
}
