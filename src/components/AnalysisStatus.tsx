export function AnalysisStatus({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <div role={error ? 'alert' : 'status'} className="rounded-xl border border-[#382054] bg-[#1E0D30] p-8 text-center text-sm">
      <p>{error ?? 'Đang tải kết quả phân tích…'}</p>
      {error && (
        <button type="button" onClick={retry} className="mt-3 rounded-lg border border-[#382054] px-3 py-2 text-[#00FF87]">
          Thử lại
        </button>
      )}
    </div>
  );
}
