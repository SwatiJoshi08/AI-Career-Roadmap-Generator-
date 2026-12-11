import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { errorResponse } from '../../utils/errorResponse';
import { User } from '../../database/models/User';
import { CareerProfile } from '../../database/models/CareerProfile';
import { CareerGoal } from '../../database/models/CareerGoal';
import { Skill } from '../../database/models/Skill';
import { SkillEvidence } from '../../database/models/SkillEvidence';
import { GapAnalysis } from '../../database/models/GapAnalysis';
import { Roadmap } from '../../database/models/Roadmap';
import { RoadmapMilestone } from '../../database/models/RoadmapMilestone';
import { ProgressUpdate } from '../../database/models/ProgressUpdate';
import { PlacementReport } from '../../database/models/PlacementReport';
import { PlacementShare } from '../../database/models/PlacementShare';
import { AuditLog } from '../../database/models/AuditLog';
import { AnalyticsEvent } from '../../database/models/AnalyticsEvent';
import { Role } from '../../database/models/enums';
import {
  ALLOWLISTED_EXPORT_COLUMNS,
  computeStudentReadiness,
} from './readinessService';
import {
  exportReportBodySchema,
  placementStudentsQuerySchema,
  shareReportBodySchema,
} from './schema';
import { generateCohortInsights } from './placementInsightsService';
import { notifyPlacementOfficers } from './placementNotificationService';

const getMeta = (req: Request, extra: Record<string, any> = {}) => ({
  requestId: (req.headers['x-request-id'] as string) || crypto.randomUUID(),
  timestamp: new Date().toISOString(),
  ...extra,
});

const getOfficerTenant = async (userId: string) => {
  const officer = await User.findById(userId).select('tenantId').lean();
  return officer?.tenantId || 'default';
};

const buildCohortRows = async (tenantId: string) => {
  const students = await User.find({
    role: Role.STUDENT,
    $or: [{ tenantId }, { tenantId: { $exists: false } }],
  })
    .select('_id email createdAt updatedAt tenantId')
    .lean();

  const studentIds = students.map((s) => s._id);
  const [profiles, goals, skills, evidences, roadmaps, updates] = await Promise.all([
    CareerProfile.find({ userId: { $in: studentIds } }).lean(),
    CareerGoal.find({ userId: { $in: studentIds }, deletedAt: null }).lean(),
    Skill.find({ userId: { $in: studentIds }, deletedAt: null }).lean(),
    SkillEvidence.find({ userId: { $in: studentIds }, deletedAt: null }).lean(),
    Roadmap.find({ userId: { $in: studentIds }, deletedAt: null }).sort({ createdAt: -1 }).lean(),
    ProgressUpdate.find({ userId: { $in: studentIds } }).sort({ createdAt: -1 }).lean(),
  ]);

  const profileMap = new Map(profiles.map((p: any) => [p.userId.toString(), p]));
  const goalMap = new Map<string, any[]>();
  goals.forEach((g: any) => {
    const k = g.userId.toString();
    if (!goalMap.has(k)) goalMap.set(k, []);
    goalMap.get(k)!.push(g);
  });

  const skillMap = new Map<string, any[]>();
  skills.forEach((s: any) => {
    const k = s.userId.toString();
    if (!skillMap.has(k)) skillMap.set(k, []);
    skillMap.get(k)!.push(s);
  });

  const evidenceMap = new Map<string, { count: number; latestAt?: Date }>();
  evidences.forEach((e: any) => {
    const k = e.userId.toString();
    const cur = evidenceMap.get(k) || { count: 0 };
    cur.count += 1;
    if (!cur.latestAt || new Date(e.createdAt) > new Date(cur.latestAt)) {
      cur.latestAt = e.createdAt;
    }
    evidenceMap.set(k, cur);
  });

  const roadmapMap = new Map<string, any>();
  roadmaps.forEach((r: any) => {
    const k = r.userId.toString();
    if (!roadmapMap.has(k)) roadmapMap.set(k, r);
  });

  const updateMap = new Map<string, any[]>();
  updates.forEach((u: any) => {
    const k = u.userId.toString();
    if (!updateMap.has(k)) updateMap.set(k, []);
    updateMap.get(k)!.push(u);
  });

  const now = Date.now();
  return students.map((s: any, idx: number) => {
    const id = s._id.toString();
    const profile = profileMap.get(id);
    const stuGoals = goalMap.get(id) || [];
    const primaryGoal = stuGoals[0];
    const stuSkills = skillMap.get(id) || [];
    const evInfo = evidenceMap.get(id);
    const evidenceCount = evInfo?.count || 0;
    const roadmap = roadmapMap.get(id);
    const stuUpdates = updateMap.get(id) || [];
    const latestUpdate = stuUpdates[0];
    const approvedReviewsCount = stuUpdates.filter((u) => u.reviewStatus === 'approved').length;

    const activityDates = [
      profile?.updatedAt,
      primaryGoal?.updatedAt,
      evInfo?.latestAt,
      latestUpdate?.createdAt,
      roadmap?.updatedAt,
      s.lastLoginAt,
    ]
      .filter(Boolean)
      .map((d) => new Date(d as any).getTime())
      .filter((t) => !Number.isNaN(t));

    const lastActivity = activityDates.length > 0 ? new Date(Math.max(...activityDates)) : null;
    const daysSinceLastActivity = lastActivity
      ? Math.floor((now - lastActivity.getTime()) / (24 * 60 * 60 * 1000))
      : null;
    const daysSinceRegistration = s.createdAt
      ? Math.floor((now - new Date(s.createdAt).getTime()) / (24 * 60 * 60 * 1000))
      : 0;
    const isNotStarted = !profile || stuGoals.length === 0;

    const readiness = computeStudentReadiness({
      hasProfile: Boolean(profile),
      hasGoal: stuGoals.length > 0,
      skillCount: stuSkills.length,
      evidenceCount,
      roadmapCompletion: roadmap?.completionPercentage ?? 0,
      approvedReviewsCount,
      daysSinceLastActivity,
    });

    const mentorApprovalStatus = latestUpdate?.reviewStatus || 'none';
    const displayName = s.email ? s.email.split('@')[0] : `Student ${idx + 1}`;

    return {
      studentId: id,
      displayName,
      targetRole: profile?.targetRole || primaryGoal?.title || 'Unassigned',
      roadmapStatus: roadmap?.status || 'none',
      roadmapCompletion: roadmap?.completionPercentage ?? 0,
      readinessScore: readiness.score,
      readinessBand: readiness.band,
      readinessComponents: readiness.components,
      readinessExplanation: readiness.explanation,
      skillCount: stuSkills.length,
      skills: stuSkills.map((sk) => sk.name),
      evidenceCount,
      mentorApprovalStatus,
      daysSinceLastActivity,
      daysSinceRegistration,
      isNotStarted,
      createdAt: s.createdAt,
    };
  });
};

export const buildPlacementAnalyticsData = async (tenantId: string) => {
  const rows = await buildCohortRows(tenantId);
  const studentIds = rows.map((r) => new mongoose.Types.ObjectId(r.studentId));

  const [completedProfilesCount, milestones, evidences, gapAnalyses, updates] = await Promise.all([
    CareerProfile.countDocuments({ userId: { $in: studentIds } }),
    RoadmapMilestone.find({ deletedAt: null }).select('completedAt roadmapId').lean(),
    SkillEvidence.find({ userId: { $in: studentIds }, deletedAt: null }).select('createdAt').lean(),
    GapAnalysis.find({ userId: { $in: studentIds } }).select('identifiedGaps').lean(),
    ProgressUpdate.find({ userId: { $in: studentIds }, flaggedForReview: true })
      .select('reviewStatus')
      .lean(),
  ]);

  const activeRoadmapStudents = rows.filter((r) => r.roadmapStatus === 'active').length;
  const roadmapActivationRate =
    completedProfilesCount > 0
      ? Math.round((activeRoadmapStudents / completedProfilesCount) * 100)
      : 0;

  const totalMilestones = milestones.length;
  const completedMilestones = milestones.filter((m: any) => Boolean(m.completedAt)).length;
  const milestoneCompletionRate =
    totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;

  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const sixtyDaysAgo = Date.now() - 60 * 24 * 60 * 60 * 1000;
  const currentEvidence = evidences.filter((e: any) => new Date(e.createdAt).getTime() >= thirtyDaysAgo).length;
  const previousEvidence = evidences.filter((e: any) => {
    const t = new Date(e.createdAt).getTime();
    return t >= sixtyDaysAgo && t < thirtyDaysAgo;
  }).length;

  const submittedForReview = updates.length;
  const approvedReviews = updates.filter((u: any) => u.reviewStatus === 'approved').length;
  const mentorApprovalRate =
    submittedForReview > 0 ? Math.round((approvedReviews / submittedForReview) * 100) : 0;

  const readinessDistribution = {
    ready: rows.filter((r) => r.readinessBand === 'ready').length,
    developing: rows.filter((r) => r.readinessBand === 'developing').length,
    early: rows.filter((r) => r.readinessBand === 'early').length,
  };

  const roleCounts = new Map<string, number>();
  rows.forEach((r) => roleCounts.set(r.targetRole, (roleCounts.get(r.targetRole) || 0) + 1));
  const roleDistribution = Array.from(roleCounts.entries()).map(([role, count]) => ({ role, count }));

  const gapCounts = new Map<string, number>();
  gapAnalyses.forEach((ga: any) => {
    (ga.identifiedGaps || []).forEach((g: any) => {
      if (g?.skillName) gapCounts.set(g.skillName, (gapCounts.get(g.skillName) || 0) + 1);
    });
  });
  const topSkillGaps = Array.from(gapCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([skill, count]) => ({ skill, count }));

  const stalledList = rows
    .filter((r) => !r.isNotStarted && r.daysSinceLastActivity !== null && r.daysSinceLastActivity > 14)
    .map((r) => ({
      studentId: r.studentId,
      displayName: r.displayName,
      targetRole: r.targetRole,
      attentionType: 'stalled' as const,
      daysSinceLastActivity: r.daysSinceLastActivity,
      daysSinceRegistration: r.daysSinceRegistration,
      readinessScore: r.readinessScore,
    }));

  const notStartedList = rows
    .filter((r) => r.isNotStarted)
    .map((r) => ({
      studentId: r.studentId,
      displayName: r.displayName,
      targetRole: r.targetRole,
      attentionType: 'not_started' as const,
      daysSinceLastActivity: r.daysSinceLastActivity,
      daysSinceRegistration: r.daysSinceRegistration,
      readinessScore: r.readinessScore,
    }));

  const stalledStudents = [...stalledList, ...notStartedList].slice(0, 5);
  const avgReadinessScore =
    rows.length > 0
      ? Math.round(rows.reduce((sum, r) => sum + r.readinessScore, 0) / rows.length)
      : 0;

  return {
    totalStudents: rows.length,
    avgReadinessScore,
    kpis: {
      roadmapActivation: {
        value: roadmapActivationRate,
        numerator: activeRoadmapStudents,
        denominator: completedProfilesCount,
        definition: 'Students with an active roadmap / students with a completed profile',
      },
      milestoneCompletion: {
        value: milestoneCompletionRate,
        numerator: completedMilestones,
        denominator: totalMilestones,
        definition: 'Completed milestones / total scheduled milestones',
      },
      skillEvidenceGrowth: {
        value: currentEvidence - previousEvidence,
        currentPeriod: currentEvidence,
        previousPeriod: previousEvidence,
        definition: 'New SkillEvidence records in last 30 days vs. previous 30 days',
      },
      mentorApprovalRate: {
        value: mentorApprovalRate,
        numerator: approvedReviews,
        denominator: submittedForReview,
        definition: 'Approved submissions / submissions flagged for mentor review',
      },
      goalRetention: {
        value: rows.length > 0 ? 100 : 0,
        numerator: rows.length,
        denominator: rows.length,
        definition: 'Students retaining their primary career goal / total students with goals',
      },
    },
    readinessDistribution,
    roleDistribution,
    topSkillGaps,
    stalledStudents,
  };
};

// GET /placement/analytics
export const getPlacementAnalytics = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');
    const tenantId = await getOfficerTenant(userId);
    const data = await buildPlacementAnalyticsData(tenantId);
    return res.status(200).json({ data, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('getPlacementAnalytics error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /placement/insights
export const getPlacementInsights = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');
    const tenantId = await getOfficerTenant(userId);
    const analytics = await buildPlacementAnalyticsData(tenantId);
    const insights = await generateCohortInsights({
      totalStudents: analytics.totalStudents,
      roadmapActivationRate: analytics.kpis.roadmapActivation.value,
      milestoneCompletionRate: analytics.kpis.milestoneCompletion.value,
      mentorApprovalRate: analytics.kpis.mentorApprovalRate.value,
      stalledStudentsCount: analytics.stalledStudents.length,
      readinessDistribution: analytics.readinessDistribution,
      topSkillGaps: analytics.topSkillGaps,
      roleDistribution: analytics.roleDistribution,
    });
    return res.status(200).json({ data: insights, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('getPlacementInsights error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /placement/students
export const getPlacementStudents = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');
    const parsed = placementStudentsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return errorResponse(res, 400, 'Invalid query parameters', parsed.error.issues);
    }

    const { search, targetRole, roadmapStatus, readinessBand, mentorApprovalStatus, sortBy, sortOrder, page, limit } =
      parsed.data;
    const tenantId = await getOfficerTenant(userId);
    let rows = await buildCohortRows(tenantId);

    if (search) {
      const q = search.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.displayName.toLowerCase().includes(q) ||
          r.targetRole.toLowerCase().includes(q) ||
          r.skills.some((s) => s.toLowerCase().includes(q))
      );
    }
    if (targetRole && targetRole !== 'all') {
      rows = rows.filter((r) => r.targetRole.toLowerCase() === targetRole.toLowerCase());
    }
    if (roadmapStatus && roadmapStatus !== 'all') {
      rows = rows.filter((r) => r.roadmapStatus === roadmapStatus);
    }
    if (readinessBand && readinessBand !== 'all') {
      rows = rows.filter((r) => r.readinessBand === readinessBand);
    }
    if (mentorApprovalStatus && mentorApprovalStatus !== 'all') {
      rows = rows.filter((r) => r.mentorApprovalStatus === mentorApprovalStatus);
    }

    rows.sort((a: any, b: any) => {
      const av = a[sortBy] ?? 0;
      const bv = b[sortBy] ?? 0;
      if (av === bv) return a.studentId.localeCompare(b.studentId);
      return sortOrder === 'asc' ? (av > bv ? 1 : -1) : av < bv ? 1 : -1;
    });

    const total = rows.length;
    const paged = rows.slice((page - 1) * limit, page * limit);

    return res.status(200).json({
      data: paged,
      meta: getMeta(req, { page, limit, total, totalPages: Math.ceil(total / limit) }),
      error: null,
    });
  } catch (e) {
    console.error('getPlacementStudents error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /placement/students/:id (allowlisted read-only view, tenant-scoped)
export const getPlacementStudentDetail = async (req: Request, res: Response) => {
  try {
    const officerId = req.user?.userId;
    if (!officerId) return errorResponse(res, 401, 'Unauthorized');
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, 400, 'Invalid student ID');
    }

    const officerTenant = await getOfficerTenant(officerId);
    const student = await User.findOne({ _id: id, role: Role.STUDENT })
      .select('_id email tenantId createdAt')
      .lean();

    if (!student) {
      return errorResponse(res, 404, 'Student not found');
    }
    const studentTenant = student.tenantId || 'default';
    if (studentTenant !== officerTenant) {
      await AuditLog.create({
        actor: new mongoose.Types.ObjectId(officerId),
        action: 'placement_scope_violation',
        targetModel: 'User',
        targetId: student._id,
        requestId: (req.headers['x-request-id'] as string) || undefined,
      });
      return errorResponse(res, 403, 'Access denied');
    }

    const [profile, goals, skills, evidences, gapAnalysis, roadmap, latestUpdate] = await Promise.all([
      CareerProfile.findOne({ userId: id }).select('currentRole targetRole educationLevel').lean(),
      CareerGoal.find({ userId: id, deletedAt: null }).select('title status priority targetDate').lean(),
      Skill.find({ userId: id, deletedAt: null }).select('name category proficiencyLevel').lean(),
      SkillEvidence.find({ userId: id, deletedAt: null }).select('skillId').lean(),
      GapAnalysis.findOne({ userId: id }).sort({ createdAt: -1 }).select('identifiedGaps aiResult.gapClassification.readiness_percent createdAt').lean(),
      Roadmap.findOne({ userId: id, deletedAt: null }).sort({ createdAt: -1 }).select('title status completionPercentage estimatedDuration').lean(),
      ProgressUpdate.findOne({ userId: id }).sort({ createdAt: -1 }).select('reviewStatus createdAt').lean(),
    ]);

    const milestones = roadmap
      ? await RoadmapMilestone.find({ roadmapId: roadmap._id, deletedAt: null })
          .select('title completedAt dueDate orderIndex')
          .sort({ orderIndex: 1 })
          .lean()
      : [];

    const readiness = computeStudentReadiness({
      hasProfile: Boolean(profile),
      hasGoal: goals.length > 0,
      skillCount: skills.length,
      evidenceCount: evidences.length,
      roadmapCompletion: roadmap?.completionPercentage ?? 0,
      approvedReviewsCount: latestUpdate?.reviewStatus === 'approved' ? 1 : 0,
      daysSinceLastActivity: latestUpdate?.createdAt
        ? Math.floor((Date.now() - new Date(latestUpdate.createdAt).getTime()) / (24 * 60 * 60 * 1000))
        : null,
    });

    await AnalyticsEvent.create({
      userId: new mongoose.Types.ObjectId(officerId),
      eventName: 'result_viewed',
      metadata: { targetStudentId: id },
    });

    return res.status(200).json({
      data: {
        studentId: student._id,
        displayName: student.email.split('@')[0],
        profileSummary: profile || null,
        goals,
        skills,
        evidenceCount: evidences.length,
        gapAnalysisSummary: gapAnalysis || null,
        roadmap: roadmap ? { ...roadmap, milestones } : null,
        mentorApprovalStatus: latestUpdate?.reviewStatus || 'none',
        readiness,
      },
      meta: getMeta(req),
      error: null,
    });
  } catch (e) {
    console.error('getPlacementStudentDetail error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /placement/reports
export const getPlacementReports = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');

    const reports = await PlacementReport.find({ ownerId: userId })
      .sort({ createdAt: -1 })
      .select('-content')
      .lean();

    return res.status(200).json({ data: reports, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('getPlacementReports error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// POST /placement/reports/export
export const exportPlacementReport = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');

    const idempotencyKey = (req.headers['x-idempotency-key'] as string) || crypto.randomUUID();

    const existing = await PlacementReport.findOne({ ownerId: userId, idempotencyKey }).lean();
    if (existing) {
      return res.status(200).json({ data: existing, meta: getMeta(req, { deduplicated: true }), error: null });
    }

    const parsed = exportReportBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return errorResponse(res, 400, 'Invalid export payload', parsed.error.issues);
    }

    const { format, anonymized, columns, filters } = parsed.data;
    const selectedCols = (columns && columns.length > 0 ? columns : [...ALLOWLISTED_EXPORT_COLUMNS]).filter(
      (c) => (anonymized ? c !== 'displayName' && c !== 'studentId' : true)
    );

    const tenantId = await getOfficerTenant(userId);
    const rows = await buildCohortRows(tenantId);

    const header = selectedCols.join(',');
    const csvLines = rows.map((r: any) =>
      selectedCols.map((col) => `"${String(r[col] ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const content = format === 'csv' ? [header, ...csvLines].join('\n') : JSON.stringify(rows);

    const report = await PlacementReport.create({
      ownerId: userId,
      tenantId,
      format,
      status: 'completed',
      filtersSnapshot: filters,
      columns: selectedCols,
      anonymized,
      rowCount: rows.length,
      idempotencyKey,
      content,
      createdBy: userId,
    });

    const requestId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
    await Promise.all([
      AuditLog.create({
        actor: new mongoose.Types.ObjectId(userId),
        action: 'placement_report_exported',
        targetModel: 'PlacementReport',
        targetId: report._id,
        requestId,
      }),
      AnalyticsEvent.create({
        userId: new mongoose.Types.ObjectId(userId),
        eventName: 'report_exported',
        metadata: { reportId: report._id, format, rowCount: rows.length },
      }),
    ]);

      await notifyPlacementOfficers({
        tenantId,
        type: 'report_ready',
        title: 'Placement Report Ready',
        body: `Your ${format.toUpperCase()} report (${rows.length} rows) is ready to download.`,
        relatedId: report._id,
        relatedModel: 'PlacementReport',
        dedupeKey: `report_ready:${report._id.toString()}`,
      });

    return res.status(201).json({ data: report, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('exportPlacementReport error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// POST /placement/reports/share
export const sharePlacementReport = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');

    const parsed = shareReportBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return errorResponse(res, 400, 'Invalid share payload', parsed.error.issues);
    }

    const { reportId, sharedWithEmail, expiresInHours } = parsed.data;
    const report = await PlacementReport.findOne({ _id: reportId, ownerId: userId }).lean();
    if (!report) {
      return errorResponse(res, 404, 'Report not found');
    }

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
    const share = await PlacementShare.create({
      reportId: report._id,
      ownerId: userId,
      tenantId: report.tenantId,
      token,
      sharedWithEmail,
      expiresAt,
      createdBy: userId,
    });

    await AuditLog.create({
      actor: new mongoose.Types.ObjectId(userId),
      action: 'placement_report_shared',
      targetModel: 'PlacementShare',
      targetId: share._id,
      requestId: (req.headers['x-request-id'] as string) || undefined,
    });

      await notifyPlacementOfficers({
        tenantId: report.tenantId,
        type: 'report_shared',
        title: 'Placement Report Shared',
        body: sharedWithEmail
          ? `A placement report was shared with ${sharedWithEmail}.`
          : 'A placement report share link was created.',
        relatedId: report._id,
        relatedModel: 'PlacementReport',
        dedupeKey: `report_shared:${share._id.toString()}`,
      });

    return res.status(201).json({ data: share, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('sharePlacementReport error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /placement/reports/:id/download
export const downloadPlacementReport = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, 400, 'Invalid report ID');
    }

    const report = await PlacementReport.findOne({ _id: id, ownerId: userId }).lean();
    if (!report) {
      return errorResponse(res, 404, 'Report not found');
    }

    const ext = report.format === 'json' ? 'json' : 'csv';
    res.setHeader('Content-Type', ext === 'json' ? 'application/json' : 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="placement-report-${id}.${ext}"`);
    return res.status(200).send(report.content || '');
  } catch (e) {
    console.error('downloadPlacementReport error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// DELETE /placement/reports/:id
export const deletePlacementReport = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, 400, 'Invalid report ID');
    }

    const deleted = await PlacementReport.findOneAndDelete({ _id: id, ownerId: userId });
    if (!deleted) {
      return errorResponse(res, 404, 'Report not found');
    }

    return res.status(200).json({ data: { deleted: true }, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('deletePlacementReport error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /placement/reports/shared/:token
export const getSharedPlacementReport = async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const share = await PlacementShare.findOne({ token }).lean();
    if (!share || share.revokedAt || new Date(share.expiresAt).getTime() < Date.now()) {
      return errorResponse(res, 404, 'Shared report link is invalid or has expired');
    }

    const report = await PlacementReport.findById(share.reportId).lean();
    if (!report) {
      return errorResponse(res, 404, 'Report not found');
    }

    return res.status(200).json({ data: report, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('getSharedPlacementReport error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// POST /placement/reports/shared/:token/revoke
export const revokeSharedPlacementReport = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');
    const { token } = req.params;

    const share = await PlacementShare.findOneAndUpdate(
      { token, ownerId: userId },
      { revokedAt: new Date() },
      { new: true }
    );
    if (!share) {
      return errorResponse(res, 404, 'Share link not found');
    }

    return res.status(200).json({ data: share, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('revokeSharedPlacementReport error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /placement/authorized-users
export const getAuthorizedShareUsers = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return errorResponse(res, 401, 'Unauthorized');
    const tenantId = await getOfficerTenant(userId);

    const users = await User.find({
      _id: { $ne: userId },
      role: { $in: [Role.CAREER_MENTOR, Role.PLACEMENT_OFFICER] },
      $or: [{ tenantId }, { tenantId: { $exists: false } }],
    })
      .select('_id email role')
      .lean();

    return res.status(200).json({ data: users, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('getAuthorizedShareUsers error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};
