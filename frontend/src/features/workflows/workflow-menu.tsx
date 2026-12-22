import { t } from '@/lib/i18n';
import { Copy, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Workflow } from '@/lib/types';
import { useWorkflowMutations } from './queries';

/** Menu aksi satu workflow. Ubah dan hapus hanya tampil jika diizinkan backend (canManage). */
export function WorkflowMenu({
  workflow,
  onEdit,
  onDelete,
}: {
  workflow: Workflow;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { duplicate } = useWorkflowMutations();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t('Actions for {name}', { name: workflow.name })}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {workflow.canManage && (
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> {t('Edit details')}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onSelect={() =>
            duplicate.mutate(workflow.id, {
              onSuccess: (copy) => toast.success(t('"{name}" created', { name: copy.name })),
              onError: (e) => toast.error(e.message),
            })
          }
        >
          <Copy /> {t('Duplicate')}
        </DropdownMenuItem>
        {workflow.canManage && (
          <DropdownMenuItem onSelect={onDelete} className="text-danger [&_svg]:text-danger">
            <Trash2 /> {t('Delete')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
