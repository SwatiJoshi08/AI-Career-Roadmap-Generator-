export interface CareerPathwayInput {
  currentRole: string;
  targetRole: string;
  currentSkills: string[];
  identifiedGaps: string[];
  availableHoursPerWeek: number;
  targetDate: string;
  retrievedContext?: string;
  // Step 1 gap analysis outputs (when available)
  relevantSkills?: string[];
  transferableSkills?: Array<{ skill: string; how_it_helps: string }>;
  skillsToStrengthen?: Array<{ skill: string; add_on: string }>;
  skillsToLearn?: Array<{ skill: string; priority: string }>;
  timelineMode?: 'fit_target_date' | 'ai_recommended';
  availableWeeks?: number | null;
  aiRecommendedWeeks?: number;
}

export const buildPrompt = (input: CareerPathwayInput): string => {
  const timelineMode = input.timelineMode || 'ai_recommended';
  const targetWeeks =
    timelineMode === 'fit_target_date' && input.availableWeeks && input.availableWeeks > 0
      ? input.availableWeeks
      : input.aiRecommendedWeeks || 12;

  const timelineInstruction =
    timelineMode === 'fit_target_date' && input.availableWeeks
      ? `Timeline Mode: FIT TO TARGET DATE (${input.availableWeeks} weeks). Compress and prioritize high-priority skills into ${input.availableWeeks} weeks. Put lower-priority skills that do not fit into "deferredSkills".`
      : `Timeline Mode: AI-RECOMMENDED (${targetWeeks} weeks). Build a complete, well-paced roadmap over ${targetWeeks} weeks.`;

  const strengthenList =
    input.skillsToStrengthen?.map((s) => `${s.skill} (add-on: ${s.add_on})`).join('; ') || 'None';
  const learnList =
    input.skillsToLearn?.map((s) => `${s.skill} [${s.priority}]`).join(', ') ||
    input.identifiedGaps.join(', ') ||
    'Core role skills';
  const transferableList =
    input.transferableSkills?.map((s) => `${s.skill} (${s.how_it_helps})`).join('; ') || 'None';

  return `${input.retrievedContext || ''}
You are a career planning assistant creating a personalized roadmap for: "${input.targetRole}".

STRICT RULES:
1. Do NOT include any user skill in a phase's "skills" unless it appears in Skills to Strengthen or Skills to Learn below.
2. Do NOT repeat skills across phases. Each skill may appear in at most ONE phase.
3. Do NOT repeat resources across phases. Each resource must match the SPECIFIC skills of that phase (e.g., Product Strategy -> PM books/courses/articles; Software Engineering -> engineering docs/courses).
4. Never invent URLs. If unsure of an exact URL, use a well-known platform's top-level or search URL (e.g., "https://www.coursera.org", "https://www.mindtheproduct.com", "https://developer.mozilla.org") or omit the url field.
5. Phase "title" must be descriptive ONLY (e.g., "Product Discovery & User Research"). Do NOT include "Phase 1:" or "Phase N:" in the title.
6. Milestones must be concrete, role-specific, and measurable (e.g., "Write a 1-page PRD for a feature", "Conduct 5 customer interviews and synthesize insights"), building on the user's transferable strengths where relevant.
7. Include 3 to 5 phases. Each phase must have 2 to 4 skills, 2 resources (with title, type, reason, and optional url), and 2 to 3 milestones.
8. Phase durations must sum to approximately ${targetWeeks} weeks.
9. Output valid JSON only. No markdown, no backticks, no explanation.

${timelineInstruction}

Match this exact JSON schema:
{
  "phases": [
    {
      "title": "Descriptive Phase Title (no Phase N prefix)",
      "durationWeeks": number,
      "skills": ["string"],
      "resources": [{ "title": "string", "url": "string (optional)", "type": "string", "reason": "string" }],
      "milestones": [{ "title": "string", "description": "string" }]
    }
  ],
  "totalWeeks": number,
  "deferredSkills": ["string"],
  "confidenceNote": "string (max 200 chars)",
  "limitations": "string (max 300 chars)"
}

Input data:
Current Role: ${input.currentRole}
Target Role: ${input.targetRole}
Already Relevant Skills (skip or shorten): ${input.relevantSkills?.join(', ') || 'None'}
Transferable Strengths: ${transferableList}
Skills to Strengthen: ${strengthenList}
Skills to Learn: ${learnList}
Available Hours Per Week: ${input.availableHoursPerWeek}
`;
};
