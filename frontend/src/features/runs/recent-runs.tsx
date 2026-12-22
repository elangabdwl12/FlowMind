import { Link } from 'react-router';
import { relativeTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { useRuns } from './queries';
import { RunStatusIcon } from './run-badge';
import { RUN_STATUS } from './run-status';

/** Lima eksekusi terakhir di panel samping halaman workflow. */
export function RecentRuns({ workflowId }: { workflowId: string }) {
  const runs = useRuns({ workflowId });
  if (!runs.data) return null;
  const { items } = runs.data.pages[0];
  return (
    <section className="mt-6 border-t border-border pt-5" aria-label={t('Recent runs')}>
      <h3 className="text-sm font-bold tracking-tight">{t('Recent runs')}</h3>
      {items.length === 0 ? (
        <p className="mt-1.5 text-[13px] text-muted-foreground">{t('This workflow has not run yet.')}</p>
      ) : (
        <ul className="-mx-2 mt-2">
          {items.slice(0, 5).map((run) => (
            <li key={run.id}>
              <Link
                to={`/runs/${run.id}`}
                className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-[13px] transition-colors hover:bg-muted"
              >
                <RunStatusIcon status={run.status} className="size-6 [&_svg]:size-3.5" />
                <span className="font-semibold">{t(RUN_STATUS[run.status].label)}</span>
                <span className="ml-auto text-xs text-muted-foreground">{relativeTime(run.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
