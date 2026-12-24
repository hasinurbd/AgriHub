/* GET says whether the assistant can be asked; POST asks it. */
import { answerChat, assistantAvailable } from './_lib/chat.mjs';

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ success: true, assistant: assistantAvailable() });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ success: false, message: 'Method not allowed.' });
  }
  // Other sites may not spend this site's quota from a visitor's browser.
  if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ success: false, message: 'Not allowed.' });

  let input: unknown;
  try {
    input = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    return res.status(400).json({ success: false, message: 'The request is not valid JSON.' });
  }
  // Vercel sets x-real-ip itself; a visitor cannot choose it.
  const { status, body, retryAfter } = await answerChat(input, String(req.headers['x-real-ip'] ?? req.socket?.remoteAddress ?? ''));
  if (retryAfter) res.setHeader('Retry-After', String(retryAfter));
  return res.status(status).json(body);
}
