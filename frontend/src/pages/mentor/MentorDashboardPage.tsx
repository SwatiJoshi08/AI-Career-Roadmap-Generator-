import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { mentorApi } from '../../features/acrg/api/mentor.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { EmptyState } from '../../components/ui/EmptyState';
import { Badge } from '../../components/ui/Badge';
import { Users, Clock, CheckCircle2, AlertTriangle, TrendingUp } from 'lucide-react';

export const MentorDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['mentorDashboard'],
    queryFn: mentorApi.getDashboard,
  });

  if (isLoading) return <LoadingSkeleton className="h-64" />;
  if (isError) {
    return (
      <ErrorAlert
        message={(error as any)?.message || 'Failed to load mentor dashboard'}
        onRetry={refetch}
      />
    );
  }

  const d = data?.data || {};
  const stats = [
    { label: 'Pending Reviews', value: d.pendingReviews ?? 0, icon: Clock, color: 'text-amber-600 bg-amber-50' },
    { label: 'Approved This Week', value: d.approvedThisWeek ?? 0, icon: CheckCircle2, color: 'text-green-600 bg-green-50' },
    { label: 'Changes Requested', value: d.changesRequested ?? 0, icon: AlertTriangle, color: 'text-red-600 bg-red-50' },
    { label: 'Total Students', value: d.totalStudents ?? 0, icon: Users, color: 'text-blue-600 bg-blue-50' },
    { label: 'Avg Completion', value: `${d.avgRoadmapCompletion ?? 0}%`, icon: TrendingUp, color: 'text-indigo-600 bg-indigo-50' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">{s.label}</span>
                <span className={`p-2 rounded-lg ${s.color}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-2">{s.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Students Needing Attention</h2>
          {(d.studentsNeedingAttention || []).length === 0 ? (
            <EmptyState title="All caught up" description="No students currently need attention." />
          ) : (
            <div className="divide-y divide-gray-100">
              {(d.studentsNeedingAttention || []).map((stu: any) => (
                <button
                  key={stu.studentId}
                  onClick={() => navigate(`/mentor/students/${stu.studentId}`)}
                  className="w-full text-left py-3 px-2 hover:bg-gray-50 rounded flex justify-between items-center"
                >
                  <div>
                    <p className="font-medium text-gray-900 text-sm">{stu.email}</p>
                    <p className="text-xs text-amber-700">{stu.reason}</p>
                  </div>
                  <span className="text-xs text-blue-600 font-medium">View &rarr;</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 mb-3">Recent Submissions</h2>
          {(d.recentSubmissions || []).length === 0 ? (
            <EmptyState title="No submissions yet" description="Student progress updates will appear here." />
          ) : (
            <div className="divide-y divide-gray-100">
              {(d.recentSubmissions || []).map((sub: any) => (
                <button
                  key={sub._id}
                  onClick={() => navigate(`/mentor/review/${sub._id}`)}
                  className="w-full text-left py-3 px-2 hover:bg-gray-50 rounded flex justify-between items-center gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 text-sm truncate">
                      {sub.userId?.email || 'Student'}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {sub.milestoneId?.title || sub.roadmapId?.title || 'Progress update'}
                    </p>
                  </div>
                  <Badge status={sub.reviewStatus || 'pending'} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
