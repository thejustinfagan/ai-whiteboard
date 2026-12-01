import Anthropic from '@anthropic-ai/sdk';
import { AIProvider, GenerateInput, ProviderError } from './types';

const DEFAULT_MODEL = 'claude-opus-5-5';
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
type Effort = (typeof EFFORTS)[number];

// Models that accept server-side refusal fallbacks (`fallbacks: "default"`).
const FALLBACK_MODELS = ['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-1', 'claude-fable-5-2'];

function effort(): Effort {
  const value = (process.env.AI_EFFORT ?? 'medium').toLowerCase();
  return (EFFORTS as readonly string[]).includes(value) ? (value as Effort) : 'medium';
}

function toProviderError(error: unknown): ProviderError {
  if (error instanceof Anthropic.AuthenticationError) {
    return new ProviderError(502, 'The server’s Anthropic API key is missing or invalid. Ask the site owner to check ANTHROPIC_API_KEY.');
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new ProviderError(502, 'The Anthropic API key does not have access to this model.');
  }
  if (error instanceof Anthropic.NotFoundError) {
    return new ProviderError(502, 'The configured model was not found. Check ANTHROPIC_MODEL.');
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new ProviderError(429, 'The AI service is busy (rate limited). Please wait a minute and try again.');
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new ProviderError(400, `The AI service rejected the request: ${error.message}`);
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new ProviderError(503, 'Could not reach the AI service. Check your connection and try again.');
  }
  if (error instanceof Anthropic.APIError) {
    return new ProviderError(502, `AI service error (${error.status ?? 'unknown'}). Please try again.`);
  }
  return new ProviderError(500, 'Unexpected error while generating. Please try again.');
}

export class AnthropicProvider implements AIProvider {
  readonly id = 'anthropic' as const;
  readonly model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  // Claude downsizes anything with a long edge over ~1568px, so don't send more.
  readonly image = { maxDimension: 1568, mimeType: 'image/png' as const };

  private client: Anthropic | null = null;

  isConfigured(): boolean {
    return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  }

  async *stream(input: GenerateInput): AsyncGenerator<string> {
    if (!this.isConfigured()) {
      throw new ProviderError(503, 'AI is not configured on the server: ANTHROPIC_API_KEY is missing.');
    }
    this.client ??= new Anthropic();

    const useFallbacks = FALLBACK_MODELS.includes(this.model);

    let stream;
    try {
      stream = this.client.beta.messages.stream(
        {
          model: this.model,
          max_tokens: 32000,
          output_config: { effort: effort() },
          ...(useFallbacks ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
          system: input.system,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image', source: { type: 'base64', media_type: input.imageType, data: input.image } },
                { type: 'text', text: input.prompt },
              ],
            },
          ],
        },
        { signal: input.signal },
      );
    } catch (error) {
      throw toProviderError(error);
    }

    let started = false;
    try {
      for await (const event of stream) {
        if (event.type === 'message_start' && !started) {
          started = true;
          yield '';
        } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
          yield event.delta.text;
        }
      }
      const final = await stream.finalMessage();
      if (final.stop_reason === 'refusal') {
        yield '\n\n> ⚠️ The AI declined to finish this request. Try rewording the labels or extra context.';
      } else if (final.stop_reason === 'max_tokens') {
        yield '\n\n> ⚠️ Output was cut off because it reached the length limit.';
      }
    } catch (error) {
      if (input.signal?.aborted) return;
      // Before anything was sent we can still return a proper HTTP error.
      if (!started) throw toProviderError(error);
      console.error('Anthropic stream error after start:', error);
      yield `\n\n> ⚠️ Generation stopped early: ${toProviderError(error).message}`;
    }
  }
}
