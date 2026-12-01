import { NextRequest, NextResponse } from 'next/server';
import { getProvider, ProviderError } from '@/lib/providers';
import { SYSTEM_PROMPT, buildUserPrompt } from '@/lib/prompts';
import { summarizeScene } from '@/lib/scene';
import { validateGenerateRequest } from '@/lib/validate';
import { RateLimiter, clientIp } from '@/lib/rateLimit';
import { checkAccessCode } from '@/lib/access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const limiter = new RateLimiter(Number(process.env.RATE_LIMIT_PER_MINUTE ?? 10));

function jsonError(status: number, error: string, extraHeaders?: Record<string, string>) {
  return NextResponse.json({ error }, { status, headers: extraHeaders });
}

export async function POST(req: NextRequest) {
  if (!checkAccessCode(req.headers.get('x-access-code'))) {
    return jsonError(401, 'Access code required.');
  }

  const retryAfter = limiter.check(clientIp(req.headers));
  if (retryAfter > 0) {
    return jsonError(429, `Too many requests. Try again in ${retryAfter} seconds.`, { 'Retry-After': String(retryAfter) });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, 'Request body must be valid JSON.');
  }

  const parsed = validateGenerateRequest(body);
  if (!parsed.ok) return jsonError(400, parsed.error);
  const { image, imageType, mode, elements, instructions } = parsed.value;

  const provider = getProvider();
  const summary = summarizeScene(elements);
  const iterator = provider.stream({
    system: SYSTEM_PROMPT,
    prompt: buildUserPrompt(mode, summary.text, instructions),
    image,
    imageType,
    signal: req.signal,
  });

  // Wait for the provider to accept the request so auth / validation
  // problems come back as a proper HTTP error instead of a broken stream.
  let first: IteratorResult<string>;
  try {
    first = await iterator.next();
  } catch (error) {
    if (error instanceof ProviderError) return jsonError(error.status, error.message);
    console.error('Generation failed before streaming:', error);
    return jsonError(500, 'Unexpected error while generating. Please try again.');
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        if (!first.done && first.value) controller.enqueue(encoder.encode(first.value));
        if (!first.done) {
          for await (const chunk of { [Symbol.asyncIterator]: () => iterator }) {
            if (chunk) controller.enqueue(encoder.encode(chunk));
          }
        }
      } catch (error) {
        console.error('Generation stream failed:', error);
        controller.enqueue(encoder.encode('\n\n> ⚠️ Generation stopped early because of a server error.'));
      } finally {
        controller.close();
      }
    },
    async cancel() {
      await iterator.return?.(undefined);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-AI-Provider': provider.id,
    },
  });
}
