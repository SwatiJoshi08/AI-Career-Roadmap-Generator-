import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mentorApi } from '../../features/acrg/api/mentor.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../lib/ToastContext';

const TABS = [
  'Overview',
  'Skills and Evidence',
  'Gap Analysis',
  'Roadmap and Milestones',
  'Progress History',
  'Private Notes',
] as const;

export const StudentDetailPage: React.FC = () => {
  const { studentId } = useParams<{ studentId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('Overview');
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['mentorStudentDetail', studentId],
    queryFn: () => mentorApi.getStudentDetail(studentId!),
    enabled: !!studentId,
  });

  const { data: notesData } = useQuery({
    queryKey: ['mentorStudentNotes', studentId],
    queryFn: () => mentorApi.getNotes(studentId!),
    enabled: !!studentId && activeTab === 'Private Notes',
  });

  if (isLoading) return <LoadingSkeleton className="h-64" />;
  if (isError) {
    return (
      <ErrorAlert
        message={(error as any)?.message || 'Failed to load student details'}
        onRetry={refetch}
      />
    );
  }

  const d = data?.data || {};
  const notes = notesData?.data || [];

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim() || !studentId) return;
    setSavingNote(true);
    try {
      await mentorApi.addNote(studentId, noteText);
      setNoteText('');
      showToast('Note saved', 'success');
      queryClient.invalidateQueries({ queryKey: ['mentorStudentNotes', studentId] });
    } catch (err: any) {
      showToast(err?.message || 'Failed to save note', 'error');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="space-y-6">
      <Button variant="ghost" onClick={() => navigate('/mentor/students')}>
        &larr; Back to Students
      </Button>

      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">{d.student?.email}</h1>
        <p className="text-sm text-gray-500 mt-1">
          Current Role: {d.profile?.currentRole || '—'} | Target Role: {d.profile?.targetRole || '—'}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
              activeTab === tab ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
        {activeTab === 'Overview' && (
          <div className="space-y-4 text-sm text-gray-700">
            <h2 className="text-lg font-semibold text-gray-900">Career Goals</h2>
            {(d.goals || []).length === 0 ? (
              <p>No career goals set.</p>
            ) : (
              <ul className="list-disc list-inside space-y-1">
                {(d.goals || []).map((g: any) => (
                  <li key={g._id}>
                    <strong>{g.title}</strong> ({g.status})
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeTab === 'Skills and Evidence' && (
          <div className="space-y-3">
            {(d.skills || []).length === 0 ? (
              <p className="text-sm text-gray-500">No skills recorded.</p>
            ) : (
              (d.skills || []).map((s: any) => (
                <div key={s._id} className="flex justify-between items-center border-b pb-2 text-sm">
                  <span className="font-medium text-gray-900">{s.name}</span>
                  <Badge status="processing" label={s.proficiencyLevel || 'intermediate'} />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'Gap Analysis' && (
          <div className="space-y-3">
            {(d.gapAnalyses || []).length === 0 ? (
              <p className="text-sm text-gray-500">No gap analyses run yet.</p>
            ) : (
              (d.gapAnalyses || []).map((ga: any) => (
                <div key={ga._id} className="border rounded-lg p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="font-medium">{new Date(ga.createdAt).toLocaleDateString()}</span>
                    <Badge status={ga.jobStatus} />
                  </div>
                  {ga.aiResult?.gapClassification?.readiness_percent !== undefined && (
                    <p className="text-xs text-gray-600 mt-1">
                      Readiness: {ga.aiResult.gapClassification.readiness_percent}%
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'Roadmap and Milestones' && (
          <div className="space-y-4">
            {(d.roadmaps || []).length === 0 ? (
              <p className="text-sm text-gray-500">No roadmaps created yet.</p>
            ) : (
              (d.roadmaps || []).map((rm: any) => (
                <div key={rm._id} className="border rounded-lg p-4 space-y-2">
                  <div className="flex justify-between items-center">
                    <h3 className="font-semibold text-gray-900">{rm.title}</h3>
                    <span className="text-sm font-medium text-blue-600">
                      {rm.completionPercentage ?? 0}%
                    </span>
                  </div>
                  <ul className="space-y-1 text-sm text-gray-700">
                    {(rm.milestones || []).map((m: any) => (
                      <li key={m._id} className="flex justify-between">
                        <span>{m.title}</span>
                        <span className={m.completedAt ? 'text-green-600' : 'text-gray-400'}>
                          {m.completedAt ? 'Completed' : 'Pending'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'Progress History' && (
          <div className="space-y-3">
            {(d.progressUpdates || []).length === 0 ? (
              <p className="text-sm text-gray-500">No progress updates submitted.</p>
            ) : (
              (d.progressUpdates || []).map((u: any) => (
                <div
                  key={u._id}
                  onClick={() => navigate(`/mentor/review/${u._id}`)}
                  className="border rounded-lg p-3 hover:bg-gray-50 cursor-pointer flex justify-between items-center text-sm"
                >
                  <div>
                    <p className="font-medium text-gray-900">{u.milestoneId?.title || 'Progress Update'}</p>
                    <p className="text-xs text-gray-500">{u.note}</p>
                  </div>
                  <Badge status={u.reviewStatus || 'pending'} />
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === 'Private Notes' && (
          <div className="space-y-4">
            <form onSubmit={handleAddNote} className="space-y-2">
              <textarea
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Add a private mentor note about this student..."
                className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <Button type="submit" isLoading={savingNote}>
                Save Note
              </Button>
            </form>
            <div className="space-y-2">
              {(notes || []).map((n: any) => (
                <div key={n._id} className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm">
                  <p className="text-gray-800">{n.note}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
