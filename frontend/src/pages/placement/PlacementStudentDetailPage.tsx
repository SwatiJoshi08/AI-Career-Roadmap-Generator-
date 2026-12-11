import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { placementApi } from '../../features/acrg/api/placement.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export const PlacementStudentDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['placementStudentDetail', id],
    queryFn: () => placementApi.getStudentDetail(id!),
    enabled: !!id,
  });

  if (isLoading) return <LoadingSkeleton className="h-64" />;
  if (isError) {
    return (
      <ErrorAlert
        message={(error as any)?.message || 'Failed to load student detail'}
        onRetry={refetch}
      />
    );
  }

  const d = data?.data || {};
  const readiness = d.readiness || {};

  return (
    <div className="space-y-6 max-w-4xl">
      <Button variant="ghost" onClick={() => navigate('/placement/students')}>
        &larr; Back to Students
      </Button>

      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm flex flex-wrap justify-between items-start gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{d.displayName}</h1>
          <p className="text-sm text-gray-500">
            Target Role: {d.profileSummary?.targetRole || 'Unassigned'} | Evidence Count: {d.evidenceCount ?? 0}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-indigo-600">{readiness.score ?? 0}%</p>
          <p className="text-xs text-gray-500 uppercase">{readiness.band || 'early'} readiness</p>
        </div>
      </div>

      {readiness.explanation && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 text-sm text-indigo-900">
          <strong>Readiness Breakdown:</strong> {readiness.explanation}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-2">
          <h2 className="font-semibold text-gray-900">Skills ({(d.skills || []).length})</h2>
          {(d.skills || []).length === 0 ? (
            <p className="text-sm text-gray-500">No skills recorded.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {(d.skills || []).map((s: any) => (
                <li key={s._id} className="flex justify-between">
                  <span>{s.name}</span>
                  <span className="text-xs text-gray-500">{s.proficiencyLevel}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-2">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-gray-900">Roadmap Progress</h2>
            <Badge status={d.mentorApprovalStatus || 'none'} />
          </div>
          {d.roadmap ? (
            <div className="space-y-2 text-sm">
              <p className="font-medium text-gray-800">
                {d.roadmap.title} ({d.roadmap.completionPercentage ?? 0}%)
              </p>
              <ul className="space-y-1">
                {(d.roadmap.milestones || []).map((m: any) => (
                  <li key={m._id} className="flex justify-between text-xs">
                    <span>{m.title}</span>
                    <span className={m.completedAt ? 'text-green-600' : 'text-gray-400'}>
                      {m.completedAt ? 'Completed' : 'Pending'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-gray-500">No roadmap created yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};
