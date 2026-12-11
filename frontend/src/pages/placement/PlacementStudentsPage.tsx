import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { placementApi } from '../../features/acrg/api/placement.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Search } from 'lucide-react';

export const PlacementStudentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [readinessBand, setReadinessBand] = useState('all');
  const [roadmapStatus, setRoadmapStatus] = useState('all');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['placementStudents', search, readinessBand, roadmapStatus, page],
    queryFn: () =>
      placementApi.getStudents({
        search: search || undefined,
        readinessBand,
        roadmapStatus,
        page,
        limit: 15,
      }),
  });

  const students = data?.data || [];
  const meta = data?.meta || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Cohort Students (Read-Only)</h1>
        <div className="flex flex-wrap gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
            <input
              type="text"
              aria-label="Search students"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, role, or skill..."
              className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <select
            aria-label="Filter by readiness band"
            value={readinessBand}
            onChange={(e) => {
              setReadinessBand(e.target.value);
              setPage(1);
            }}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="all">All Readiness</option>
            <option value="ready">Ready (70+)</option>
            <option value="developing">Developing (40-69)</option>
            <option value="early">Early (&lt;40)</option>
          </select>
          <select
            aria-label="Filter by roadmap status"
            value={roadmapStatus}
            onChange={(e) => {
              setRoadmapStatus(e.target.value);
              setPage(1);
            }}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="all">All Roadmaps</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="completed">Completed</option>
          </select>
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
        <EmptyState title="No students found" description="Try adjusting your search or filters." />
      )}

      {!isLoading && !isError && students.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto shadow-sm">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Student</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Target Role</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Readiness</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Roadmap</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Evidence</th>
                <th className="px-4 py-3 text-left font-semibold text-gray-700">Mentor Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {students.map((s: any) => (
                <tr
                  key={s.studentId}
                  onClick={() => navigate(`/placement/students/${s.studentId}`)}
                  className="hover:bg-gray-50 cursor-pointer"
                >
                  <td className="px-4 py-3 font-medium text-blue-600">{s.displayName}</td>
                  <td className="px-4 py-3 text-gray-700">{s.targetRole}</td>
                  <td className="px-4 py-3 font-semibold text-gray-900">
                    {s.readinessScore}% ({s.readinessBand})
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {s.roadmapCompletion}% ({s.roadmapStatus})
                  </td>
                  <td className="px-4 py-3 text-gray-700">{s.evidenceCount}</td>
                  <td className="px-4 py-3">
                    <Badge status={s.mentorApprovalStatus || 'none'} />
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
