import { NextResponse } from 'next/server';
import { getProvider } from '@/lib/providers';
import { accessCodeRequired } from '@/lib/access';

export const dynamic = 'force-dynamic';

/** Health check for Railway + tells the browser how to prepare the image. Never returns secrets. */
export async function GET() {
  const provider = getProvider();
  return NextResponse.json({
    ok: true,
    provider: provider.id,
    model: provider.model,
    configured: provider.isConfigured(),
    accessCodeRequired: accessCodeRequired(),
    image: provider.image,
  });
}
