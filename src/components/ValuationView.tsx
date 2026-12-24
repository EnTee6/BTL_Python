import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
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
import { getMetricLabel, getNum } from '../lib/analyticsEngine';
import { useAnalysis } from '../lib/analysisClient';
import type { ValuationResult } from '../types/dataset';
import { AnalysisStatus } from './AnalysisStatus';
import { formatEuroShort } from '../lib/datasetParser';

export const ValuationView: React.FC<{ onOpenImport: () => void }> = ({ onOpenImport }) => {
  const { players } = useDataset();
  const payload = useMemo(() => ({ players }), [players]);
  const { data: valuation, error, retry } = useAnalysis<ValuationResult>('valuation', payload);

  const [simAge, setSimAge] = useState<number>(25);
  const [simPosition, setSimPosition] = useState<string>('FW');
  const [simMinutesPct, setSimMinutesPct] = useState<number>(75);
  const [simGoalsPer90, setSimGoalsPer90] = useState<number>(0.45);
  const [simAssistsPer90, setSimAssistsPer90] = useState<number>(0.25);
  const [simShotsPer90, setSimShotsPer90] = useState<number>(2.4);
  const [simPlusMinus, setSimPlusMinus] = useState<number>(0.9);
  const [simCrosses, setSimCrosses] = useState<number>(35);
  const [presetPlayerId, setPresetPlayerId] = useState<string>('');

  const topFeatures = useMemo(
    () =>
      (valuation?.featureImportance ?? []).slice(0, 15).map((item) => ({
        feature: item.feature,
        label: getMetricLabel(item.feature),
        importancePct: Number((item.importance * 100).toFixed(2)),
      })),
    [valuation?.featureImportance]
  );

  const scenario = useMemo(() => ({
    age: simAge,
    position: simPosition,
    minutesPct: simMinutesPct,
    goalsPer90: simGoalsPer90,
    assistsPer90: simAssistsPer90,
    shotsPer90: simShotsPer90,
    plusMinusPer90: simPlusMinus,
    crosses: simCrosses,
  }), [simAge, simPosition, simMinutesPct, simGoalsPer90, simAssistsPer90, simShotsPer90, simPlusMinus, simCrosses]);
  const simulation = useAnalysis<{ estimatedEtv: number }>('simulation', scenario, 150);

  const applyPlayerPreset = (playerId: string) => {
    setPresetPlayerId(playerId);
    const p = players.find((item) => item.id === playerId);
    if (!p) return;
    setSimAge(p.age ?? 25);
    setSimPosition(p.primary_position === 'N/a' ? 'MF' : p.primary_position);
    setSimMinutesPct(Math.round(getNum(p, 'playing_time_minutes_pct') ?? 50));
    setSimGoalsPer90(Number((getNum(p, 'standard_goals_per90') ?? 0).toFixed(2)));
    setSimAssistsPer90(Number((getNum(p, 'standard_assists_per90') ?? 0).toFixed(2)));
    setSimShotsPer90(Number((getNum(p, 'shooting_shots_per90') ?? 0).toFixed(2)));
    setSimPlusMinus(Number((getNum(p, 'playing_time_plus_minus_per90') ?? 0).toFixed(2)));
    setSimCrosses(Math.round(getNum(p, 'misc_crosses') ?? 0));
  };

  const resetSimulator = () => {
    setPresetPlayerId('');
    setSimAge(25);
    setSimPosition('FW');
    setSimMinutesPct(75);
    setSimGoalsPer90(0.45);
    setSimAssistsPer90(0.25);
    setSimShotsPer90(2.4);
    setSimPlusMinus(0.9);
    setSimCrosses(35);
  };

  const sortedPredictions = useMemo(
    () => [...(valuation?.predictions ?? [])].sort((a, b) => b.estimatedEtv - a.estimatedEtv),
    [valuation?.predictions]
  );

  if (!valuation) return <AnalysisStatus error={error} retry={retry} />;

  return (
    <div className="space-y-6">
      {/* Status Banner (Honest Data Mode Transparency) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#382054] bg-[#1E0D30] px-5 py-4">
        <div className="flex items-start gap-3">
          {valuation.mode === 'trained' ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#00FF87]" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#FFB800]" />
          )}
          <div className="text-sm">
            {valuation.mode === 'trained' ? (
              <p className="text-[#F8F7FC]">
                <strong className="text-[#00FF87]">Chế độ Huấn luyện Trực tiếp:</strong> Đã huấn luyện mô hình hồi quy trên{' '}
                <span className="font-mono">{valuation.validEtvCount}/{valuation.totalPlayers}</span> cầu thủ có nhãn giá chuyển nhượng (ETV) hợp lệ.
              </p>
            ) : (
              <p className="text-[#F8F7FC]">
                <strong className="text-[#FFB800]">Chế độ Tham chiếu (Thiếu nhãn ETV trong DB):</strong> Hiện chỉ có{' '}
                <span className="font-mono">{valuation.validEtvCount}/{valuation.totalPlayers}</span> cầu thủ có cột <code className="font-mono text-xs text-[#04F5FF]">etv_numeric</code>. Biểu đồ độ quan trọng đang dùng kết quả Random Forest gốc của dự án; nạp thêm ETV của ít nhất 10 cầu thủ khác nhau để kích hoạt huấn luyện trực tiếp.
              </p>
            )}
          </div>
        </div>
        {valuation.mode === 'reference' && (
          <button
            onClick={onOpenImport}
            className="rounded-lg bg-[#00FF87] px-3.5 py-2 text-xs font-semibold text-[#140821] hover:opacity-90 whitespace-nowrap shrink-0"
          >
            Nạp dữ liệu có ETV
          </button>
        )}
      </div>

      {/* Model Comparison Strip (shown when trained on real ETV) */}
      {valuation.mode === 'trained' && valuation.modelComparison.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <p className="text-xs text-[#B8A9C9] md:col-span-3">
            Đánh giá trên tập giữ lại gồm {valuation.holdoutRows} bản ghi. Chọn mô hình theo MAE kiểm định chéo.
            {valuation.modelComparison[0].r2 < 0 && ' Mô hình được chọn có R² âm trên tập giữ lại.'}
          </p>
          {valuation.modelComparison.map((m, idx) => (
            <div key={m.model} className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#B8A9C9]">{m.model}</span>
                {idx === 0 && (
                  <span className="text-xs font-semibold text-[#00FF87]">MAE CV thấp nhất</span>
                )}
              </div>
              <p className="mt-2 text-xs text-[#B8A9C9]">MAE kiểm định chéo {formatEuroShort(m.cvMae)}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div>
                  <div className="text-[11px] text-[#B8A9C9]">R²</div>
                  <div className="text-lg font-semibold text-[#00FF87]">{m.r2.toFixed(3)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#B8A9C9]">MAE</div>
                  <div className="text-sm font-semibold text-[#F8F7FC]">{formatEuroShort(m.mae)}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#B8A9C9]">RMSE</div>
                  <div className="text-sm font-semibold text-[#F8F7FC]">{formatEuroShort(m.rmse)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Feature Importance + Interactive What-If Calculator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Feature Importance Horizontal Bar Chart */}
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
                Top 15 Feature Importance
              </h2>
              <p className="text-xs text-[#B8A9C9]">
                {valuation.mode === 'trained'
                  ? 'Tỷ trọng giảm sai số trong cây Random Forest trên tập huấn luyện'
                  : 'Mức độ ảnh hưởng từ kết quả Random Forest (feature_importance.csv)'}
              </p>
            </div>
          </div>

          <div className="mt-4 h-[410px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topFeatures}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
              >
                <CartesianGrid stroke="#382054" strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#B8A9C9', fontSize: 11 }}
                  axisLine={{ stroke: '#382054' }}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={165}
                  tick={{ fill: '#F8F7FC', fontSize: 11 }}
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
                  formatter={(v: number) => [`${v}%`, 'Trọng số ảnh hưởng']}
                />
                <Bar dataKey="importancePct" fill="#00FF87" radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Interactive What-If Valuation Simulator */}
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
                Mô phỏng Định giá (What-If)
              </h2>
              <p className="text-xs text-[#B8A9C9]">
                Điều chỉnh thông số hoặc chọn sẵn cầu thủ để quan sát giá trị ước lượng
              </p>
            </div>
            <button
              onClick={resetSimulator}
              title="Đặt lại tham số mặc định"
              className="rounded-lg border border-[#382054] p-2 text-[#B8A9C9] hover:border-[#00FF87] hover:text-[#F8F7FC]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Preset Selector */}
          <div className="mt-4">
            <label htmlFor="preset-player" className="block text-xs text-[#B8A9C9]">
              Nạp nhanh thông số từ cầu thủ trong dataset
            </label>
            <select
              id="preset-player"
              value={presetPlayerId}
              onChange={(e) => applyPlayerPreset(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs text-[#F8F7FC] focus:border-[#00FF87] focus:outline-none"
            >
              <option value="">— Tự tuỳ chỉnh tham số —</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.player_name} ({p.club} · {p.position})
                </option>
              ))}
            </select>
          </div>

          {/* Live Simulated Result */}
          <div className="mt-4 rounded-lg border border-[#382054] bg-[#140821] p-4">
            <div className="text-xs text-[#B8A9C9]">Giá trị chuyển nhượng ước tính</div>
            <div className="mt-1 font-broadcast text-5xl font-bold tabular-nums text-[#00FF87]">
              {simulation.error ? 'Chưa tính được' : formatEuroShort(simulation.data?.estimatedEtv)}
            </div>
            <div className="mt-1 text-[11px] text-[#B8A9C9]">
              Vị trí {simPosition} · {simAge} tuổi · {simMinutesPct}% thời lượng · {simGoalsPer90} G/90 · {simAssistsPer90} A/90
            </div>
          </div>

          {/* Interactive Sliders */}
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#B8A9C9]">Vị trí chính</span>
              <div className="flex gap-1">
                {['FW', 'MF', 'DF', 'GK'].map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setSimPosition(pos)}
                    className={`rounded px-2.5 py-1 font-mono text-xs transition-colors ${
                      simPosition === pos
                        ? 'bg-[#00FF87] font-semibold text-[#140821]'
                        : 'border border-[#382054] bg-[#140821] text-[#B8A9C9] hover:text-[#F8F7FC]'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            {[
              { label: 'Tuổi cầu thủ', value: simAge, min: 17, max: 38, step: 1, set: setSimAge, suffix: ' tuổi' },
              { label: '% Phút thi đấu', value: simMinutesPct, min: 0, max: 100, step: 1, set: setSimMinutesPct, suffix: '%' },
              { label: 'Bàn thắng / 90 phút', value: simGoalsPer90, min: 0, max: 1.4, step: 0.05, set: setSimGoalsPer90, suffix: '' },
              { label: 'Kiến tạo / 90 phút', value: simAssistsPer90, min: 0, max: 1.0, step: 0.05, set: setSimAssistsPer90, suffix: '' },
              { label: 'Hiệu số đội / 90 phút', value: simPlusMinus, min: -1.0, max: 2.0, step: 0.1, set: setSimPlusMinus, suffix: '' },
              { label: 'Tổng quả tạt (Crosses)', value: simCrosses, min: 0, max: 140, step: 5, set: setSimCrosses, suffix: '' },
            ].map((s) => (
              <div key={s.label}>
                <div className="flex justify-between">
                  <span className="text-[#B8A9C9]">{s.label}</span>
                  <span className="font-mono tabular-nums text-[#F8F7FC]">
                    {s.value}
                    {s.suffix}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.value}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className="mt-1 w-full accent-[#00FF87]"
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Player Valuation Table */}
      <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
              Bảng Ước lượng Định giá Cầu thủ
            </h2>
            <p className="text-xs text-[#B8A9C9]">
              So sánh giá trị ETV thực tế trong dataset với giá trị ước lượng từ mô hình
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#382054] text-[#B8A9C9]">
                <th className="py-2.5 pr-4 font-medium">Cầu thủ</th>
                <th className="px-3 py-2.5 font-medium">CLB / Vị trí</th>
                <th className="px-3 py-2.5 text-right font-medium">Tuổi</th>
                <th className="px-3 py-2.5 text-right font-medium">ETV thực tế</th>
                <th className="px-3 py-2.5 text-right font-medium">Giá trị ước tính</th>
                <th className="px-3 py-2.5 text-right font-medium">Chênh lệch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#382054]/60">
              {sortedPredictions.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => applyPlayerPreset(row.id)}
                  className="cursor-pointer transition-colors hover:bg-[#27133D]"
                >
                  <td className="py-2.5 pr-4 font-semibold text-[#F8F7FC]">{row.playerName}</td>
                  <td className="px-3 py-2.5 text-[#B8A9C9]">
                    {row.club} · {row.position}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#F8F7FC]">
                    {row.age ?? '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#B8A9C9]">
                    {row.actualEtv ? formatEuroShort(row.actualEtv) : 'N/a'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#00FF87]">
                    {formatEuroShort(row.estimatedEtv)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                      row.delta === null
                        ? 'text-[#B8A9C9]'
                        : row.delta >= 0
                        ? 'text-[#00FF87]'
                        : 'text-[#FF2882]'
                    }`}
                  >
                    {row.delta === null
                      ? '—'
                      : `${row.delta >= 0 ? '+' : '-'}${formatEuroShort(Math.abs(row.delta))}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
