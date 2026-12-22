import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import type { Connection, ConnectionType } from '@/lib/types';

const connectionsKey = (workspaceId: string) => ['connections', workspaceId] as const;

export interface ConnectionInput {
  type: ConnectionType;
  name: string;
  webhookUrl?: string;
  botToken?: string;
  chatId?: string;
  apiKey?: string;
  model?: string;
  address?: string;
  header?: string;
  key?: string;
}

export function useConnections() {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: connectionsKey(id),
    queryFn: () => api.get<Connection[]>(`/workspaces/${id}/connections`),
    refetchOnMount: 'always', // jumlah workflow yang memakainya berubah dari halaman lain
  });
}

export function useConnectionMutations() {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const base = `/workspaces/${id}/connections`;
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: connectionsKey(id) });
  return {
    create: useMutation({ mutationFn: (input: ConnectionInput) => api.post<Connection>(base, input), onSuccess }),
    findChats: useMutation({
      mutationFn: (botToken: string) =>
        api.post<{ id: string; name: string }[]>(`${base}/telegram-chats`, { botToken }),
    }),
    test: useMutation({ mutationFn: (connectionId: string) => api.post(`${base}/${connectionId}/test`) }),
    remove: useMutation({ mutationFn: (connectionId: string) => api.delete(`${base}/${connectionId}`), onSuccess }),
  };
}
