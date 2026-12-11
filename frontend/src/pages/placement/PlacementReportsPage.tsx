import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { placementApi } from '../../features/acrg/api/placement.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../lib/ToastContext';

const ALL_COLUMNS = [
  { key: 'studentId', label: 'Student ID' },
  { key: 'displayName', label: 'Name' },
  { key: 'targetRole', label: 'Target Role' },
  { key: 'readinessScore', label: 'Readiness %' },
  { key: 'readinessBand', label: 'Readiness Band' },
  { key: 'roadmapStatus', label: 'Roadmap Status' },
  { key: 'roadmapCompletion', label: 'Roadmap %' },
  { key: 'skillCount', label: 'Skills' },
  { key: 'evidenceCount', label: 'Evidence' },
  { key: 'mentorApprovalStatus', label: 'Mentor Status' },
];

export const PlacementReportsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [selectedCols, setSelectedCols] = useState<string[]>(ALL_COLUMNS.map((c) => c.key));
  const [anonymized, setAnonymized] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [lastExportId, setLastExportId] = useState<string | null>(null);

  const [shareModalReportId, setShareModalReportId] = useState<string | null>(null);
  const [expiresInHours, setExpiresInHours] = useState<number>(24);
  const [sharedWithEmail, setSharedWithEmail] = useState('');
  const [createdShare, setCreatedShare] = useState<{ token: string; expiresAt: string } | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['placementReports'],
    queryFn: placementApi.getReports,
  });

  const { data: usersData } = useQuery({
    queryKey: ['placementAuthorizedUsers'],
    queryFn: placementApi.getAuthorizedUsers,
    enabled: !!shareModalReportId,
  });

  const reports = data?.data || [];
  const authorizedUsers = usersData?.data || [];

  const toggleColumn = (key: string) => {
    setSelectedCols((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      const res = await placementApi.exportReport(
        { format: 'csv', anonymized, columns: selectedCols },
        idempotencyKey
      );
      setLastExportId(res.data?._id || null);
      showToast('Report generated successfully', 'success');
      queryClient.invalidateQueries({ queryKey: ['placementReports'] });
    } catch (err: any) {
      showToast(err?.message || 'Failed to generate report', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDownload = async (id: string) => {
    try {
      const blob = await placementApi.downloadReport(id);
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `placement-report-${id}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast(err?.message || 'Download failed', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await placementApi.deleteReport(id);
      showToast('Report deleted', 'success');
      queryClient.invalidateQueries({ queryKey: ['placementReports'] });
    } catch (err: any) {
      showToast(err?.message || 'Delete failed', 'error');
    }
  };

  const handleCreateShare = async () => {
    if (!shareModalReportId) return;
    try {
      const res = await placementApi.shareReport({
        reportId: shareModalReportId,
        expiresInHours,
        sharedWithEmail: sharedWithEmail || undefined,
      });
      setCreatedShare({ token: res.data.token, expiresAt: res.data.expiresAt });
      showToast('Share link created', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Share failed', 'error');
    }
  };

  const handleRevokeShare = async () => {
    if (!createdShare) return;
    try {
      await placementApi.revokeShare(createdShare.token);
      setCreatedShare(null);
      showToast('Share link revoked', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Revoke failed', 'error');
    }
  };

  const shareUrl = createdShare
    ? `${window.location.origin}/api/v1/acrg/placement/reports/shared/${createdShare.token}`
    : '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Placement Reports</h1>
        <p className="text-sm text-gray-500 mt-1">
          Generate a CSV of student progress based on your current filters. Download it or share it with another authorized user.
        </p>
      </div>

      {/* 1. Generate report card */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4">
        <h2 className="text-base font-semibold text-gray-900">Generate Report (CSV)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-xs">
          {ALL_COLUMNS.map((col) => (
            <label key={col.key} className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedCols.includes(col.key)}
                onChange={() => toggleColumn(col.key)}
              />
              <span>{col.label}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={anonymized}
              onChange={(e) => setAnonymized(e.target.checked)}
            />
            <span>Anonymize student identities</span>
          </label>
          <div className="flex items-center gap-2">
            {lastExportId && (
              <Button variant="secondary" onClick={() => handleDownload(lastExportId)}>
                Download Latest
              </Button>
            )}
            <Button onClick={handleExport} isLoading={exporting}>
              Generate
            </Button>
          </div>
        </div>
      </div>

      {/* 2. Report history table */}
      {isLoading && <LoadingSkeleton className="h-48" />}
      {isError && (
        <ErrorAlert
          message={(error as any)?.message || 'Failed to load reports'}
          onRetry={refetch}
        />
      )}

      {!isLoading && !isError && reports.length === 0 && (
        <EmptyState title="No reports yet" description="Generate your first cohort report above." />
      )}

      {!isLoading && !isError && reports.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto shadow-sm">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Created</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Rows</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Format</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Status</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reports.map((r: any) => (
                <tr key={r._id}>
                  <td className="px-4 py-3 text-gray-700">{new Date(r.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3 text-gray-700">{r.rowCount}</td>
                  <td className="px-4 py-3 uppercase text-gray-700">{r.format}</td>
                  <td className="px-4 py-3"><Badge status={r.status} /></td>
                  <td className="px-4 py-3 flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => handleDownload(r._id)}>Download</Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShareModalReportId(r._id);
                        setCreatedShare(null);
                      }}
                    >
                      Share
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => handleDelete(r._id)}>Delete</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. Share Modal */}
      <Modal
        isOpen={!!shareModalReportId}
        onClose={() => setShareModalReportId(null)}
        title="Share Report"
      >
        <div className="space-y-4 pt-2 text-sm">
          <div>
            <label className="block font-medium text-gray-700 mb-1">Link Expiry</label>
            <select
              value={expiresInHours}
              onChange={(e) => setExpiresInHours(Number(e.target.value))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2"
            >
              <option value={24}>24 hours</option>
              <option value={168}>7 days</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-gray-700 mb-1">Share with authorized user (optional)</label>
            <select
              value={sharedWithEmail}
              onChange={(e) => setSharedWithEmail(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2"
            >
              <option value="">-- Any authorized mentor/officer --</option>
              {authorizedUsers.map((u: any) => (
                <option key={u._id} value={u.email}>
                  {u.email} ({u.role})
                </option>
              ))}
            </select>
          </div>
          <Button onClick={handleCreateShare}>Create Expiring Link</Button>

          {createdShare && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-2">
              <p className="text-xs text-gray-600">
                Expires: {new Date(createdShare.expiresAt).toLocaleString()} (authorized users only)
              </p>
              <input
                type="text"
                readOnly
                value={shareUrl}
                className="w-full border rounded px-2 py-1 text-xs bg-white"
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(shareUrl);
                    showToast('Copied link', 'success');
                  }}
                >
                  Copy
                </Button>
                <Button size="sm" variant="danger" onClick={handleRevokeShare}>
                  Revoke
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
