import { AnthropicProvider } from './anthropic';
import { NvidiaProvider } from './nvidia';
import type { AIProvider } from './types';

export { ProviderError } from './types';
export type { AIProvider } from './types';

let cached: AIProvider | null = null;

/** Picks the provider from AI_PROVIDER ("anthropic" by default, or "nvidia"). */
export function getProvider(): AIProvider {
  if (cached) return cached;
  const choice = (process.env.AI_PROVIDER ?? 'anthropic').trim().toLowerCase();
  cached = choice === 'nvidia' ? new NvidiaProvider() : new AnthropicProvider();
  return cached;
}
