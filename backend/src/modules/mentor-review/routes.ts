import { Router } from 'express';
import {
  getMentorDashboard,
  getMentorQueue,
  getMentorUpdateDetail,
  reviewProgressUpdate,
  getMentorStudents,
  getMentorStudentDetail,
  getMentorHistory,
  addMentorNote,
  getMentorNotes,
  addMentorComment,
  completeMilestoneByMentor,
} from './controller';
import { authMiddleware } from '../../auth/authMiddleware';
import { roleGuard } from '../../auth/roleGuard';

const router = Router();
const mentorOnly = roleGuard(['career_mentor']);

router.use(authMiddleware);

router.get('/mentor/dashboard', mentorOnly, getMentorDashboard);
router.get('/mentor/queue', mentorOnly, getMentorQueue);
router.get('/mentor/updates/:id', mentorOnly, getMentorUpdateDetail);
router.post('/mentor/updates/:id/review', mentorOnly, reviewProgressUpdate);
router.get('/mentor/students', mentorOnly, getMentorStudents);
router.get('/mentor/students/:studentId', mentorOnly, getMentorStudentDetail);
router.get('/mentor/history', mentorOnly, getMentorHistory);
router.post('/mentor/students/:studentId/notes', mentorOnly, addMentorNote);
router.get('/mentor/students/:studentId/notes', mentorOnly, getMentorNotes);
router.post('/mentor/comment', mentorOnly, addMentorComment);
router.patch('/mentor/milestone/:milestoneId/complete', mentorOnly, completeMilestoneByMentor);

export default router;
