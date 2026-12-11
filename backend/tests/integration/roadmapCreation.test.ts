import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app';
import { config } from '../../src/config/env';
import { User } from '../../src/database/models/User';
import { GapAnalysis } from '../../src/database/models/GapAnalysis';
import { JobStatus, Role } from '../../src/database/models/enums';

describe('Roadmap Creation from AI Result', () => {
  it('returns 201 when aiResult resources have missing or empty urls', async () => {
    const student = await User.create({
      email: 'roadmap-empty-url@test.com',
      passwordHash: 'hash',
      role: Role.STUDENT,
    });
    const token = jwt.sign({ userId: student._id.toString(), role: Role.STUDENT }, config.JWT_SECRET, {
      expiresIn: '1h',
    });

    const gapAnalysis = await GapAnalysis.create({
      userId: student._id,
      identifiedGaps: [],
      aiGenerated: true,
      jobStatus: JobStatus.COMPLETED,
      fallbackUsed: false,
      aiResult: {
        totalWeeks: 4,
        phases: [
          {
            title: 'Product Foundations',
            durationWeeks: 4,
            skills: ['Product Strategy'],
            resources: [
              { title: 'Inspired Book', url: '', type: 'book' },
              { title: 'PM Guide', type: 'article' },
            ],
            milestones: [{ title: 'Write a 1-page PRD', description: 'Draft a PRD.' }],
          },
        ],
      },
    });

    const res = await request(app)
      .post('/api/v1/acrg/roadmap')
      .set('Authorization', `Bearer ${token}`)
      .send({ gapAnalysisId: gapAnalysis._id.toString() });

    expect(res.status).toBe(201);
  });
});
