import { type HttpClient, type HttpReply, statusError } from '../common/net/http-client.js';
import { StepError } from '../runs/engine/step.js';

/** Isi rahasia tiap jenis koneksi pengirim pesan. */
export interface MessengerSecrets {
  DISCORD: { url: string };
  TELEGRAM: { token: string; chatId: string };
}
export type MessengerType = keyof MessengerSecrets;

type Send<T> = (client: HttpClient, secret: T, text: string) => Promise<void>;

/** Layanan baru cukup ditambahkan di sini: cara mengirim, batas panjang, dan arti jawabannya. */
const MESSENGERS: { [K in MessengerType]: Send<MessengerSecrets[K]> } = {
  async DISCORD(client, { url }, text) {
    const { status } = await client.send({
      method: 'POST',
      url,
      // parse kosong: pesan dari luar tidak bisa memanggil @everyone.
      json: { content: text.slice(0, 2000), allowed_mentions: { parse: [] } },
    });
    if (status === 401 || status === 404) {
      throw new StepError('Discord no longer accepts this webhook. Create a new one');
    }
    const error = statusError(status);
    if (error) throw error;
  },

  async TELEGRAM(client, { token, chatId }, text) {
    // Tanpa parse_mode: tanda seperti * atau < dari pesan pelanggan tampil apa adanya.
    await callTelegram(client, token, 'sendMessage', {
      chat_id: chatId,
      text: text.slice(0, 4096),
      link_preview_options: { is_disabled: true },
    });
  },
};

export async function sendMessage<T extends MessengerType>(
  client: HttpClient,
  type: T,
  secret: MessengerSecrets[T],
  text: string,
) {
  if (!text.trim()) throw new StepError('The message is empty');
  await MESSENGERS[type](client, secret, text.trim());
}

async function callTelegram(client: HttpClient, token: string, method: string, json: object): Promise<HttpReply> {
  const reply = await client.send({ method: 'POST', url: `https://api.telegram.org/bot${token}/${method}`, json });
  if (reply.status === 401 || reply.status === 404) throw new StepError('Telegram does not accept this bot token');
  if (reply.status === 400 || reply.status === 403) {
    throw new StepError('The bot cannot write to this chat. Open the bot in Telegram and press Start');
  }
  if (reply.status === 409) throw new StepError('This bot is already used by another app. Create a new bot');
  const error = statusError(reply.status);
  if (error) throw error;
  return reply;
}

interface TelegramChat {
  id: number;
  title?: string;
  first_name?: string;
  username?: string;
}

/** Obrolan yang baru saja menghubungi bot, agar pengguna tidak perlu mencari nomor chat sendiri. */
export async function findTelegramChats(client: HttpClient, token: string) {
  const { body } = await callTelegram(client, token, 'getUpdates', { limit: 50 });
  const { result } = JSON.parse(body) as { result: Record<string, { chat?: TelegramChat } | undefined>[] };
  const chats = new Map<string, string>();
  for (const update of result) {
    const chat = (update.message ?? update.channel_post ?? update.my_chat_member)?.chat;
    if (chat) chats.set(String(chat.id), chat.title ?? chat.first_name ?? chat.username ?? String(chat.id));
  }
  return [...chats].map(([id, name]) => ({ id, name }));
}
