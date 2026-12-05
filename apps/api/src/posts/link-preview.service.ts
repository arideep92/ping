import dns from 'node:dns/promises';
import net from 'node:net';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiErrorCode, type LinkPreviewMetadata } from '@ping/shared';
import { AppException } from '../common/errors/app-exception';

const LINK_PREVIEW_TTL_MS = 15 * 60 * 1000;
const LINK_PREVIEW_CACHE_MAX = 500;
const LINK_PREVIEW_TIMEOUT_MS = 4000;
const LINK_PREVIEW_MAX_BYTES = 1024 * 1024; // 1 MB
const MAX_REDIRECTS = 3;

export type DnsLookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
]);

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    num = (num << 8) | octet;
  }
  return num >>> 0;
}

function inCidr4(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isPrivateOrUnsafeIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const family = net.isIP(ip);
  if (family === 0) return true;

  if (family === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    return (
      inCidr4(ipInt, '0.0.0.0', 8) || // Unspecified
      inCidr4(ipInt, '10.0.0.0', 8) || // RFC1918
      inCidr4(ipInt, '100.64.0.0', 10) || // CGNAT
      inCidr4(ipInt, '127.0.0.0', 8) || // Loopback
      inCidr4(ipInt, '169.254.0.0', 16) || // Link-local / cloud metadata
      inCidr4(ipInt, '172.16.0.0', 12) || // RFC1918
      inCidr4(ipInt, '192.0.0.0', 24) || // IETF Protocol Assignments
      inCidr4(ipInt, '192.168.0.0', 16) || // RFC1918
      inCidr4(ipInt, '198.18.0.0', 15) || // Benchmarking
      inCidr4(ipInt, '224.0.0.0', 4) || // Multicast
      inCidr4(ipInt, '240.0.0.0', 4) // Reserved / broadcast
    );
  }

  // IPv6
  if (ip === '::' || ip === '::1') return true;

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    const mappedV4 = ip.slice(7);
    if (net.isIP(mappedV4) === 4) {
      return isPrivateOrUnsafeIp(mappedV4);
    }
  }

  // Unique local fc00::/7 (fc.. or fd..)
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;

  // Link-local fe80::/10 (fe8..feb)
  if (/^fe[89ab]/.test(ip)) return true;

  // Multicast ff00::/8
  if (ip.startsWith('ff')) return true;

  return false;
}

export async function assertSafeExternalUrl(
  rawUrl: string,
  lookupFn: DnsLookupFn = (hostname) => dns.lookup(hostname, { all: true }),
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppException({
      code: ApiErrorCode.VALIDATION_ERROR,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Invalid URL',
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppException({
      code: ApiErrorCode.VALIDATION_ERROR,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Only http:// and https:// URLs are supported',
    });
  }

  if (parsed.username || parsed.password) {
    throw new AppException({
      code: ApiErrorCode.VALIDATION_ERROR,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'URLs with embedded credentials are not allowed',
    });
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new AppException({
      code: ApiErrorCode.VALIDATION_ERROR,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Target host is not allowed',
    });
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrUnsafeIp(hostname)) {
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Private or loopback IP addresses are not allowed',
      });
    }
    return parsed;
  }

  let resolved: Array<{ address: string; family: number }>;
  try {
    resolved = await lookupFn(hostname);
  } catch {
    throw new AppException({
      code: ApiErrorCode.VALIDATION_ERROR,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Unable to resolve target hostname',
    });
  }

  if (resolved.length === 0 || resolved.some((entry) => isPrivateOrUnsafeIp(entry.address))) {
    throw new AppException({
      code: ApiErrorCode.VALIDATION_ERROR,
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Target hostname resolves to a restricted network address',
    });
  }

  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16) || 32),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10) || 32));
}

function cleanText(input: string | null | undefined, maxLength: number): string | null {
  if (!input) return null;
  const cleaned = decodeHtmlEntities(input).replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1).trimEnd()}…` : cleaned;
}

function extractMetaContent(html: string, keys: string[]): string | null {
  const metaTags = html.match(/<meta\s+[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
    const attrs: Record<string, string> = {};
    let match: RegExpExecArray | null;
    while ((match = attrRegex.exec(tag)) !== null) {
      const key = match[1]?.toLowerCase();
      const val = match[2] ?? match[3] ?? match[4] ?? '';
      if (key) attrs[key] = val;
    }

    const nameOrProp = (attrs['property'] ?? attrs['name'] ?? '').toLowerCase();
    if (keys.includes(nameOrProp) && attrs['content']) {
      return attrs['content'];
    }
  }
  return null;
}

function extractTitleTag(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ?? null;
}

function resolveHttpsImageUrl(rawImage: string | null, baseUrl: URL): string | null {
  if (!rawImage) return null;
  try {
    const resolved = new URL(rawImage.trim(), baseUrl);
    if (resolved.protocol !== 'https:') return null;
    return resolved.toString().slice(0, 2048);
  } catch {
    return null;
  }
}

export function extractOpenGraphMetadata(html: string, finalUrl: URL): LinkPreviewMetadata {
  const title =
    cleanText(
      extractMetaContent(html, ['og:title', 'twitter:title']) ?? extractTitleTag(html),
      200,
    ) ?? finalUrl.hostname;

  const description = cleanText(
    extractMetaContent(html, ['og:description', 'twitter:description', 'description']),
    400,
  );

  const rawImage = extractMetaContent(html, ['og:image', 'og:image:secure_url', 'twitter:image']);
  const imageUrl = resolveHttpsImageUrl(rawImage, finalUrl);

  const siteName =
    cleanText(extractMetaContent(html, ['og:site_name']), 100) ??
    finalUrl.hostname.replace(/^www\./, '');

  return {
    url: finalUrl.toString(),
    title,
    description,
    imageUrl,
    siteName,
  };
}

interface CacheEntry {
  value: LinkPreviewMetadata;
  expiresAt: number;
}

@Injectable()
export class LinkPreviewService {
  private readonly cache = new Map<string, CacheEntry>();

  async unfurl(rawUrl: string, lookupFn?: DnsLookupFn): Promise<LinkPreviewMetadata> {
    const safeInitialUrl = await assertSafeExternalUrl(rawUrl, lookupFn);
    const cacheKey = safeInitialUrl.toString();

    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      // Refresh LRU position
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, cached);
      return cached.value;
    }
    if (cached) {
      this.cache.delete(cacheKey);
    }

    let currentUrl = safeInitialUrl;
    let response: globalThis.Response | null = null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LINK_PREVIEW_TIMEOUT_MS);

    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        response = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'PingBot/1.0',
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          },
        });

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (!location || hop === MAX_REDIRECTS) {
            throw new AppException({
              code: ApiErrorCode.VALIDATION_ERROR,
              statusCode: HttpStatus.BAD_REQUEST,
              message: 'Too many redirects while fetching link preview',
            });
          }
          const nextUrl = new URL(location, currentUrl);
          currentUrl = await assertSafeExternalUrl(nextUrl.toString(), lookupFn);
          continue;
        }
        break;
      }

      if (!response || !response.ok) {
        throw new AppException({
          code: ApiErrorCode.VALIDATION_ERROR,
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Unable to fetch link metadata',
        });
      }

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
        throw new AppException({
          code: ApiErrorCode.VALIDATION_ERROR,
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Target URL does not return HTML metadata',
        });
      }

      const html = await this.readHtmlWithLimit(response, LINK_PREVIEW_MAX_BYTES);
      const metadata = extractOpenGraphMetadata(html, currentUrl);

      this.setCache(cacheKey, metadata);
      return metadata;
    } catch (error) {
      if (error instanceof AppException) throw error;
      throw new AppException({
        code: ApiErrorCode.VALIDATION_ERROR,
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Failed to unfurl link preview',
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async readHtmlWithLimit(
    response: globalThis.Response,
    maxBytes: number,
  ): Promise<string> {
    if (!response.body) {
      return '';
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      const remaining = maxBytes - total;
      if (value.byteLength >= remaining) {
        chunks.push(value.subarray(0, remaining));
        await reader.cancel().catch(() => null);
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }

    const merged = new Uint8Array(chunks.reduce((acc, c) => acc + c.byteLength, 0));
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(merged);
  }

  private setCache(key: string, value: LinkPreviewMetadata): void {
    if (this.cache.size >= LINK_PREVIEW_CACHE_MAX) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + LINK_PREVIEW_TTL_MS,
    });
  }
}
