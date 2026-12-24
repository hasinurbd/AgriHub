/* Local and self-hosted server. `npm run dev` serves the source through Vite; `npm start` serves dist.
   Both answer /api/chat and /api/health with the handlers Vercel uses. */
import 'dotenv/config';
import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import chat from './api/chat.ts';
import health from './api/health.ts';

const root = import.meta.dirname;
const dist = path.join(root, 'dist');
const port = Number(process.env.PORT || 3000);
const development = process.env.NODE_ENV ? process.env.NODE_ENV === 'development' : process.env.npm_lifecycle_event === 'dev';

const app = express();
app.disable('x-powered-by');
// Behind a proxy, set TRUST_PROXY=true so that visitors are told apart by their own address.
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);

app.use('/api', express.json({ limit: '64kb' }), (req, _res, next) => {
  req.headers['x-real-ip'] = req.ip;
  next();
});
app.all('/api/chat', chat);
app.get('/api/health', health);
app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'Not found.' });
});
app.use('/api', (_error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(400).json({ success: false, message: 'The request could not be read.' });
});

if (development) {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  if (!existsSync(path.join(dist, 'index.html'))) {
    console.error('dist is missing. Run `npm run build` first, or `npm run dev` for development.');
    process.exit(1);
  }
  // The same headers and fallback rule as on Vercel, so a self-hosted copy behaves alike.
  const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8')) as {
    rewrites: { source: string }[];
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const rules = vercel.headers.map((rule) => ({ test: new RegExp(`^${rule.source}$`), headers: rule.headers }));
  const page = new RegExp(`^${vercel.rewrites.at(-1)!.source}$`);

  app.use((req, res, next) => {
    for (const rule of rules) if (rule.test.test(req.path)) for (const { key, value } of rule.headers) res.setHeader(key, value);
    next();
  });
  app.use(express.static(dist, { cacheControl: false }));
  app.get('*', (req, res) => {
    if (page.test(req.path)) return res.sendFile(path.join(dist, 'index.html'), { cacheControl: false });
    return res.removeHeader('Cache-Control'), res.status(404).type('text').send('Not found');
  });
}

app.listen(port, '0.0.0.0', () => console.log(`AgriHub ${development ? '(development) ' : ''}on http://localhost:${port}`));
