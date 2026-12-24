import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useDataset } from '../context/DatasetContext';
import {
  exportRecordsToCsv,
  parseUploadedDataset,
  type ParsedImportPreview,
} from '../lib/datasetParser';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ open, onClose }) => {
  const { importPlayers } = useDataset();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [sourceName, setSourceName] = useState<string>('');
  const [preview, setPreview] = useState<ParsedImportPreview | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [rawText, setRawText] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  if (!open) return null;

  const previewError = preview?.error ?? (mode === 'replace' ? preview?.replaceError : undefined);

  const handleContent = (name: string, text: string) => {
    setSourceName(name);
    const parsed = parseUploadedDataset(name, text);
    setPreview(parsed);
  };

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      handleContent(file.name, String(reader.result ?? ''));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleDownloadTemplate = () => {
    exportRecordsToCsv(
      [
        {
          player_name: 'Bukayo Saka',
          club: 'Arsenal',
          position: 'FW,MF',
          nationality: 'ENG',
          age: 23,
          standard_games: 35,
          standard_games_starts: 34,
          standard_minutes: 2980,
          standard_goals: 16,
          standard_assists: 11,
          standard_goals_per90: 0.48,
          standard_assists_per90: 0.33,
          shooting_shots: 102,
          shooting_shots_on_target: 41,
          shooting_shots_on_target_pct: 40.2,
          playing_time_minutes_pct: 87.1,
          playing_time_plus_minus_per90: 1.05,
          misc_crosses: 118,
          misc_tackles_won: 24,
          misc_interceptions: 14,
          transfer_value: '€115.0M',
          etv_numeric: 115000000,
        },
      ],
      'epl_import_template.csv'
    );
  };

  const handleConfirm = () => {
    if (!preview || previewError || preview.validCount === 0) return;
    importPlayers(preview.records, mode, sourceName || 'Tệp nhập thủ công');
    setPreview(null);
    setRawText('');
    setSourceName('');
    onClose();
  };

  const resetAndClose = () => {
    setPreview(null);
    setRawText('');
    setSourceName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-[#382054] bg-[#140821] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#382054] pb-4">
          <div>
            <h2 className="font-broadcast text-3xl font-bold text-[#F8F7FC]">
              Nhập & Mở rộng Dataset (CSV / JSON)
            </h2>
            <p className="mt-1 text-xs text-[#B8A9C9]">
              Hỗ trợ trực tiếp tệp xuất từ scraper FBRef, FootballTransfers, hoặc bản sao lưu JSON/CSV chuẩn hoá
            </p>
          </div>
          <button
            onClick={resetAndClose}
            aria-label="Đóng hộp thoại nhập dữ liệu"
            className="rounded-lg border border-[#382054] p-2 text-[#B8A9C9] hover:border-[#00FF87] hover:text-[#F8F7FC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode selection & Template download */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-[#382054] bg-[#1E0D30] p-1">
            <button
              type="button"
              onClick={() => setMode('merge')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'merge'
                  ? 'bg-[#27133D] text-[#00FF87]'
                  : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
              }`}
            >
              Trộn thêm vào dataset (Merge)
            </button>
            <button
              type="button"
              onClick={() => setMode('replace')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'replace'
                  ? 'bg-[#27133D] text-[#FF2882]'
                  : 'text-[#B8A9C9] hover:text-[#F8F7FC]'
              }`}
            >
              Thay thế toàn bộ (Replace)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPasteMode((prev) => !prev)}
              className="rounded-lg border border-[#382054] px-3 py-1.5 text-xs text-[#B8A9C9] hover:border-[#00FF87] hover:text-[#F8F7FC] whitespace-nowrap"
            >
              {pasteMode ? 'Chọn tệp từ máy' : 'Dán nội dung CSV/JSON'}
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#382054] px-3 py-1.5 text-xs text-[#00FF87] hover:border-[#00FF87] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Tải mẫu CSV
            </button>
          </div>
        </div>

        {/* Dropzone or Paste Input */}
        {!pasteMode ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-[#00FF87] bg-[#1E0D30]'
                : 'border-[#382054] bg-[#1E0D30]/60 hover:border-[#00FF87]/60'
            }`}
          >
            <Upload className="h-8 w-8 text-[#00FF87]" />
            <p className="mt-3 text-sm font-medium text-[#F8F7FC]">
              Kéo thả tệp .CSV hoặc .JSON vào đây, hoặc bấm để chọn tệp
            </p>
            <p className="mt-1 text-xs text-[#B8A9C9]">
              Tự động chuẩn hoá tên cột (team → club, goals → standard_goals), xoá dấu phẩy số học và mã quốc tịch
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={7}
              placeholder='Dán nội dung CSV (có dòng tiêu đề) hoặc mảng JSON [{"player_name":"...", "club":"...", ...}]'
              className="w-full rounded-lg border border-[#382054] bg-[#1E0D30] p-3 font-mono text-xs text-[#F8F7FC] placeholder-[#B8A9C9]/50 focus:border-[#00FF87] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleContent('Dán trực tiếp (Clipboard)', rawText)}
              className="rounded-lg border border-[#382054] bg-[#27133D] px-3.5 py-2 text-xs font-medium text-[#00FF87] hover:border-[#00FF87]"
            >
              Kiểm tra & Xem trước dữ liệu
            </button>
          </div>
        )}

        {/* Validation Preview */}
        {preview && (
          <div className="mt-4 rounded-xl border border-[#382054] bg-[#1E0D30] p-4">
            {previewError ? (
              <div className="flex items-start gap-2.5 text-xs text-[#FF2882]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{previewError}</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#00FF87]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Hợp lệ: {preview.validCount} cầu thủ sẵn sàng nạp</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-[#B8A9C9]">
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    {sourceName}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-[#382054] pt-3 font-mono text-xs tabular-nums">
                  <div>
                    <div className="font-sans text-[11px] text-[#B8A9C9]">Số CLB phát hiện</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#F8F7FC]">
                      {preview.detectedClubs.length} CLB
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-[#B8A9C9]">Có nhãn ETV</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#00FF87]">
                      {preview.validEtvCount}/{preview.validCount}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-[#B8A9C9]">Dòng bỏ qua</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#B8A9C9]">
                      {preview.skippedCount}
                    </div>
                  </div>
                </div>

                {preview.detectedClubs.length > 0 && (
                  <div className="text-xs text-[#B8A9C9]">
                    CLB trong tệp:{' '}
                    <span className="text-[#F8F7FC]">
                      {preview.detectedClubs.slice(0, 8).join(', ')}
                      {preview.detectedClubs.length > 8 ? ` (+${preview.detectedClubs.length - 8} CLB khác)` : ''}
                    </span>
                  </div>
                )}

                {preview.mappedAliases.length > 0 && (
                  <div className="text-xs text-[#04F5FF]">
                    Tự động ánh xạ cột cũ:{' '}
                    {preview.mappedAliases.map((m) => `${m.from} → ${m.to}`).join(' · ')}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-6 flex items-center justify-end gap-3 border-t border-[#382054] pt-4">
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-lg border border-[#382054] px-4 py-2 text-xs font-medium text-[#B8A9C9] hover:text-[#F8F7FC]"
          >
            Huỷ bỏ
          </button>
          <button
            type="button"
            disabled={!preview || Boolean(previewError) || preview.validCount === 0}
            onClick={handleConfirm}
            className="rounded-lg bg-[#00FF87] px-5 py-2 text-xs font-semibold text-[#140821] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {mode === 'merge' ? 'Xác nhận Trộn dữ liệu' : 'Xác nhận Thay thế dataset'}
          </button>
        </div>
      </div>
    </div>
  );
};
