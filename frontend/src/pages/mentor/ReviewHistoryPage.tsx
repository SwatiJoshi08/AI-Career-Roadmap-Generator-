import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { mentorApi } from '../../features/acrg/api/mentor.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export const ReviewHistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['mentorHistory', page],
    queryFn: () => mentorApi.getHistory({ page, limit: 20 }),
  });

  const items = data?.data || [];
  const meta = data?.meta || {};

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Review History</h1>

      {isLoading && <LoadingSkeleton className="h-64" />}
      {isError && (
        <ErrorAlert
          message={(error as any)?.message || 'Failed to load review history'}
          onRetry={refetch}
        />
      )}

      {!isLoading && !isError && items.length === 0 && (
        <EmptyState title="No reviews yet" description="Updates you review will appear here." />
      )}

      {!isLoading && !isError && items.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Student</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Milestone</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Decision</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Feedback</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Reviewed At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item: any) => (
                <tr
                  key={item._id}
                  onClick={() => navigate(`/mentor/review/${item._id}`)}
                  className="hover:bg-gray-50 cursor-pointer"
                >
                  <td className="px-4 py-3 font-medium text-blue-600">{item.userId?.email}</td>
                  <td className="px-4 py-3 text-gray-700">{item.milestoneId?.title || '—'}</td>
                  <td className="px-4 py-3">
                    <Badge status={item.reviewStatus || 'approved'} />
                  </td>
                  <td className="px-4 py-3 text-gray-600 max-w-xs truncate">
                    {item.reviewFeedback || '—'}
                  </td>
                  <td className="px-4 py-3 text-gray-500">
                    {item.reviewedAt ? new Date(item.reviewedAt).toLocaleDateString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
