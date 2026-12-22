import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { prefersReducedMotion } from '@/components/motion';
import { notificationsKey } from '@/features/notifications/queries';
import type { RunDetail } from '@/lib/types';
import { isActive } from './run-status';
import { atFrame, lastFrame } from './run-view';

const FRAME_MS = 380;

/**
 * Putar eksekusi yang sedang berjalan langkah demi langkah. Eksekusi yang sudah selesai saat dibuka
 * langsung tampil utuh. Setelah selesai, pemberitahuan dan riwayat dimuat ulang.
 */
export function useLiveRun<T extends RunDetail | undefined>(run: T): T {
  const queryClient = useQueryClient();
  const [playback, setPlayback] = useState({ runId: '', frame: Infinity });
  let { frame } = playback;
  // Eksekusi baru: mulai dari awal. Diatur saat render agar hasil akhirnya tidak sempat terlihat.
  if (run && playback.runId !== run.id) {
    frame = isActive(run) && !prefersReducedMotion() ? 0 : Infinity;
    setPlayback({ runId: run.id, frame });
  }

  const last = run ? lastFrame(run.steps) : 0;
  useEffect(() => {
    if (frame >= last) return;
    const timer = setTimeout(() => setPlayback((p) => ({ ...p, frame: frame + 1 })), FRAME_MS);
    return () => clearTimeout(timer);
  }, [frame, last]);

  const shown = run && atFrame(run, frame);
  const finished = !!shown && !isActive(shown);
  useEffect(() => {
    if (!finished) return;
    void queryClient.invalidateQueries({ queryKey: [notificationsKey] });
    void queryClient.invalidateQueries({ predicate: ({ queryKey: k }) => k[0] === 'runs' && k[2] !== 'detail' });
  }, [finished, queryClient]);

  return shown as T;
}
