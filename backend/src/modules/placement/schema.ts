import { z } from 'zod';
import { ALLOWLISTED_EXPORT_COLUMNS } from './readinessService';

export const placementStudentsQuerySchema = z.object({
  search: z.string().optional(),
  targetRole: z.string().optional(),
  roadmapStatus: z.enum(['draft', 'active', 'completed', 'all']).optional(),
  readinessBand: z.enum(['ready', 'developing', 'early', 'all']).optional(),
  mentorApprovalStatus: z.enum(['pending', 'approved', 'changes_requested', 'none', 'all']).optional(),
  sortBy: z.enum(['readinessScore', 'roadmapCompletion', 'createdAt']).optional().default('readinessScore'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const exportReportBodySchema = z.object({
  format: z.enum(['csv', 'json']).optional().default('csv'),
  anonymized: z.boolean().optional().default(false),
  columns: z.array(z.enum(ALLOWLISTED_EXPORT_COLUMNS)).optional(),
  filters: z.record(z.any()).optional().default({}),
});

export const shareReportBodySchema = z.object({
  reportId: z.string().min(1),
  sharedWithEmail: z.string().email().optional(),
  expiresInHours: z.coerce.number().int().min(1).max(720).optional().default(72),
});
