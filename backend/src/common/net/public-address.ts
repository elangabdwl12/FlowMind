import { BlockList, isIP } from 'node:net';

/**
 * Jaringan yang tidak boleh dihubungi langkah HTTP. Tanpa ini, pengguna bisa menyuruh server membuka
 * alamat internalnya sendiri, misalnya layanan metadata cloud di 169.254.169.254 (serangan SSRF).
 */
const blocked = new BlockList();
const V4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];
for (const [net, prefix] of V4) blocked.addSubnet(net, prefix, 'ipv4');

/** IPv6 publik saat ini hanya dari 2000::/3. Di dalamnya, rentang yang membungkus alamat IPv4 juga ditolak. */
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
const wrappedV6 = new BlockList();
wrappedV6.addSubnet('2001::', 23, 'ipv6'); // Teredo dan alamat khusus
wrappedV6.addSubnet('2001:db8::', 32, 'ipv6');
wrappedV6.addSubnet('2002::', 16, 'ipv6'); // 6to4

export function isPublicAddress(address: string) {
  switch (isIP(address)) {
    case 4:
      return !blocked.check(address, 'ipv4');
    case 6:
      return publicV6.check(address, 'ipv6') && !wrappedV6.check(address, 'ipv6');
    default:
      return false;
  }
}
