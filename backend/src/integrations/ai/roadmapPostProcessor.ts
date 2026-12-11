export interface TimelineStats {
  availableWeeks: number | null;
  aiRecommendedWeeks: number;
  status: 'on_track' | 'aggressive' | 'no_target_date';
  bufferWeeks: number;
  suggestedHoursPerWeek: number | null;
  message: string;
}

export function computeTimelineStats(
  targetDate: Date | string | null | undefined,
  aiRecommendedWeeks: number,
  availableHoursPerWeek: number
): TimelineStats {
  if (!targetDate) {
    return {
      availableWeeks: null,
      aiRecommendedWeeks,
      status: 'no_target_date',
      bufferWeeks: 0,
      suggestedHoursPerWeek: null,
      message: `No target date set. Using AI-recommended timeline of ${aiRecommendedWeeks} weeks.`,
    };
  }

  const target = new Date(targetDate);
  if (Number.isNaN(target.getTime())) {
    return {
      availableWeeks: null,
      aiRecommendedWeeks,
      status: 'no_target_date',
      bufferWeeks: 0,
      suggestedHoursPerWeek: null,
      message: `Using AI-recommended timeline of ${aiRecommendedWeeks} weeks.`,
    };
  }

  const diffMs = target.getTime() - Date.now();
  const availableWeeks = Math.max(1, Math.round(diffMs / (7 * 24 * 60 * 60 * 1000)));

  if (availableWeeks >= aiRecommendedWeeks) {
    const bufferWeeks = availableWeeks - aiRecommendedWeeks;
    return {
      availableWeeks,
      aiRecommendedWeeks,
      status: 'on_track',
      bufferWeeks,
      suggestedHoursPerWeek: availableHoursPerWeek,
      message: `You're on track, with ${bufferWeeks} extra ${bufferWeeks === 1 ? 'week' : 'weeks'} of buffer.`,
    };
  }

  const suggestedHoursPerWeek = Math.ceil(
    (aiRecommendedWeeks * availableHoursPerWeek) / availableWeeks
  );
  return {
    availableWeeks,
    aiRecommendedWeeks,
    status: 'aggressive',
    bufferWeeks: 0,
    suggestedHoursPerWeek,
    message: `Target date is aggressive: needs ~${suggestedHoursPerWeek} hrs/week instead of ${availableHoursPerWeek} hrs/week.`,
  };
}

export interface RoadmapPhase {
  title: string;
  durationWeeks: number;
  startWeek?: number;
  endWeek?: number;
  skills: string[];
  resources: Array<{
    title: string;
    url?: string;
    type: string;
    reason?: string;
  }>;
  milestones: Array<{
    title: string;
    description: string;
  }>;
}

export interface RoadmapOutput {
  phases: RoadmapPhase[];
  totalWeeks: number;
  deferredSkills?: string[];
  confidenceNote: string;
  limitations: string;
  identifiedGaps?: Array<{
    skillName: string;
    priority: 'high' | 'medium' | 'low';
    estimatedWeeks: number;
  }>;
}

export function stripPhasePrefix(title: string): string {
  return title.replace(/^Phase\s*\d+\s*[:\-–.]\s*/i, '').trim();
}

export function postProcessRoadmap(
  roadmap: RoadmapOutput,
  notRelevantSkills: string[] = []
): RoadmapOutput {
  const blockedSkills = new Set(notRelevantSkills.map((s) => s.toLowerCase().trim()));
  const seenSkills = new Set<string>();
  const seenResources = new Set<string>();

  let currentWeek = 1;
  const cleanedPhases = roadmap.phases.map((phase) => {
    const cleanedTitle = stripPhasePrefix(phase.title);

    const filteredSkills: string[] = [];
    for (const skill of phase.skills || []) {
      const normalized = skill.toLowerCase().trim();
      if (!normalized || blockedSkills.has(normalized) || seenSkills.has(normalized)) {
        continue;
      }
      seenSkills.add(normalized);
      filteredSkills.push(skill.trim());
    }

    const filteredResources: RoadmapPhase['resources'] = [];
    for (const res of phase.resources || []) {
      const key = (res.url || res.title || '').toLowerCase().trim();
      if (!key || seenResources.has(key)) {
        continue;
      }
      seenResources.add(key);
      filteredResources.push(res);
    }

    const duration = Math.max(1, Math.round(phase.durationWeeks || 1));
    const startWeek = currentWeek;
    const endWeek = currentWeek + duration - 1;
    currentWeek = endWeek + 1;

    return {
      ...phase,
      title: cleanedTitle,
      durationWeeks: duration,
      startWeek,
      endWeek,
      skills: filteredSkills,
      resources: filteredResources,
    };
  });

  const totalWeeks = cleanedPhases.reduce((sum, p) => sum + p.durationWeeks, 0);

  return {
    ...roadmap,
    phases: cleanedPhases,
    totalWeeks,
  };
}
