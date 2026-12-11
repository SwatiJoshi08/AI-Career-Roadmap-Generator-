import mongoose from 'mongoose';
import { Notification } from '../../database/models/Notification';
import { User } from '../../database/models/User';
import { Role } from '../../database/models/enums';

export type PlacementNotificationType =
  | 'student_joined'
  | 'roadmap_approved'
  | 'student_stalled'
  | 'student_placement_ready'
  | 'report_ready'
  | 'report_failed'
  | 'report_shared'
  | 'share_link_expiring'
  | 'weekly_summary';

export interface NotifyOfficersParams {
  tenantId?: string;
  type: PlacementNotificationType;
  title: string;
  body: string;
  relatedId?: mongoose.Types.ObjectId | string;
  relatedModel?: string;
  dedupeKey?: string;
}

export async function notifyPlacementOfficers(params: NotifyOfficersParams): Promise<void> {
  try {
    const tenantId = params.tenantId || 'default';
    const officers = await User.find({
      role: Role.PLACEMENT_OFFICER,
      $or: [{ tenantId }, { tenantId: { $exists: false } }],
    })
      .select('_id')
      .lean();

    for (const officer of officers) {
      if (params.dedupeKey) {
        const existing = await Notification.findOne({
          userId: officer._id,
          type: params.type,
          relatedId: params.relatedId,
          title: params.title,
        }).lean();
        if (existing) continue;
      }

      await Notification.create({
        userId: officer._id,
        title: params.title,
        body: params.body,
        type: params.type,
        relatedId: params.relatedId,
        relatedModel: params.relatedModel,
        isRead: false,
      });
    }
  } catch (err) {
    // Notification failures must never roll back the triggering business transaction
    console.error('[PlacementNotification] Failed to deliver notification:', err);
  }
}
