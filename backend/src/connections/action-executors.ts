import { Injectable } from '@nestjs/common';
import { HttpClient, statusError } from '../common/net/http-client.js';
import { fill } from '../runs/engine/fill.js';
import * as simulated from '../runs/engine/simulated.js';
import { StepError, type StepContext, type StepExecutor, type StepResult } from '../runs/engine/step.js';
import { ConnectionsService } from './connections.service.js';
import type { MessengerType } from './messengers.js';
import type { WorkflowNode } from '../workflows/graph.js';
import { isDemoMode } from '../common/guards/demo-mode.guard.js';

const BODY_MAX = 5000;

/** Langkah aksi yang benar-benar menghubungi layanan luar. Tanpa alamat atau koneksi, langkahnya disimulasikan. */
@Injectable()
export class ActionExecutors {
  constructor(
    private readonly client: HttpClient,
    private readonly connections: ConnectionsService,
  ) {}

  readonly http: StepExecutor = {
    simulated: (node) => !node.config.url?.trim(),
    execute: (ctx) => (ctx.node.config.url?.trim() ? this.callApi(ctx) : simulated.http.execute(ctx)),
  };

  readonly discord = this.messenger('DISCORD');
  readonly telegram = this.messenger('TELEGRAM');

  private async callApi({ node, data, run }: StepContext): Promise<StepResult> {
    const { connection: connectionId } = node.config;
    const method = node.config.method === 'POST' ? 'POST' : 'GET';
    const url = fill(node.config.url.trim(), data, encodeURIComponent);
    const connection = connectionId ? await this.connections.openHttp(run.workspaceId, connectionId) : null;
    // Kunci hanya dikirim ke alamat pemiliknya, jadi tidak bisa dicuri dengan mengganti alamat langkah.
    if (connection && (!URL.canParse(url) || new URL(url).origin !== connection.origin)) {
      throw new StepError('This connection can only be used with its own address');
    }

    const { status, body } = await this.client.send({
      method,
      url,
      headers: {
        ...(connection && { [connection.header]: connection.value }),
        // Percobaan ulang membawa kunci yang sama, jadi API yang mendukungnya tidak mencatat dua kali.
        ...(method === 'POST' && { 'Idempotency-Key': `${run.id}:${node.id}` }),
      },
      json: method === 'POST' ? data : undefined,
    });
    const error = statusError(status);
    if (error) throw error;
    if (method === 'POST') return { output: { status } };
    // Beberapa API mengulang kunci di jawabannya; jangan sampai masuk riwayat.
    const text = connection ? body.replaceAll(connection.value, '•••') : body;
    return { output: { status, message: text.slice(0, BODY_MAX) } };
  }

  /** Di demo online pesan selalu disimulasikan, agar pengunjung tidak bisa mengirim apa pun ke orang sungguhan. */
  private messenger(type: MessengerType): StepExecutor {
    const isSimulated = ({ config }: WorkflowNode) => !config.connection || isDemoMode();
    return {
      simulated: isSimulated,
      execute: async (ctx) => {
        const { node, data, run } = ctx;
        if (isSimulated(node)) return simulated.message.execute(ctx);
        const text = fill(node.config.message ?? '', data);
        await this.connections.send(run.workspaceId, node.config.connection, type, text);
        return { output: { sent: true } };
      },
    };
  }
}
