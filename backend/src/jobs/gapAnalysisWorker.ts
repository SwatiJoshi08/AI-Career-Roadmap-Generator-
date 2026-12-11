import { Worker, Job } from 'bullmq';
import { redis } from '../config/redis';
import { GapAnalysis } from '../database/models/GapAnalysis';
import { CareerGoal } from '../database/models/CareerGoal';
import { Skill } from '../database/models/Skill';
import { CareerProfile } from '../database/models/CareerProfile';
import { OnetOccupation } from '../database/models/OnetOccupation';
import { generateTwoStepPathway } from '../integrations/ai/aiService';
import { generateFallbackPathway } from '../integrations/ai/aiFallback';
import { config } from '../config/env';
import { JobStatus, GoalPriority } from '../database/models/enums';

export const gapAnalysisWorker = new Worker(
  'gap-analysis-queue',
  async (job: Job) => {
    const { gapAnalysisId } = job.data;
    if (!gapAnalysisId) throw new Error('Missing gapAnalysisId');

    console.log('[Worker] Gap analysis job started:', gapAnalysisId);

    const gapAnalysis = await GapAnalysis.findById(gapAnalysisId);
    if (!gapAnalysis) throw new Error('GapAnalysis not found');

    gapAnalysis.jobStatus = JobStatus.PROCESSING;
    await gapAnalysis.save();

    try {
      const careerGoal = await CareerGoal.findById(gapAnalysis.careerGoalId);
      if (!careerGoal) throw new Error('CareerGoal not found');

      const skills = await Skill.find({ userId: gapAnalysis.userId, deletedAt: null });
      const careerProfile = await CareerProfile.findOne({ userId: gapAnalysis.userId, deletedAt: null });

      const currentRole = careerProfile?.currentRole || 'Student';
      const targetRole = careerGoal.occupationTitle || careerGoal.title || careerProfile?.targetRole || 'Target Role';

      // Calculate gaps from O*NET occupation if available
      if (careerGoal.occupationCode) {
        const onetOcc = await OnetOccupation.findOne({ occupationCode: careerGoal.occupationCode, deletedAt: null });
        if (onetOcc) {
          const userSkillNames = new Set(skills.map((s) => s.name.toLowerCase().trim()));
          const computedGaps: any[] = [];

          // Add skills
          for (const s of (onetOcc.skills || [])) {
            if (!userSkillNames.has(s.name.toLowerCase().trim())) {
              computedGaps.push({
                skillName: s.name,
                priority: s.importance >= 80 ? GoalPriority.HIGH : GoalPriority.MEDIUM,
                estimatedWeeks: Math.max(1, Math.ceil(s.importance / 20)),
              });
            }
          }

          // Add knowledge
          for (const k of (onetOcc.knowledge || [])) {
            if (!userSkillNames.has(k.name.toLowerCase().trim())) {
              computedGaps.push({
                skillName: k.name,
                priority: k.importance >= 80 ? GoalPriority.HIGH : GoalPriority.MEDIUM,
                estimatedWeeks: Math.max(1, Math.ceil(k.importance / 20)),
              });
            }
          }

          // Add abilities
          for (const a of (onetOcc.abilities || [])) {
            if (!userSkillNames.has(a.name.toLowerCase().trim())) {
              computedGaps.push({
                skillName: a.name,
                priority: a.importance >= 80 ? GoalPriority.HIGH : GoalPriority.MEDIUM,
                estimatedWeeks: Math.max(1, Math.ceil(a.importance / 20)),
              });
            }
          }

          gapAnalysis.identifiedGaps = computedGaps;
          await gapAnalysis.save();
        }
      }

      const input = {
        currentRole,
        targetRole,
        currentSkills: skills.map((s) => s.name),
        identifiedGaps: gapAnalysis.identifiedGaps.map((g) => g.skillName),
        availableHoursPerWeek: 10,
        targetDate: careerGoal.targetDate?.toISOString() || new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      };

      console.log('[Worker] Input built:', JSON.stringify(input));
      
      // Build context using RAG
      console.log('[Worker] Retrieving RAG context...');
      const { buildContextForGapAnalysis, formatContextForPrompt } = await import('../integrations/rag/contextBuilder');
      const ragContext = await buildContextForGapAnalysis(targetRole, input.identifiedGaps);
      const retrievedContextText = formatContextForPrompt(ragContext);

      // Save references to GapAnalysis
      const allRetrieved = [
        ...ragContext.occupations,
        ...ragContext.skills,
        ...ragContext.knowledge,
        ...ragContext.activities
      ];

      gapAnalysis.retrievedDocuments = allRetrieved.map(r => r.sourceId);
      gapAnalysis.retrievalScores = allRetrieved.map(r => r.score);

      const modelLabel = config.AI_PROVIDER === 'ollama' ? config.OLLAMA_MODEL : 'llama-3.3-70b-versatile';
      console.log(`[Worker] Calling AI provider=${config.AI_PROVIDER} model=${modelLabel}`);
      const timelineMode = (job.data.timelineMode as 'fit_target_date' | 'ai_recommended') || 'ai_recommended';
      const twoStep = await generateTwoStepPathway(
        { ...input, retrievedContext: retrievedContextText } as any,
        timelineMode
      );
      console.log(`[Worker] AI generation succeeded (provider=${config.AI_PROVIDER}, model=${twoStep.modelName})`);

      gapAnalysis.aiResult = {
        ...twoStep.result,
        gapClassification: twoStep.gapClassification,
        timelineStats: twoStep.timelineStats,
        timelineMode: twoStep.timelineMode,
        availableHoursPerWeek: input.availableHoursPerWeek,
      } as any;
      gapAnalysis.aiGenerated = true;
      gapAnalysis.jobStatus = JobStatus.COMPLETED;
      gapAnalysis.modelName = twoStep.modelName;
      gapAnalysis.promptVersion = twoStep.promptVersion;
      gapAnalysis.requestTimestamp = twoStep.requestTimestamp;
      gapAnalysis.responseTimestamp = twoStep.responseTimestamp;

      const skillsToLearn = twoStep.gapClassification.skills_to_learn ?? [];
      if (skillsToLearn.length > 0) {
        gapAnalysis.identifiedGaps = skillsToLearn.map((g) => ({
          skillName: g.skill,
          priority: g.priority as GoalPriority,
          estimatedWeeks: Math.max(1, Math.round(twoStep.result.totalWeeks / Math.max(1, skillsToLearn.length))),
        }));
      }

      await gapAnalysis.save();
      return { success: true, aiGenerated: true };

    } catch (error: any) {
      console.log(`[Worker] AI failed, using fallback: ${error.message}`);
      // Always use fallback on any error
      const fallbackResult = generateFallbackPathway(gapAnalysis.identifiedGaps);
      gapAnalysis.aiResult = fallbackResult as any;
      gapAnalysis.fallbackUsed = true;
      gapAnalysis.jobStatus = JobStatus.COMPLETED_WITH_FALLBACK;
      gapAnalysis.aiGenerated = false;
      await gapAnalysis.save();

      return { success: true, aiGenerated: false, fallbackUsed: true };
    }
  },
  {
    connection: redis as any,
    concurrency: 1,
    lockDuration: 300000,
  }
);

gapAnalysisWorker.on('completed', (job) => {
  if (config.LOG_LEVEL === 'debug') {
    console.log(`Job ${job.id} completed successfully`);
  }
});

gapAnalysisWorker.on('failed', (job, err) => {
  if (config.LOG_LEVEL === 'debug') {
    console.error(`Job ${job?.id} failed in worker wrapper:`, err);
  }
});
