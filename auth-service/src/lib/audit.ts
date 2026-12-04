import { db } from '../db/client.js';
import { auditLog } from '../db/schema.js';

export type AuditEvent =
  | 'signup'
  | 'email_verified'
  | 'login_success'
  | 'login_failed'
  | 'account_locked'
  | 'refresh_reuse_detected'
  | 'logout'
  | 'logout_all'
  | 'session_revoked'
  | 'password_reset_requested'
  | 'password_reset'
  | 'mfa_enabled'
  | 'mfa_disabled'
  | 'recovery_code_used'
  | 'roles_changed'
  | 'key_created'
  | 'key_activated'
  | 'key_retired';

type AuditData = {
  userId?: string;
  ip?: string;
  meta?: Record<string, unknown>;
};

export async function audit(event: AuditEvent, data: AuditData = {}): Promise<void> {
  await db.insert(auditLog).values({ event, ...data });
}
