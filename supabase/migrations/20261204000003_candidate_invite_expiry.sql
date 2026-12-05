-- Existing invitations receive the same grace period as newly issued invitations.
ALTER TABLE public.candidates ADD COLUMN IF NOT EXISTS "inviteExpiresAt" timestamptz
  NOT NULL DEFAULT (now() + interval '14 days');
NOTIFY pgrst, 'reload schema';
