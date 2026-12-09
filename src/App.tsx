import React, { useState } from 'react';
import {
  BarChart3,
  Database,
  Menu,
  Network,
  TrendingUp,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { DatasetProvider, useDataset } from './context/DatasetContext';
import { PlayerExplorerView } from './components/PlayerExplorerView';
import { TeamStatsView } from './components/TeamStatsView';
import { ValuationView } from './components/ValuationView';
import { ClusteringPcaView } from './components/ClusteringPcaView';
import { DatasetQualityView } from './components/DatasetQualityView';
import { ImportModal } from './components/ImportModal';

type TabId = 'players' | 'teams' | 'valuation' | 'clustering' | 'quality';

const NAV_ITEMS: { id: TabId; label: string; title: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'players', label: 'Tra cứu & So sánh', title: 'Tra cứu & So sánh Cầu thủ', icon: Users },
  { id: 'teams', label: 'Thống kê Đội bóng', title: 'Thống kê Mô tả & Xếp hạng CLB', icon: BarChart3 },
  { id: 'valuation', label: 'Định giá & Trọng số', title: 'Định giá Chuyển nhượng & Feature Importance', icon: TrendingUp },
  { id: 'clustering', label: 'Phân cụm & PCA', title: 'Phân cụm K-Means & Không gian PCA 2D/3D', icon: Network },
  { id: 'quality', label: 'Chất lượng & Dữ liệu', title: 'Kiểm toán Dataset & Lịch sử Cập nhật', icon: Database },
];

const AppShell: React.FC = () => {
  const { qualityReport, toast, dismissToast } = useDataset();
  const [activeTab, setActiveTab] = useState<TabId>('players');
  const [importOpen, setImportOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-[#140821] text-[#F8F7FC]">
      {/* Desktop Sidebar (248px Workspace Canvas) */}
      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-[#382054] bg-[#1A0A2B] lg:flex">
        <div className="flex h-16 items-center border-b border-[#382054] px-6">
          <span className="font-broadcast text-2xl font-bold tracking-wide text-[#F8F7FC] whitespace-nowrap">
            EPL <span className="text-[#00FF87]">ANALYTICS</span>
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Điều hướng chính">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#27133D] text-[#00FF87]'
                    : 'text-[#B8A9C9] hover:bg-[#221036] hover:text-[#F8F7FC]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#00FF87]' : 'text-[#B8A9C9]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#382054] p-4 text-xs text-[#B8A9C9]">
          <div className="font-medium text-[#F8F7FC]">Ngoại Hạng Anh 2024–25</div>
          <div className="mt-1 font-mono tabular-nums">
            {qualityReport.totalPlayers} cầu thủ · {qualityReport.totalClubs}/20 CLB
          </div>
          <div className="mt-0.5 font-mono tabular-nums">
            Hoàn thiện cốt lõi: {qualityReport.coreCompletenessPct}%
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/70 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="flex w-64 flex-col border-r border-[#382054] bg-[#1A0A2B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between border-b border-[#382054] px-5">
              <span className="font-broadcast text-2xl font-bold text-[#F8F7FC]">
                EPL <span className="text-[#00FF87]">ANALYTICS</span>
              </span>
              <button
                onClick={() => setMobileNavOpen(false)}
                aria-label="Đóng menu"
                className="rounded-lg p-1.5 text-[#B8A9C9] hover:text-[#F8F7FC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#27133D] text-[#00FF87]'
                        : 'text-[#B8A9C9] hover:bg-[#221036] hover:text-[#F8F7FC]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumb Left — Primary Action Right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#382054] bg-[#140821]/95 px-4 backdrop-blur-sm sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Mở menu điều hướng"
              className="rounded-lg border border-[#382054] p-2 text-[#B8A9C9] hover:text-[#F8F7FC] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-[#B8A9C9] sm:inline whitespace-nowrap">
                Ngoại Hạng Anh 2024–25
              </span>
              <span className="hidden text-[#382054] sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-broadcast text-xl font-bold text-[#F8F7FC] sm:text-2xl">
                {currentNav.title}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#00FF87] px-4 py-2 text-xs font-semibold text-[#140821] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Nhập CSV / JSON
          </button>
        </header>

        {/* Workspace Viewport */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-8">
          {activeTab === 'players' && <PlayerExplorerView onOpenImport={() => setImportOpen(true)} />}
          {activeTab === 'teams' && <TeamStatsView onOpenImport={() => setImportOpen(true)} />}
          {activeTab === 'valuation' && <ValuationView onOpenImport={() => setImportOpen(true)} />}
          {activeTab === 'clustering' && <ClusteringPcaView />}
          {activeTab === 'quality' && <DatasetQualityView onOpenImport={() => setImportOpen(true)} />}
        </main>
      </div>

      {/* Dataset Importer Modal */}
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex max-w-md items-center gap-3 rounded-lg border border-[#382054] bg-[#1E0D30] px-4 py-3 text-xs text-[#F8F7FC] shadow-2xl"
        >
          <span
            className={`font-semibold ${
              toast.tone === 'error'
                ? 'text-[#FF2882]'
                : toast.tone === 'info'
                ? 'text-[#04F5FF]'
                : 'text-[#00FF87]'
            }`}
          >
            {toast.tone === 'error' ? 'Lỗi' : toast.tone === 'info' ? 'Thông báo' : 'Hoàn tất'}
          </span>
          <span className="text-[#B8A9C9]">·</span>
          <span className="flex-1">{toast.message}</span>
          <button
            onClick={dismissToast}
            aria-label="Đóng thông báo"
            className="text-[#B8A9C9] hover:text-[#F8F7FC]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <DatasetProvider>
      <AppShell />
    </DatasetProvider>
  );
}
