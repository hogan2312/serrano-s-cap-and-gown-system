-- Permit a dedicated audit action when an administrator changes another user's password.
-- Preserve all existing supported activity action values.
ALTER TABLE public.activity_logs
  DROP CONSTRAINT IF EXISTS activity_logs_action_check;

ALTER TABLE public.activity_logs
  ADD CONSTRAINT activity_logs_action_check
  CHECK (action IN (
    'insert',
    'update',
    'archive',
    'restore',
    'payment',
    'inventory_movement',
    'login',
    'USER_CREATED',
    'USER_ACTIVATED',
    'USER_DEACTIVATED',
    'USER_PROFILE_CREATED',
    'USER_PROFILE_UPDATED',
    'USER_PROFILE_DELETED',
    'ROLE_ASSIGNED',
    'ROLE_CHANGED',
    'ROLE_REMOVED',
    'PERMISSION_GRANTED',
    'PERMISSION_DENIED',
    'PERMISSION_OVERRIDE_REMOVED',
    'USER_PASSWORD_CHANGED'
  ));
