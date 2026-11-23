/**
 * The address a request came from. Without proxies that is the socket's address. Each trusted reverse
 * proxy appends the address it received the request from to X-Forwarded-For, so with `trustedProxies`
 * in front, the client is the entry that many places from the end; anything before it may be forged.
 */
export function clientAddress(
  socketAddress: string | undefined,
  forwardedFor: string | string[] | undefined,
  trustedProxies: number,
): string {
  const direct = socketAddress ?? 'unknown';
  if (trustedProxies === 0) return direct;
  const forwarded = [forwardedFor ?? []]
    .flat()
    .flatMap((header) => header.split(','))
    .map((address) => address.trim())
    .filter((address) => address !== '');
  // With fewer entries than proxies, the furthest known address is the best there is.
  return forwarded[Math.max(0, forwarded.length - trustedProxies)] ?? direct;
}
