import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import initialPlayersRaw from '../data/initialDataset.json';
import initialFeatureImportanceRaw from '../data/initialFeatureImportance.json';
import type {
  BestTeamStat,
  DatasetQualityReport,
  DatasetSnapshotLog,
  FeatureImportanceItem,
  PlayerRecord,
  TeamStatRow,
  ValuationResult,
} from '../types/dataset';
import {
  analyzeDatasetQuality,
  computeTeamStatistics,
  runValuationAnalysis,
} from '../lib/analyticsEngine';
import { normalizePlayerRecord } from '../lib/datasetParser';

const STORAGE_PLAYERS_KEY = 'epl_analytics_players_v1';
const STORAGE_HISTORY_KEY = 'epl_analytics_history_v1';

const SEED_PLAYERS: PlayerRecord[] = (initialPlayersRaw as Record<string, unknown>[]).map((r, i) =>
  normalizePlayerRecord(r, i)
);
const SEED_FI: FeatureImportanceItem[] = initialFeatureImportanceRaw as FeatureImportanceItem[];

function buildInitialHistory(seed: PlayerRecord[]): DatasetSnapshotLog[] {
  const q = analyzeDatasetQuality(seed);
  return [
    {
      id: 'seed-initial',
      timestamp: new Date().toISOString(),
      sourceName: 'premier_league.db (Dữ liệu gốc)',
      mode: 'initial',
      playersBefore: 0,
      playersAfter: seed.length,
      clubsCount: q.totalClubs,
      validEtvCount: q.validEtvCount,
      completenessPct: q.coreCompletenessPct,
      notes: 'Khởi tạo từ cơ sở dữ liệu SQLite đã chuẩn hoá schema (16 cầu thủ Liverpool, 88 cột gốc).',
    },
  ];
}

export interface ToastNotice {
  id: string;
  tone: 'success' | 'info' | 'error';
  message: string;
}

interface DatasetContextValue {
  players: PlayerRecord[];
  featureImportance: FeatureImportanceItem[];
  history: DatasetSnapshotLog[];
  qualityReport: DatasetQualityReport;
  teamStats: { rows: TeamStatRow[]; bestPerStat: BestTeamStat[] };
  valuation: ValuationResult;
  compareIds: string[];
  toggleCompare: (id: string) => void;
  setCompareIds: (ids: string[]) => void;
  clearCompare: () => void;
  importPlayers: (records: PlayerRecord[], mode: 'merge' | 'replace', sourceName: string) => void;
  removePlayer: (id: string) => void;
  resetDataset: () => void;
  toast: ToastNotice | null;
  showToast: (message: string, tone?: ToastNotice['tone']) => void;
  dismissToast: () => void;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);

export const DatasetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [players, setPlayers] = useState<PlayerRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_PLAYERS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, unknown>[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((r, i) => normalizePlayerRecord(r, i));
        }
      }
    } catch {
      // Fallback to bundled real seed dataset
    }
    return SEED_PLAYERS;
  });

  const [history, setHistory] = useState<DatasetSnapshotLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_HISTORY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DatasetSnapshotLog[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return buildInitialHistory(SEED_PLAYERS);
  });

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToast({ id, tone, message });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist to localStorage and sync with Express backend
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PLAYERS_KEY, JSON.stringify(players));
    } catch {
      // ignore quota errors
    }
    fetch('/api/dataset/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ players }),
    }).catch(() => {
      // Offline/static fallback safe
    });
  }, [players]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  const qualityReport = useMemo(() => analyzeDatasetQuality(players), [players]);
  const teamStats = useMemo(() => computeTeamStatistics(players), [players]);
  const valuation = useMemo(() => runValuationAnalysis(players, SEED_FI), [players]);

  const toggleCompare = useCallback(
    (id: string) => {
      setCompareIds((prev) => {
        if (prev.includes(id)) {
          return prev.filter((item) => item !== id);
        }
        if (prev.length >= 3) {
          showToast('Chỉ có thể so sánh tối đa 3 cầu thủ cùng lúc.', 'info');
          return prev;
        }
        return [...prev, id];
      });
    },
    [showToast]
  );

  const clearCompare = useCallback(() => setCompareIds([]), []);

  const importPlayers = useCallback(
    (incoming: PlayerRecord[], mode: 'merge' | 'replace', sourceName: string) => {
      const playersBefore = players.length;
      let nextPlayers: PlayerRecord[];

      if (mode === 'replace') {
        nextPlayers = incoming;
      } else {
        const byId = new Map<string, PlayerRecord>();
        for (const p of players) byId.set(p.id, p);
        for (const p of incoming) byId.set(p.id, { ...(byId.get(p.id) ?? {}), ...p });
        nextPlayers = Array.from(byId.values());
      }

      const nextQuality = analyzeDatasetQuality(nextPlayers);
      const entry: DatasetSnapshotLog = {
        id: `snap-${Date.now()}`,
        timestamp: new Date().toISOString(),
        sourceName,
        mode,
        playersBefore,
        playersAfter: nextPlayers.length,
        clubsCount: nextQuality.totalClubs,
        validEtvCount: nextQuality.validEtvCount,
        completenessPct: nextQuality.coreCompletenessPct,
        notes:
          mode === 'merge'
            ? `Trộn thêm ${incoming.length} dòng từ ${sourceName} (tổng ${nextPlayers.length} cầu thủ, ${nextQuality.totalClubs} CLB).`
            : `Thay thế toàn bộ dataset bằng ${incoming.length} dòng từ ${sourceName} (${nextQuality.totalClubs} CLB).`,
      };

      setPlayers(nextPlayers);
      setHistory((prev) => [entry, ...prev].slice(0, 30));
      setCompareIds((prev) => prev.filter((id) => nextPlayers.some((p) => p.id === id)));
      showToast(
        mode === 'merge'
          ? `Đã trộn ${incoming.length} bản ghi từ ${sourceName}. Tổng hiện tại: ${nextPlayers.length} cầu thủ.`
          : `Đã nạp mới ${nextPlayers.length} cầu thủ từ ${sourceName}.`,
        'success'
      );
    },
    [players, showToast]
  );

  const removePlayer = useCallback(
    (id: string) => {
      const target = players.find((p) => p.id === id);
      if (!target) return;
      const next = players.filter((p) => p.id !== id);
      setPlayers(next);
      setCompareIds((prev) => prev.filter((x) => x !== id));
      showToast(`Đã xoá ${target.player_name} khỏi dataset hiện hành.`, 'info');
    },
    [players, showToast]
  );

  const resetDataset = useCallback(() => {
    const playersBefore = players.length;
    const q = analyzeDatasetQuality(SEED_PLAYERS);
    const entry: DatasetSnapshotLog = {
      id: `reset-${Date.now()}`,
      timestamp: new Date().toISOString(),
      sourceName: 'premier_league.db (Khôi phục gốc)',
      mode: 'reset',
      playersBefore,
      playersAfter: SEED_PLAYERS.length,
      clubsCount: q.totalClubs,
      validEtvCount: q.validEtvCount,
      completenessPct: q.coreCompletenessPct,
      notes: 'Khôi phục về 16 cầu thủ Liverpool nguyên bản từ cơ sở dữ liệu dự án.',
    };
    setPlayers(SEED_PLAYERS);
    setCompareIds([]);
    setHistory((prev) => [entry, ...prev].slice(0, 30));
    fetch('/api/dataset/reset', { method: 'POST' }).catch(() => {});
    showToast('Đã khôi phục dataset về 16 cầu thủ Liverpool gốc.', 'info');
  }, [players.length, showToast]);

  return (
    <DatasetContext.Provider
      value={{
        players,
        featureImportance: SEED_FI,
        history,
        qualityReport,
        teamStats,
        valuation,
        compareIds,
        toggleCompare,
        setCompareIds,
        clearCompare,
        importPlayers,
        removePlayer,
        resetDataset,
        toast,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </DatasetContext.Provider>
  );
};

export function useDataset(): DatasetContextValue {
  const ctx = useContext(DatasetContext);
  if (!ctx) throw new Error('useDataset must be used inside DatasetProvider');
  return ctx;
}
