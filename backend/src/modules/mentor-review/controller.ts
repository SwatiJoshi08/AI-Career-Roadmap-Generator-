import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { errorResponse } from '../../utils/errorResponse';
import { ProgressUpdate } from '../../database/models/ProgressUpdate';
import { MentorComment } from '../../database/models/MentorComment';
import { MentorNote } from '../../database/models/MentorNote';
import { User } from '../../database/models/User';
import { CareerProfile } from '../../database/models/CareerProfile';
import { CareerGoal } from '../../database/models/CareerGoal';
import { Skill } from '../../database/models/Skill';
import { GapAnalysis } from '../../database/models/GapAnalysis';
import { Roadmap } from '../../database/models/Roadmap';
import { RoadmapMilestone } from '../../database/models/RoadmapMilestone';
import { Notification } from '../../database/models/Notification';
import { AuditLog } from '../../database/models/AuditLog';
import { Role } from '../../database/models/enums';
import { stripHtml } from '../../common/sanitize';

const getMeta = (req: Request, extra: Record<string, any> = {}) => ({
  requestId: (req.headers['x-request-id'] as string) || crypto.randomUUID(),
  timestamp: new Date().toISOString(),
  ...extra,
});

const recalculateRoadmapCompletion = async (roadmapId: mongoose.Types.ObjectId | string) => {
  const milestones = await RoadmapMilestone.find({ roadmapId, deletedAt: null });
  const total = milestones.length;
  const completed = milestones.filter((m) => Boolean(m.completedAt)).length;
  const completionPercentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  await Roadmap.findByIdAndUpdate(roadmapId, { completionPercentage });
  return completionPercentage;
};

export const buildMentorDashboardData = async () => {
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

  const [
    pendingReviews,
    approvedThisWeek,
    changesRequested,
    totalStudents,
    activeRoadmaps,
    recentSubmissions,
    oldPendingUpdates,
  ] = await Promise.all([
    ProgressUpdate.countDocuments({
      $or: [{ reviewStatus: 'pending' }, { flaggedForReview: true, reviewStatus: { $in: [null, 'pending'] } }],
    }),
    ProgressUpdate.countDocuments({ reviewStatus: 'approved', reviewedAt: { $gte: oneWeekAgo } }),
    ProgressUpdate.countDocuments({ reviewStatus: 'changes_requested' }),
    User.countDocuments({ role: Role.STUDENT }),
    Roadmap.find({ status: 'active', deletedAt: null }).select('userId completionPercentage'),
    ProgressUpdate.find({ flaggedForReview: true })
      .sort({ createdAt: -1 })
      .limit(5)
      .populate('userId', 'email')
      .populate('milestoneId', 'title')
      .populate('roadmapId', 'title completionPercentage'),
    ProgressUpdate.find({
      reviewStatus: 'pending',
      createdAt: { $lte: threeDaysAgo },
    })
      .select('userId createdAt')
      .populate('userId', 'email'),
  ]);

  const avgRoadmapCompletion =
    activeRoadmaps.length > 0
      ? Math.round(
          activeRoadmaps.reduce((sum, r) => sum + (r.completionPercentage || 0), 0) /
            activeRoadmaps.length
        )
      : 0;

  const attentionMap = new Map<string, { studentId: string; email: string; reason: string }>();
  for (const u of oldPendingUpdates) {
    const stu = u.userId as any;
    if (stu?._id) {
      attentionMap.set(stu._id.toString(), {
        studentId: stu._id.toString(),
        email: stu.email,
        reason: 'Pending review older than 3 days',
      });
    }
  }
  const zeroProgressUsers = activeRoadmaps.filter((r) => (r.completionPercentage || 0) === 0);
  if (zeroProgressUsers.length > 0) {
    const users = await User.find({
      _id: { $in: zeroProgressUsers.map((r) => r.userId) },
      role: Role.STUDENT,
    }).select('email');
    for (const stu of users) {
      const id = stu._id.toString();
      if (!attentionMap.has(id)) {
        attentionMap.set(id, {
          studentId: id,
          email: stu.email,
          reason: '0% roadmap progress',
        });
      }
    }
  }

  return {
    pendingReviews,
    approvedThisWeek,
    changesRequested,
    totalStudents,
    avgRoadmapCompletion,
    recentSubmissions,
    studentsNeedingAttention: Array.from(attentionMap.values()),
  };
};

// GET /mentor/dashboard
export const getMentorDashboard = async (req: Request, res: Response) => {
  try {
    const data = await buildMentorDashboardData();
    return res.status(200).json({ data, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('getMentorDashboard error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /mentor/queue
export const getMentorQueue = async (req: Request, res: Response) => {
  try {
    const status = (req.query.status as string) || 'pending';
    const search = ((req.query.search as string) || '').trim();
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));

    const filter: any = {};
    if (status !== 'all') {
      if (status === 'pending') {
        filter.$or = [
          { reviewStatus: 'pending' },
          { flaggedForReview: true, reviewStatus: { $in: [null, 'not_requested'] } },
        ];
      } else {
        filter.reviewStatus = status;
      }
    }

    if (search) {
      const matchingUsers = await User.find({
        email: { $regex: search, $options: 'i' },
      }).select('_id');
      filter.userId = { $in: matchingUsers.map((u) => u._id) };
    }

    const [total, updates] = await Promise.all([
      ProgressUpdate.countDocuments(filter),
      ProgressUpdate.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'email')
        .populate('milestoneId', 'title description dueDate completedAt')
        .populate('roadmapId', 'title completionPercentage')
        .lean(),
    ]);

    console.log(`[MentorQueue] status=${status} total=${total} returned=${updates.length}`);

    const userIds = Array.from(
      new Set(updates.map((u: any) => u.userId?._id?.toString()).filter(Boolean))
    );
    const profiles = await CareerProfile.find({ userId: { $in: userIds } })
      .select('userId currentRole targetRole')
      .lean();
    const profileMap = new Map(profiles.map((p: any) => [p.userId.toString(), p]));

    const enriched = updates.map((u: any) => ({
      ...u,
      student: {
        _id: u.userId?._id,
        email: u.userId?.email,
        profile: u.userId?._id ? profileMap.get(u.userId._id.toString()) || null : null,
      },
    }));

    return res.status(200).json({
      data: enriched,
      meta: getMeta(req, { page, limit, total, totalPages: Math.ceil(total / limit) }),
      error: null,
    });
  } catch (e) {
    console.error('getMentorQueue error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /mentor/updates/:id
export const getMentorUpdateDetail = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, 400, 'Invalid update ID');
    }

    const update = await ProgressUpdate.findById(id)
      .populate('userId', 'email')
      .populate('milestoneId', 'title description dueDate completedAt')
      .populate('roadmapId', 'title completionPercentage')
      .lean();

    if (!update) {
      return errorResponse(res, 404, 'Progress update not found');
    }

    const [profile, comments] = await Promise.all([
      CareerProfile.findOne({ userId: (update.userId as any)?._id }).select('currentRole targetRole').lean(),
      MentorComment.find({ targetId: update._id, targetModel: 'ProgressUpdate' })
        .sort({ createdAt: 1 })
        .populate('mentorId', 'email')
        .lean(),
    ]);

    return res.status(200).json({
      data: {
        ...update,
        studentProfile: profile || null,
        comments,
      },
      meta: getMeta(req),
      error: null,
    });
  } catch (e) {
    console.error('getMentorUpdateDetail error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// POST /mentor/updates/:id/review
export const reviewProgressUpdate = async (req: Request, res: Response) => {
  try {
    const mentorId = req.user?.userId;
    if (!mentorId) return errorResponse(res, 401, 'Unauthorized');

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return errorResponse(res, 400, 'Invalid update ID');
    }

    const { decision, feedback, completeMilestone } = req.body;
    if (!['approve', 'request_changes'].includes(decision)) {
      return errorResponse(res, 400, 'decision must be approve or request_changes');
    }
    if (decision === 'request_changes' && (!feedback || !String(feedback).trim())) {
      return errorResponse(res, 400, 'feedback is required when requesting changes');
    }

    const update = await ProgressUpdate.findById(id);
    if (!update) {
      return errorResponse(res, 404, 'Progress update not found');
    }

    const cleanFeedback = feedback ? stripHtml(String(feedback)) : '';
    update.reviewStatus = decision === 'approve' ? 'approved' : 'changes_requested';
    update.reviewedBy = new mongoose.Types.ObjectId(mentorId);
    update.reviewedAt = new Date();
    update.reviewFeedback = cleanFeedback;
    await update.save();

    if (decision === 'approve' && completeMilestone && update.milestoneId) {
      const milestone = await RoadmapMilestone.findById(update.milestoneId);
      if (milestone) {
        if (!milestone.completedAt) {
          milestone.completedAt = new Date();
          await milestone.save();
        }
        await recalculateRoadmapCompletion(milestone.roadmapId);
      }
    }

    const comment = await MentorComment.create({
      mentorId,
      targetId: update._id,
      targetModel: 'ProgressUpdate',
      comment: cleanFeedback || 'Approved',
      actionRequired: decision === 'request_changes',
      createdBy: mentorId,
    });

    await Notification.create({
      userId: update.userId,
      title: decision === 'approve' ? 'Progress Update Approved' : 'Changes Requested on Progress Update',
      body: cleanFeedback || 'Your mentor reviewed your progress update.',
      type: 'mentor_review_result',
      relatedId: update._id,
      relatedModel: 'ProgressUpdate',
      isRead: false,
      createdBy: mentorId,
      updatedBy: mentorId,
    });

    await AuditLog.create({
      userId: mentorId,
      action: `mentor_review_${decision}`,
      entityType: 'ProgressUpdate',
      entityId: update._id,
      metadata: { decision, completeMilestone: Boolean(completeMilestone) },
    });

    return res.status(200).json({
      data: { update, comment },
      meta: getMeta(req),
      error: null,
    });
  } catch (e) {
    console.error('reviewProgressUpdate error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /mentor/students
export const getMentorStudents = async (req: Request, res: Response) => {
  try {
    const search = ((req.query.search as string) || '').trim();
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));

    const filter: any = { role: Role.STUDENT };
    if (search) {
      filter.email = { $regex: search, $options: 'i' };
    }

    const [total, students] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('email createdAt updatedAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const studentIds = students.map((s) => s._id);
    const [profiles, roadmaps, pendingUpdates] = await Promise.all([
      CareerProfile.find({ userId: { $in: studentIds } }).select('userId targetRole').lean(),
      Roadmap.find({ userId: { $in: studentIds }, status: 'active', deletedAt: null })
        .select('userId title completionPercentage updatedAt')
        .lean(),
      ProgressUpdate.aggregate([
        { $match: { userId: { $in: studentIds }, reviewStatus: 'pending' } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
      ]),
    ]);

    const profileMap = new Map(profiles.map((p: any) => [p.userId.toString(), p]));
    const roadmapMap = new Map(roadmaps.map((r: any) => [r.userId.toString(), r]));
    const pendingMap = new Map(pendingUpdates.map((p: any) => [p._id.toString(), p.count]));

    const data = students.map((s: any) => {
      const id = s._id.toString();
      const rm = roadmapMap.get(id);
      return {
        _id: s._id,
        email: s.email,
        targetRole: profileMap.get(id)?.targetRole || null,
        activeRoadmapTitle: rm?.title || null,
        completionPercentage: rm?.completionPercentage ?? 0,
        pendingUpdatesCount: pendingMap.get(id) || 0,
        lastActivityDate: rm?.updatedAt || s.updatedAt || s.createdAt,
      };
    });

    return res.status(200).json({
      data,
      meta: getMeta(req, { page, limit, total, totalPages: Math.ceil(total / limit) }),
      error: null,
    });
  } catch (e) {
    console.error('getMentorStudents error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /mentor/students/:studentId
export const getMentorStudentDetail = async (req: Request, res: Response) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return errorResponse(res, 400, 'Invalid student ID');
    }

    const student = await User.findById(studentId).select('email role createdAt').lean();
    if (!student) {
      return errorResponse(res, 404, 'Student not found');
    }

    const [profile, goals, skills, gapAnalyses, roadmaps, progressUpdates] = await Promise.all([
      CareerProfile.findOne({ userId: studentId }).lean(),
      CareerGoal.find({ userId: studentId, deletedAt: null }).lean(),
      Skill.find({ userId: studentId, deletedAt: null }).lean(),
      GapAnalysis.find({ userId: studentId }).sort({ createdAt: -1 }).lean(),
      Roadmap.find({ userId: studentId, deletedAt: null }).sort({ createdAt: -1 }).lean(),
      ProgressUpdate.find({ userId: studentId })
        .sort({ createdAt: -1 })
        .populate('milestoneId', 'title')
        .populate('roadmapId', 'title')
        .lean(),
    ]);

    const roadmapIds = roadmaps.map((r: any) => r._id);
    const milestones = await RoadmapMilestone.find({ roadmapId: { $in: roadmapIds }, deletedAt: null }).lean();

    const updateIds = progressUpdates.map((u: any) => u._id);
    const mentorComments = await MentorComment.find({
      targetId: { $in: updateIds },
      targetModel: 'ProgressUpdate',
    })
      .sort({ createdAt: -1 })
      .populate('mentorId', 'email')
      .lean();

    return res.status(200).json({
      data: {
        student,
        profile,
        goals,
        skills,
        gapAnalyses,
        roadmaps: roadmaps.map((r: any) => ({
          ...r,
          milestones: milestones.filter((m: any) => m.roadmapId.toString() === r._id.toString()),
        })),
        progressUpdates,
        mentorComments,
      },
      meta: getMeta(req),
      error: null,
    });
  } catch (e) {
    console.error('getMentorStudentDetail error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /mentor/history
export const getMentorHistory = async (req: Request, res: Response) => {
  try {
    const mentorId = req.user?.userId;
    if (!mentorId) return errorResponse(res, 401, 'Unauthorized');

    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));

    const filter = { reviewedBy: new mongoose.Types.ObjectId(mentorId) };
    const [total, updates] = await Promise.all([
      ProgressUpdate.countDocuments(filter),
      ProgressUpdate.find(filter)
        .sort({ reviewedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'email')
        .populate('milestoneId', 'title')
        .populate('roadmapId', 'title')
        .lean(),
    ]);

    return res.status(200).json({
      data: updates,
      meta: getMeta(req, { page, limit, total, totalPages: Math.ceil(total / limit) }),
      error: null,
    });
  } catch (e) {
    console.error('getMentorHistory error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// POST /mentor/students/:studentId/notes
export const addMentorNote = async (req: Request, res: Response) => {
  try {
    const mentorId = req.user?.userId;
    if (!mentorId) return errorResponse(res, 401, 'Unauthorized');

    const { studentId } = req.params;
    const { note } = req.body;
    if (!note || !String(note).trim()) {
      return errorResponse(res, 400, 'note is required');
    }

    const created = await MentorNote.create({
      mentorId,
      studentId,
      note: stripHtml(String(note)),
      createdBy: mentorId,
    });

    await AuditLog.create({
      userId: mentorId,
      action: 'mentor_note_created',
      entityType: 'MentorNote',
      entityId: created._id,
      metadata: { studentId },
    });

    return res.status(201).json({ data: created, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('addMentorNote error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// GET /mentor/students/:studentId/notes
export const getMentorNotes = async (req: Request, res: Response) => {
  try {
    const mentorId = req.user?.userId;
    if (!mentorId) return errorResponse(res, 401, 'Unauthorized');

    const { studentId } = req.params;
    const notes = await MentorNote.find({ mentorId, studentId }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ data: notes, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('getMentorNotes error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// POST /mentor/comment (kept working)
export const addMentorComment = async (req: Request, res: Response) => {
  try {
    const mentorId = req.user?.userId;
    if (!mentorId) return errorResponse(res, 401, 'Unauthorized');

    const { targetId, targetModel = 'ProgressUpdate', comment, actionRequired = false } = req.body;
    if (!targetId || !comment) {
      return errorResponse(res, 400, 'targetId and comment are required');
    }

    const created = await MentorComment.create({
      mentorId,
      targetId,
      targetModel,
      comment: stripHtml(String(comment)),
      actionRequired: Boolean(actionRequired),
      createdBy: mentorId,
    });

    await AuditLog.create({
      userId: mentorId,
      action: 'mentor_comment_created',
      entityType: 'MentorComment',
      entityId: created._id,
      metadata: { targetId, targetModel },
    });

    return res.status(201).json({ data: created, meta: getMeta(req), error: null });
  } catch (e) {
    console.error('addMentorComment error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};

// PATCH /mentor/milestone/:milestoneId/complete (kept working)
export const completeMilestoneByMentor = async (req: Request, res: Response) => {
  try {
    const mentorId = req.user?.userId;
    if (!mentorId) return errorResponse(res, 401, 'Unauthorized');

    const { milestoneId } = req.params;
    const milestone = await RoadmapMilestone.findById(milestoneId);
    if (!milestone) {
      return errorResponse(res, 404, 'Milestone not found');
    }

    milestone.completedAt = new Date();
    await milestone.save();
    const completionPercentage = await recalculateRoadmapCompletion(milestone.roadmapId);

    await AuditLog.create({
      userId: mentorId,
      action: 'mentor_milestone_completed',
      entityType: 'RoadmapMilestone',
      entityId: milestone._id,
      metadata: { roadmapId: milestone.roadmapId, completionPercentage },
    });

    return res.status(200).json({
      data: { milestone, completionPercentage },
      meta: getMeta(req),
      error: null,
    });
  } catch (e) {
    console.error('completeMilestoneByMentor error:', e);
    return errorResponse(res, 500, 'Internal server error');
  }
};
