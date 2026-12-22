import * as bcrypt from 'bcryptjs';
import type { Prisma, PrismaClient, WorkspaceRole } from '../generated/prisma/client.js';
import { triggerOf } from '../workflows/graph.js';
import { TEMPLATES } from '../workflows/templates.js';

export const DEMO_PASSWORD = 'demo1234';
export const DEMO_WORKSPACE_SLUG = 'harbor-studio';

export const DEMO_USERS: { name: string; email: string; role: WorkspaceRole }[] = [
  { name: 'Maya Hartono', email: 'maya@harbor.test', role: 'OWNER' },
  { name: 'Dewi Lestari', email: 'dewi@harbor.test', role: 'ADMIN' },
  { name: 'Raka Wijaya', email: 'raka@harbor.test', role: 'MEMBER' },
  { name: 'Noah Reed', email: 'noah@harbor.test', role: 'MEMBER' },
];

const HOUR = 60 * 60 * 1000;

/** Workflow contoh: nama, deskripsi, template asal, pembuat, dan berapa jam lalu terakhir diubah. */
export const DEMO_WORKFLOWS = [
  ['Sort contact form messages', 'Urgent messages go straight to Discord.', 'sort-contact-messages', 0, 1],
  ['Daily sales digest', 'Yesterday’s orders, summarized before the team starts.', 'daily-news-digest', 1, 6],
  ['Orders from email', 'Turns order emails into records in the Orders API.', 'emails-to-records', 2, 27],
  ['Summarize meeting notes', 'Decisions and action items from pasted notes.', 'summarize-notes', 3, 50],
  ['Support ticket triage', 'Sorts new tickets by topic and urgency.', 'sort-contact-messages', 1, 98],
] as const;

/**
 * Mengisi akun, workspace, dan workflow demo. Aman dijalankan berulang: user dan workspace di-upsert,
 * workflow di workspace demo dibuat ulang. Workspace lain tidak disentuh.
 */
export async function seedDemoData(prisma: PrismaClient, now = new Date()) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  return prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.upsert({
      where: { slug: DEMO_WORKSPACE_SLUG },
      create: { slug: DEMO_WORKSPACE_SLUG, name: 'Harbor Studio' },
      update: { name: 'Harbor Studio' },
    });

    const userIds: string[] = [];
    for (const { name, email, role } of DEMO_USERS) {
      const user = await tx.user.upsert({
        where: { email },
        create: { name, email, passwordHash },
        update: { name, passwordHash, isActive: true },
      });
      await tx.membership.upsert({
        where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
        create: { workspaceId: workspace.id, userId: user.id, role },
        update: { role },
      });
      userIds.push(user.id);
    }

    await tx.workflow.deleteMany({ where: { workspaceId: workspace.id } });
    await tx.workflow.createMany({
      data: DEMO_WORKFLOWS.map(([name, description, templateKey, creator, hoursAgo]) => {
        const { graph } = TEMPLATES.find((t) => t.key === templateKey)!;
        const changedAt = new Date(now.getTime() - hoursAgo * HOUR);
        return {
          workspaceId: workspace.id,
          name,
          description,
          trigger: triggerOf(graph),
          draftGraph: graph as unknown as Prisma.InputJsonValue,
          createdById: userIds[creator],
          createdAt: changedAt,
          updatedAt: changedAt,
        };
      }),
    });
    return workspace;
  });
}
