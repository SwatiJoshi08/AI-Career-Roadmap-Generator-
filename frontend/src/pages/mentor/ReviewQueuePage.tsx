import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { mentorApi } from '../../features/acrg/api/mentor.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EvidencePreview } from '../../components/ui/EvidencePreview';
import { Search } from 'lucide-react';

const TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'changes_requested', label: 'Changes Requested' },
  { key: 'all', label: 'All' },
];

export const ReviewQueuePage: React.FC = () => {
  const navigate = useNavigate();
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['mentorQueue', status, search, page],
    queryFn: () => mentorApi.getQueue({ status, search, page, limit: 12 }),
  });

  const items = data?.data || [];
  const meta = data?.meta || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Review Queue</h1>
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by student email..."
            className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setStatus(tab.key);
              setPage(1);
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              status === tab.key
                ? 'bg-blue-600 text-white'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading && <LoadingSkeleton className="h-64" />}
      {isError && (
        <ErrorAlert
          message={(error as any)?.message || 'Failed to load review queue'}
          onRetry={refetch}
        />
      )}

      {!isLoading && !isError && items.length === 0 && (
        <EmptyState title="No updates found" description="No student progress updates match this filter." />
      )}

      {!isLoading && !isError && items.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item: any) => (
            <div
              key={item._id}
              onClick={() => navigate(`/mentor/review/${item._id}`)}
              className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow cursor-pointer space-y-3"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <p className="font-semibold text-gray-900">{item.student?.email || item.userId?.email}</p>
                  <p className="text-xs text-gray-500">
                    {item.milestoneId?.title || 'General Progress Update'}
                  </p>
                </div>
                <Badge status={item.reviewStatus || 'pending'} />
              </div>

              {item.roadmapId && (
                <div>
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>{item.roadmapId.title}</span>
                    <span>{item.roadmapId.completionPercentage ?? 0}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                    <div
                      className="bg-blue-600 h-1.5 rounded-full"
                      style={{ width: `${item.roadmapId.completionPercentage ?? 0}%` }}
                    />
                  </div>
                </div>
              )}

              {item.note && (
                <p className="text-sm text-gray-700 line-clamp-2">{item.note}</p>
              )}

              <div className="flex justify-between items-center text-xs text-gray-400 pt-1">
                <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                <EvidencePreview
                  evidenceUrl={item.evidenceUrl}
                  fileName={item.fileName}
                  fileSize={item.fileSize}
                  resourceType={item.resourceType}
                  compact
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {(meta.totalPages || 1) > 1 && (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-sm text-gray-600 self-center">
            Page {page} of {meta.totalPages}
          </span>
          <Button variant="ghost" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
};
