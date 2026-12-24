import type {
  BestTeamStat,
  ClusterPoint,
  ClusterProfile,
  ClusteringResult,
  ColumnQualityStat,
  DatasetQualityReport,
  FeatureImportanceItem,
  MetricCategory,
  MetricDefinition,
  MetricFormat,
  PlayerRecord,
  StatDistribution,
  TeamStatRow,
  ValuationModelMetric,
  ValuationResult,
} from '../types/dataset';
import { formatEuroShort } from './datasetParser';

export const METRIC_CATEGORIES: { id: MetricCategory; label: string }[] = [
  { id: 'standard', label: 'Chỉ số Cơ bản' },
  { id: 'shooting', label: 'Dứt điểm' },
  { id: 'playing_time', label: 'Thời lượng & Tác động' },
  { id: 'misc', label: 'Phòng ngự & Kỷ luật' },
  { id: 'keeper', label: 'Thủ môn' },
];

export const METRIC_CATALOG: MetricDefinition[] = [
  // Standard
  { key: 'standard_games', label: 'Số trận ra sân', shortLabel: 'Trận', category: 'standard', format: 'int', higherIsBetter: true },
  { key: 'standard_games_starts', label: 'Số trận đá chính', shortLabel: 'Đá chính', category: 'standard', format: 'int', higherIsBetter: true },
  { key: 'standard_minutes', label: 'Tổng phút thi đấu', shortLabel: 'Phút', category: 'standard', format: 'int', higherIsBetter: true },
  { key: 'standard_minutes_90s', label: 'Quy đổi 90 phút', shortLabel: '90s', category: 'standard', format: 'dec1', higherIsBetter: true },
  { key: 'standard_goals', label: 'Bàn thắng', shortLabel: 'Bàn', category: 'standard', format: 'int', higherIsBetter: true },
  { key: 'standard_assists', label: 'Kiến tạo', shortLabel: 'KT', category: 'standard', format: 'int', higherIsBetter: true },
  { key: 'standard_goals_assists', label: 'Tổng G+A', shortLabel: 'G+A', category: 'standard', format: 'int', higherIsBetter: true },
  { key: 'standard_goals_pens', label: 'Bàn không phạt đền', shortLabel: 'NP-G', category: 'standard', format: 'int', higherIsBetter: true },
  { key: 'standard_goals_per90', label: 'Bàn thắng / 90 phút', shortLabel: 'G/90', category: 'standard', format: 'dec2', higherIsBetter: true },
  { key: 'standard_assists_per90', label: 'Kiến tạo / 90 phút', shortLabel: 'A/90', category: 'standard', format: 'dec2', higherIsBetter: true },
  { key: 'standard_goals_assists_per90', label: 'G+A / 90 phút', shortLabel: 'G+A/90', category: 'standard', format: 'dec2', higherIsBetter: true },
  { key: 'standard_cards_yellow', label: 'Thẻ vàng', shortLabel: 'Thẻ vàng', category: 'standard', format: 'int', higherIsBetter: false },
  { key: 'standard_cards_red', label: 'Thẻ đỏ', shortLabel: 'Thẻ đỏ', category: 'standard', format: 'int', higherIsBetter: false },

  // Shooting
  { key: 'shooting_shots', label: 'Tổng cú sút', shortLabel: 'Sút', category: 'shooting', format: 'int', higherIsBetter: true },
  { key: 'shooting_shots_on_target', label: 'Sút trúng đích', shortLabel: 'Trúng đích', category: 'shooting', format: 'int', higherIsBetter: true },
  { key: 'shooting_shots_on_target_pct', label: 'Tỷ lệ sút trúng đích (%)', shortLabel: 'SoT %', category: 'shooting', format: 'pct', higherIsBetter: true },
  { key: 'shooting_shots_per90', label: 'Cú sút / 90 phút', shortLabel: 'Sh/90', category: 'shooting', format: 'dec2', higherIsBetter: true },
  { key: 'shooting_shots_on_target_per90', label: 'Trúng đích / 90 phút', shortLabel: 'SoT/90', category: 'shooting', format: 'dec2', higherIsBetter: true },
  { key: 'shooting_goals_per_shot', label: 'Bàn thắng / cú sút', shortLabel: 'G/Sh', category: 'shooting', format: 'dec2', higherIsBetter: true },
  { key: 'shooting_goals_per_shot_on_target', label: 'Bàn thắng / trúng đích', shortLabel: 'G/SoT', category: 'shooting', format: 'dec2', higherIsBetter: true },

  // Playing Time
  { key: 'playing_time_minutes_pct', label: '% Thời lượng toàn đội', shortLabel: 'Min %', category: 'playing_time', format: 'pct', higherIsBetter: true },
  { key: 'playing_time_minutes_per_game', label: 'Phút trung bình / trận', shortLabel: 'Min/Trận', category: 'playing_time', format: 'dec1', higherIsBetter: true },
  { key: 'playing_time_games_complete', label: 'Trận đá trọn 90 phút', shortLabel: 'Trọn trận', category: 'playing_time', format: 'int', higherIsBetter: true },
  { key: 'playing_time_points_per_game', label: 'Điểm TB khi góp mặt (PPG)', shortLabel: 'PPG', category: 'playing_time', format: 'dec2', higherIsBetter: true },
  { key: 'playing_time_on_goals_for', label: 'Bàn thắng đội khi có mặt', shortLabel: 'OnGF', category: 'playing_time', format: 'int', higherIsBetter: true },
  { key: 'playing_time_on_goals_against', label: 'Bàn thua đội khi có mặt', shortLabel: 'OnGA', category: 'playing_time', format: 'int', higherIsBetter: false },
  { key: 'playing_time_plus_minus', label: 'Hiệu số bàn thắng (+/-)', shortLabel: '+/-', category: 'playing_time', format: 'signed', higherIsBetter: true },
  { key: 'playing_time_plus_minus_per90', label: 'Hiệu số / 90 phút', shortLabel: '+/-/90', category: 'playing_time', format: 'signed', higherIsBetter: true },
  { key: 'playing_time_unused_subs', label: 'Dự bị không vào sân', shortLabel: 'Unused Sub', category: 'playing_time', format: 'int', higherIsBetter: false },

  // Misc & Defense
  { key: 'misc_crosses', label: 'Quả tạt bóng', shortLabel: 'Tạt bóng', category: 'misc', format: 'int', higherIsBetter: true },
  { key: 'misc_interceptions', label: 'Cắt bóng (Interceptions)', shortLabel: 'Cắt bóng', category: 'misc', format: 'int', higherIsBetter: true },
  { key: 'misc_tackles_won', label: 'Tắc bóng thành công', shortLabel: 'Tắc bóng', category: 'misc', format: 'int', higherIsBetter: true },
  { key: 'misc_fouled', label: 'Bị phạm lỗi', shortLabel: 'Bị lỗi', category: 'misc', format: 'int', higherIsBetter: true },
  { key: 'misc_fouls', label: 'Phạm lỗi', shortLabel: 'Phạm lỗi', category: 'misc', format: 'int', higherIsBetter: false },
  { key: 'misc_offsides', label: 'Việt vị', shortLabel: 'Việt vị', category: 'misc', format: 'int', higherIsBetter: false },

  // Keeper
  { key: 'keeper_gk_saves', label: 'Cứu thua', shortLabel: 'Cứu thua', category: 'keeper', format: 'int', higherIsBetter: true },
  { key: 'keeper_gk_save_pct', label: 'Tỷ lệ cứu thua (%)', shortLabel: 'Save %', category: 'keeper', format: 'pct', higherIsBetter: true },
  { key: 'keeper_gk_clean_sheets', label: 'Trận giữ sạch lưới', shortLabel: 'Sạch lưới', category: 'keeper', format: 'int', higherIsBetter: true },
  { key: 'keeper_gk_clean_sheets_pct', label: 'Tỷ lệ giữ sạch lưới (%)', shortLabel: 'CS %', category: 'keeper', format: 'pct', higherIsBetter: true },
  { key: 'keeper_gk_goals_against_per90', label: 'Bàn thua / 90 phút', shortLabel: 'GA/90', category: 'keeper', format: 'dec2', higherIsBetter: false },
];

export const METRIC_BY_KEY: Record<string, MetricDefinition> = Object.fromEntries(
  METRIC_CATALOG.map((m) => [m.key, m])
);

export function getMetricLabel(key: string): string {
  return METRIC_BY_KEY[key]?.label ?? key.replace(/_/g, ' ');
}

export function formatMetricValue(val: number | null | undefined, format: MetricFormat = 'dec2'): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  switch (format) {
    case 'int':
      return Math.round(val).toLocaleString('en-US');
    case 'dec1':
      return val.toFixed(1);
    case 'dec2':
      return val.toFixed(2);
    case 'pct':
      return `${val.toFixed(1)}%`;
    case 'signed':
      return `${val > 0 ? '+' : ''}${Number.isInteger(val) ? val : val.toFixed(2)}`;
    case 'currency':
      return formatEuroShort(val);
    default:
      return String(val);
  }
}

export function getNum(player: PlayerRecord, key: string): number | null {
  const val = player[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

// ============================================================================
// 1. Dataset Quality Analysis
// ============================================================================

export function analyzeDatasetQuality(players: PlayerRecord[]): DatasetQualityReport {
  const clubs = Array.from(new Set(players.map((p) => p.club).filter(Boolean))).sort();
  const validEtvCount = players.filter((p) => typeof p.etv_numeric === 'number' && p.etv_numeric > 0).length;
  const missingEtvCount = players.length - validEtvCount;

  // Detect duplicate (player_name, club)
  const seen = new Set<string>();
  const duplicateKeys: string[] = [];
  for (const p of players) {
    const key = `${p.player_name} (${p.club})`;
    if (seen.has(key)) duplicateKeys.push(key);
    seen.add(key);
  }

  const columnStats: ColumnQualityStat[] = METRIC_CATALOG.map((metric) => {
    let validCount = 0;
    for (const p of players) {
      if (getNum(p, metric.key) !== null) validCount++;
    }
    const missingCount = Math.max(0, players.length - validCount);
    const completenessPct = players.length > 0 ? (validCount / players.length) * 100 : 0;
    return {
      column: metric.key,
      label: metric.label,
      category: metric.category,
      validCount,
      missingCount,
      completenessPct: Number(completenessPct.toFixed(1)),
    };
  });

  // Add ETV and Age to quality table
  const ageValid = players.filter((p) => typeof p.age === 'number').length;
  columnStats.unshift(
    {
      column: 'etv_numeric',
      label: 'Giá chuyển nhượng (ETV)',
      category: 'valuation',
      validCount: validEtvCount,
      missingCount: missingEtvCount,
      completenessPct: players.length > 0 ? Number(((validEtvCount / players.length) * 100).toFixed(1)) : 0,
    },
    {
      column: 'age',
      label: 'Tuổi cầu thủ',
      category: 'standard',
      validCount: ageValid,
      missingCount: players.length - ageValid,
      completenessPct: players.length > 0 ? Number(((ageValid / players.length) * 100).toFixed(1)) : 0,
    }
  );

  const nonKeeperStats = columnStats.filter((c) => c.category !== 'keeper' && c.category !== 'valuation');
  const coreCompletenessPct =
    nonKeeperStats.length > 0
      ? Number(
          (nonKeeperStats.reduce((sum, c) => sum + c.completenessPct, 0) / nonKeeperStats.length).toFixed(1)
        )
      : 0;

  const overallCompletenessPct =
    columnStats.length > 0
      ? Number((columnStats.reduce((sum, c) => sum + c.completenessPct, 0) / columnStats.length).toFixed(1))
      : 0;

  const warnings: DatasetQualityReport['warnings'] = [];

  if (clubs.length < 2) {
    warnings.push({
      severity: 'warning',
      title: `Độ phủ câu lạc bộ thấp (${clubs.length}/20 CLB)`,
      detail:
        clubs.length === 1
          ? `Dataset hiện mới có cầu thủ thuộc ${clubs[0]}. Hãy nhập thêm tệp CSV/JSON các CLB khác để mở khoá so sánh liên CLB đầy đủ.`
          : 'Chưa có câu lạc bộ nào trong dataset.',
    });
  } else if (clubs.length < 20) {
    warnings.push({
      severity: 'info',
      title: `Đã nạp ${clubs.length}/20 CLB Ngoại Hạng Anh`,
      detail: 'Bạn có thể tiếp tục trộn thêm (Merge) tệp CSV/JSON của các CLB còn lại bất kỳ lúc nào.',
    });
  }

  if (validEtvCount === 0 && players.length > 0) {
    warnings.push({
      severity: 'critical',
      title: 'Thiếu 100% nhãn giá chuyển nhượng (ETV)',
      detail:
        'Tất cả cầu thủ hiện có etv_numeric = N/a. Mô hình định giá đang chạy ở chế độ ước lượng tham chiếu theo trọng số đặc trưng cho đến khi bạn nạp dữ liệu có cột ETV.',
    });
  } else if (validEtvCount < 10 && players.length > 0) {
    warnings.push({
      severity: 'warning',
      title: `Chỉ có ${validEtvCount}/${players.length} cầu thủ có nhãn ETV`,
      detail: 'Cần tối thiểu 10 mẫu có giá chuyển nhượng hợp lệ để huấn luyện hồi quy trực tiếp trên tập dữ liệu hiện tại.',
    });
  }

  if (duplicateKeys.length > 0) {
    warnings.push({
      severity: 'warning',
      title: `Phát hiện ${duplicateKeys.length} bản ghi trùng lặp`,
      detail: `Các bản ghi trùng tên và CLB: ${duplicateKeys.slice(0, 4).join(', ')}.`,
    });
  }

  const sparseCols = nonKeeperStats.filter((c) => c.completenessPct < 60);
  if (sparseCols.length > 0) {
    warnings.push({
      severity: 'info',
      title: `${sparseCols.length} cột chỉ số có tỷ lệ thiếu > 40%`,
      detail: `Ví dụ: ${sparseCols
        .slice(0, 3)
        .map((c) => `${c.label} (${c.completenessPct}%)`)
        .join(', ')}. Các thuật toán phân cụm sẽ tự động loại hoặc bù trung vị an toàn.`,
    });
  }

  return {
    totalPlayers: players.length,
    totalClubs: clubs.length,
    clubs,
    totalMetricColumns: METRIC_CATALOG.length,
    overallCompletenessPct,
    coreCompletenessPct,
    validEtvCount,
    missingEtvCount,
    duplicateKeys,
    columnStats,
    warnings,
  };
}

// ============================================================================
// 2. Team Descriptive Statistics
// ============================================================================

export function computeDistribution(values: number[]): StatDistribution {
  if (values.length === 0) {
    return { mean: null, median: null, std: null, min: null, max: null, sum: null, validCount: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const mid = Math.floor(n / 2);
  const median = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance =
    n > 1 ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;
  const std = Math.sqrt(variance);

  return {
    mean: Number(mean.toFixed(2)),
    median: Number(median.toFixed(2)),
    std: Number(std.toFixed(2)),
    min: sorted[0],
    max: sorted[n - 1],
    sum: Number(sum.toFixed(2)),
    validCount: n,
  };
}

export function computeTeamStatistics(
  players: PlayerRecord[],
  metricKeys: string[] = METRIC_CATALOG.map((m) => m.key)
): { rows: TeamStatRow[]; bestPerStat: BestTeamStat[] } {
  const byClub = new Map<string, PlayerRecord[]>();
  for (const p of players) {
    const list = byClub.get(p.club) ?? [];
    list.push(p);
    byClub.set(p.club, list);
  }

  const rows: TeamStatRow[] = Array.from(byClub.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([club, clubPlayers]) => {
      const metrics: Record<string, StatDistribution> = {};
      for (const key of metricKeys) {
        const vals = clubPlayers.map((p) => getNum(p, key)).filter((v): v is number => v !== null);
        metrics[key] = computeDistribution(vals);
      }
      return { club, playerCount: clubPlayers.length, metrics };
    });

  const bestPerStat: BestTeamStat[] = [];
  for (const key of metricKeys) {
    const def = METRIC_BY_KEY[key];
    if (!def) continue;
    let bestClub: string | null = null;
    let bestVal: number | null = null;

    for (const row of rows) {
      const val = row.metrics[key]?.mean;
      if (val === null || val === undefined) continue;
      if (
        bestVal === null ||
        (def.higherIsBetter ? val > bestVal : val < bestVal)
      ) {
        bestVal = val;
        bestClub = row.club;
      }
    }

    if (bestClub !== null && bestVal !== null) {
      bestPerStat.push({
        statistic: key,
        label: def.label,
        category: def.category,
        bestTeam: bestClub,
        bestValue: bestVal,
        format: def.format,
      });
    }
  }

  return { rows, bestPerStat };
}

// ============================================================================
// 3. Deterministic K-Means++ & Exact PCA (Jacobi Eigenvalue Decomposition)
// ============================================================================

export const DEFAULT_CLUSTERING_FEATURES = [
  'age',
  'standard_minutes',
  'standard_games_starts',
  'standard_goals',
  'standard_assists',
  'standard_goals_per90',
  'standard_assists_per90',
  'shooting_shots',
  'shooting_shots_on_target',
  'playing_time_minutes_pct',
  'playing_time_plus_minus_per90',
  'misc_crosses',
  'misc_interceptions',
  'misc_tackles_won',
  'misc_fouls',
  'misc_fouled',
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sqDist(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return s;
}

function runKMeansOnce(
  X: number[][],
  k: number,
  seed: number,
  maxIter = 80
): { labels: number[]; inertia: number } {
  const n = X.length;
  const d = X[0].length;
  const rand = mulberry32(seed);

  // K-Means++ initialization
  const centroids: number[][] = [];
  centroids.push([...X[Math.floor(rand() * n)]]);

  while (centroids.length < k) {
    const dists = X.map((pt) => {
      let minD = Infinity;
      for (const c of centroids) {
        const dist = sqDist(pt, c);
        if (dist < minD) minD = dist;
      }
      return minD;
    });
    const total = dists.reduce((a, b) => a + b, 0);
    if (total <= 1e-12) {
      centroids.push([...X[Math.floor(rand() * n)]]);
      continue;
    }
    let threshold = rand() * total;
    let chosen = n - 1;
    for (let i = 0; i < n; i++) {
      threshold -= dists[i];
      if (threshold <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push([...X[chosen]]);
  }

  const labels = new Array<number>(n).fill(0);

  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dist = sqDist(X[i], centroids[c]);
        if (dist < bestD) {
          bestD = dist;
          bestC = c;
        }
      }
      if (labels[i] !== bestC) {
        labels[i] = bestC;
        changed = true;
      }
    }
    if (!changed && iter > 0) break;

    const sums = Array.from({ length: k }, () => new Array<number>(d).fill(0));
    const counts = new Array<number>(k).fill(0);
    for (let i = 0; i < n; i++) {
      const c = labels[i];
      counts[c]++;
      for (let j = 0; j < d; j++) sums[c][j] += X[i][j];
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        for (let j = 0; j < d; j++) centroids[c][j] = sums[c][j] / counts[c];
      }
    }
  }

  let inertia = 0;
  for (let i = 0; i < n; i++) {
    inertia += sqDist(X[i], centroids[labels[i]]);
  }

  return { labels, inertia };
}

function runBestKMeans(X: number[][], k: number, nInit = 8): { labels: number[]; inertia: number } {
  let best = runKMeansOnce(X, k, 42);
  for (let run = 1; run < nInit; run++) {
    const candidate = runKMeansOnce(X, k, 42 + run * 97);
    if (candidate.inertia < best.inertia) best = candidate;
  }
  return best;
}

function computeSilhouette(X: number[][], labels: number[], k: number): number {
  const n = X.length;
  if (k < 2 || k >= n) return 0;

  const distMatrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dist = Math.sqrt(sqDist(X[i], X[j]));
      distMatrix[i][j] = dist;
      distMatrix[j][i] = dist;
    }
  }

  let totalScore = 0;
  for (let i = 0; i < n; i++) {
    const ownCluster = labels[i];
    let aSum = 0;
    let aCount = 0;
    const bSums = new Map<number, { sum: number; count: number }>();

    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const c = labels[j];
      if (c === ownCluster) {
        aSum += distMatrix[i][j];
        aCount++;
      } else {
        const entry = bSums.get(c) ?? { sum: 0, count: 0 };
        entry.sum += distMatrix[i][j];
        entry.count++;
        bSums.set(c, entry);
      }
    }

    if (aCount === 0 || bSums.size === 0) continue;
    const a = aSum / aCount;
    let b = Infinity;
    for (const entry of bSums.values()) {
      const avg = entry.sum / entry.count;
      if (avg < b) b = avg;
    }
    const denom = Math.max(a, b);
    totalScore += denom > 1e-12 ? (b - a) / denom : 0;
  }

  return totalScore / n;
}

/**
 * Symmetric Jacobi Eigenvalue Decomposition for PCA on covariance matrix (d x d).
 */
function jacobiEigenSymmetric(matrix: number[][], maxSweeps = 60): { values: number[]; vectors: number[][] } {
  const n = matrix.length;
  const A = matrix.map((row) => [...row]);
  const V: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))
  );

  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOffDiag = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const absVal = Math.abs(A[i][j]);
        if (absVal > maxOffDiag) {
          maxOffDiag = absVal;
          p = i;
          q = j;
        }
      }
    }
    if (maxOffDiag < 1e-10) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t =
      tau >= 0
        ? 1 / (tau + Math.sqrt(1 + tau * tau))
        : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let k = 0; k < n; k++) {
      if (k !== p && k !== q) {
        const akp = A[k][p];
        const akq = A[k][q];
        A[k][p] = c * akp - s * akq;
        A[p][k] = A[k][p];
        A[k][q] = s * akp + c * akq;
        A[q][k] = A[k][q];
      }
    }

    for (let k = 0; k < n; k++) {
      const vkp = V[k][p];
      const vkq = V[k][q];
      V[k][p] = c * vkp - s * vkq;
      V[k][q] = s * vkp + c * vkq;
    }
  }

  const pairs = Array.from({ length: n }, (_, idx) => ({
    val: Math.max(0, A[idx][idx]),
    vec: V.map((row) => row[idx]),
  })).sort((a, b) => b.val - a.val);

  return {
    values: pairs.map((p) => p.val),
    vectors: pairs.map((p) => p.vec),
  };
}

function computePca3D(X: number[][]): { coords: [number, number, number][]; explained: [number, number, number] } {
  const n = X.length;
  const d = X[0].length;
  const cov = Array.from({ length: d }, () => new Array<number>(d).fill(0));

  for (let i = 0; i < d; i++) {
    for (let j = i; j < d; j++) {
      let sum = 0;
      for (let r = 0; r < n; r++) sum += X[r][i] * X[r][j];
      const val = sum / Math.max(1, n - 1);
      cov[i][j] = val;
      cov[j][i] = val;
    }
  }

  const { values, vectors } = jacobiEigenSymmetric(cov);
  const totalVar = values.reduce((a, b) => a + b, 0) || 1;
  const topVecs = [vectors[0] ?? [], vectors[1] ?? [], vectors[2] ?? []];

  const coords: [number, number, number][] = X.map((row) => {
    const project = (vec: number[]) => {
      if (vec.length === 0) return 0;
      let dot = 0;
      for (let j = 0; j < d; j++) dot += row[j] * vec[j];
      return Number(dot.toFixed(3));
    };
    return [project(topVecs[0]), project(topVecs[1]), project(topVecs[2])];
  });

  const explained: [number, number, number] = [
    Number((((values[0] ?? 0) / totalVar) * 100).toFixed(1)),
    Number((((values[1] ?? 0) / totalVar) * 100).toFixed(1)),
    Number((((values[2] ?? 0) / totalVar) * 100).toFixed(1)),
  ];

  return { coords, explained };
}

function deriveClusterLabel(members: PlayerRecord[]): { label: string; dominantPosition: string } {
  const posCounts = new Map<string, number>();
  for (const p of members) {
    const pos = p.primary_position || 'N/a';
    posCounts.set(pos, (posCounts.get(pos) ?? 0) + 1);
  }
  const dominantPosition =
    Array.from(posCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'N/a';

  const avgGoals =
    members.reduce((s, p) => s + (getNum(p, 'standard_goals') ?? 0), 0) / Math.max(1, members.length);
  const avgAssists =
    members.reduce((s, p) => s + (getNum(p, 'standard_assists') ?? 0), 0) / Math.max(1, members.length);
  const avgMinutes =
    members.reduce((s, p) => s + (getNum(p, 'standard_minutes') ?? 0), 0) / Math.max(1, members.length);
  const avgTackles =
    members.reduce((s, p) => s + (getNum(p, 'misc_tackles_won') ?? 0), 0) / Math.max(1, members.length);

  if (dominantPosition === 'GK') return { label: 'Nhóm Thủ môn', dominantPosition };
  if (avgGoals + avgAssists >= 25) return { label: 'Ngôi sao Tấn công đột biến', dominantPosition };
  if (avgGoals >= 6 || avgAssists >= 5) return { label: 'Mũi nhọn Tấn công & Sáng tạo', dominantPosition };
  if (avgMinutes >= 2200 && avgTackles >= 18) return { label: 'Trụ cột Kiểm soát & Phòng ngự', dominantPosition };
  if (avgMinutes >= 2200) return { label: 'Khung đá chính ổn định', dominantPosition };
  return { label: 'Nhóm Xoay tua & Dự bị chiến thuật', dominantPosition };
}

export function runClusteringAnalysis(
  players: PlayerRecord[],
  candidateFeatures: string[] = DEFAULT_CLUSTERING_FEATURES,
  requestedK?: number
): ClusteringResult {
  if (players.length < 4) {
    return {
      ready: false,
      reason: 'Cần tối thiểu 4 cầu thủ trong dataset để chạy K-Means và PCA.',
      kRange: [],
      optimalK: 2,
      activeK: 2,
      usedFeatures: [],
      explainedVariance: [0, 0, 0],
      points: [],
      profiles: [],
    };
  }

  // Keep features with >= 40% valid values and non-zero variance
  const usableFeatures: string[] = [];
  const rawColumns: number[][] = [];

  for (const key of candidateFeatures) {
    const vals = players.map((p) => (key === 'age' ? p.age : getNum(p, key)));
    const valid = vals.filter((v): v is number => v !== null);
    if (valid.length / players.length < 0.4) continue;

    const sorted = [...valid].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const filled = vals.map((v) => (v === null ? median : v));
    const mean = filled.reduce((a, b) => a + b, 0) / filled.length;
    const std = Math.sqrt(filled.reduce((a, b) => a + (b - mean) ** 2, 0) / filled.length);

    if (std > 1e-8) {
      usableFeatures.push(key);
      rawColumns.push(filled.map((v) => (v - mean) / std));
    }
  }

  if (usableFeatures.length < 3) {
    return {
      ready: false,
      reason: 'Cần ít nhất 3 chỉ số số học có phương sai dương để phân tích PCA 3D.',
      kRange: [],
      optimalK: 2,
      activeK: 2,
      usedFeatures: usableFeatures,
      explainedVariance: [0, 0, 0],
      points: [],
      profiles: [],
    };
  }

  // Transpose to n x d standardized matrix
  const X: number[][] = players.map((_, i) => rawColumns.map((col) => col[i]));

  const maxK = Math.min(10, players.length - 1);
  const kRange: { k: number; inertia: number; silhouette: number }[] = [];
  const resultsByK = new Map<number, { labels: number[]; inertia: number }>();

  for (let k = 2; k <= maxK; k++) {
    const res = runBestKMeans(X, k, 8);
    const sil = computeSilhouette(X, res.labels, k);
    resultsByK.set(k, res);
    kRange.push({
      k,
      inertia: Number(res.inertia.toFixed(1)),
      silhouette: Number(sil.toFixed(3)),
    });
  }

  const optimalEntry = kRange.reduce(
    (best, cur) => (cur.silhouette > best.silhouette ? cur : best),
    kRange[0]
  );
  const optimalK = optimalEntry.k;
  const activeK =
    requestedK !== undefined && requestedK >= 2 && requestedK <= maxK ? requestedK : optimalK;

  const activeResult = resultsByK.get(activeK) ?? runBestKMeans(X, activeK, 8);
  const labels = activeResult.labels;
  const { coords, explained } = computePca3D(X);

  const points: ClusterPoint[] = players.map((p, idx) => ({
    id: p.id,
    playerName: p.player_name,
    club: p.club,
    position: p.position,
    primaryPosition: p.primary_position,
    cluster: labels[idx],
    pc1: coords[idx][0],
    pc2: coords[idx][1],
    pc3: coords[idx][2],
    goals: getNum(p, 'standard_goals') ?? 0,
    assists: getNum(p, 'standard_assists') ?? 0,
    minutes: getNum(p, 'standard_minutes') ?? 0,
    age: p.age,
  }));

  const profiles: ClusterProfile[] = Array.from({ length: activeK }, (_, c) => {
    const members = players.filter((_, idx) => labels[idx] === c);
    const { label, dominantPosition } = deriveClusterLabel(members);
    const avg = (fn: (p: PlayerRecord) => number | null) => {
      const valid = members.map(fn).filter((v): v is number => v !== null);
      if (valid.length === 0) return 0;
      return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1));
    };

    const topPlayers = [...members]
      .sort((a, b) => (getNum(b, 'standard_minutes') ?? 0) - (getNum(a, 'standard_minutes') ?? 0))
      .slice(0, 4)
      .map((p) => p.player_name);

    return {
      cluster: c,
      count: members.length,
      label,
      dominantPosition,
      avgAge: avg((p) => p.age),
      avgMinutes: Math.round(avg((p) => getNum(p, 'standard_minutes'))),
      avgGoals: avg((p) => getNum(p, 'standard_goals')),
      avgAssists: avg((p) => getNum(p, 'standard_assists')),
      avgShots: avg((p) => getNum(p, 'shooting_shots')),
      topPlayers,
    };
  });

  return {
    ready: true,
    kRange,
    optimalK,
    activeK,
    usedFeatures: usableFeatures,
    explainedVariance: explained,
    points,
    profiles,
  };
}

// ============================================================================
// 4. Valuation Engine & What-If Estimator
// ============================================================================

export function estimatePlayerValuationHeuristic(input: {
  age: number;
  position: string;
  minutesPct: number;
  goalsPer90: number;
  assistsPer90: number;
  shotsPer90: number;
  plusMinusPer90: number;
  crosses: number;
}): number {
  const posMult: Record<string, number> = {
    FW: 1.28,
    MF: 1.12,
    DF: 0.94,
    GK: 0.82,
  };
  const primary = input.position.split(',')[0].trim().toUpperCase();
  const pFactor = posMult[primary] ?? 1.0;

  // Football age valuation curve peaking around 23-26
  const ageFactor =
    input.age <= 24
      ? 1.24 - Math.max(0, 21 - input.age) * 0.04
      : Math.max(0.32, 1.24 - (input.age - 24) * 0.085);

  const minutesBase = 8 + (Math.min(100, Math.max(0, input.minutesPct)) / 100) * 34;
  const outputBoost =
    input.goalsPer90 * 38 +
    input.assistsPer90 * 32 +
    input.shotsPer90 * 4.2 +
    Math.max(-1, Math.min(2.5, input.plusMinusPer90)) * 7.5 +
    Math.min(120, Math.max(0, input.crosses)) * 0.06;

  const millions = Math.max(2.5, (minutesBase + outputBoost) * ageFactor * pFactor);
  return Math.round(millions * 1_000_000);
}

/**
 * Solve small Ridge Regression (X^T X + lambda I) w = X^T y via Gaussian elimination.
 */
function solveRidge(X: number[][], y: number[], lambda = 1.5): { weights: number[]; bias: number } {
  const n = X.length;
  const d = X[0].length;
  const p = d + 1; // +1 for intercept

  const A = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const b = new Array<number>(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = [...X[i], 1];
    for (let r = 0; r < p; r++) {
      b[r] += row[r] * y[i];
      for (let c = 0; c < p; c++) {
        A[r][c] += row[r] * row[c];
      }
    }
  }
  for (let r = 0; r < d; r++) A[r][r] += lambda;

  // Augmented matrix Gaussian elimination with partial pivoting
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < p; col++) {
    let pivot = col;
    for (let row = col + 1; row < p; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const diag = M[col][col];
    if (Math.abs(diag) < 1e-10) continue;
    for (let j = col; j <= p; j++) M[col][j] /= diag;
    for (let row = 0; row < p; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= p; j++) M[row][j] -= factor * M[col][j];
    }
  }

  const sol = M.map((row) => row[p]);
  return { weights: sol.slice(0, d), bias: sol[d] };
}

export function runValuationAnalysis(
  players: PlayerRecord[],
  baselineFeatureImportance: FeatureImportanceItem[]
): ValuationResult {
  const validPlayers = players.filter((p) => typeof p.etv_numeric === 'number' && p.etv_numeric > 0);
  const playerGroup = (p: PlayerRecord) => p.player_name.trim().toLowerCase();
  const groups = [...new Set(validPlayers.map(playerGroup))].sort();

  if (groups.length >= 10) {
    const features = [
      'age',
      'standard_minutes',
      'standard_goals_per90',
      'standard_assists_per90',
      'shooting_shots',
      'playing_time_minutes_pct',
      'playing_time_plus_minus_per90',
      'misc_crosses',
      'misc_tackles_won',
    ];

    const colMeans: number[] = [];
    const colStds: number[] = [];

    const extractMatrix = (list: PlayerRecord[], fitStats: boolean) => {
      const cols = features.map((key, idx) => {
        const vals = list.map((p) => (key === 'age' ? p.age : getNum(p, key)));
        const valid = vals.filter((v): v is number => v !== null);
        const mean = fitStats
          ? valid.length > 0
            ? valid.reduce((a, b) => a + b, 0) / valid.length
            : 0
          : colMeans[idx];
        const filled = vals.map((v) => (v === null ? mean : v));
        const std = fitStats
          ? Math.sqrt(filled.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, filled.length)) || 1
          : colStds[idx];

        if (fitStats) {
          colMeans[idx] = mean;
          colStds[idx] = std;
        }
        return filled.map((v) => (v - mean) / std);
      });
      return list.map((_, i) => cols.map((c) => c[i]));
    };

    // Keep all club records for the same player in the same partition.
    const random = mulberry32(42);
    for (let i = groups.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [groups[i], groups[j]] = [groups[j], groups[i]];
    }
    const holdoutGroups = new Set(groups.slice(0, Math.ceil(groups.length * 0.2)));
    const train = validPlayers.filter((p) => !holdoutGroups.has(playerGroup(p)));
    const test = validPlayers.filter((p) => holdoutGroups.has(playerGroup(p)));

    const XTrain = extractMatrix(train, true);
    const XTest = extractMatrix(test, false);
    const yTrain = train.map((p) => p.etv_numeric as number);
    const yTest = test.map((p) => p.etv_numeric as number);

    const evalModel = (lambda: number) => {
      const model = solveRidge(XTrain, yTrain, lambda);
      const preds = XTest.map((row) =>
        Math.max(500_000, row.reduce((s, v, j) => s + v * model.weights[j], model.bias))
      );
      const yMean = yTest.reduce((a, b) => a + b, 0) / Math.max(1, yTest.length);
      const ssRes = yTest.reduce((s, y, i) => s + (y - preds[i]) ** 2, 0);
      const ssTot = yTest.reduce((s, y) => s + (y - yMean) ** 2, 0) || 1;
      const r2 = 1 - ssRes / ssTot;
      const mae = yTest.reduce((s, y, i) => s + Math.abs(y - preds[i]), 0) / Math.max(1, yTest.length);
      const rmse = Math.sqrt(ssRes / Math.max(1, yTest.length));
      return { model, r2: Number(r2.toFixed(3)), mae: Math.round(mae), rmse: Math.round(rmse) };
    };

    const ridgeStrong = evalModel(3.5);
    const ridgeMild = evalModel(1.0);
    const ols = evalModel(0.05);

    const XAll = extractMatrix(validPlayers, true);
    const yAll = validPlayers.map((p) => p.etv_numeric as number);
    const fullModel = solveRidge(XAll, yAll, 2.0);
    const absSum = fullModel.weights.reduce((s, w) => s + Math.abs(w), 0) || 1;
    const learnedImportance: FeatureImportanceItem[] = features
      .map((f, idx) => ({
        feature: f,
        importance: Number((Math.abs(fullModel.weights[idx]) / absSum).toFixed(4)),
      }))
      .sort((a, b) => b.importance - a.importance);

    const XFullPlayers = extractMatrix(players, false);
    const predictions = players.map((p, idx) => {
      const est = Math.max(
        500_000,
        Math.round(XFullPlayers[idx].reduce((s, v, j) => s + v * fullModel.weights[j], fullModel.bias))
      );
      const actual = typeof p.etv_numeric === 'number' && p.etv_numeric > 0 ? p.etv_numeric : null;
      return {
        id: p.id,
        playerName: p.player_name,
        club: p.club,
        position: p.position,
        age: p.age,
        actualEtv: actual,
        estimatedEtv: est,
        delta: actual !== null ? est - actual : null,
      };
    });

    const modelComparison: ValuationModelMetric[] = [
      { model: 'Ridge (Regularized)', r2: ridgeStrong.r2, mae: ridgeStrong.mae, rmse: ridgeStrong.rmse },
      { model: 'Ridge (Balanced)', r2: ridgeMild.r2, mae: ridgeMild.mae, rmse: ridgeMild.rmse },
      { model: 'Linear OLS', r2: ols.r2, mae: ols.mae, rmse: ols.rmse },
    ];

    return {
      mode: 'trained',
      validEtvCount: validPlayers.length,
      totalPlayers: players.length,
      modelComparison,
      featureImportance: learnedImportance,
      predictions,
    };
  }

  // Reference mode when current dataset lacks sufficient ETV labels
  const predictions = players.map((p) => {
    const estimated = estimatePlayerValuationHeuristic({
      age: p.age ?? 25,
      position: p.position,
      minutesPct: getNum(p, 'playing_time_minutes_pct') ?? 50,
      goalsPer90: getNum(p, 'standard_goals_per90') ?? 0,
      assistsPer90: getNum(p, 'standard_assists_per90') ?? 0,
      shotsPer90: getNum(p, 'shooting_shots_per90') ?? 0,
      plusMinusPer90: getNum(p, 'playing_time_plus_minus_per90') ?? 0,
      crosses: getNum(p, 'misc_crosses') ?? 0,
    });
    const actual = typeof p.etv_numeric === 'number' && p.etv_numeric > 0 ? p.etv_numeric : null;
    return {
      id: p.id,
      playerName: p.player_name,
      club: p.club,
      position: p.position,
      age: p.age,
      actualEtv: actual,
      estimatedEtv: estimated,
      delta: actual !== null ? estimated - actual : null,
    };
  });

  return {
    mode: 'reference',
    validEtvCount: validPlayers.length,
    totalPlayers: players.length,
    modelComparison: [],
    featureImportance: baselineFeatureImportance,
    predictions,
  };
}
