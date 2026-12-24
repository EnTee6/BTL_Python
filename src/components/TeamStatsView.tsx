import React, { useMemo, useState } from 'react';
import { Download, Info } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDataset } from '../context/DatasetContext';
import {
  METRIC_BY_KEY,
  METRIC_CATALOG,
  METRIC_CATEGORIES,
  formatMetricValue,
  getNum,
} from '../lib/analyticsEngine';
import { exportRecordsToCsv } from '../lib/datasetParser';
import type { BestTeamStat, MetricCategory, TeamStatRow } from '../types/dataset';
import { useAnalysis } from '../lib/analysisClient';
import { AnalysisStatus } from './AnalysisStatus';

type TeamSummary = { rows: TeamStatRow[]; bestPerStat: BestTeamStat[] };
const EMPTY_SUMMARY: TeamSummary = { rows: [], bestPerStat: [] };

export const TeamStatsView: React.FC<{ onOpenImport: () => void }> = ({ onOpenImport }) => {
  const { players, showToast } = useDataset();
  const payload = useMemo(() => ({ players }), [players]);
  const { data, error, retry } = useAnalysis<TeamSummary>('teams', payload);
  const teamStats = data ?? EMPTY_SUMMARY;

  const [category, setCategory] = useState<MetricCategory>('standard');
  const [selectedMetricKey, setSelectedMetricKey] = useState<string>('standard_goals');

  const categoryMetrics = useMemo(
    () => METRIC_CATALOG.filter((m) => m.category === category),
    [category]
  );

  const activeMetric = useMemo(() => {
    if (METRIC_BY_KEY[selectedMetricKey]?.category === category) {
      return METRIC_BY_KEY[selectedMetricKey];
    }
    return categoryMetrics[0] ?? METRIC_CATALOG[0];
  }, [category, categoryMetrics, selectedMetricKey]);

  const isSingleClub = teamStats.rows.length < 2;

  // When 2+ clubs exist, compare club means; when 1 club exists, visualize top squad distribution
  const chartData = useMemo(() => {
    if (!isSingleClub) {
      return teamStats.rows
        .flatMap((row) => {
          const metric = row.metrics[activeMetric.key];
          return metric?.mean == null ? [] : [{ name: row.club, mean: metric.mean, median: metric.median }];
        })
        .sort((a, b) => b.mean - a.mean);
    }

    return [...players]
      .filter((p) => getNum(p, activeMetric.key) !== null)
      .sort((a, b) => (getNum(b, activeMetric.key) ?? 0) - (getNum(a, activeMetric.key) ?? 0))
      .slice(0, 12)
      .map((p) => ({
        name: p.player_name.split(' ').slice(-1)[0],
        fullName: p.player_name,
        mean: getNum(p, activeMetric.key) ?? 0,
      }));
  }, [isSingleClub, teamStats.rows, players, activeMetric]);

  const bestTeamsInCategory = useMemo(
    () => teamStats.bestPerStat.filter((b) => b.category === category),
    [teamStats.bestPerStat, category]
  );

  const clubWinLeaderboard = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of teamStats.bestPerStat) {
      counts.set(item.bestTeam, (counts.get(item.bestTeam) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([club, wins]) => ({ club, wins }))
      .sort((a, b) => b.wins - a.wins);
  }, [teamStats.bestPerStat]);

  const handleExportTeamCsv = () => {
    const flatRows = teamStats.rows.map((row) => {
      const out: Record<string, string | number | null> = {
        club: row.club,
        player_count: row.playerCount,
      };
      for (const m of categoryMetrics) {
        const dist = row.metrics[m.key];
        out[`${m.key}_mean`] = dist?.mean ?? null;
        out[`${m.key}_median`] = dist?.median ?? null;
        out[`${m.key}_std`] = dist?.std ?? null;
      }
      return out;
    });
    exportRecordsToCsv(flatRows, `team_statistics_${category}`);
    showToast('Đã xuất bảng thống kê theo đội ra tệp CSV.', 'success');
  };

  if (!data) return <AnalysisStatus error={error} retry={retry} />;

  return (
    <div className="space-y-6">
      {/* Contextual notice for single-club dataset */}
      {isSingleClub && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#382054] bg-[#1E0D30] px-5 py-4">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#04F5FF]" />
            <div className="text-sm text-[#F8F7FC]">
              Dataset hiện có{' '}
              <strong className="text-[#00FF87]">
                {teamStats.rows[0]?.club ?? '0 CLB'} ({players.length} cầu thủ)
              </strong>
              . Biểu đồ đang hiển thị phân phối nội bộ đội hình; hãy nhập thêm CSV/JSON các CLB khác để mở khoá xếp hạng đối đầu liên CLB.
            </div>
          </div>
          <button
            onClick={onOpenImport}
            className="rounded-lg bg-[#00FF87] px-3.5 py-2 text-xs font-semibold text-[#140821] hover:opacity-90 whitespace-nowrap shrink-0"
          >
            Nhập thêm CLB
          </button>
        </div>
      )}

      {/* Category tabs + Metric picker */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#382054] bg-[#1E0D30] p-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#382054] bg-[#140821] p-1">
          {METRIC_CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setCategory(c.id);
                const first = METRIC_CATALOG.find((m) => m.category === c.id);
                if (first) setSelectedMetricKey(first.key);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === c.id
                  ? 'bg-[#27133D] text-[#00FF87]'
                  : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={activeMetric.key}
            onChange={(e) => setSelectedMetricKey(e.target.value)}
            aria-label="Chọn chỉ số thống kê"
            className="rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs font-medium text-[#F8F7FC] focus:border-[#00FF87] focus:outline-none"
          >
            {categoryMetrics.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>

          <button
            onClick={handleExportTeamCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs font-medium text-[#F8F7FC] hover:border-[#00FF87] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#00FF87]" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* Main Chart + Club Leader Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6 lg:col-span-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
                {activeMetric.label}
              </h2>
              <p className="text-xs text-[#B8A9C9]">
                {isSingleClub
                  ? `Phân phối cá nhân Top 12 cầu thủ trong ${teamStats.rows[0]?.club ?? 'đội'}`
                  : 'So sánh giá trị Trung bình (Mean) giữa các câu lạc bộ'}
              </p>
            </div>
            {teamStats.rows.length === 1 && (
              <div className="font-mono text-xs tabular-nums text-[#B8A9C9]">
                Mean:{' '}
                <span className="text-[#00FF87] font-semibold">
                  {formatMetricValue(teamStats.rows[0].metrics[activeMetric.key]?.mean, activeMetric.format)}
                </span>
                {' · '}
                Median:{' '}
                <span className="text-[#F8F7FC]">
                  {formatMetricValue(teamStats.rows[0].metrics[activeMetric.key]?.median, activeMetric.format)}
                </span>
                {' · '}
                Std:{' '}
                <span className="text-[#F8F7FC]">
                  {formatMetricValue(teamStats.rows[0].metrics[activeMetric.key]?.std, activeMetric.format)}
                </span>
              </div>
            )}
          </div>

          <div className="mt-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid stroke="#382054" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#B8A9C9', fontSize: 11 }}
                  axisLine={{ stroke: '#382054' }}
                  tickLine={false}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                />
                <YAxis
                  tick={{ fill: '#B8A9C9', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    backgroundColor: '#140821',
                    border: '1px solid #382054',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                  formatter={(value: number) => [
                    formatMetricValue(value, activeMetric.format),
                    isSingleClub ? activeMetric.shortLabel : 'Trung bình CLB',
                  ]}
                />
                <Bar dataKey="mean" fill="#00FF87" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Leaderboard of Best Teams Across All Stats */}
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6 lg:col-span-4">
          <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
            Tổng hợp Dẫn đầu Chỉ số
          </h2>
          <p className="mt-1 text-xs text-[#B8A9C9]">
            Số lượng chỉ số mà mỗi CLB đạt mức trung bình cao nhất (tính trên {teamStats.bestPerStat.length} chỉ số)
          </p>

          <div className="mt-5 space-y-3">
            {clubWinLeaderboard.map((item, idx) => {
              const pct =
                teamStats.bestPerStat.length > 0
                  ? Math.round((item.wins / teamStats.bestPerStat.length) * 100)
                  : 0;
              return (
                <div key={item.club} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F8F7FC]">
                      {idx + 1}. {item.club}
                    </span>
                    <span className="font-mono tabular-nums text-[#00FF87]">
                      {item.wins} chỉ số ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#140821]">
                    <div
                      className="h-full rounded-full bg-[#00FF87]"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 border-t border-[#382054] pt-4">
            <h3 className="text-xs font-semibold text-[#B8A9C9]">
              Dẫn đầu nhóm {METRIC_CATEGORIES.find((c) => c.id === category)?.label}
            </h3>
            <div className="mt-2 max-h-44 space-y-2 overflow-y-auto pr-1">
              {bestTeamsInCategory.map((b) => (
                <div key={b.statistic} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-[#B8A9C9]">{b.label}</span>
                  <span className="font-mono tabular-nums text-[#F8F7FC] whitespace-nowrap shrink-0">
                    {b.bestTeam} · <span className="text-[#00FF87]">{formatMetricValue(b.bestValue, b.format)}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Detailed Descriptive Stats Table (Mean / Median / Std / Min-Max) */}
      <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
              Bảng Thống kê Mô tả — {METRIC_CATEGORIES.find((c) => c.id === category)?.label}
            </h2>
            <p className="text-xs text-[#B8A9C9]">
              Trung bình (Mean), Trung vị (Median), Độ lệch chuẩn (Std) và Biên độ (Min–Max) cho từng chỉ số
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#382054] text-[#B8A9C9]">
                <th className="py-2.5 pr-4 font-medium">CLB</th>
                <th className="px-3 py-2.5 font-medium">Chỉ số</th>
                <th className="px-3 py-2.5 text-right font-medium">Mẫu hợp lệ</th>
                <th className="px-3 py-2.5 text-right font-medium">Trung bình (Mean)</th>
                <th className="px-3 py-2.5 text-right font-medium">Trung vị (Median)</th>
                <th className="px-3 py-2.5 text-right font-medium">Độ lệch chuẩn (Std)</th>
                <th className="px-3 py-2.5 text-right font-medium">Min – Max</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#382054]/60 font-mono tabular-nums">
              {teamStats.rows.flatMap((row) =>
                categoryMetrics.map((m) => {
                  const dist = row.metrics[m.key];
                  if (!dist || dist.validCount === 0) return null;
                  return (
                    <tr
                      key={`${row.club}-${m.key}`}
                      onClick={() => setSelectedMetricKey(m.key)}
                      className={`cursor-pointer transition-colors hover:bg-[#27133D] ${
                        activeMetric.key === m.key ? 'bg-[#27133D]/70' : ''
                      }`}
                    >
                      <td className="py-2.5 pr-4 font-sans font-medium text-[#F8F7FC]">{row.club}</td>
                      <td className="px-3 py-2.5 font-sans text-[#B8A9C9]">{m.label}</td>
                      <td className="px-3 py-2.5 text-right text-[#B8A9C9]">
                        {dist.validCount}/{row.playerCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-[#00FF87]">
                        {formatMetricValue(dist.mean, m.format)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#F8F7FC]">
                        {formatMetricValue(dist.median, m.format)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#B8A9C9]">
                        {formatMetricValue(dist.std, m.format)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#B8A9C9]">
                        {formatMetricValue(dist.min, m.format)} – {formatMetricValue(dist.max, m.format)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
