import net from 'node:net';
import tls from 'node:tls';

export interface RedisRateLimitClientLike {
  incrementWindow(key: string, windowMs: number): Promise<{ count: number; ttlMs: number }>;
  close(): Promise<void>;
}

const RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  return {current, tonumber(ARGV[1])}
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

function encodeCommand(args: Array<string | number>): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg);
    out += `$${Buffer.byteLength(str, 'utf8')}\r\n${str}\r\n`;
  }
  return out;
}

function parseRespValue(
  buf: Buffer,
  offset = 0,
): { value: unknown; nextOffset: number } | undefined {
  if (offset >= buf.length) return undefined;
  const lineEnd = buf.indexOf('\r\n', offset);
  if (lineEnd === -1) return undefined;

  const prefix = String.fromCharCode(buf[offset]!);
  const line = buf.subarray(offset + 1, lineEnd).toString('utf8');

  if (prefix === '+' || prefix === ':') {
    return {
      value: prefix === ':' ? Number(line) : line,
      nextOffset: lineEnd + 2,
    };
  }

  if (prefix === '-') {
    throw new Error(line);
  }

  if (prefix === '$') {
    const len = Number(line);
    if (len === -1) {
      return { value: null, nextOffset: lineEnd + 2 };
    }
    const end = lineEnd + 2 + len;
    if (buf.length < end + 2) return undefined;
    return {
      value: buf.subarray(lineEnd + 2, end).toString('utf8'),
      nextOffset: end + 2,
    };
  }

  if (prefix === '*') {
    const count = Number(line);
    if (count === -1) {
      return { value: null, nextOffset: lineEnd + 2 };
    }
    const items: unknown[] = [];
    let cursor = lineEnd + 2;
    for (let i = 0; i < count; i += 1) {
      const parsed = parseRespValue(buf, cursor);
      if (!parsed) return undefined;
      items.push(parsed.value);
      cursor = parsed.nextOffset;
    }
    return { value: items, nextOffset: cursor };
  }

  throw new Error(`Unsupported RESP prefix: ${prefix}`);
}

export class RespRedisRateLimitClient implements RedisRateLimitClientLike {
  private readonly parsedUrl: URL;

  constructor(redisUrl: string) {
    this.parsedUrl = new URL(redisUrl);
  }

  async incrementWindow(key: string, windowMs: number): Promise<{ count: number; ttlMs: number }> {
    const result = await this.sendPipeline([
      ...(this.parsedUrl.password
        ? [
            this.parsedUrl.username
              ? [
                  'AUTH',
                  decodeURIComponent(this.parsedUrl.username),
                  decodeURIComponent(this.parsedUrl.password),
                ]
              : ['AUTH', decodeURIComponent(this.parsedUrl.password)],
          ]
        : []),
      ...this.getSelectCommands(),
      ['EVAL', RATE_LIMIT_LUA, 1, `ping:rl:${key}`, windowMs],
    ]);

    const evalReply = result[result.length - 1];
    if (!Array.isArray(evalReply) || evalReply.length < 2) {
      throw new Error('Unexpected Redis EVAL response');
    }

    return {
      count: Number(evalReply[0]),
      ttlMs: Math.max(1, Number(evalReply[1])),
    };
  }

  async close(): Promise<void> {
    // Connections are short-lived per command burst to keep fail-open simple without stale sockets
  }

  private getSelectCommands(): Array<Array<string | number>> {
    const dbSegment = this.parsedUrl.pathname.replace(/^\/+/, '');
    if (!dbSegment) return [];
    const dbIndex = Number(dbSegment);
    if (!Number.isInteger(dbIndex) || dbIndex < 0) return [];
    return [['SELECT', dbIndex]];
  }

  private sendPipeline(commands: Array<Array<string | number>>): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
      const host = this.parsedUrl.hostname;
      const useTls = this.parsedUrl.protocol === 'rediss:';
      const port = Number(this.parsedUrl.port) || (useTls ? 6380 : 6379);

      const socket = useTls
        ? tls.connect({ host, port, servername: host })
        : net.createConnection({ host, port });

      let buffer = Buffer.alloc(0);
      const responses: unknown[] = [];
      let settled = false;

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        if (err) reject(err);
        else resolve(responses);
      };

      socket.setTimeout(1500);
      socket.on('timeout', () => finish(new Error('Redis rate-limit timeout')));
      socket.on('error', (err) => finish(err));

      socket.on('connect', () => {
        const payload = commands.map((cmd) => encodeCommand(cmd)).join('');
        socket.write(payload);
      });

      socket.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        try {
          while (responses.length < commands.length) {
            const parsed = parseRespValue(buffer, 0);
            if (!parsed) break;
            responses.push(parsed.value);
            buffer = buffer.subarray(parsed.nextOffset);
          }
          if (responses.length === commands.length) {
            finish();
          }
        } catch (err) {
          finish(err instanceof Error ? err : new Error('Redis parse error'));
        }
      });
    });
  }
}
