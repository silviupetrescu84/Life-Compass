import type { IncomingMessage } from 'node:http';

// Reading requests, and the errors that answer them.

const MAX_BODY_BYTES = 12 * 1024 * 1024;

/** A request the API turns down, answered with this status and message. */
export class RequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function parseJson(text: string, message: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new RequestError(400, message);
  }
}

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new RequestError(400, 'Invalid request.');
  return value as Record<string, unknown>;
}

/** The request's JSON body, which must be an object. */
export async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new RequestError(415, 'Expected JSON.');
  }
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) throw new RequestError(413, 'The saved data is too large.');
    chunks.push(chunk);
  }
  return record(parseJson(Buffer.concat(chunks).toString(), 'Invalid JSON.'));
}
