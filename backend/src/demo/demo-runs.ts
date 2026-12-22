import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { evaluate } from '../runs/engine/condition.js';
import { MAX_ATTEMPTS, retryDelay } from '../runs/engine/run-engine.js';
import type { StepData } from '../runs/engine/step.js';
import type { NodeType, WorkflowGraph } from '../workflows/graph.js';
import { DEMO_USERS, DEMO_WORKFLOWS, DEMO_WORKSPACE_SLUG } from './demo-data.js';

const DAY = 24 * 60 * 60 * 1000;
const HISTORY_DAYS = 13;
/** Kira-kira jumlah eksekusi per hari, dari hari ini mundur ke belakang. */
const RUNS_PER_DAY = [5, 9, 4, 3, 8, 10, 7, 6, 9, 3, 2, 7, 8];

const MESSAGES = [
  { message: 'My order A-1042 has not arrived and I need it today.', category: 'complaint', urgency: 'high' },
  { message: 'What are your opening hours next week?', category: 'question', urgency: 'low' },
  { message: 'Could you send a quote for 40 mugs?', category: 'sales', urgency: 'low' },
  { message: 'The package arrived broken. Please help urgently.', category: 'complaint', urgency: 'high' },
  { message: 'Do you ship to Bandung?', category: 'question', urgency: 'low' },
];

const SIMULATED = new Set<NodeType>([
  'ai.classify',
  'ai.extract',
  'ai.summarize',
  'action.http',
  'action.discord',
  'action.telegram',
]);

/** Angka acak yang selalu sama untuk benih yang sama, agar data demo tidak berubah-ubah. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const DIGEST = 'Orders are up 12% this week. Two suppliers changed their prices.';

function outputOf(
  type: NodeType,
  sample: (typeof MESSAGES)[number],
  config: Record<string, string>,
  data: StepData,
): StepData {
  switch (type) {
    case 'ai.classify':
      return { summary: sample.message, category: sample.category, urgency: sample.urgency };
    case 'ai.extract':
      return { company: 'Blue Coffee', orderNumber: 'A-1042' };
    case 'ai.summarize':
      return { summary: data.message };
    case 'action.http':
      return config.method === 'GET' ? { status: 200, message: DIGEST } : { status: 201 };
    case 'action.discord':
    case 'action.telegram':
      return { sent: true };
    case 'action.notify':
      return { notified: DEMO_USERS.length };
    case 'trigger.schedule':
      return {}; // jadwal tidak membawa data
    default:
      return { message: sample.message };
  }
}

type StepRow = Prisma.RunStepCreateManyInput;

/** Susun langkah-langkah satu eksekusi dengan mengikuti graf, seperti yang dilakukan mesin. */
function walk(runId: string, graph: WorkflowGraph, start: Date, fails: boolean, random: () => number) {
  const sample = MESSAGES[Math.floor(random() * MESSAGES.length)];
  const steps: StepRow[] = [];
  let clock = start.getTime();
  let data: StepData = {};
  let node = graph.nodes.find((n) => n.type.startsWith('trigger.'));
  const input = node ? outputOf(node.type, sample, node.config, {}) : {};

  while (node) {
    const current = node;
    const simulated = SIMULATED.has(current.type);
    const failed = fails && simulated;
    if (failed) for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt++) clock += 700 + retryDelay(attempt);
    const branch = current.type === 'logic.condition' ? (evaluate(current.config, data) ? 'yes' : 'no') : undefined;
    const output: StepData = branch ? { result: branch } : outputOf(current.type, sample, current.config, data);
    const startedAt = new Date(clock);
    clock += simulated ? 600 + Math.round(random() * 1400) : 4;
    steps.push({
      runId,
      nodeId: current.id,
      order: steps.length,
      status: failed ? 'FAILED' : 'SUCCEEDED',
      attempts: failed ? MAX_ATTEMPTS : 1,
      simulated,
      input: data,
      output: failed ? undefined : output,
      error: failed ? TEST_FAILURE : null,
      startedAt,
      finishedAt: new Date(clock),
    });
    if (failed) break;
    if (!branch) data = { ...data, ...output };
    const next = graph.edges.find((e) => e.source === current.id && e.branch === branch);
    node = next && graph.nodes.find((n) => n.id === next.target);
  }
  return { steps, input, finishedAt: new Date(clock) };
}

const TEST_FAILURE = 'The service did not answer (test failure)';

/**
 * Tambahkan riwayat eksekusi contoh untuk workspace demo, agar grafik dan daftar eksekusi tidak kosong.
 * Tidak menghapus apa pun, dan tidak menambah lagi jika riwayat lama sudah ada.
 */
export async function seedDemoRuns(prisma: PrismaClient, now = new Date()) {
  const workspace = await prisma.workspace.findUnique({
    where: { slug: DEMO_WORKSPACE_SLUG },
    include: {
      // Hanya workflow bawaan demo; workflow buatan sendiri tidak diberi riwayat palsu.
      workflows: { where: { name: { in: DEMO_WORKFLOWS.map(([name]) => name) } }, orderBy: { createdAt: 'desc' } },
      memberships: { orderBy: { joinedAt: 'asc' } },
    },
  });
  if (!workspace?.workflows.length) return 0;
  const { id: workspaceId, workflows, memberships: members } = workspace;
  const old = await prisma.run.count({ where: { workspaceId, createdAt: { lt: new Date(now.getTime() - 2 * DAY) } } });
  if (old > 0) return 0;

  const random = randomFrom(7);
  const runs: Prisma.RunCreateManyInput[] = [];
  const steps: StepRow[] = [];
  for (let daysAgo = 0; daysAgo < HISTORY_DAYS; daysAgo++) {
    for (let i = 0; i < RUNS_PER_DAY[daysAgo]; i++) {
      // Dikuadratkan: workflow di urutan depan lebih sering dipakai daripada yang di belakang.
      const workflow = workflows[Math.floor(random() ** 2 * workflows.length)];
      const graph = workflow.draftGraph as unknown as WorkflowGraph;
      const createdAt = new Date(now.getTime() - (daysAgo + 0.05 + random() * 0.95) * DAY);
      const fails = random() < 0.14;
      const id = randomUUID();
      const result = walk(id, graph, createdAt, fails, random);
      const failed = result.steps.at(-1)?.status === 'FAILED';
      runs.push({
        id,
        workspaceId,
        workflowId: workflow.id,
        source: workflow.trigger,
        // Webhook dan jadwal tidak dimulai oleh orang.
        startedById: workflow.trigger === 'MANUAL' ? members[Math.floor(random() * members.length)].userId : null,
        status: failed ? 'FAILED' : 'SUCCEEDED',
        graph: workflow.draftGraph as Prisma.InputJsonValue,
        input: result.input,
        error: failed ? TEST_FAILURE : null,
        testFailure: failed ? 'ALWAYS' : null,
        createdAt,
        startedAt: createdAt,
        finishedAt: result.finishedAt,
      });
      steps.push(...result.steps);
    }
  }
  await prisma.$transaction([prisma.run.createMany({ data: runs }), prisma.runStep.createMany({ data: steps })]);
  return runs.length;
}
