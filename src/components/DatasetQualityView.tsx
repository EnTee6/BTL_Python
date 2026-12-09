import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  History,
  Info,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { useDataset } from '../context/DatasetContext';
import { exportRecordsToCsv } from '../lib/datasetParser';

export const DatasetQualityView: React.FC<{ onOpenImport: () => void }> = ({ onOpenImport }) => {
  const { players, qualityReport, history, resetDataset, showToast } = useDataset();
  const [colFilter, setColFilter] = useState<'all' | 'missing' | 'complete'>('all');

  const filteredColumns = useMemo(() => {
    return qualityReport.columnStats.filter((c) => {
      if (colFilter === 'missing') return c.missingCount > 0;
      if (colFilter === 'complete') return c.missingCount === 0;
      return true;
    });
  }, [qualityReport.columnStats, colFilter]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(players, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'epl_normalized_dataset.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Đã tải xuống dataset chuẩn hoá (${players.length} cầu thủ, JSON).`, 'success');
  };

  const handleExportCsv = () => {
    exportRecordsToCsv(players, 'epl_normalized_dataset.csv');
    showToast(`Đã tải xuống dataset chuẩn hoá (${players.length} cầu thủ, CSV).`, 'success');
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const modeLabel = (mode: 'initial' | 'merge' | 'replace' | 'reset') => {
    switch (mode) {
      case 'initial':
        return 'Khởi tạo DB';
      case 'merge':
        return 'Trộn thêm';
      case 'replace':
        return 'Thay thế';
      case 'reset':
        return 'Khôi phục gốc';
    }
  };

  return (
    <div className="space-y-6">
      {/* Data Health KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Độ hoàn thiện chỉ số cốt lõi</div>
          <div className="mt-2 font-broadcast text-4xl font-bold tabular-nums text-[#00FF87]">
            {qualityReport.coreCompletenessPct}%
          </div>
          <div className="mt-2 text-xs text-[#B8A9C9]">
            Toàn bộ (gồm cột thủ môn & ETV): {qualityReport.overallCompletenessPct}%
          </div>
        </div>

        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Độ phủ Câu lạc bộ EPL</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-broadcast text-4xl font-bold tabular-nums text-[#F8F7FC]">
              {qualityReport.totalClubs}
            </span>
            <span className="font-mono text-sm text-[#B8A9C9]">/ 20 CLB</span>
          </div>
          <div className="mt-2 truncate text-xs text-[#B8A9C9]">
            {qualityReport.clubs.join(', ') || 'Chưa có CLB'}
          </div>
        </div>

        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Độ phủ nhãn Giá chuyển nhượng</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span
              className={`font-broadcast text-4xl font-bold tabular-nums ${
                qualityReport.validEtvCount === 0 ? 'text-[#FF2882]' : 'text-[#00FF87]'
              }`}
            >
              {qualityReport.validEtvCount}
            </span>
            <span className="font-mono text-sm text-[#B8A9C9]">/ {qualityReport.totalPlayers}</span>
          </div>
          <div className="mt-2 text-xs text-[#B8A9C9]">
            Thiếu ETV: {qualityReport.missingEtvCount} cầu thủ
          </div>
        </div>

        <div className="rounded-xl border border-[#382054] bg-[#1E0D30] p-5">
          <div className="text-xs font-medium text-[#B8A9C9]">Trùng lặp & Toàn vẹn Schema</div>
          <div className="mt-2 font-broadcast text-4xl font-bold tabular-nums text-[#04F5FF]">
            {qualityReport.duplicateKeys.length}
          </div>
          <div className="mt-2 text-xs text-[#B8A9C9]">
            bản ghi trùng · {qualityReport.totalMetricColumns} chỉ số đã chuẩn hoá
          </div>
        </div>
      </div>

      {/* Quick Dataset Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#382054] bg-[#1E0D30] p-4">
        <div className="text-xs text-[#B8A9C9]">
          Quản trị vòng đời tập dữ liệu — mọi thay đổi tự động đồng bộ sang toàn bộ 4 phân hệ phân tích.
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87] px-3.5 py-2 text-xs font-semibold text-[#140821] hover:opacity-90 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Nhập CSV / JSON
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs font-medium text-[#F8F7FC] hover:border-[#00FF87] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#00FF87]" />
            Xuất CSV chuẩn
          </button>
          <button
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs font-medium text-[#F8F7FC] hover:border-[#00FF87] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#04F5FF]" />
            Xuất JSON chuẩn
          </button>
          <button
            onClick={resetDataset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] bg-[#140821] px-3 py-2 text-xs font-medium text-[#B8A9C9] hover:border-[#FF2882] hover:text-[#F8F7FC] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Khôi phục bản gốc
          </button>
        </div>
      </div>

      {/* Diagnostics & Warnings + Update History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Diagnostics */}
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6 lg:col-span-6">
          <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
            Chẩn đoán Chất lượng Dữ liệu
          </h2>
          <p className="mt-1 text-xs text-[#B8A9C9]">
            Các phát hiện tự động về thiếu trường, độ phủ giải đấu và độ sạch của tập dữ liệu
          </p>

          <div className="mt-4 space-y-3">
            {qualityReport.warnings.length === 0 ? (
              <div className="flex items-center gap-3 rounded-lg border border-[#382054] bg-[#140821] p-4 text-xs text-[#00FF87]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Dataset đạt độ hoàn thiện cao, không phát hiện cảnh báo nghiêm trọng.</span>
              </div>
            ) : (
              qualityReport.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 rounded-lg border border-[#382054] bg-[#140821] p-4"
                >
                  {w.severity === 'critical' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF2882]" />
                  ) : w.severity === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB800]" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#04F5FF]" />
                  )}
                  <div>
                    <div className="text-xs font-semibold text-[#F8F7FC]">{w.title}</div>
                    <p className="mt-1 text-xs leading-relaxed text-[#B8A9C9]">{w.detail}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Update History Log */}
        <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
                Lịch sử Cập nhật Dataset
              </h2>
              <p className="mt-1 text-xs text-[#B8A9C9]">
                Theo dõi toàn bộ các phiên khởi tạo, trộn dữ liệu và thay thế nguồn
              </p>
            </div>
            <History className="h-5 w-5 text-[#B8A9C9]" />
          </div>

          <div className="mt-4 max-h-80 space-y-3 overflow-y-auto pr-1">
            {history.map((snap) => (
              <div
                key={snap.id}
                className="rounded-lg border border-[#382054] bg-[#140821] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#F8F7FC]">{snap.sourceName}</span>
                  <span className="font-mono text-[11px] text-[#B8A9C9]">
                    {modeLabel(snap.mode)} · {formatTimestamp(snap.timestamp)}
                  </span>
                </div>
                <p className="mt-1 text-[#B8A9C9]">{snap.notes}</p>
                <div className="mt-2 font-mono text-[11px] tabular-nums text-[#00FF87]">
                  {snap.playersBefore} → {snap.playersAfter} cầu thủ · {snap.clubsCount} CLB · ETV hợp lệ: {snap.validEtvCount} · Hoàn thiện: {snap.completenessPct}%
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Per-Column Completeness Audit Table */}
      <section className="rounded-xl border border-[#382054] bg-[#1E0D30] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
              Kiểm toán Độ đầy đủ theo từng Cột ({filteredColumns.length})
            </h2>
            <p className="text-xs text-[#B8A9C9]">
              Theo dõi tỷ lệ bản ghi có giá trị hợp lệ so với N/a trên từng thuộc tính của schema
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#382054] bg-[#140821] p-1">
            {[
              { id: 'all', label: 'Tất cả cột' },
              { id: 'missing', label: 'Có giá trị thiếu' },
              { id: 'complete', label: 'Đầy đủ 100%' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setColFilter(tab.id as 'all' | 'missing' | 'complete')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  colFilter === tab.id
                    ? 'bg-[#27133D] text-[#00FF87]'
                    : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#382054] text-[#B8A9C9]">
                <th className="py-2.5 pr-4 font-medium">Tên cột chuẩn hoá</th>
                <th className="px-3 py-2.5 font-medium">Mô tả chỉ số</th>
                <th className="px-3 py-2.5 font-medium">Nhóm</th>
                <th className="px-3 py-2.5 text-right font-medium">Hợp lệ</th>
                <th className="px-3 py-2.5 text-right font-medium">Thiếu (N/a)</th>
                <th className="px-3 py-2.5 font-medium w-48">Tỷ lệ hoàn thiện</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#382054]/60">
              {filteredColumns.map((col) => (
                <tr key={col.column} className="hover:bg-[#27133D]">
                  <td className="py-2.5 pr-4 font-mono text-[#04F5FF]">{col.column}</td>
                  <td className="px-3 py-2.5 text-[#F8F7FC]">{col.label}</td>
                  <td className="px-3 py-2.5 text-[#B8A9C9]">{col.category}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#00FF87]">
                    {col.validCount}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                      col.missingCount > 0 ? 'text-[#FF2882]' : 'text-[#B8A9C9]'
                    }`}
                  >
                    {col.missingCount}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#140821]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${col.completenessPct}%`,
                            backgroundColor:
                              col.completenessPct >= 85
                                ? '#00FF87'
                                : col.completenessPct >= 40
                                ? '#FFB800'
                                : '#FF2882',
                          }}
                        />
                      </div>
                      <span className="w-12 text-right font-mono tabular-nums text-[#F8F7FC]">
                        {col.completenessPct}%
                      </span>
                    </div>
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
