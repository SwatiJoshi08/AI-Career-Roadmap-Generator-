import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mentorApi } from '../../features/acrg/api/mentor.api';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { ErrorAlert } from '../../components/ui/ErrorAlert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EvidencePreview } from '../../components/ui/EvidencePreview';
import { useToast } from '../../lib/ToastContext';

export const ReviewDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [feedback, setFeedback] = useState('');
  const [completeMilestone, setCompleteMilestone] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['mentorUpdateDetail', id],
    queryFn: () => mentorApi.getUpdateDetail(id!),
    enabled: !!id,
  });

  if (isLoading) return <LoadingSkeleton className="h-64" />;
  if (isError) {
    return (
      <ErrorAlert
        message={(error as any)?.message || 'Failed to load update details'}
        onRetry={refetch}
      />
    );
  }

  const update = data?.data;
  if (!update) return null;
  console.log('[ReviewDetail] update:', update);

  const isImage =
    update.resourceType === 'image' ||
    /\.(png|jpe?g|gif|webp)$/i.test(update.evidenceUrl || '');

  const handleReview = async (decision: 'approve' | 'request_changes') => {
    if (!feedback.trim()) {
      showToast('Please enter feedback before submitting.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await mentorApi.reviewUpdate(update._id, {
        decision,
        feedback,
        completeMilestone: decision === 'approve' ? completeMilestone : false,
      });
      showToast(
        decision === 'approve' ? 'Update approved!' : 'Changes requested.',
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['mentorQueue'] });
      queryClient.invalidateQueries({ queryKey: ['mentorDashboard'] });
      navigate('/mentor/queue');
    } catch (err: any) {
      showToast(err?.response?.data?.error?.message || err?.message || 'Review failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Button variant="ghost" onClick={() => navigate('/mentor/queue')}>
        &larr; Back to Queue
      </Button>

      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {update.userId?.email || 'Student'}
            </h1>
            <p className="text-sm text-gray-500">
              {update.studentProfile?.targetRole
                ? `Target Role: ${update.studentProfile.targetRole}`
                : 'Career Roadmap Update'}
            </p>
          </div>
          <Badge status={update.reviewStatus || 'pending'} />
        </div>

        {update.milestoneId && (
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <p className="text-sm font-semibold text-gray-900">
              Milestone: {update.milestoneId.title}
            </p>
            {update.milestoneId.description && (
              <p className="text-xs text-gray-600 mt-1">{update.milestoneId.description}</p>
            )}
          </div>
        )}

        {update.roadmapId && (
          <div>
            <div className="flex justify-between text-xs text-gray-600 mb-1">
              <span>Roadmap: {update.roadmapId.title}</span>
              <span>{update.roadmapId.completionPercentage ?? 0}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full"
                style={{ width: `${update.roadmapId.completionPercentage ?? 0}%` }}
              />
            </div>
          </div>
        )}

        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-1">Student Note</h3>
          <p className="text-sm text-gray-800 whitespace-pre-wrap">
            {update.note || 'No note provided.'}
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-gray-700 mb-2">Evidence</h3>
          <EvidencePreview
            evidenceUrl={update.evidenceUrl}
            fileName={update.fileName}
            fileSize={update.fileSize}
            resourceType={update.resourceType}
          />
        </div>
      </div>

      {/* Comment Thread */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">Comment History</h2>
        {(update.comments || []).length === 0 ? (
          <p className="text-sm text-gray-500">No comments yet.</p>
        ) : (
          <div className="space-y-3">
            {(update.comments || []).map((c: any) => (
              <div key={c._id} className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                <div className="flex justify-between text-xs text-gray-500 mb-1">
                  <span>{c.mentorId?.email || 'Mentor'}</span>
                  <span>{new Date(c.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-sm text-gray-800">{c.comment}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Review Form */}
      <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">Submit Review</h2>
        <textarea
          rows={4}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Write constructive feedback for the student..."
          className="w-full border border-gray-300 rounded-lg p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {update.milestoneId && (
          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={completeMilestone}
              onChange={(e) => setCompleteMilestone(e.target.checked)}
            />
            <span>Mark milestone complete when approving</span>
          </label>
        )}
        <div className="flex gap-3">
          <Button onClick={() => handleReview('approve')} isLoading={submitting}>
            Approve
          </Button>
          <Button
            variant="danger"
            onClick={() => handleReview('request_changes')}
            isLoading={submitting}
          >
            Request Changes
          </Button>
        </div>
      </div>
    </div>
  );
};
