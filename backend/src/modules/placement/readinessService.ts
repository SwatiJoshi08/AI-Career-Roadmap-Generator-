export const READINESS_WEIGHTS = {
  profileCompleteness: 0.15,
  coreRelevance: 0.30,
  evidenceStrength: 0.25,
  operationalFit: 0.20,
  trustRecency: 0.10,
} as const;

export type ReadinessBand = 'ready' | 'developing' | 'early';

export interface ReadinessInput {
  hasProfile: boolean;
  hasGoal: boolean;
  skillCount: number;
  evidenceCount: number;
  roadmapCompletion: number;
  approvedReviewsCount: number;
  daysSinceLastActivity: number | null;
}

export interface ReadinessResult {
  score: number;
  band: ReadinessBand;
  components: {
    profileCompleteness: number;
    coreRelevance: number;
    evidenceStrength: number;
    operationalFit: number;
    trustRecency: number;
  };
  explanation: string;
}

export function computeStudentReadiness(input: ReadinessInput): ReadinessResult {
  const profileCompleteness =
    (input.hasProfile ? 60 : 0) + (input.hasGoal ? 40 : 0);

  const coreRelevance = Math.min(100, input.skillCount * 20);
  const evidenceStrength = Math.min(100, input.evidenceCount * 25);
  const operationalFit = Math.min(100, Math.max(0, input.roadmapCompletion));

  let trustRecency = 20;
  if (input.approvedReviewsCount > 0) trustRecency += 40;
  if (input.daysSinceLastActivity !== null && input.daysSinceLastActivity <= 14) {
    trustRecency += 40;
  } else if (input.daysSinceLastActivity !== null && input.daysSinceLastActivity <= 30) {
    trustRecency += 20;
  }
  trustRecency = Math.min(100, trustRecency);

  const score = Math.round(
    profileCompleteness * READINESS_WEIGHTS.profileCompleteness +
      coreRelevance * READINESS_WEIGHTS.coreRelevance +
      evidenceStrength * READINESS_WEIGHTS.evidenceStrength +
      operationalFit * READINESS_WEIGHTS.operationalFit +
      trustRecency * READINESS_WEIGHTS.trustRecency
  );

  const band: ReadinessBand =
    score >= 70 ? 'ready' : score >= 40 ? 'developing' : 'early';

  const explanation = `Profile ${profileCompleteness}% (15%), Skills ${coreRelevance}% (30%), Evidence ${evidenceStrength}% (25%), Roadmap ${operationalFit}% (20%), Recency/Trust ${trustRecency}% (10%).`;

  return {
    score,
    band,
    components: {
      profileCompleteness,
      coreRelevance,
      evidenceStrength,
      operationalFit,
      trustRecency,
    },
    explanation,
  };
}

export const ALLOWLISTED_EXPORT_COLUMNS = [
  'studentId',
  'displayName',
  'targetRole',
  'roadmapStatus',
  'roadmapCompletion',
  'readinessScore',
  'readinessBand',
  'skillCount',
  'evidenceCount',
  'mentorApprovalStatus',
] as const;

export type ExportColumn = (typeof ALLOWLISTED_EXPORT_COLUMNS)[number];
