import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { useDataset } from '../context/DatasetContext';
import { useAnalysis } from '../lib/analysisClient';
import { AnalysisStatus } from './AnalysisStatus';
import { exportRecordsToCsv } from '../lib/datasetParser';
import type { ClusterPoint, ClusteringResult } from '../types/dataset';
import { Pca3DCanvas } from './Pca3DCanvas';

const CLUSTER_COLORS = [
  '#00FF87',
  '#FF2882',
  '#04F5FF',
  '#FFB800',
  '#A855F7',
  '#38BDF8',
  '#FB7185',
  '#34D399',
  '#FACC15',
  '#C084FC',
  '#F97316',
  '#60A5FA',
  '#D9F99D',
  '#FBCFE8',
  '#C4B5A5',
];

export const ClusteringPcaView: React.FC = () => {
  const { players, showToast } = useDataset();

  const [requestedK, setRequestedK] = useState<number | undefined>(undefined);
  const [pcaMode, setPcaMode] = useState<'2d' | '3d'>('2d');
  const [inspectedPoint, setSelectedPoint] = useState<ClusterPoint | null>(null);

  const payload = useMemo(() => ({ players, k: requestedK }), [players, requestedK]);
  const { data: result, error, retry } = useAnalysis<ClusteringResult>('clustering', payload);
  const pointsByCluster = useMemo(() => {
    const map = new Map<number, ClusterPoint[]>();
    if (!result?.ready) return map;
    for (const pt of result.points) {
      const list = map.get(pt.cluster) ?? [];
      list.push(pt);
      map.set(pt.cluster, list);
    }
    return map;
  }, [result]);

  if (!result) return <AnalysisStatus error={error} retry={retry} />;
  const handleExportClusters = () => {
    if (!result.ready) return;
    exportRecordsToCsv(
      result.points.map((pt) => ({
        player_name: pt.playerName,
        club: pt.club,
        position: pt.position,
        cluster: pt.cluster,
        pc1: pt.pc1,
        pc2: pt.pc2,
        pc3: pt.pc3,
      })),
      `player_clusters_k${result.activeK}`
    );
    showToast(`Đã xuất kết quả phân cụm K=${result.activeK} ra tệp CSV.`, 'success');
  };

  if (!result.ready) {
    return (
      <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-10 text-center">
        <h2 className="font-broadcast text-3xl font-bold text-[#F8F7FC]">Chưa đủ dữ liệu phân cụm</h2>
        <p className="mt-2 text-sm text-[#B8A9C9]">{result.reason}</p>
      </div>
    );
  }

  const selectedPoint = result.points.find((point) => point.id === inspectedPoint?.id);
  const has3d = result.usedFeatures.length >= 3;
  const activeMode = has3d ? pcaMode : '2d';
  const totalVar2D = Number((result.explainedVariance[0] + result.explainedVariance[1]).toFixed(1));
  const totalVar3D = Number(
    (result.explainedVariance[0] + result.explainedVariance[1] + result.explainedVariance[2]).toFixed(1)
  );

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#382054] bg-[#1E0D30] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-[#B8A9C9]">Số cụm K-Means (K):</span>
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#382054] bg-[#140821] p-1">
            {result.kRange.map((entry) => {
              const isActive = entry.k === result.activeK;
              const isOpt = entry.k === result.optimalK;
              return (
                <button
                  key={entry.k}
                  onClick={() => setRequestedK(entry.k)}
                  className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#00FF87] font-semibold text-[#140821]'
                      : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
                  }`}
                >
                  K={entry.k}
                  {isOpt ? ' ★' : ''}
                </button>
              );
            })}
          </div>
          <span className="text-xs text-[#B8A9C9]">
            Gợi ý tối ưu theo Silhouette: <strong className="font-mono text-[#00FF87]">K={result.optimalK}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-lg border border-[#382054] bg-[#140821] p-1">
            <button
              onClick={() => setPcaMode('2d')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeMode === '2d'
                  ? 'bg-[#27133D] text-[#00FF87]'
                  : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
              }`}
            >
              PCA 2D
            </button>
            <button
              onClick={() => setPcaMode('3d')}
              disabled={!has3d}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeMode === '3d'
                  ? 'bg-[#27133D] text-[#00FF87]'
                  : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
              }`}
            >
              PCA 3D Tương tác
            </button>
          </div>

          <button
            onClick={handleExportClusters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs font-medium text-[#F8F7FC] hover:border-[#00FF87] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#00FF87]" />
            Xuất CSV
          </button>
        </div>
      </div>

      {/* Main PCA Viewport + Selected Player Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6 lg:col-span-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
            <div>
              <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
                {activeMode === '2d' ? 'Bản đồ Phân cụm PCA 2D' : 'Không gian Phân cụm PCA 3D'}
              </h2>
              <p className="text-xs text-[#B8A9C9]">
                Tính trực tiếp trên {result.usedFeatures.length} đặc trưng chuẩn hoá Z-score · Phương sai giải thích:{' '}
                <strong className="font-mono text-[#00FF87]">
                  {activeMode === '2d' ? `${totalVar2D}%` : `${totalVar3D}%`}
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#B8A9C9]">
              {result.profiles.map((prof) => (
                <span key={prof.cluster} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: CLUSTER_COLORS[prof.cluster % CLUSTER_COLORS.length] }}
                  />
                  Cụm {prof.cluster} ({prof.count})
                </span>
              ))}
            </div>
          </div>

          {activeMode === '2d' ? (
            <div className="h-[400px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 20, bottom: 20, left: 0 }}>
                  <CartesianGrid stroke="#382054" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="pc1"
                    name="PC1"
                    tick={{ fill: '#B8A9C9', fontSize: 11 }}
                    axisLine={{ stroke: '#382054' }}
                    label={{
                      value: `PC1 (${result.explainedVariance[0]}% phương sai)`,
                      position: 'insideBottom',
                      offset: -10,
                      fill: '#B8A9C9',
                      fontSize: 11,
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="pc2"
                    name="PC2"
                    tick={{ fill: '#B8A9C9', fontSize: 11 }}
                    axisLine={{ stroke: '#382054' }}
                    label={{
                      value: `PC2 (${result.explainedVariance[1]}%)`,
                      angle: -90,
                      position: 'insideLeft',
                      fill: '#B8A9C9',
                      fontSize: 11,
                    }}
                  />
                  <ZAxis range={[90, 90]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: '#B8A9C9' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as ClusterPoint;
                      return (
                        <div className="rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs">
                          <div className="font-semibold text-[#F8F7FC]">{pt.playerName}</div>
                          <div className="text-[#B8A9C9]">
                            {pt.club} · {pt.position} · Cụm {pt.cluster}
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-[#00FF87]">
                            {pt.goals} bàn · {pt.assists} KT · {pt.minutes} phút
                          </div>
                        </div>
                      );
                    }}
                  />
                  {Array.from(pointsByCluster.entries()).map(([clusterId, pts]) => (
                    <Scatter
                      key={clusterId}
                      name={`Cụm ${clusterId}`}
                      data={pts}
                      fill={CLUSTER_COLORS[clusterId % CLUSTER_COLORS.length]}
                      onClick={(node) => {
                        if (node) setSelectedPoint(node as unknown as ClusterPoint);
                      }}
                    />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Pca3DCanvas
              points={result.points}
              explainedVariance={result.explainedVariance}
              colors={CLUSTER_COLORS}
              selectedId={selectedPoint?.id ?? null}
              onSelectPoint={(pt) => setSelectedPoint(pt)}
            />
          )}
        </section>

        {/* Elbow & Silhouette Diagnostics */}
        <div className="flex flex-col gap-6 lg:col-span-4">
          <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
            <h3 className="font-broadcast text-xl font-bold text-[#F8F7FC]">
              Đường cong Elbow (Inertia)
            </h3>
            <p className="text-[11px] text-[#B8A9C9]">Độ nén nội cụm theo từng giá trị K</p>
            <div className="mt-3 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.kRange} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#382054" strokeDasharray="3 3" />
                  <XAxis dataKey="k" tick={{ fill: '#B8A9C9', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#B8A9C9', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#140821',
                      border: '1px solid #382054',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine x={result.activeK} stroke="#00FF87" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="inertia" stroke="#04F5FF" strokeWidth={2} dot={{ r: 3.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
            <h3 className="font-broadcast text-xl font-bold text-[#F8F7FC]">
              Điểm Silhouette theo K
            </h3>
            <p className="text-[11px] text-[#B8A9C9]">Càng gần 1.0 cấu trúc tách cụm càng rõ nét</p>
            <div className="mt-3 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.kRange} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#382054" strokeDasharray="3 3" />
                  <XAxis dataKey="k" tick={{ fill: '#B8A9C9', fontSize: 11 }} />
                  <YAxis domain={[0, 'auto']} tick={{ fill: '#B8A9C9', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#140821',
                      border: '1px solid #382054',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <ReferenceLine x={result.activeK} stroke="#00FF87" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="silhouette" stroke="#FF2882" strokeWidth={2} dot={{ r: 3.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Selected point quick readout if clicked */}
      {selectedPoint && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#00FF87]/40 bg-[#1E0D30] px-5 py-3 text-xs">
          <div>
            <span className="font-semibold text-[#F8F7FC]">{selectedPoint.playerName}</span>
            <span className="text-[#B8A9C9]">
              {' '}· {selectedPoint.club} · {selectedPoint.position} · Thuộc Cụm {selectedPoint.cluster}
            </span>
          </div>
          <div className="font-mono tabular-nums text-[#00FF87]">
            {selectedPoint.goals} bàn · {selectedPoint.assists} kiến tạo · {selectedPoint.minutes} phút · PC({selectedPoint.pc1}, {selectedPoint.pc2}, {selectedPoint.pc3})
          </div>
        </div>
      )}

      {/* Dynamic Cluster Profile Breakdown */}
      <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6">
        <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
          Hồ sơ Đặc trưng từng Cụm (Diễn giải tự động theo dữ liệu thực)
        </h2>
        <p className="mt-1 text-xs text-[#B8A9C9]">
          Nhãn phân loại được suy luận động từ vị trí chủ đạo, số phút thi đấu và đóng góp tấn công/phòng ngự trung bình của cụm
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#382054] text-[#B8A9C9]">
                <th className="py-2.5 pr-4 font-medium">Cụm</th>
                <th className="px-3 py-2.5 font-medium">Nhãn đặc trưng</th>
                <th className="px-3 py-2.5 text-right font-medium">Số lượng</th>
                <th className="px-3 py-2.5 font-medium">Vị trí chính</th>
                <th className="px-3 py-2.5 text-right font-medium">Tuổi TB</th>
                <th className="px-3 py-2.5 text-right font-medium">Phút TB</th>
                <th className="px-3 py-2.5 text-right font-medium">Bàn TB</th>
                <th className="px-3 py-2.5 text-right font-medium">KT TB</th>
                <th className="px-3 py-2.5 font-medium">Cầu thủ tiêu biểu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#382054]/60">
              {result.profiles.map((prof) => (
                <tr key={prof.cluster} className="hover:bg-[#27133D]">
                  <td className="py-3 pr-4 font-mono font-semibold text-[#F8F7FC]">
                    <span
                      className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle"
                      style={{ backgroundColor: CLUSTER_COLORS[prof.cluster % CLUSTER_COLORS.length] }}
                    />
                    Cụm {prof.cluster}
                  </td>
                  <td className="px-3 py-3 font-medium text-[#F8F7FC]">{prof.label}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#00FF87]">
                    {prof.count}
                  </td>
                  <td className="px-3 py-3 font-mono text-[#B8A9C9]">{prof.dominantPosition}</td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#F8F7FC]">
                    {prof.avgAge ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#F8F7FC]">
                    {prof.avgMinutes?.toLocaleString('en-US') ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#00FF87]">
                    {prof.avgGoals}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-[#04F5FF]">
                    {prof.avgAssists}
                  </td>
                  <td className="px-3 py-3 text-[#B8A9C9]">{prof.topPlayers.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
