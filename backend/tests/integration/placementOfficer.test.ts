import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../../src/app';
import { config } from '../../src/config/env';
import { User } from '../../src/database/models/User';
import { AuditLog } from '../../src/database/models/AuditLog';
import { Role } from '../../src/database/models/enums';

const signToken = (userId: string, role: string) =>
  jwt.sign({ userId, role }, config.JWT_SECRET, { expiresIn: '1h' });

describe('Placement Officer Module', () => {
  it('returns 403 for student and mentor on /placement/* endpoints', async () => {
    const student = await User.create({
      email: 'stu-403@test.com',
      passwordHash: 'hash',
      role: Role.STUDENT,
    });
    const mentor = await User.create({
      email: 'men-403@test.com',
      passwordHash: 'hash',
      role: Role.CAREER_MENTOR,
    });

    const stuRes = await request(app)
      .get('/api/v1/acrg/placement/students')
      .set('Authorization', `Bearer ${signToken(student._id.toString(), Role.STUDENT)}`);
    expect(stuRes.status).toBe(403);

    const menRes = await request(app)
      .get('/api/v1/acrg/placement/analytics')
      .set('Authorization', `Bearer ${signToken(mentor._id.toString(), Role.CAREER_MENTOR)}`);
    expect(menRes.status).toBe(403);
  });

  it('enforces tenant isolation, export idempotency, and audit logging', async () => {
    const officer = await User.create({
      email: 'officer-a@test.com',
      passwordHash: 'hash',
      role: Role.PLACEMENT_OFFICER,
      tenantId: 'campus-a',
    });
    const studentA = await User.create({
      email: 'stu-a@test.com',
      passwordHash: 'hash',
      role: Role.STUDENT,
      tenantId: 'campus-a',
    });
    const studentB = await User.create({
      email: 'stu-b@test.com',
      passwordHash: 'hash',
      role: Role.STUDENT,
      tenantId: 'campus-b',
    });

    const token = signToken(officer._id.toString(), Role.PLACEMENT_OFFICER);

    const listRes = await request(app)
      .get('/api/v1/acrg/placement/students')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((s: any) => s.studentId === studentA._id.toString())).toBe(true);
    expect(listRes.body.data.some((s: any) => s.studentId === studentB._id.toString())).toBe(false);

    // Out-of-scope student detail -> 403
    const scopeRes = await request(app)
      .get(`/api/v1/acrg/placement/students/${studentB._id.toString()}`)
      .set('Authorization', `Bearer ${token}`);
    expect(scopeRes.status).toBe(403);

    // Valid student with no roadmap/goal/skills -> 200 with safe defaults
    const validStuRes = await request(app)
      .get(`/api/v1/acrg/placement/students/${studentA._id.toString()}`)
      .set('Authorization', `Bearer ${token}`);
    expect(validStuRes.status).toBe(200);
    expect(validStuRes.body.data.roadmap).toBeNull();

    // Invalid student id -> 400
    const badIdRes = await request(app)
      .get('/api/v1/acrg/placement/students/not-an-object-id')
      .set('Authorization', `Bearer ${token}`);
    expect(badIdRes.status).toBe(400);

    // Export without idempotency key -> 201
    const expNoKey = await request(app)
      .post('/api/v1/acrg/placement/reports/export')
      .set('Authorization', `Bearer ${token}`)
      .send({ format: 'csv', anonymized: false });
    expect(expNoKey.status).toBe(201);

    // Download report -> 200 for owner
    const dlRes = await request(app)
      .get(`/api/v1/acrg/placement/reports/${expNoKey.body.data._id}/download`)
      .set('Authorization', `Bearer ${token}`);
    expect(dlRes.status).toBe(200);

    // Share & revoke
    const shareRes = await request(app)
      .post('/api/v1/acrg/placement/reports/share')
      .set('Authorization', `Bearer ${token}`)
      .send({ reportId: expNoKey.body.data._id, expiresInHours: 24 });
    expect(shareRes.status).toBe(201);
    const shareToken = shareRes.body.data.token;

    const sharedGet = await request(app)
      .get(`/api/v1/acrg/placement/reports/shared/${shareToken}`)
      .set('Authorization', `Bearer ${token}`);
    expect(sharedGet.status).toBe(200);

    await request(app)
      .post(`/api/v1/acrg/placement/reports/shared/${shareToken}/revoke`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    const sharedAfterRevoke = await request(app)
      .get(`/api/v1/acrg/placement/reports/shared/${shareToken}`)
      .set('Authorization', `Bearer ${token}`);
    expect(sharedAfterRevoke.status).toBe(404);

    // Export with idempotency key
    const idemKey = 'export-idem-123';
    const exp1 = await request(app)
      .post('/api/v1/acrg/placement/reports/export')
      .set('Authorization', `Bearer ${token}`)
      .set('x-idempotency-key', idemKey)
      .send({ format: 'csv', anonymized: true });
    expect(exp1.status).toBe(201);

    const exp2 = await request(app)
      .post('/api/v1/acrg/placement/reports/export')
      .set('Authorization', `Bearer ${token}`)
      .set('x-idempotency-key', idemKey)
      .send({ format: 'csv', anonymized: true });
    expect(exp2.status).toBe(200);
    expect(exp2.body.data._id).toBe(exp1.body.data._id);

    const audit = await AuditLog.findOne({ userId: officer._id, action: 'placement_report_exported' });
    expect(audit).toBeTruthy();
  });
});
