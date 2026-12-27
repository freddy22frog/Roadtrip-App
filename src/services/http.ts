export type ErrorKind = 'offline' | 'timeout' | 'limit' | 'daily' | 'auth' | 'server' | 'noroute' | 'toofar' | 'data';

/** Never put a URL or key in `message`: it can reach the screen. */
export class ServiceError extends Error {
  constructor(public kind: ErrorKind, public service: string, public status?: number, public body?: unknown, public retryAfterSec?: number) {
    super(`${service}: ${kind}${status ? ` (${status})` : ''}`);
    this.name = 'ServiceError';
  }
}

export async function fetchJson<T>(
  service: string,
  url: string,
  init: RequestInit = {},
  timeoutMs = 20000,
  signal?: AbortSignal,
): Promise<T> {
  const ctl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, timeoutMs);
  const stop = () => ctl.abort();
  if (signal?.aborted) ctl.abort();
  signal?.addEventListener('abort', stop);
  try {
    let res: Response;
    let text: string;
    try {
      res = await fetch(url, { ...init, signal: ctl.signal });
      text = await res.text();
    } catch {
      throw new ServiceError(timedOut ? 'timeout' : 'offline', service);
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
    if (!res.ok) {
      const daily = /daily|tomorrow/i.test(String((body as { reason?: string } | undefined)?.reason ?? ''));
      const kind = res.status === 429 ? (daily ? 'daily' : 'limit') : res.status === 401 || res.status === 403 ? 'auth' : 'server';
      throw new ServiceError(kind, service, res.status, body, Number(res.headers.get('retry-after')) || undefined);
    }
    if (body === undefined) throw new ServiceError('data', service, res.status);
    return body as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

/** Plain-language message with a next step. */
const start = (s: string) => s[0].toUpperCase() + s.slice(1);

export function explain(e: unknown): string {
  return start(describe(e));
}

function describe(e: unknown): string {
  if (!(e instanceof ServiceError)) return 'Something went wrong in the app. Try again.';
  switch (e.kind) {
    case 'offline': return `Couldn't reach ${e.service}. Check your signal and try again.`;
    case 'timeout': return `${e.service} took too long to answer. Try again in a minute.`;
    case 'limit': return `${e.service} is limiting requests right now. Wait a minute and try again.`;
    case 'daily': return `${e.service} has reached its free daily limit for this connection. Try again tomorrow.`;
    case 'auth': return `${e.service} refused the request. Check the key and what it's allowed to use.`;
    case 'noroute': return 'No driving route found between these places. Try a nearby town.';
    case 'toofar': return 'The free route service handles about 930 miles between stops. Add a stop partway, or pick a closer destination.';
    case 'server': return `${e.service} is having problems${e.status ? ` (error ${e.status})` : ''}. Try again later.`;
    case 'data': return `${e.service} sent an answer the app couldn't read. Try again later.`;
  }
}
