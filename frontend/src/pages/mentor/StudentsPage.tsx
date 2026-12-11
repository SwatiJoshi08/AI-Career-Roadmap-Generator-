import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { mentorApi } from '../../features/acrg/api/mentor.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { Search } from 'lucide-react';

export const StudentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['mentorStudents', search, page],
    queryFn: () => mentorApi.getStudents({ search, page, limit: 20 }),
  });

  const students = data?.data || [];
  const meta = data?.meta || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900">My Students</h1>
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search students..."
            className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {isLoading && <LoadingSkeleton className="h-64" />}
      {isError && (
        <ErrorAlert
          message={(error as any)?.message || 'Failed to load students'}
          onRetry={refetch}
        />
      )}

      {!isLoading && !isError && students.length === 0 && (
        <EmptyState title="No students found" description="No students match your search." />
      )}

      {!isLoading && !isError && students.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Student</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Target Role</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Active Roadmap</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Progress</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Pending</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {students.map((s: any) => (
                <tr
                  key={s._id}
                  onClick={() => navigate(`/mentor/students/${s._id}`)}
                  className="hover:bg-gray-50 cursor-pointer"
                >
                  <td className="px-4 py-3 font-medium text-blue-600">{s.email}</td>
                  <td className="px-4 py-3 text-gray-700">{s.targetRole || '—'}</td>
                  <td className="px-4 py-3 text-gray-700">{s.activeRoadmapTitle || '—'}</td>
                  <td className="px-4 py-3 text-gray-700">{s.completionPercentage ?? 0}%</td>
                  <td className="px-4 py-3 text-gray-700">{s.pendingUpdatesCount ?? 0}</td>
                  <td className="px-4 py-3 text-gray-500">
                    {s.lastActivityDate ? new Date(s.lastActivityDate).toLocaleDateString() : '—'}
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
