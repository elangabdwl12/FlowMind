import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import type { Run, RunDetail, RunPage, RunStats, StepData, TestFailure, TriggerType } from '@/lib/types';
import { isActive } from './run-status';

const runsKey = (workspaceId: string) => ['runs', workspaceId] as const;

export type RunFilter = 'ALL' | 'ACTIVE' | 'SUCCEEDED' | 'FAILED';

export interface RunFilters {
  workflowId?: string;
  status?: RunFilter;
  source?: TriggerType;
  /** Hanya sekian hari terakhir. */
  days?: number;
}

/** Riwayat eksekusi, terbaru dulu. Webhook dan jadwal bisa memulai kapan saja, jadi daftar selalu disegarkan. */
export function useRuns({ workflowId, status = 'ALL', source, days }: RunFilters = {}) {
  const { id } = useCurrentWorkspace();
  return useInfiniteQuery({
    queryKey: [...runsKey(id), 'list', workflowId, status, source, days],
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams();
      if (workflowId) query.set('workflowId', workflowId);
      if (status !== 'ALL') query.set('status', status);
      if (source) query.set('source', source);
      if (days) query.set('since', new Date(Date.now() - days * 86_400_000).toISOString());
      if (pageParam) query.set('before', pageParam);
      return api.get<RunPage>(`/workspaces/${id}/runs?${query}`);
    },
    initialPageParam: '',
    getNextPageParam: (last) => (last.hasMore ? last.items.at(-1)?.createdAt : undefined),
    refetchInterval: ({ state }) => (state.data?.pages.some((p) => p.items.some(isActive)) ? 2_000 : 10_000),
  });
}

/** Satu eksekusi. Ditanyakan ulang dua kali per detik sampai selesai. */
export function useRun(runId: string) {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: [...runsKey(id), 'detail', runId],
    queryFn: () => api.get<RunDetail>(`/workspaces/${id}/runs/${runId}`),
    retry: false,
    enabled: !!runId,
    refetchInterval: ({ state }) => (state.data && isActive(state.data) ? 500 : false),
  });
}

/** Statistik 14 hari terakhir, dihitung menurut hari di zona waktu perangkat ini. */
export function useRunStats() {
  const { id } = useCurrentWorkspace();
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return useQuery({
    queryKey: [...runsKey(id), 'stats', timeZone],
    queryFn: () => api.get<RunStats>(`/workspaces/${id}/runs/stats?${new URLSearchParams({ timeZone })}`),
  });
}

export interface StartRunInput {
  workflowId: string;
  message?: string;
  data?: StepData;
  testFailure?: TestFailure;
}

export function useStartRun() {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ workflowId, ...input }: StartRunInput) =>
      api.post<Run>(`/workspaces/${id}/workflows/${workflowId}/runs`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...runsKey(id), 'list'] }),
  });
}
