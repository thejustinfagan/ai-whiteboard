import { AIProvider, GenerateInput, ProviderError } from './types';

/**
 * NVIDIA API Catalog / NIM provider (build.nvidia.com).
 * NVIDIA exposes an OpenAI-compatible Chat Completions endpoint.
 *
 * Turn it on with:  AI_PROVIDER=nvidia  and  NVIDIA_API_KEY=nvapi-...
 *
 * Notes:
 * - Pick a *vision* model (it must accept images), e.g.
 *   meta/llama-3.2-90b-vision-instruct or meta/llama-3.2-11b-vision-instruct.
 * - The hosted API only accepts small inline images (roughly 180 KB), so we ask
 *   the browser for a smaller JPEG. Very busy sketches may need to be split.
 */
const DEFAULT_MODEL = 'meta/llama-3.2-90b-vision-instruct';
const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';

function statusToError(status: number, detail: string): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError(502, 'The server’s NVIDIA API key is missing or invalid. Ask the site owner to check NVIDIA_API_KEY.');
  }
  if (status === 404) return new ProviderError(502, 'The configured NVIDIA model was not found. Check NVIDIA_MODEL.');
  if (status === 413) return new ProviderError(413, 'The sketch image is too large for NVIDIA. Try selecting part of the drawing.');
  if (status === 429) return new ProviderError(429, 'NVIDIA API is busy (rate limited). Please wait a minute and try again.');
  if (status >= 400 && status < 500) return new ProviderError(400, `NVIDIA rejected the request: ${detail.slice(0, 300)}`);
  return new ProviderError(502, `NVIDIA service error (${status}). Please try again.`);
}

export class NvidiaProvider implements AIProvider {
  readonly id = 'nvidia' as const;
  readonly model = process.env.NVIDIA_MODEL || DEFAULT_MODEL;
  readonly image = { maxDimension: 1024, mimeType: 'image/jpeg' as const };
  private readonly baseUrl = (process.env.NVIDIA_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');

  isConfigured(): boolean {
    return Boolean(process.env.NVIDIA_API_KEY);
  }

  async *stream(input: GenerateInput): AsyncGenerator<string> {
    if (!this.isConfigured()) {
      throw new ProviderError(503, 'AI is not configured on the server: NVIDIA_API_KEY is missing.');
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: input.signal,
        headers: {
          Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          model: this.model,
          stream: true,
          max_tokens: 4096,
          temperature: 0.2,
          messages: [
            { role: 'system', content: input.system },
            {
              role: 'user',
              content: [
                { type: 'text', text: input.prompt },
                { type: 'image_url', image_url: { url: `data:${input.imageType};base64,${input.image}` } },
              ],
            },
          ],
        }),
      });
    } catch {
      throw new ProviderError(503, 'Could not reach the NVIDIA API. Check your connection and try again.');
    }

    if (!res.ok || !res.body) {
      throw statusToError(res.status, await res.text().catch(() => ''));
    }

    yield '';

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') return;
          try {
            const json = JSON.parse(data);
            const text = json?.choices?.[0]?.delta?.content;
            if (typeof text === 'string' && text) yield text;
            if (json?.choices?.[0]?.finish_reason === 'length') {
              yield '\n\n> ⚠️ Output was cut off because it reached the length limit.';
            }
          } catch {
            // Ignore keep-alive or partial lines.
          }
        }
      }
    } catch (error) {
      if (input.signal?.aborted) return;
      console.error('NVIDIA stream error:', error);
      yield '\n\n> ⚠️ Generation stopped early because the connection to NVIDIA was lost.';
    }
  }
}
