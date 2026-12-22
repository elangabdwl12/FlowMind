import type { Edge } from '@xyflow/react';
import { t, type Lang } from '@/lib/i18n';
import type { WorkflowGraph } from '@/lib/types';
import type { StepState } from './step-node';

/** Sambungan graf dalam bentuk React Flow. _lang hanya penanda agar label ikut dihitung ulang. */
export const flowEdges = ({ edges }: WorkflowGraph, states: Record<string, StepState>, _lang: Lang): Edge[] =>
  edges.map((e) => ({
    ...e,
    label: e.branch && (e.branch === 'yes' ? t('Yes') : t('No')),
    labelBgPadding: [8, 5],
    labelBgBorderRadius: 7,
    labelBgStyle: { fill: 'var(--card)', stroke: 'var(--border)' },
    labelStyle: { fill: 'var(--text)', fontWeight: 600 },
    className: states[e.id] && `edge-${states[e.id]}`,
  }));
