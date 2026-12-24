import type {
  ColumnQualityStat,
  DatasetQualityReport,
  MetricCategory,
  MetricDefinition,
  MetricFormat,
  PlayerRecord,
} from '../types/dataset';
import metricCatalog from '../../source_code/analysis/metric_catalog.json';
import { formatEuroShort } from './datasetParser';

export const METRIC_CATEGORIES: { id: MetricCategory; label: string }[] = [
  { id: 'standard', label: 'Chỉ số Cơ bản' },
  { id: 'shooting', label: 'Dứt điểm' },
  { id: 'playing_time', label: 'Thời lượng & Tác động' },
  { id: 'misc', label: 'Phòng ngự & Kỷ luật' },
  { id: 'keeper', label: 'Thủ môn' },
];

export const METRIC_CATALOG = metricCatalog as MetricDefinition[];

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
