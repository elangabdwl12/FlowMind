import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import type { Workflow, WorkflowDetail, WorkflowGraph, WorkflowTemplate } from '@/lib/types';

/** Semua data workflow satu workspace berada di bawah key ini, jadi satu invalidate menyegarkan semuanya. */
const workflowsKey = (workspaceId: string) => ['workflows', workspaceId] as const;

export function useWorkflows() {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: workflowsKey(id),
    queryFn: () => api.get<Workflow[]>(`/workspaces/${id}/workflows`),
  });
}

/** fresh: selalu ambil versi terbaru saat halaman dibuka, walau cache masih dianggap baru. */
export function useWorkflow(workflowId: string, { fresh = false } = {}) {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: [...workflowsKey(id), workflowId],
    queryFn: () => api.get<WorkflowDetail>(`/workspaces/${id}/workflows/${workflowId}`),
    retry: false,
    refetchOnMount: fresh ? 'always' : true,
    // Setelah jadwalnya berjalan, ambil giliran berikutnya.
    refetchInterval: ({ state }) => untilNextRun(state.data?.nextRunAt),
  });
}

const MAX_TIMER_MS = 2 ** 31 - 1;
const untilNextRun = (nextRunAt?: string | null) =>
  nextRunAt ? Math.min(Math.max(new Date(nextRunAt).getTime() - Date.now(), 0) + 5_000, MAX_TIMER_MS) : false;

export function useTemplates() {
  return useQuery({
    queryKey: ['workflow-templates'],
    queryFn: () => api.get<WorkflowTemplate[]>('/workflow-templates'),
    staleTime: Infinity, // template hanya berubah saat backend dirilis ulang
  });
}

export interface WorkflowInput {
  name: string;
  description?: string;
  templateKey?: string;
}

/** Simpan susunan langkah. Hasilnya langsung mengganti detail di cache; daftar dimuat ulang. */
export function useSaveGraph(workflowId: string) {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const { mutateAsync } = useMutation({
    mutationFn: (input: WorkflowGraph & { revision: number }) =>
      api.put<WorkflowDetail>(`/workspaces/${id}/workflows/${workflowId}/graph`, input),
    onSuccess: (saved) => {
      queryClient.setQueryData([...workflowsKey(id), workflowId], saved);
      return queryClient.invalidateQueries({ queryKey: workflowsKey(id), exact: true });
    },
  });
  return mutateAsync;
}

/** Terbitkan, jeda, lanjutkan, atau ganti alamat webhook. Jawabannya langsung mengganti detail di cache. */
export function useWorkflowActions(workflowId: string) {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const base = `/workspaces/${id}/workflows/${workflowId}`;
  const onSuccess = (saved: WorkflowDetail) => {
    queryClient.setQueryData([...workflowsKey(id), workflowId], saved);
    return queryClient.invalidateQueries({ queryKey: workflowsKey(id), exact: true });
  };
  return {
    publish: useMutation({
      mutationFn: (revision: number) => {
        const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
        return api.post<WorkflowDetail>(`${base}/publish`, { revision, timeZone });
      },
      onSuccess,
    }),
    pause: useMutation({ mutationFn: () => api.post<WorkflowDetail>(`${base}/pause`), onSuccess }),
    resume: useMutation({ mutationFn: () => api.post<WorkflowDetail>(`${base}/resume`), onSuccess }),
    replaceAddress: useMutation({
      mutationFn: () => api.post<WorkflowDetail>(`${base}/webhook-address`),
      onSuccess,
    }),
  };
}

/** Mutasi workflow. Setelah berhasil, daftar dan detail dimuat ulang. */
export function useWorkflowMutations() {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const base = `/workspaces/${id}/workflows`;
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: workflowsKey(id) });

  return {
    create: useMutation({ mutationFn: (input: WorkflowInput) => api.post<Workflow>(base, input), onSuccess }),
    update: useMutation({
      mutationFn: ({ id: wf, ...input }: WorkflowInput & { id: string }) => api.patch<Workflow>(`${base}/${wf}`, input),
      onSuccess,
    }),
    duplicate: useMutation({ mutationFn: (wf: string) => api.post<Workflow>(`${base}/${wf}/duplicate`), onSuccess }),
    remove: useMutation({
      mutationFn: (wf: string) => api.delete(`${base}/${wf}`),
      onSuccess: (_data, wf) => {
        // Detail yang sudah dihapus tidak perlu dimuat ulang (pasti 404).
        queryClient.removeQueries({ queryKey: [...workflowsKey(id), wf] });
        return onSuccess();
      },
    }),
  };
}
