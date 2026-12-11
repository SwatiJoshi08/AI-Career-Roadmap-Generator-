import { computeStudentReadiness } from '../../src/modules/placement/readinessService';
import { buildDeterministicCohortInsights } from '../../src/modules/placement/placementInsightsService';

describe('Placement Readiness & Insights', () => {
  test('computeStudentReadiness computes weighted score and band', () => {
    const ready = computeStudentReadiness({
      hasProfile: true,
      hasGoal: true,
      skillCount: 5,
      evidenceCount: 4,
      roadmapCompletion: 80,
      approvedReviewsCount: 1,
      daysSinceLastActivity: 3,
    });
    expect(ready.score).toBe(96);
    expect(ready.band).toBe('ready');

    const early = computeStudentReadiness({
      hasProfile: false,
      hasGoal: false,
      skillCount: 1,
      evidenceCount: 0,
      roadmapCompletion: 0,
      approvedReviewsCount: 0,
      daysSinceLastActivity: 45,
    });
    expect(early.score).toBeLessThan(40);
    expect(early.band).toBe('early');
  });

  test('buildDeterministicCohortInsights produces fallback risks and actions', () => {
    const insights = buildDeterministicCohortInsights({
      totalStudents: 10,
      roadmapActivationRate: 40,
      milestoneCompletionRate: 30,
      mentorApprovalRate: 50,
      stalledStudentsCount: 3,
      readinessDistribution: { ready: 2, developing: 5, early: 3 },
      topSkillGaps: [{ skill: 'System Design', count: 6 }],
      roleDistribution: [{ role: 'Software Engineer', count: 10 }],
    });
    expect(insights.summary).toContain('Cohort of 10 students');
    expect(insights.top_risks.length).toBeGreaterThanOrEqual(2);
    expect(insights.recommended_actions.length).toBeGreaterThanOrEqual(2);
  });
});
