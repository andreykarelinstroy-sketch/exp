import { dispatchTelegramNotification } from '../../server/telegramDispatcher.ts';

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ ok: false, configured: false, error: 'Method Not Allowed' }),
      {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ ok: false, configured: false, error: 'Invalid JSON payload' }),
      {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  const result = await dispatchTelegramNotification({
    body: parsedBody,
    authHeader: req.headers.get('authorization'),
  });

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { 'Content-Type': 'application/json' },
  });
}
