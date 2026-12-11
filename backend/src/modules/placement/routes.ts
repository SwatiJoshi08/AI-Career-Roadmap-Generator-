import { Router } from 'express';
import {
  getPlacementAnalytics,
  getPlacementInsights,
  getPlacementStudents,
  getPlacementStudentDetail,
  getPlacementReports,
  exportPlacementReport,
  downloadPlacementReport,
  deletePlacementReport,
  sharePlacementReport,
  getSharedPlacementReport,
  revokeSharedPlacementReport,
  getAuthorizedShareUsers,
} from './controller';
import { authMiddleware } from '../../auth/authMiddleware';
import { roleGuard } from '../../auth/roleGuard';

const router = Router();
const officerOnly = roleGuard(['placement_officer']);
const officerOrMentor = roleGuard(['placement_officer', 'career_mentor']);

router.use(authMiddleware);

router.get('/placement/analytics', officerOnly, getPlacementAnalytics);
router.get('/placement/insights', officerOnly, getPlacementInsights);
router.get('/placement/students', officerOnly, getPlacementStudents);
router.get('/placement/students/:id', officerOnly, getPlacementStudentDetail);
router.get('/placement/authorized-users', officerOnly, getAuthorizedShareUsers);
router.get('/placement/reports/shared/:token', officerOrMentor, getSharedPlacementReport);
router.post('/placement/reports/shared/:token/revoke', officerOnly, revokeSharedPlacementReport);
router.get('/placement/reports/:id/download', officerOnly, downloadPlacementReport);
router.delete('/placement/reports/:id', officerOnly, deletePlacementReport);
router.get('/placement/reports', officerOnly, getPlacementReports);
router.post('/placement/reports/export', officerOnly, exportPlacementReport);
router.post('/placement/reports/share', officerOnly, sharePlacementReport);

export default router;
