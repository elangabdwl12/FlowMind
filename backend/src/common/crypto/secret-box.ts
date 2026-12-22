import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';

/**
 * Enkripsi kredensial dengan AES-256-GCM. GCM juga mendeteksi perubahan isi, dan context (id workspace)
 * ikut diperiksa, jadi rahasia yang disalin ke baris workspace lain tidak bisa dibuka.
 * Bentuk tersimpan: v1.<iv>.<tag>.<isi>, semuanya base64url.
 */
@Injectable()
export class SecretBox {
  private readonly encryptionKey: Buffer;
  private readonly signingKey: Buffer;

  constructor() {
    const { ENCRYPTION_KEY, JWT_SECRET } = process.env;
    const master = ENCRYPTION_KEY ? Buffer.from(ENCRYPTION_KEY, 'hex') : Buffer.from(JWT_SECRET ?? '');
    // Satu kunci induk, tetapi kunci turunan berbeda untuk tiap kegunaan.
    const derive = (purpose: string) => Buffer.from(hkdfSync('sha256', master, 'flowmind', purpose, 32));
    this.encryptionKey = derive('connections');
    this.signingKey = derive('webhooks');
  }

  seal(plain: string, context: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv).setAAD(Buffer.from(context));
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', ...[iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url'))].join('.');
  }

  open(sealed: string, context: string) {
    const [version, ...parts] = sealed.split('.');
    if (version !== 'v1' || parts.length !== 3) throw new Error('Unknown secret format');
    const [iv, tag, body] = parts.map((p) => Buffer.from(p, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv, { authTagLength: 16 })
      .setAAD(Buffer.from(context))
      .setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
  }

  /** Token yang tidak bisa ditebak dan selalu sama untuk teks yang sama, jadi tidak perlu disimpan. */
  sign(text: string) {
    return createHmac('sha256', this.signingKey).update(text).digest('base64url');
  }
}
