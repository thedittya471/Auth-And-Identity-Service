import nodemailer from 'nodemailer';

import { config } from '../config.js';

const transporter = nodemailer.createTransport({
  host: config.SMTP_HOST,
  port: config.SMTP_PORT,
  secure: config.SMTP_PORT === 465,
  auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
});

type SentMail = { to: string; subject: string; text: string };

/** Only filled in tests. */
export const sentMail: SentMail[] = [];

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (config.NODE_ENV === 'test') {
    sentMail.push({ to, subject, text });
    return;
  }

  await transporter.sendMail({ from: config.MAIL_FROM, to, subject, text });
}
