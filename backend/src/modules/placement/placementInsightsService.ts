import { z } from 'zod';
import { ollamaGenerateJson } from '../../integrations/ai/ollamaClient';
import { config } from '../../config/env';

export const cohortInsightsSchema = z.object({
  summary: z.string(),
  top_risks: z.array(z.string()),
  recommended_actions: z.array(z.string()),
});

export type CohortInsightsOutput = z.infer<typeof cohortInsightsSchema>;

export interface AnonymizedCohortStats {
  totalStudents: number;
  roadmapActivationRate: number;
  milestoneCompletionRate: number;
  mentorApprovalRate: number;
  stalledStudentsCount: number;
  readinessDistribution: { ready: number; developing: number; early: number };
  topSkillGaps: Array<{ skill: string; count: number }>;
  roleDistribution: Array<{ role: string; count: number }>;
}

export function buildDeterministicCohortInsights(
  stats: AnonymizedCohortStats
): CohortInsightsOutput {
  const top_risks: string[] = [];
  const recommended_actions: string[] = [];

  if (stats.stalledStudentsCount > 0) {
    top_risks.push(
      `${stats.stalledStudentsCount} student(s) have had no progress in the last 14 days.`
    );
    recommended_actions.push(
      'Schedule check-ins with stalled students and assign mentor nudges.'
    );
  }
  if (stats.roadmapActivationRate < 60) {
    top_risks.push(
      `Roadmap activation is ${stats.roadmapActivationRate}%, below the 60% target.`
    );
    recommended_actions.push(
      'Run a cohort workshop to help students activate their AI-generated roadmaps.'
    );
  }
  if (stats.topSkillGaps.length > 0) {
    const topGap = stats.topSkillGaps[0];
    top_risks.push(
      `Most common cohort skill gap is "${topGap.skill}" (${topGap.count} students).`
    );
    recommended_actions.push(
      `Curate shared learning resources or a bootcamp session for "${topGap.skill}".`
    );
  }
  if (top_risks.length === 0) {
    top_risks.push('Cohort metrics are currently healthy with no critical bottlenecks.');
    recommended_actions.push('Continue weekly mentor reviews and evidence tracking.');
  }

  return {
    summary: `Cohort of ${stats.totalStudents} students: ${stats.readinessDistribution.ready} ready, ${stats.readinessDistribution.developing} developing, ${stats.readinessDistribution.early} early. Roadmap activation is ${stats.roadmapActivationRate}% and milestone completion is ${stats.milestoneCompletionRate}%.`,
    top_risks,
    recommended_actions,
  };
}

export async function generateCohortInsights(stats: AnonymizedCohortStats) {
  const promptVersion = 'cohort-insights-v1';
  const timestamp = new Date().toISOString();
  const prompt = `You are a placement analytics assistant. Analyze these anonymized cohort statistics and return ONLY valid JSON matching:
{
  "summary": "string",
  "top_risks": ["string"],
  "recommended_actions": ["string"]
}

Anonymized Cohort Stats:
${JSON.stringify(stats)}`;

  try {
    const raw = await ollamaGenerateJson(prompt);
    const cleaned = raw.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = cohortInsightsSchema.parse(JSON.parse(cleaned));

    return {
      ...parsed,
      aiGenerated: true,
      fallbackUsed: false,
      modelName: config.OLLAMA_MODEL,
      promptVersion,
      timestamp,
      disclaimer: 'AI-generated from anonymized cohort aggregates. Verify before acting.',
    };
  } catch {
    const fallback = buildDeterministicCohortInsights(stats);
    return {
      ...fallback,
      aiGenerated: false,
      fallbackUsed: true,
      modelName: 'deterministic-rule-fallback',
      promptVersion,
      timestamp,
      disclaimer: 'AI unavailable, showing rule-based summary.',
    };
  }
}
