import type { ImageType } from '../validate';

export interface GenerateInput {
  system: string;
  prompt: string;
  image: string; // base64, no data: prefix
  imageType: ImageType;
  signal?: AbortSignal;
}

/** What the browser needs to know to export a suitable image for this provider. */
export interface ImagePreferences {
  maxDimension: number;
  mimeType: ImageType;
}

export interface AIProvider {
  readonly id: 'anthropic' | 'nvidia';
  readonly model: string;
  readonly image: ImagePreferences;
  /** True when the required API key is present. */
  isConfigured(): boolean;
  /**
   * Streams the generated Markdown as text chunks. The first chunk is yielded
   * (possibly as an empty string) once the provider has accepted the request,
   * so connection/auth errors surface before the HTTP response starts.
   */
  stream(input: GenerateInput): AsyncGenerator<string>;
}

/** An error that is safe to show to the user, with the HTTP status to return. */
export class ProviderError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
