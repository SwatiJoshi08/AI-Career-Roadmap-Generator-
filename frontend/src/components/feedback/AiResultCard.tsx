import React from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { roadmapApi } from '../../features/acrg/api/roadmap.api';
import { useToast } from '../../lib/ToastContext';
import { useNavigate } from 'react-router-dom';

const stripPhasePrefix = (title: string) =>
  (title || '').replace(/^Phase\s*\d+\s*[:\-–.]\s*/i, '').trim();

export const AiResultCard: React.FC<{ result: any; gapAnalysisId: string }> = ({ result, gapAnalysisId }) => {
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [showNotRelevant, setShowNotRelevant] = React.useState(false);
  const [timelineMode, setTimelineMode] = React.useState<'fit_target_date' | 'ai_recommended'>(
    result?.timelineMode || 'ai_recommended'
  );
  const { showToast } = useToast();
  const navigate = useNavigate();

  const gap = result?.gapClassification;
  const timeline = result?.timelineStats;
  const weeklyHours = result?.availableHoursPerWeek || 10;

  const handleGenerateRoadmap = async () => {
    setIsGenerating(true);
    try {
      await roadmapApi.createRoadmap({ gapAnalysisId });
      showToast('Roadmap generated successfully!', 'success');
      navigate('/roadmap');
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message || err?.message || 'Failed to generate roadmap';
      showToast(msg, 'error');
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-200">
      <div className="bg-blue-600 px-6 py-4 flex justify-between items-center">
        <h3 className="text-lg font-bold text-white">AI Gap Analysis Result</h3>
        {gap && typeof gap.readiness_percent === 'number' && (
          <span className="bg-white/20 text-white text-sm font-semibold px-3 py-1 rounded-full">
            {gap.readiness_percent}% ready for {gap.goal}
          </span>
        )}
      </div>

      <div className="p-6 space-y-6">
        {/* Per-goal Gap Analysis Breakdown */}
        {gap && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. What you already know (green) */}
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 className="text-sm font-bold text-green-800 uppercase tracking-wide mb-2">
                  What you already know
                </h4>
                {(gap.already_relevant || []).length > 0 ? (
                  <ul className="space-y-1.5 text-sm text-green-900">
                    {gap.already_relevant.map((item: any, i: number) => (
                      <li key={i}>
                        <strong>{item.skill}:</strong> {item.reason}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-green-700">No directly matching core skills yet.</p>
                )}
              </div>

              {/* 2. Transferable strengths (blue) */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 className="text-sm font-bold text-blue-800 uppercase tracking-wide mb-2">
                  Transferable strengths
                </h4>
                {(gap.transferable || []).length > 0 ? (
                  <ul className="space-y-1.5 text-sm text-blue-900">
                    {gap.transferable.map((item: any, i: number) => (
                      <li key={i}>
                        <strong>{item.skill}:</strong> {item.how_it_helps}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-blue-700">None identified.</p>
                )}
              </div>
            </div>

            {/* 3. Add-ons to learn / understand (amber) */}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <h4 className="text-sm font-bold text-amber-800 uppercase tracking-wide mb-2">
                Add-ons to learn / understand
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-amber-900">
                {(gap.skills_to_strengthen || []).map((item: any, i: number) => (
                  <div key={`str-${i}`} className="bg-white/70 rounded p-2 border border-amber-100">
                    <strong>{item.skill}</strong> &rarr; add: {item.add_on}
                  </div>
                ))}
                {(gap.skills_to_learn || []).map((item: any, i: number) => (
                  <div key={`lrn-${i}`} className="bg-white/70 rounded p-2 border border-amber-100 flex justify-between items-center">
                    <span>{item.skill}</span>
                    <span className="text-xs uppercase font-semibold px-2 py-0.5 rounded bg-amber-200 text-amber-900">
                      {item.priority}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Not needed for this role (grey, collapsible) */}
            {(gap.not_relevant || []).length > 0 && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <button
                  type="button"
                  onClick={() => setShowNotRelevant(!showNotRelevant)}
                  className="w-full flex justify-between items-center text-sm font-semibold text-gray-700"
                >
                  <span>Not needed for this role ({gap.not_relevant.length})</span>
                  <span className="text-xs text-gray-500">{showNotRelevant ? 'Hide' : 'Show'}</span>
                </button>
                {showNotRelevant && (
                  <ul className="mt-2 space-y-1 text-sm text-gray-600 border-t border-gray-200 pt-2">
                    {gap.not_relevant.map((item: any, i: number) => (
                      <li key={i}>
                        <strong>{item.skill}:</strong> {item.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {/* Timeline Choice & Target Date Feedback */}
        {timeline && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800">Timeline Preference</span>
              <div className="flex gap-4 text-sm">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name={`timeline-${gapAnalysisId}`}
                    checked={timelineMode === 'fit_target_date'}
                    disabled={!timeline.availableWeeks}
                    onChange={() => setTimelineMode('fit_target_date')}
                  />
                  <span>Fit to my target date {timeline.availableWeeks ? `(${timeline.availableWeeks} wks)` : ''}</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name={`timeline-${gapAnalysisId}`}
                    checked={timelineMode === 'ai_recommended'}
                    onChange={() => setTimelineMode('ai_recommended')}
                  />
                  <span>Use AI-recommended timeline ({timeline.aiRecommendedWeeks} wks)</span>
                </label>
              </div>
            </div>
            <p className={`text-sm ${timeline.status === 'aggressive' ? 'text-amber-700 font-medium' : 'text-slate-600'}`}>
              {timeline.message}
            </p>
          </div>
        )}

        {/* Phases */}
        <div className="space-y-4">
          {(result?.phases || []).map((phase: any, index: number) => (
            <div key={index} className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-4 py-3 flex justify-between items-center border-b border-gray-200">
                <h4 className="font-semibold text-gray-900">
                  Phase {index + 1}: {stripPhasePrefix(phase.title)}
                </h4>
                <div className="flex items-center gap-2">
                  {phase.startWeek && phase.endWeek && (
                    <span className="text-xs text-gray-500">
                      Weeks {phase.startWeek}–{phase.endWeek}
                    </span>
                  )}
                  <Badge status="processing" label={`${phase.durationWeeks} weeks`} />
                </div>
              </div>
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h5 className="text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">Skills to Learn</h5>
                  <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                    {(phase.skills || phase.skillsToLearn || []).map((skill: any, i: number) => (
                      <li key={i}>
                        {typeof skill === 'string' ? skill : (skill.name || String(skill))}
                      </li>
                    ))}
                    {!(phase.skills || phase.skillsToLearn || []).length && <li>None</li>}
                  </ul>
                </div>
                <div>
                  <h5 className="text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">Resources</h5>
                  <ul className="list-disc list-inside text-sm text-gray-600 space-y-1.5">
                    {(phase.resources || []).map((resource: any, i: number) => (
                      <li key={i}>
                        {typeof resource === 'string' ? resource : (
                          <>
                            {resource.url ? (
                              <a href={resource.url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                                {resource.title}
                              </a>
                            ) : (
                              <span className="font-medium text-gray-800">{resource.title}</span>
                            )}
                            {resource.type && <span> — {resource.type}</span>}
                            {resource.reason && (
                              <p className="text-xs text-gray-500 pl-4">{resource.reason}</p>
                            )}
                          </>
                        )}
                      </li>
                    ))}
                    {!(phase.resources || []).length && <li>None</li>}
                  </ul>
                </div>
                <div className="md:col-span-2 mt-2">
                  <h5 className="text-sm font-semibold text-gray-700 mb-2 uppercase tracking-wide">Milestones</h5>
                  <ul className="list-disc list-inside text-sm text-gray-600 space-y-1">
                    {(phase.milestones || []).map((milestone: any, i: number) => (
                      <li key={i}>
                        {typeof milestone === 'string' ? milestone : (
                          <>
                            <strong>{milestone.title}</strong>
                            {milestone.description && <p className="text-xs text-gray-500 pl-4">{milestone.description}</p>}
                          </>
                        )}
                      </li>
                    ))}
                    {!(phase.milestones || []).length && <li>None</li>}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>

        {(result?.deferredSkills || []).length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-900">
            <strong>Learn later (deferred to fit target date):</strong> {result.deferredSkills.join(', ')}
          </div>
        )}

        <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-600">
          <p>
            <strong>Total Duration:</strong> {result?.totalWeeks} weeks ({weeklyHours} hrs/week)
          </p>
          <p><strong>Confidence:</strong> {result?.confidenceNote}</p>
          <p className="text-xs text-gray-500 mt-2 border-t pt-2 border-gray-200">
            <strong>Disclaimer:</strong> {result?.limitations}
          </p>
        </div>

        <div className="pt-4 flex justify-end">
          <Button onClick={handleGenerateRoadmap} isLoading={isGenerating}>
            Generate Roadmap from This Result &rarr;
          </Button>
        </div>
      </div>
    </div>
  );
};
