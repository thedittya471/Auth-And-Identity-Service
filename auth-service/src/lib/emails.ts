import { config } from '../config.js';
import { sendMail } from './mailer.js';
import { createOneTimeToken } from './one-time-tokens.js';

export async function sendVerificationEmail(userId: string, email: string): Promise<void> {
  const token = await createOneTimeToken(userId, 'verify_email', 24 * 60);
  const link = `${config.WEB_ORIGIN}/verify-email?token=${token}`;

  await sendMail(
    email,
    'Verify your email',
    `Welcome! Confirm your email address by opening this link:\n\n${link}\n\n` +
      'The link expires in 24 hours. If you did not sign up, you can ignore this email.',
  );
}

export async function sendAlreadyRegisteredEmail(email: string): Promise<void> {
  await sendMail(
    email,
    'You already have an account',
    'Someone tried to create an account with this email, but you already have one.\n\n' +
      `Forgot your password? Reset it here: ${config.WEB_ORIGIN}/forgot-password`,
  );
}

export async function sendPasswordResetEmail(userId: string, email: string): Promise<void> {
  const token = await createOneTimeToken(userId, 'reset_password', 30);
  const link = `${config.WEB_ORIGIN}/reset-password?token=${token}`;

  await sendMail(
    email,
    'Reset your password',
    `Open this link to choose a new password:\n\n${link}\n\n` +
      'The link expires in 30 minutes and works once. ' +
      'If you did not ask for this, you can ignore this email.',
  );
}
