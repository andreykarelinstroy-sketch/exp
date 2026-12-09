import { getTelegramConfigStatus } from '../../server/telegramDispatcher.ts';

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify(getTelegramConfigStatus()), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
