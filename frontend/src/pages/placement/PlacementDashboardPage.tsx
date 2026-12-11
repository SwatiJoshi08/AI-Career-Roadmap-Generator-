import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { placementApi } from '../../features/acrg/api/placement.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { EmptyState } from '../../components/ui/EmptyState';
import { Sparkles, Info, AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';

export const PlacementDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [insightsOpen, setInsightsOpen] = useState(false);

  const { data: analyticsData, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['placementAnalytics'],
    queryFn: placementApi.getAnalytics,
  });

  const { data: insightsData, isLoading: insightsLoading } = useQuery({
    queryKey: ['placementInsights'],
    queryFn: placementApi.getInsights,
    enabled: insightsOpen,
  });

  if (isLoading) return <LoadingSkeleton className="h-64" />;
  if (isError) {
    return (
      <ErrorAlert
        message={(error as any)?.message || 'Failed to load placement analytics'}
        onRetry={refetch}
      />
    );
  }

  const d = analyticsData?.data || {};
  const kpis = d.kpis || {};
  const dist = d.readinessDistribution || { ready: 0, developing: 0, early: 0 };
  const totalStudents = d.totalStudents ?? 0;
  const avgReadiness = d.avgReadinessScore ?? 0;

  const kpiCards = [
    { label: 'Roadmap Activation', value: `${kpis.roadmapActivation?.value ?? 0}%`, def: kpis.roadmapActivation?.definition },
    { label: 'Milestone Completion Rate', value: `${kpis.milestoneCompletion?.value ?? 0}%`, def: kpis.milestoneCompletion?.definition },
    { label: 'Mentor Approval Rate', value: `${kpis.mentorApprovalRate?.value ?? 0}%`, def: kpis.mentorApprovalRate?.definition },
    { label: 'Average Readiness Score', value: `${d.totalStudents ? avgReadiness : 0}%`, def: 'Weighted cohort average across profile, skills, evidence, roadmap, and recency' },
  ];

  const insights = insightsData?.data;

  return (
    <div className="space-y-6">
      {/* 1. Four KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((c) => (
          <div key={c.label} className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-gray-500">{c.label}</span>
              <span title={c.def || ''} className="text-gray-400 cursor-help">
                <Info className="w-3.5 h-3.5" />
              </span>
            </div>
            <p className="text-2xl font-bold text-gray-900 mt-2">{c.value}</p>
          </div>
        ))}
      </div>

      {/* 2. One chart: Readiness distribution */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
        <h2 className="text-base font-semibold text-gray-900">Readiness Distribution</h2>
        <div className="space-y-2 text-sm">
          {[
            { label: 'Ready (70+)', count: dist.ready, color: 'bg-green-500' },
            { label: 'Developing (40-69)', count: dist.developing, color: 'bg-amber-500' },
            { label: 'Early (<40)', count: dist.early, color: 'bg-gray-400' },
          ].map((row) => (
            <div key={row.label} className="space-y-1">
              <div className="flex justify-between text-xs text-gray-600">
                <span>{row.label}</span>
                <span className="font-semibold text-gray-900">{row.count}</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-2">
                <div
                  className={`${row.color} h-2 rounded-full`}
                  style={{ width: `${totalStudents > 0 ? Math.round((row.count / totalStudents) * 100) : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 3. Students needing attention (top 5) */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h2 className="text-base font-semibold text-gray-900">Students Needing Attention</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/placement/students')}
              className="text-xs text-blue-600 hover:underline font-medium"
            >
              View all
            </button>
          </div>
          {(d.stalledStudents || []).length === 0 ? (
            <EmptyState
              title={totalStudents === 0 ? 'No students have joined yet' : 'None needing attention'}
              description={totalStudents === 0 ? 'Registered students in your cohort will appear here.' : 'All students have recent activity.'}
            />
          ) : (
            <div className="divide-y divide-gray-100">
              {(d.stalledStudents || []).slice(0, 5).map((s: any) => (
                <button
                  key={s.studentId}
                  onClick={() => navigate(`/placement/students/${s.studentId}`)}
                  className="w-full text-left py-2 hover:bg-gray-50 flex justify-between items-center text-sm"
                >
                  <div>
                    <p className="font-medium text-blue-600">{s.displayName}</p>
                    <p className="text-xs text-gray-500">
                      {s.attentionType === 'not_started' ? 'Not started' : 'Stalled'} &bull; {s.targetRole}
                    </p>
                  </div>
                  <span className="text-xs text-amber-700">
                    {s.daysSinceLastActivity === null
                      ? 'No activity yet'
                      : `${s.daysSinceLastActivity}d ago`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 4. Top 5 skill gaps */}
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-gray-900">Top 5 Skill Gaps</h2>
          {(d.topSkillGaps || []).length === 0 ? (
            <EmptyState title="No skill gaps" description="No gap analyses recorded yet." />
          ) : (
            <ul className="space-y-1.5 text-sm">
              {(d.topSkillGaps || []).slice(0, 5).map((g: any) => (
                <li key={g.skill} className="flex justify-between">
                  <span className="text-gray-700">{g.skill}</span>
                  <span className="font-semibold text-gray-900">{g.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 5. Collapsed-by-default Cohort Insights (AI) */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
        <button
          type="button"
          onClick={() => setInsightsOpen(!insightsOpen)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-gray-900">Cohort Insights (AI)</h2>
          </div>
          {insightsOpen ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </button>

        {insightsOpen && (
          <div className="mt-4 space-y-3 text-sm">
            {insightsLoading ? (
              <LoadingSkeleton className="h-24" />
            ) : insights ? (
              <>
                <span className="inline-block text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium">
                  {insights.aiGenerated ? `AI-generated (${insights.modelName})` : 'AI unavailable, showing rule-based summary'}
                </span>
                <p className="text-gray-800">{insights.summary}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <h3 className="font-semibold text-amber-900 mb-1">Top Risks</h3>
                    <ul className="list-disc list-inside text-amber-800 space-y-1">
                      {(insights.top_risks || []).map((r: string, i: number) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                  <div className="bg-green-50 border border-green-200 rounded-lg p-3">
                    <h3 className="font-semibold text-green-900 mb-1">Recommended Actions</h3>
                    <ul className="list-disc list-inside text-green-800 space-y-1">
                      {(insights.recommended_actions || []).map((a: string, i: number) => <li key={i}>{a}</li>)}
                    </ul>
                  </div>
                </div>
                <p className="text-xs text-gray-400">{insights.disclaimer}</p>
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
