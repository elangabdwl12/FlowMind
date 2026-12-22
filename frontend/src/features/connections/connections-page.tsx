import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plug, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import { Glow } from '@/components/glow';
import { EASE } from '@/components/motion';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentWorkspace } from '@/context/workspace';
import { relativeTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { canManageMembers } from '@/lib/roles';
import type { Connection } from '@/lib/types';
import { cn } from '@/lib/utils';
import { ConnectionDialog } from './connection-dialog';
import { CONNECTION_META, isAi } from './connection-meta';
import { useConnectionMutations, useConnections } from './queries';

export function ConnectionsPage() {
  const canManage = canManageMembers(useCurrentWorkspace().role);
  const connections = useConnections();
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Connection | null>(null);
  const newButton = canManage && (
    <Button onClick={() => setCreating(true)}>
      <Plus /> {t('New connection')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Connections')}
        description={t('The apps and AI your workflows can use. Set each one up once, then pick it in any step.')}
        actions={newButton}
      />
      {connections.isPending ? (
        <div
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-busy="true"
          aria-label={t('Loading connections')}
        >
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[168px] rounded-2xl" />
          ))}
        </div>
      ) : connections.isError ? (
        <p role="alert" className="text-sm text-danger">
          {connections.error.message}
        </p>
      ) : connections.data.length === 0 ? (
        <Card className="relative overflow-hidden">
          <Glow tone="bright" />
          <EmptyState
            className="relative"
            icon={Plug}
            title={t('No connections yet')}
            description={
              canManage
                ? t('Connect an AI, Telegram, or Discord and your next workflow does the work for real.')
                : t('Owners and Admins add connections. Ask one of them when a workflow needs to reach another app.')
            }
            action={newButton}
          />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label={t('Connections')}>
          <AnimatePresence initial={false} mode="popLayout">
            {connections.data.map((c, i) => (
              <motion.li
                key={c.id}
                layout
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.35, ease: EASE, delay: i * 0.05 }}
              >
                <ConnectionCard connection={c} canManage={canManage} onRemove={() => setRemoving(c)} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <ConnectionDialog open={creating} onOpenChange={setCreating} />
      <RemoveDialog connection={removing} onClose={() => setRemoving(null)} />
    </div>
  );
}

function ConnectionCard({
  connection: c,
  canManage,
  onRemove,
}: {
  connection: Connection;
  canManage: boolean;
  onRemove: () => void;
}) {
  const { test } = useConnectionMutations();
  const { label, icon: Icon, tone } = CONNECTION_META[c.type];
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-card transition-[translate,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lift">
      <Glow />
      <div className="relative flex items-start gap-3">
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110',
            tone,
          )}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-bold tracking-tight">{c.name}</h2>
          <p className="text-[13px] text-muted-foreground">{t(label)}</p>
        </div>
      </div>
      <p className="relative mt-3 truncate font-mono text-xs text-muted-foreground" title={c.origin ?? undefined}>
        {c.origin ? `${new URL(c.origin).host}, ${c.hint}` : c.hint}
      </p>
      <div className="relative mt-auto flex items-center gap-2 pt-4">
        <p className="flex-1 text-xs text-muted-foreground">
          {c.usedBy === 0
            ? t('Not used yet')
            : c.usedBy === 1
              ? t('Used by 1 workflow')
              : t('Used by {n} workflows', { n: c.usedBy })}
          <br />
          {relativeTime(c.createdAt)}
        </p>
        {canManage && c.type !== 'HTTP' && (
          <Button
            variant="outline"
            size="sm"
            loading={test.isPending}
            onClick={() =>
              test.mutate(c.id, {
                onSuccess: () =>
                  toast.success(t(isAi(c.type) ? 'The AI answered. This connection works' : 'Test message sent')),
                onError: (e) => toast.error(e.message),
              })
            }
          >
            {!test.isPending && (isAi(c.type) ? <Sparkles /> : <Send />)}{' '}
            {t(isAi(c.type) ? 'Test the AI' : 'Send a test')}
          </Button>
        )}
        {canManage && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('Delete {name}', { name: c.name })}
            onClick={onRemove}
            className="text-muted-foreground hover:text-danger"
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </article>
  );
}

function RemoveDialog({ connection, onClose }: { connection: Connection | null; onClose: () => void }) {
  const { remove } = useConnectionMutations();
  return (
    <Dialog open={!!connection} onOpenChange={(open) => !open && onClose()}>
      {connection && (
        <DialogContent
          title={t('Delete "{name}"?', { name: connection.name })}
          description={t('This cannot be undone.')}
        >
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="outline">{t('Cancel')}</Button>
            </DialogClose>
            <Button
              variant="danger"
              loading={remove.isPending}
              onClick={() =>
                remove.mutate(connection.id, {
                  onSuccess: () => {
                    toast.success(t('Connection deleted'));
                    onClose();
                  },
                  onError: (e) => toast.error(e.message),
                })
              }
            >
              {t('Delete')}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
