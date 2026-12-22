import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { HttpClient, statusError } from './http-client.js';
import { isPublicAddress } from './public-address.js';

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '1.1.1.1', '172.32.0.1', '2606:4700::1111'])('%s boleh', (ip) =>
    expect(isPublicAddress(ip)).toBe(true),
  );
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'localhost',
  ])('%s ditolak', (ip) => expect(isPublicAddress(ip)).toBe(false));
});

describe('HttpClient', () => {
  const client = new HttpClient();
  let server: Server;
  let base: string;
  let hits: number;

  beforeAll(async () => {
    server = createServer((req, res) => {
      hits += 1;
      if (req.url === '/redirect') res.writeHead(302, { Location: '/secret' }).end();
      else if (req.url === '/big') res.end('x'.repeat(300 * 1024));
      else req.pipe(res);
    });
    await new Promise<void>((done) => server.listen(0, done));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server.close());
  beforeEach(() => (hits = 0));
  afterEach(() => vi.unstubAllEnvs());

  it('tidak pernah menghubungi alamat internal, dalam bentuk tulisan apa pun', async () => {
    const { port } = new URL(base);
    const urls = [
      base,
      `http://127.0.0.1:${port}`,
      `http://2130706433:${port}`,
      `http://0x7f.1:${port}`,
      `http://[::1]:${port}`,
    ];
    for (const url of urls) {
      await expect(client.send({ method: 'GET', url })).rejects.toMatchObject({
        message: expect.stringContaining('not allowed') as string,
        retryable: false,
      });
    }
    expect(hits).toBe(0);
  });

  it.each(['file:///etc/passwd', 'ftp://example.com', 'https://user:pw@example.com', 'bukan alamat'])(
    'menolak %s',
    (url) => expect(client.send({ method: 'GET', url })).rejects.toThrow('not allowed'),
  );

  it('daftar host demo membatasi tujuan', async () => {
    vi.stubEnv('HTTP_ALLOWED_HOSTS', 'api.example.com');
    await expect(client.send({ method: 'GET', url: 'https://other.example.com' })).rejects.toThrow('This demo');
    // Pengunjung demo juga tidak bisa mengirim pesan lewat langkah HTTP.
    await expect(client.send({ method: 'POST', url: 'https://api.telegram.org/bot1/x' })).rejects.toThrow('This demo');
  });

  it('mengirim JSON, tidak mengikuti pengalihan, dan membatasi ukuran jawaban', async () => {
    vi.stubEnv('ALLOW_PRIVATE_HTTP', 'true');
    expect(await client.send({ method: 'POST', url: base, json: { a: 1 } })).toEqual({ status: 200, body: '{"a":1}' });
    hits = 0;
    expect((await client.send({ method: 'GET', url: `${base}/redirect` })).status).toBe(302);
    expect(hits).toBe(1);
    await expect(client.send({ method: 'GET', url: `${base}/big` })).rejects.toThrow('too large');
  });
});

it('statusError: hanya gangguan sementara yang dicoba lagi', () => {
  expect(statusError(204)).toBeNull();
  expect(statusError(503)).toMatchObject({ retryable: true });
  expect(statusError(429)).toMatchObject({ retryable: true });
  expect(statusError(404)).toMatchObject({ retryable: false, message: 'The server answered 404' });
  expect(statusError(302)?.message).toContain('redirects');
});
