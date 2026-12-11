import OpenAI from 'openai';
import { z } from 'zod';
import { config } from '../../config/env';
import { AiServiceError, AiOutputValidationError } from '../../common/errors';
import { buildPrompt, CareerPathwayInput } from './prompts/career-pathway-v1';
import { buildGapAnalysisPrompt, GapAnalysisPromptInput } from './prompts/gap-analysis-v1';
import { ollamaGenerateJson } from './ollamaClient';
import { computeTimelineStats, postProcessRoadmap } from './roadmapPostProcessor';

const inputSchema = z.object({
  currentRole: z.string(),
  targetRole: z.string(),
  currentSkills: z.array(z.string()),
  identifiedGaps: z.array(z.string()),
  availableHoursPerWeek: z.number(),
  targetDate: z.string(),
});

const outputSchema = z.object({
  phases: z.array(
    z.object({
      title: z.string(),
      durationWeeks: z.number(),
      skills: z.array(z.string()),
      resources: z.array(
        z.object({
          title: z.string(),
          url: z.string().optional().default(''),
          type: z.string(),
          reason: z.string().optional().default(''),
        })
      ),
      milestones: z.array(
        z.object({
          title: z.string(),
          description: z.string(),
        })
      ),
    })
  ),
  totalWeeks: z.number(),
  deferredSkills: z.array(z.string()).optional().default([]),
  confidenceNote: z.string().max(200),
  limitations: z.string().max(300),
  identifiedGaps: z
    .array(
      z.object({
        skillName: z.string(),
        priority: z.enum(['high', 'medium', 'low']),
        estimatedWeeks: z.number(),
      })
    )
    .optional()
    .default([]),
});

const openai = new OpenAI({
  baseURL: 'https://www.google.com/search?q=v1+api.groq.com',
  apiKey: config.GROQ_API_KEY,
});

const callProvider = async (prompt: string): Promise<{ text: string; modelName: string }> => {
  if (config.AI_PROVIDER === 'ollama') {
    const text = await ollamaGenerateJson(prompt);
    return { text, modelName: config.OLLAMA_MODEL };
  }

  try {
    // Call Gemini/GROQ API with 15s timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const response = await openai.chat.completions.create(
      {
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        response_format: { type: 'json_object' },
      },
      {
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);
    return {
      text: response.choices[0]?.message?.content || '',
      modelName: 'llama-3.3-70b-versatile',
    };
  } catch (error) {
    throw new AiServiceError(`AI execution failed: ${(error as Error).message}`, error);
  }
};

export const gapAnalysisOutputSchema = z.object({
  goal: z.string(),
  readiness_percent: z.number().min(0).max(100),
  ai_recommended_weeks: z.number().min(1).default(12),
  already_relevant: z.array(z.object({ skill: z.string(), reason: z.string() })).default([]),
  transferable: z.array(z.object({ skill: z.string(), how_it_helps: z.string() })).default([]),
  not_relevant: z.array(z.object({ skill: z.string(), reason: z.string() })).default([]),
  skills_to_strengthen: z.array(z.object({ skill: z.string(), add_on: z.string() })).default([]),
  skills_to_learn: z
    .array(z.object({ skill: z.string(), priority: z.enum(['high', 'medium', 'low']) }))
    .default([]),
});

export type GapAnalysisClassification = z.infer<typeof gapAnalysisOutputSchema>;

const parseAndValidateWithSchema = <T>(text: string, schema: z.ZodType<T>): T => {
  let parsedJson: unknown;
  try {
    const cleanedText = text.replace(/```json/g, '').replace(/```/g, '').trim();
    parsedJson = JSON.parse(cleanedText);
  } catch (error) {
    throw new AiOutputValidationError('Failed to parse AI output as JSON', error);
  }

  try {
    return schema.parse(parsedJson);
  } catch (error) {
    if (config.LOG_LEVEL === 'debug') {
      console.debug('AI Output validation error details:', error);
    } else {
      console.error('AI output validation failed');
    }
    throw new AiOutputValidationError('AI output validation failed', error);
  }
};

const callWithRetry = async <T>(prompt: string, schema: z.ZodType<T>) => {
  if (config.LOG_LEVEL === 'debug') {
    console.debug('[AI Service] Prompt:', prompt);
  }

  let { text, modelName } = await callProvider(prompt);

  if (config.LOG_LEVEL === 'debug') {
    console.debug('[AI Service] Raw response:', text);
  }

  try {
    const validated = parseAndValidateWithSchema(text, schema);
    return { validated, modelName };
  } catch (error) {
    if (!(error instanceof AiOutputValidationError)) {
      throw error;
    }

    const retryPrompt = `${prompt}\nReturn ONLY the JSON object matching the schema.`;
    const retryResponse = await callProvider(retryPrompt);
    text = retryResponse.text;
    modelName = retryResponse.modelName;

    if (config.LOG_LEVEL === 'debug') {
      console.debug('[AI Service] Retry raw response:', text);
    }

    const validated = parseAndValidateWithSchema(text, schema);
    return { validated, modelName };
  }
};

export const analyzeSkillGaps = async (input: GapAnalysisPromptInput) => {
  const prompt = buildGapAnalysisPrompt(input);
  return callWithRetry(prompt, gapAnalysisOutputSchema);
};

export const generateCareerPathway = async (input: CareerPathwayInput, notRelevantSkills: string[] = []) => {
  // 1. Validate input
  const validatedInput = inputSchema.parse(input);

  // 2. Build prompt
  const promptVersion = 'career-pathway-v1';
  const prompt = buildPrompt({ ...input, ...validatedInput });

  const requestTimestamp = new Date();
  const { validated, modelName } = await callWithRetry(prompt, outputSchema);
  const cleanedResult = postProcessRoadmap(validated, notRelevantSkills);
  const responseTimestamp = new Date();

  return {
    result: cleanedResult,
    modelName,
    promptVersion,
    requestTimestamp,
    responseTimestamp,
  };
};

export const generateTwoStepPathway = async (
  input: CareerPathwayInput,
  timelineMode: 'fit_target_date' | 'ai_recommended' = 'ai_recommended'
) => {
  const requestTimestamp = new Date();

  // Step 1: Per-goal skill relevance & gap analysis
  const { validated: gapClassification, modelName } = await analyzeSkillGaps({
    currentRole: input.currentRole,
    targetRole: input.targetRole,
    currentSkills: input.currentSkills,
    availableHoursPerWeek: input.availableHoursPerWeek,
    retrievedContext: input.retrievedContext,
  });

  const aiRecommendedWeeks = gapClassification.ai_recommended_weeks ?? 12;
  const timelineStats = computeTimelineStats(
    input.targetDate,
    aiRecommendedWeeks,
    input.availableHoursPerWeek
  );

  const effectiveMode =
    timelineStats.availableWeeks === null ? 'ai_recommended' : timelineMode;

  const notRelevantSkills = (gapClassification.not_relevant ?? []).map((s) => s.skill);
  const relevantSkills = (gapClassification.already_relevant ?? []).map((s) => s.skill);

  // Step 2: Roadmap generation using ONLY relevant/strengthen/learn skills
  const roadmapResponse = await generateCareerPathway(
    {
      ...input,
      relevantSkills,
      transferableSkills: gapClassification.transferable,
      skillsToStrengthen: gapClassification.skills_to_strengthen,
      skillsToLearn: gapClassification.skills_to_learn,
      timelineMode: effectiveMode,
      availableWeeks: timelineStats.availableWeeks,
      aiRecommendedWeeks: gapClassification.ai_recommended_weeks,
    },
    notRelevantSkills
  );

  return {
    gapClassification,
    timelineStats,
    timelineMode: effectiveMode,
    result: roadmapResponse.result,
    modelName,
    promptVersion: 'career-pathway-v2-two-step',
    requestTimestamp,
    responseTimestamp: roadmapResponse.responseTimestamp,
  };
};
