export interface GapAnalysisPromptInput {
  currentRole: string;
  targetRole: string;
  currentSkills: string[];
  availableHoursPerWeek: number;
  retrievedContext?: string;
}

export const buildGapAnalysisPrompt = (input: GapAnalysisPromptInput): string => {
  return `${input.retrievedContext || ''}
You are a career planning assistant. Analyze the user's current skills strictly for the target role: "${input.targetRole}".
Classify EVERY user-entered skill into exactly one of:
- "already_relevant": directly useful as a core skill for "${input.targetRole}". Include a short reason.
- "transferable": not a core skill for "${input.targetRole}", but helps indirectly (e.g., Sales -> stakeholder communication and go-to-market for Product Manager). Explain HOW it helps.
- "not_relevant": does not apply to "${input.targetRole}" (e.g., JavaScript for Product Manager). Exclude it from the roadmap and give a one-line reason.

Then produce:
- "skills_to_strengthen": user skills that are already_relevant or transferable but need a specific add-on for "${input.targetRole}" (e.g., "Sales" -> add: "customer discovery interviews and pricing strategy").
- "skills_to_learn": core skills required for "${input.targetRole}" that the user is MISSING. Do NOT include any user skill here unless it is a specific new sub-skill.
- "readiness_percent": integer 0-100 estimating how ready the user is for "${input.targetRole}".
- "ai_recommended_weeks": integer estimating total weeks needed at ${input.availableHoursPerWeek} hours/week.

Rules:
- Output valid JSON only. No markdown, no backticks, no explanation.
- Every skill from Current Skills must appear in exactly one of already_relevant, transferable, or not_relevant.

Match this exact JSON schema:
{
  "goal": "${input.targetRole}",
  "readiness_percent": 0,
  "ai_recommended_weeks": 12,
  "already_relevant": [{ "skill": "string", "reason": "string" }],
  "transferable": [{ "skill": "string", "how_it_helps": "string" }],
  "not_relevant": [{ "skill": "string", "reason": "string" }],
  "skills_to_strengthen": [{ "skill": "string", "add_on": "string" }],
  "skills_to_learn": [{ "skill": "string", "priority": "high | medium | low" }]
}

Input data:
Current Role: ${input.currentRole}
Target Role: ${input.targetRole}
Current Skills: ${input.currentSkills.length ? input.currentSkills.join(', ') : 'None'}
Available Hours Per Week: ${input.availableHoursPerWeek}
`;
};
