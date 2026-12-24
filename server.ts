import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INITIAL_DATASET_PATH = path.join(__dirname, 'src', 'data', 'initialDataset.json');
const INITIAL_FI_PATH = path.join(__dirname, 'src', 'data', 'initialFeatureImportance.json');

interface RawPlayer {
  id?: string;
  player_name: string;
  club: string;
  position?: string;
  primary_position?: string;
  [key: string]: unknown;
}

function loadJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch (err) {
    console.error(`[Server] Failed reading ${filePath}:`, err);
  }
  return fallback;
}

const seedPlayers: RawPlayer[] = loadJsonFile<RawPlayer[]>(INITIAL_DATASET_PATH, []);
const seedFeatureImportance = loadJsonFile<{ feature: string; importance: number }[]>(
  INITIAL_FI_PATH,
  []
);

const analysisOrigin = process.env.EPL_ANALYTICS_URL ?? 'http://127.0.0.1:5000';
const analysisActions = new Set(['teams', 'clustering', 'valuation', 'simulation']);

let activePlayers: RawPlayer[] = [...seedPlayers];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // =========================================================================
  // REST API Endpoints (preserving and extending original Flask API contract)
  // =========================================================================

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', players: activePlayers.length });
  });

  app.get('/api/dataset', (_req: Request, res: Response) => {
    res.json({
      players: activePlayers,
      featureImportance: seedFeatureImportance,
      seedCount: seedPlayers.length,
    });
  });

  app.get('/api/players', (req: Request, res: Response) => {
    const name = String(req.query.name ?? '').trim().toLowerCase();
    const club = String(req.query.club ?? '').trim().toLowerCase();
    const position = String(req.query.position ?? '').trim().toUpperCase();

    let filtered = activePlayers;
    if (name) {
      filtered = filtered.filter((p) => String(p.player_name ?? '').toLowerCase().includes(name));
    }
    if (club) {
      filtered = filtered.filter((p) => String(p.club ?? '').toLowerCase().includes(club));
    }
    if (position) {
      filtered = filtered.filter((p) => String(p.position ?? '').toUpperCase().includes(position));
    }

    res.json({
      count: filtered.length,
      data: filtered,
    });
  });

  app.get('/api/clubs', (req: Request, res: Response) => {
    const club = String(req.query.club ?? '').trim().toLowerCase();
    if (!club) {
      res.status(400).json({ error: "Thiếu tham số 'club'. Ví dụ: /api/clubs?club=Liverpool" });
      return;
    }
    const filtered = activePlayers.filter((p) => String(p.club ?? '').toLowerCase().includes(club));
    res.json({
      count: filtered.length,
      data: filtered,
    });
  });

  app.get('/api/teams', (_req: Request, res: Response) => {
    const teams = Array.from(new Set(activePlayers.map((p) => p.club).filter(Boolean))).sort();
    res.json({ count: teams.length, teams });
  });

  app.post('/api/analysis/:action', async (req: Request, res: Response) => {
    const action = String(req.params.action);
    if (!analysisActions.has(action)) {
      res.status(404).json({ error: 'Không có chức năng phân tích này.' });
      return;
    }

    try {
      const upstream = await fetch(new URL(`/api/analysis/${action}`, analysisOrigin), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(90_000),
      });
      const payload = await upstream.json().catch(() => null);
      if (payload === null) {
        res.status(upstream.ok ? 502 : upstream.status).json({ error: 'Dịch vụ Python không hoàn tất phân tích.' });
        return;
      }
      res.status(upstream.status).json(payload);
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      res.status(timedOut ? 504 : 502).json({
        error: timedOut ? 'Phân tích quá thời gian chờ.' : 'Không kết nối được dịch vụ phân tích Python.',
      });
    }
  });

  app.post('/api/dataset/sync', (req: Request, res: Response) => {
    const body = req.body as { players?: RawPlayer[] };
    if (!body || !Array.isArray(body.players)) {
      res.status(400).json({ error: 'Payload phải chứa mảng players hợp lệ.' });
      return;
    }
    activePlayers = body.players;
    res.json({ status: 'synced', count: activePlayers.length });
  });

  app.post('/api/dataset/reset', (_req: Request, res: Response) => {
    activePlayers = [...seedPlayers];
    res.json({ status: 'reset', players: activePlayers, count: activePlayers.length });
  });

  // =========================================================================
  // Vite Dev Middleware or Production Static Assets
  // =========================================================================
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[EPL Analytics] Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('[EPL Analytics] Fatal startup error:', err);
  process.exit(1);
});
