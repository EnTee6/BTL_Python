import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Download,
  GitCompare,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { useDataset } from '../context/DatasetContext';
import {
  METRIC_CATALOG,
  METRIC_CATEGORIES,
  formatMetricValue,
  getNum,
} from '../lib/analyticsEngine';
import { exportRecordsToCsv, formatEuroShort } from '../lib/datasetParser';
import type { PlayerRecord } from '../types/dataset';

type SortKey =
  | 'player_name'
  | 'club'
  | 'age'
  | 'standard_games'
  | 'standard_minutes'
  | 'standard_goals'
  | 'standard_assists'
  | 'standard_goals_assists'
  | 'shooting_shots_on_target'
  | 'playing_time_plus_minus_per90'
  | 'etv_numeric';

const POSITIONS = ['ALL', 'FW', 'MF', 'DF', 'GK'] as const;
const COMPARE_COLORS = ['#00FF87', '#FF2882', '#04F5FF'];

export const PlayerExplorerView: React.FC<{ onOpenImport: () => void }> = ({ onOpenImport }) => {
  const { players, compareIds, toggleCompare, setCompareIds, clearCompare, showToast } = useDataset();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClub, setSelectedClub] = useState<string>('ALL');
  const [selectedPosition, setSelectedPosition] = useState<string>('ALL');
  const [minMinutes, setMinMinutes] = useState<number>(0);
  const [sortKey, setSortKey] = useState<SortKey>('standard_goals_assists');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [activePlayer, setActivePlayer] = useState<PlayerRecord | null>(null);

  const clubs = useMemo(
    () => Array.from(new Set(players.map((p) => p.club))).sort(),
    [players]
  );

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return players
      .filter((p) => {
        if (q && !p.player_name.toLowerCase().includes(q) && !p.club.toLowerCase().includes(q)) {
          return false;
        }
        if (selectedClub !== 'ALL' && p.club !== selectedClub) return false;
        if (selectedPosition !== 'ALL' && !p.position.toUpperCase().includes(selectedPosition)) {
          return false;
        }
        if (minMinutes > 0 && (getNum(p, 'standard_minutes') ?? 0) < minMinutes) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1;
        if (sortKey === 'player_name' || sortKey === 'club') {
          return a[sortKey].localeCompare(b[sortKey]) * dir;
        }
        const av = sortKey === 'age' ? a.age ?? -Infinity : getNum(a, sortKey) ?? -Infinity;
        const bv = sortKey === 'age' ? b.age ?? -Infinity : getNum(b, sortKey) ?? -Infinity;
        return (av - bv) * dir;
      });
  }, [players, searchQuery, selectedClub, selectedPosition, minMinutes, sortKey, sortDir]);

  const topMetrics = useMemo(() => {
    if (players.length === 0) {
      return { topScorer: null, topAssister: null, topMinutes: null, avgMinutes: 0 };
    }
    const topScorer = [...players].sort(
      (a, b) => (getNum(b, 'standard_goals') ?? 0) - (getNum(a, 'standard_goals') ?? 0)
    )[0];
    const topAssister = [...players].sort(
      (a, b) => (getNum(b, 'standard_assists') ?? 0) - (getNum(a, 'standard_assists') ?? 0)
    )[0];
    const topMinutes = [...players].sort(
      (a, b) => (getNum(b, 'standard_minutes') ?? 0) - (getNum(a, 'standard_minutes') ?? 0)
    )[0];
    const avgMinutes = Math.round(
      players.reduce((s, p) => s + (getNum(p, 'standard_minutes') ?? 0), 0) / players.length
    );
    return { topScorer, topAssister, topMinutes, avgMinutes };
  }, [players]);

  const comparedPlayers = useMemo(
    () => compareIds.map((id) => players.find((p) => p.id === id)).filter((p): p is PlayerRecord => Boolean(p)),
    [compareIds, players]
  );

  // Normalized 0-100 radar comparison axes
  const radarData = useMemo(() => {
    if (comparedPlayers.length < 2) return [];
    const axes = [
      { key: 'standard_goals_per90', label: 'Bàn/90' },
      { key: 'standard_assists_per90', label: 'KT/90' },
      { key: 'shooting_shots_per90', label: 'Sút/90' },
      { key: 'playing_time_minutes_pct', label: '% Phút' },
      { key: 'playing_time_plus_minus_per90', label: '+/-/90' },
      { key: 'misc_tackles_won', label: 'Tắc bóng' },
    ];

    return axes.map((axis) => {
      const allVals = players
        .map((p) => getNum(p, axis.key))
        .filter((v): v is number => v !== null);
      const minV = allVals.length ? Math.min(...allVals) : 0;
      const maxV = allVals.length ? Math.max(...allVals) : 1;
      const span = maxV - minV || 1;

      const row: Record<string, string | number> = { axis: axis.label };
      comparedPlayers.forEach((p, idx) => {
        const raw = getNum(p, axis.key) ?? minV;
        row[`p${idx}`] = Math.round(((raw - minV) / span) * 100);
      });
      return row;
    });
  }, [comparedPlayers, players]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'player_name' || key === 'club' ? 'asc' : 'desc');
    }
  };

  const handleQuickCompare = () => {
    const top3 = [...players]
      .sort((a, b) => (getNum(b, 'standard_goals_assists') ?? 0) - (getNum(a, 'standard_goals_assists') ?? 0))
      .slice(0, 3)
      .map((p) => p.id);
    setCompareIds(top3);
  };

  const handleExport = () => {
    if (filteredPlayers.length === 0) return;
    exportRecordsToCsv(filteredPlayers, `epl_players_${selectedClub === 'ALL' ? 'all' : selectedClub}`);
    showToast(`Đã xuất ${filteredPlayers.length} cầu thủ ra tệp CSV.`, 'success');
  };

  if (players.length === 0) {
    return (
      <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-12 text-center">
        <h2 className="font-broadcast text-3xl font-bold text-[#F8F7FC]">Chưa có dữ liệu cầu thủ</h2>
        <p className="mt-2 text-sm text-[#B8A9C9]">
          Nhập tệp CSV hoặc JSON từ FBRef / FootballTransfers để bắt đầu tra cứu và so sánh.
        </p>
        <button
          onClick={onOpenImport}
          className="mt-6 rounded-lg bg-[#00FF87] px-5 py-2.5 text-sm font-semibold text-[#140821] transition-opacity hover:opacity-90"
        >
          Nhập dữ liệu ngay
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Broadcast KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Quy mô Dataset hiện hành</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-broadcast text-4xl font-bold tabular-nums text-[#F8F7FC]">
              {players.length}
            </span>
            <span className="text-sm text-[#00FF87] font-medium">cầu thủ</span>
          </div>
          <div className="mt-2 text-xs text-[#B8A9C9]">
            {clubs.length} CLB · TB {topMetrics.avgMinutes.toLocaleString('en-US')} phút/người
          </div>
        </div>

        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Dẫn đầu Bàn thắng</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-broadcast text-4xl font-bold tabular-nums text-[#00FF87]">
              {topMetrics.topScorer ? formatMetricValue(getNum(topMetrics.topScorer, 'standard_goals'), 'int') : '—'}
            </span>
            <span className="truncate text-sm font-semibold text-[#F8F7FC]">
              {topMetrics.topScorer?.player_name}
            </span>
          </div>
          <div className="mt-2 text-xs text-[#B8A9C9]">
            {topMetrics.topScorer?.club} · {formatMetricValue(getNum(topMetrics.topScorer!, 'standard_goals_per90'), 'dec2')} bàn/90p
          </div>
        </div>

        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Dẫn đầu Kiến tạo</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-broadcast text-4xl font-bold tabular-nums text-[#04F5FF]">
              {topMetrics.topAssister ? formatMetricValue(getNum(topMetrics.topAssister, 'standard_assists'), 'int') : '—'}
            </span>
            <span className="truncate text-sm font-semibold text-[#F8F7FC]">
              {topMetrics.topAssister?.player_name}
            </span>
          </div>
          <div className="mt-2 text-xs text-[#B8A9C9]">
            {topMetrics.topAssister?.club} · {formatMetricValue(getNum(topMetrics.topAssister!, 'standard_assists_per90'), 'dec2')} KT/90p
          </div>
        </div>

        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Thi đấu nhiều nhất</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-broadcast text-4xl font-bold tabular-nums text-[#F8F7FC]">
              {topMetrics.topMinutes ? formatMetricValue(getNum(topMetrics.topMinutes, 'standard_minutes'), 'int') : '—'}
            </span>
            <span className="text-xs text-[#B8A9C9]">phút</span>
          </div>
          <div className="mt-2 truncate text-xs text-[#B8A9C9]">
            {topMetrics.topMinutes?.player_name} · {topMetrics.topMinutes?.club}
          </div>
        </div>
      </div>

      {/* Head-to-Head Comparison Workbench */}
      {comparedPlayers.length >= 2 && (
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#382054] pb-4">
            <div>
              <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
                So sánh Đối đầu Cầu thủ ({comparedPlayers.length}/3)
              </h2>
              <p className="text-xs text-[#B8A9C9]">
                Biểu đồ Radar chuẩn hoá theo thang phân vị 0–100 trên toàn bộ dataset hiện tại
              </p>
            </div>
            <button
              onClick={clearCompare}
              className="rounded-lg border border-[#382054] px-3 py-1.5 text-xs font-medium text-[#B8A9C9] transition-colors hover:border-[#FF2882] hover:text-[#F8F7FC] whitespace-nowrap shrink-0"
            >
              Xoá chọn so sánh
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} outerRadius="74%">
                  <PolarGrid stroke="#382054" />
                  <PolarAngleAxis dataKey="axis" tick={{ fill: '#B8A9C9', fontSize: 12 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  {comparedPlayers.map((p, idx) => (
                    <Radar
                      key={p.id}
                      name={p.player_name}
                      dataKey={`p${idx}`}
                      stroke={COMPARE_COLORS[idx]}
                      fill={COMPARE_COLORS[idx]}
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                  ))}
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#140821',
                      border: '1px solid #382054',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-7 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#382054] text-xs text-[#B8A9C9]">
                    <th className="py-2 pr-4 font-medium">Chỉ số</th>
                    {comparedPlayers.map((p, idx) => (
                      <th key={p.id} className="px-3 py-2 text-right font-semibold text-[#F8F7FC]">
                        <span style={{ color: COMPARE_COLORS[idx] }}>{p.player_name}</span>
                        <div className="text-[11px] font-normal text-[#B8A9C9]">
                          {p.club} · {p.position}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#382054]/60 font-mono tabular-nums text-xs">
                  {[
                    { key: 'standard_minutes', label: 'Phút thi đấu', fmt: 'int' as const },
                    { key: 'standard_goals', label: 'Bàn thắng', fmt: 'int' as const },
                    { key: 'standard_assists', label: 'Kiến tạo', fmt: 'int' as const },
                    { key: 'standard_goals_assists_per90', label: 'G+A / 90 phút', fmt: 'dec2' as const },
                    { key: 'shooting_shots_on_target_pct', label: 'Sút trúng đích (%)', fmt: 'pct' as const },
                    { key: 'playing_time_plus_minus_per90', label: 'Hiệu số / 90 phút', fmt: 'signed' as const },
                    { key: 'misc_tackles_won', label: 'Tắc bóng thành công', fmt: 'int' as const },
                    { key: 'misc_interceptions', label: 'Cắt bóng', fmt: 'int' as const },
                  ].map((row) => {
                    const vals = comparedPlayers.map((p) => getNum(p, row.key));
                    const maxVal = Math.max(...vals.map((v) => v ?? -Infinity));
                    return (
                      <tr key={row.key}>
                        <td className="py-2.5 pr-4 font-sans text-[#B8A9C9]">{row.label}</td>
                        {comparedPlayers.map((p, idx) => {
                          const v = vals[idx];
                          const isBest = v !== null && v === maxVal && maxVal > -Infinity;
                          return (
                            <td
                              key={p.id}
                              className={`px-3 py-2.5 text-right ${
                                isBest ? 'font-semibold text-[#00FF87]' : 'text-[#F8F7FC]'
                              }`}
                            >
                              {formatMetricValue(v, row.fmt)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Filter & Actions Toolbar */}
      <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            {/* Search */}
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B8A9C9]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên cầu thủ hoặc CLB..."
                className="w-full rounded-lg border border-[#382054] bg-[#140821] py-2 pl-9 pr-3 text-sm text-[#F8F7FC] placeholder-[#B8A9C9]/60 focus:border-[#00FF87] focus:outline-none"
              />
            </div>

            {/* Club select */}
            <select
              value={selectedClub}
              onChange={(e) => setSelectedClub(e.target.value)}
              aria-label="Lọc theo câu lạc bộ"
              className="rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-sm text-[#F8F7FC] focus:border-[#00FF87] focus:outline-none"
            >
              <option value="ALL">Tất cả CLB ({clubs.length})</option>
              {clubs.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {/* Position segmented control */}
            <div className="flex items-center rounded-lg border border-[#382054] bg-[#140821] p-1">
              {POSITIONS.map((pos) => (
                <button
                  key={pos}
                  onClick={() => setSelectedPosition(pos)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedPosition === pos
                      ? 'bg-[#27133D] text-[#00FF87]'
                      : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
                  }`}
                >
                  {pos === 'ALL' ? 'Mọi vị trí' : pos}
                </button>
              ))}
            </div>

            {/* Min minutes */}
            <div className="flex items-center gap-2 text-xs text-[#B8A9C9]">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <label htmlFor="min-minutes-select" className="whitespace-nowrap">
                Tối thiểu:
              </label>
              <select
                id="min-minutes-select"
                value={minMinutes}
                onChange={(e) => setMinMinutes(Number(e.target.value))}
                className="rounded-lg border border-[#382054] bg-[#140821] px-2.5 py-1.5 font-mono text-xs text-[#F8F7FC] focus:border-[#00FF87] focus:outline-none"
              >
                <option value={0}>0 phút</option>
                <option value={500}>≥ 500 phút</option>
                <option value={1000}>≥ 1,000 phút</option>
                <option value={2000}>≥ 2,000 phút</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleQuickCompare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] bg-[#27133D] px-3 py-2 text-xs font-medium text-[#F8F7FC] transition-colors hover:border-[#00FF87] whitespace-nowrap shrink-0"
            >
              <GitCompare className="h-3.5 w-3.5 text-[#00FF87]" />
              So sánh Top 3
            </button>
            <button
              onClick={handleExport}
              disabled={filteredPlayers.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs font-medium text-[#F8F7FC] transition-colors hover:border-[#00FF87] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5 text-[#00FF87]" />
              Xuất CSV
            </button>
          </div>
        </div>

        {/* High-Density Data Grid */}
        <div className="mt-4 overflow-x-auto border-t border-[#382054]">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#382054] text-xs text-[#B8A9C9]">
                <th className="w-10 py-3 pl-2 pr-2 text-center font-medium">So sánh</th>
                <th className="py-3 pr-4 font-medium">
                  <button
                    onClick={() => handleSort('player_name')}
                    className="inline-flex items-center gap-1 hover:text-[#F8F7FC] whitespace-nowrap"
                  >
                    Cầu thủ <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-medium">Vị trí / QG</th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('age')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    Tuổi <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('standard_games')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    Trận <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('standard_minutes')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    Phút <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('standard_goals')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    Bàn <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('standard_assists')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    KT <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('standard_goals_assists')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    G+A <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('shooting_shots_on_target')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    Trúng đích <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('playing_time_plus_minus_per90')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    +/-/90 <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  <button onClick={() => handleSort('etv_numeric')} className="inline-flex items-center gap-1 hover:text-[#F8F7FC]">
                    ETV <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#382054]/60">
              {filteredPlayers.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-sm text-[#B8A9C9]">
                    Không tìm thấy cầu thủ nào khớp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredPlayers.map((p) => {
                  const isCompared = compareIds.includes(p.id);
                  const plusMinus = getNum(p, 'playing_time_plus_minus_per90');
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setActivePlayer(p)}
                      className="cursor-pointer transition-colors hover:bg-[#27133D]"
                    >
                      <td
                        className="py-2.5 pl-2 pr-2 text-center"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCompare(p.id);
                        }}
                      >
                        <button
                          type="button"
                          aria-label={`Chọn so sánh ${p.player_name}`}
                          className={`inline-flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                            isCompared
                              ? 'border-[#00FF87] bg-[#00FF87] text-[#140821]'
                              : 'border-[#382054] bg-[#140821] text-transparent hover:border-[#B8A9C9]'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-semibold text-[#F8F7FC]">{p.player_name}</div>
                        <div className="text-xs text-[#B8A9C9]">{p.club}</div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#B8A9C9] whitespace-nowrap">
                        <span className="font-medium text-[#F8F7FC]">{p.position}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{p.nationality}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#F8F7FC]">
                        {p.age ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#F8F7FC]">
                        {formatMetricValue(getNum(p, 'standard_games'), 'int')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#F8F7FC]">
                        {formatMetricValue(getNum(p, 'standard_minutes'), 'int')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums font-semibold text-[#00FF87]">
                        {formatMetricValue(getNum(p, 'standard_goals'), 'int')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#04F5FF]">
                        {formatMetricValue(getNum(p, 'standard_assists'), 'int')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums font-semibold text-[#F8F7FC]">
                        {formatMetricValue(getNum(p, 'standard_goals_assists'), 'int')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#B8A9C9]">
                        {formatMetricValue(getNum(p, 'shooting_shots_on_target'), 'int')}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono text-xs tabular-nums ${
                          plusMinus !== null && plusMinus > 0
                            ? 'text-[#00FF87]'
                            : plusMinus !== null && plusMinus < 0
                            ? 'text-[#FF2882]'
                            : 'text-[#B8A9C9]'
                        }`}
                      >
                        {formatMetricValue(plusMinus, 'signed')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#B8A9C9]">
                        {p.etv_numeric ? formatEuroShort(p.etv_numeric) : 'N/a'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#B8A9C9]">
          <span>
            Hiển thị <strong className="font-mono text-[#F8F7FC]">{filteredPlayers.length}</strong> /{' '}
            <strong className="font-mono text-[#F8F7FC]">{players.length}</strong> cầu thủ · Bấm vào một dòng để xem trọn bộ 4 nhóm chỉ số
          </span>
          {compareIds.length === 1 && (
            <span className="text-[#00FF87]">Chọn thêm 1–2 cầu thủ nữa để mở biểu đồ so sánh Radar</span>
          )}
        </div>
      </div>

      {/* Player Detail Drawer */}
      {activePlayer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]"
          onClick={() => setActivePlayer(null)}
        >
          <div
            className="h-full w-full max-w-lg overflow-y-auto border-l border-[#382054] bg-[#140821] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#382054] pb-4">
              <div>
                <h2 className="font-broadcast text-3xl font-bold text-[#F8F7FC]">
                  {activePlayer.player_name}
                </h2>
                <div className="mt-1 text-xs text-[#B8A9C9]">
                  {activePlayer.club} · {activePlayer.position} · Quốc tịch {activePlayer.nationality} ·{' '}
                  {activePlayer.age ? `${activePlayer.age} tuổi` : 'Chưa rõ tuổi'}
                </div>
              </div>
              <button
                onClick={() => setActivePlayer(null)}
                aria-label="Đóng hồ sơ cầu thủ"
                className="rounded-lg border border-[#382054] p-2 text-[#B8A9C9] hover:border-[#00FF87] hover:text-[#F8F7FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[#382054] bg-[#1E0D30] px-4 py-3">
              <div>
                <div className="text-xs text-[#B8A9C9]">Giá chuyển nhượng (ETV trong DB)</div>
                <div className="mt-0.5 font-mono text-lg font-semibold text-[#00FF87]">
                  {activePlayer.etv_numeric ? formatEuroShort(activePlayer.etv_numeric) : 'N/a (Chưa có nhãn)'}
                </div>
                {activePlayer.valuation_date && (
                  <div className="text-xs text-[#B8A9C9]">Ngày công bố {activePlayer.valuation_date}</div>
                )}
              </div>
              <button
                onClick={() => toggleCompare(activePlayer.id)}
                className="rounded-lg border border-[#382054] bg-[#27133D] px-3 py-1.5 text-xs font-medium text-[#F8F7FC] hover:border-[#00FF87] whitespace-nowrap"
              >
                {compareIds.includes(activePlayer.id) ? 'Bỏ khỏi so sánh' : 'Thêm vào so sánh'}
              </button>
            </div>

            <div className="mt-6 space-y-6">
              {METRIC_CATEGORIES.map((cat) => {
                const items = METRIC_CATALOG.filter(
                  (m) => m.category === cat.id && getNum(activePlayer, m.key) !== null
                );
                if (items.length === 0) return null;
                return (
                  <div key={cat.id}>
                    <h3 className="font-broadcast text-lg font-semibold text-[#00FF87]">
                      {cat.label}
                    </h3>
                    <div className="mt-2 divide-y divide-[#382054]/60 border-t border-[#382054]">
                      {items.map((m) => (
                        <div key={m.key} className="flex items-center justify-between py-2 text-xs">
                          <span className="text-[#B8A9C9]">{m.label}</span>
                          <span className="font-mono font-medium tabular-nums text-[#F8F7FC]">
                            {formatMetricValue(getNum(activePlayer, m.key), m.format)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
