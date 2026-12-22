export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  role: WorkspaceRole;
  memberCount: number;
}

export interface Member {
  id: string;
  role: WorkspaceRole;
  joinedAt: string;
  user: Pick<User, 'id' | 'name' | 'email' | 'avatarUrl'>;
}

export interface Invite {
  id: string;
  role: WorkspaceRole;
  expiresAt: string;
  useCount: number;
  createdAt: string;
  invitedBy: { id: string; name: string } | null;
}

export interface CreatedInvite extends Invite {
  token: string;
}

export interface InvitePreview {
  workspace: { id: string; name: string; memberCount: number };
  invitedBy: string | null;
  expiresAt: string;
  alreadyMember: boolean;
}

export type WorkflowStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED';
export type TriggerType = 'MANUAL' | 'WEBHOOK' | 'SCHEDULE';

export type NodeType =
  | 'trigger.manual'
  | 'trigger.webhook'
  | 'trigger.schedule'
  | 'ai.classify'
  | 'ai.extract'
  | 'ai.summarize'
  | 'logic.condition'
  | 'action.http'
  | 'action.discord'
  | 'action.telegram'
  | 'action.notify';

export interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  config: Record<string, string>;
  position: { x: number; y: number };
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  branch?: 'yes' | 'no';
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface Workflow {
  id: string;
  name: string;
  description: string | null;
  status: WorkflowStatus;
  trigger: TriggerType;
  createdAt: string;
  updatedAt: string;
  createdBy: { id: string; name: string } | null;
  /** Naik setiap susunan disimpan; dikirim balik agar dua orang tidak saling menimpa. */
  draftRevision: number;
  /** draftRevision saat diterbitkan; null = belum pernah terbit. */
  publishedRevision: number | null;
  nextRunAt: string | null;
  /** Jenis langkah menurut urutan alur, untuk deretan ikon. */
  steps: NodeType[];
  canManage: boolean;
}

export interface WorkflowDetail extends Workflow {
  graph: WorkflowGraph;
  /** Alamat webhook tanpa nama situs; hanya untuk yang boleh mengelola. */
  webhookPath: string | null;
}

export type ConnectionType = 'DISCORD' | 'TELEGRAM' | 'GEMINI' | 'CLAUDE' | 'HTTP';

/** Rahasianya tidak pernah dikirim ke browser; hint hanya potongan untuk mengenalinya. */
export interface Connection {
  id: string;
  type: ConnectionType;
  name: string;
  hint: string;
  origin: string | null;
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  usedBy: number;
}

export interface WorkflowTemplate {
  key: string;
  name: string;
  description: string;
  trigger: TriggerType;
  steps: NodeType[];
}

export type RunStatus = 'QUEUED' | 'RUNNING' | 'WAITING' | 'SUCCEEDED' | 'FAILED';
export type StepStatus = 'RUNNING' | 'WAITING' | 'SUCCEEDED' | 'FAILED';
/** Kegagalan buatan untuk mencoba percobaan ulang. */
export type TestFailure = 'ONCE' | 'ALWAYS';
export type StepData = Record<string, string | number | boolean>;

export interface Run {
  id: string;
  status: RunStatus;
  /** Yang memulai eksekusi ini. */
  source: TriggerType;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  workflow: { id: string; name: string; trigger: TriggerType };
  startedBy: { id: string; name: string } | null;
  canRun: boolean;
}

export interface RunStep {
  nodeId: string;
  order: number;
  status: StepStatus;
  attempts: number;
  simulated: boolean;
  /** Hanya langkah AI sungguhan. */
  aiTokens: number | null;
  input: StepData;
  output: StepData | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface RunDetail extends Run {
  /** Salinan graf saat eksekusi dibuat. */
  graph: WorkflowGraph;
  input: StepData;
  testFailure: TestFailure | null;
  nextAttemptAt: string | null;
  steps: RunStep[];
}

export interface RunPage {
  items: Run[];
  hasMore: boolean;
}

interface RunCount {
  succeeded: number;
  failed: number;
}

/** Statistik 14 hari terakhir untuk grafik dashboard. */
export interface RunStats {
  /** date = tanggal kalender YYYY-MM-DD di zona waktu pengguna. */
  days: ({ date: string } & RunCount)[];
  totals: RunCount & { averageMs: number | null };
  workflows: ({ id: string; name: string } & RunCount)[];
  /** Langkah AI sungguhan; limit berlaku untuk 24 jam terakhir. */
  ai: { days: { date: string; steps: number; tokens: number }[]; last24h: number; limit: number };
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  runId: string;
  /** Eksekusi otomatis yang gagal; body berisi alasannya. */
  failed: boolean;
  readAt: string | null;
  createdAt: string;
}
