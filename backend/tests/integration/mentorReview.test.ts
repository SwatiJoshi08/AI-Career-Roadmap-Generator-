import request from 'supertest';
import app from '../../src/app';
import { User } from '../../src/database/models/User';
import { Roadmap } from '../../src/database/models/Roadmap';
import { RoadmapMilestone } from '../../src/database/models/RoadmapMilestone';
import { ProgressUpdate } from '../../src/database/models/ProgressUpdate';
import { Role } from '../../src/database/models/enums';
import jwt from 'jsonwebtoken';
import { config } from '../../src/config/env';

const signToken = (userId: string, role: string) =>
  jwt.sign({ userId, role }, config.JWT_SECRET, { expiresIn: '1h' });

describe('Mentor Review Module', () => {
  it('returns 403 when a student accesses /mentor/* endpoints', async () => {
    const student = await User.create({
      email: 'student-403@test.com',
      passwordHash: 'hash',
      role: Role.STUDENT,
    });
    const token = signToken(student._id.toString(), Role.STUDENT);

    const res = await request(app)
      .get('/api/v1/acrg/mentor/queue')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  it('returns flagged student progress update in mentor queue and supports approve & request_changes', async () => {
    const student = await User.create({
      email: 'student-queue@test.com',
      passwordHash: 'hash',
      role: Role.STUDENT,
    });
    const mentor = await User.create({
      email: 'mentor-queue@test.com',
      passwordHash: 'hash',
      role: Role.CAREER_MENTOR,
    });

    const studentToken = signToken(student._id.toString(), Role.STUDENT);
    const mentorToken = signToken(mentor._id.toString(), Role.CAREER_MENTOR);

    const roadmap = await Roadmap.create({
      userId: student._id,
      title: 'PM Roadmap',
      completionPercentage: 0,
      status: 'active',
    });
    const milestone = await RoadmapMilestone.create({
      roadmapId: roadmap._id,
      title: 'Write a PRD',
      description: 'Draft a 1-page PRD',
      order: 1,
    });

    const createRes = await request(app)
      .post('/api/v1/acrg/progress')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        roadmapId: roadmap._id.toString(),
        milestoneId: milestone._id.toString(),
        note: 'Completed my first PRD draft',
        evidenceUrl: 'https://res.cloudinary.com/demo/raw/upload/prd.pdf',
        fileName: 'prd.pdf',
        resourceType: 'raw',
        fileSize: 12345,
        flaggedForReview: true,
      });

    expect(createRes.status).toBe(201);
    const updateId = createRes.body.data._id;

    const queueRes = await request(app)
      .get('/api/v1/acrg/mentor/queue?status=pending')
      .set('Authorization', `Bearer ${mentorToken}`);

    expect(queueRes.status).toBe(200);
    const queuedItem = queueRes.body.data.find((u: any) => u._id === updateId);
    expect(queuedItem).toBeTruthy();
    expect(queuedItem.evidenceUrl).toBe('https://res.cloudinary.com/demo/raw/upload/prd.pdf');

    // request_changes without feedback -> 400
    const badReviewRes = await request(app)
      .post(`/api/v1/acrg/mentor/updates/${updateId}/review`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ decision: 'request_changes', feedback: '' });

    expect(badReviewRes.status).toBe(400);

    // approve with completeMilestone: true -> updates reviewStatus, milestone.completedAt, roadmap.completionPercentage
    const approveRes = await request(app)
      .post(`/api/v1/acrg/mentor/updates/${updateId}/review`)
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        decision: 'approve',
        feedback: 'Great work on the PRD!',
        completeMilestone: true,
      });

    expect(approveRes.status).toBe(200);

    const updatedProgress = await ProgressUpdate.findById(updateId);
    const updatedMilestone = await RoadmapMilestone.findById(milestone._id);
    const updatedRoadmap = await Roadmap.findById(roadmap._id);

    expect(updatedProgress?.reviewStatus).toBe('approved');
    expect(updatedMilestone?.completedAt).toBeTruthy();
    expect(updatedRoadmap?.completionPercentage).toBe(100);

    // Student GET /roadmap/:id includes reviewStatus and reviewFeedback
    const roadmapRes = await request(app)
      .get(`/api/v1/acrg/roadmap/${roadmap._id.toString()}`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(roadmapRes.status).toBe(200);
    expect(roadmapRes.body.data.progressUpdates[0].reviewStatus).toBe('approved');
    expect(roadmapRes.body.data.progressUpdates[0].reviewFeedback).toBe('Great work on the PRD!');

    // Student unread-count drops to 0 after read-all
    const unreadBefore = await request(app)
      .get('/api/v1/acrg/notifications/unread-count')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(unreadBefore.status).toBe(200);
    expect(unreadBefore.body.data.count).toBeGreaterThanOrEqual(1);

    const readAllRes = await request(app)
      .patch('/api/v1/acrg/notifications/read-all')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(readAllRes.status).toBe(200);

    const unreadAfter = await request(app)
      .get('/api/v1/acrg/notifications/unread-count')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(unreadAfter.status).toBe(200);
    expect(unreadAfter.body.data.count).toBe(0);
  });
});
