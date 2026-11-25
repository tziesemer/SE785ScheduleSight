/**
 * @fileoverview Provides utility functions for sending emails via the Resend service, including worker welcome emails and generic notification emails, with HTML templates and error handling.
 * @module utils/emailService
 * @author Thomas Z McMahon <tz19453n@pace.edu>
 * @version 0.2
 */



import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = process.env.EMAIL_FROM || 'notifications@mail.schedulesight.party';
const BASE_APP_URL = process.env.APP_URL || 'https://app.yourdomain.com';

// ---------------------------------------------------------------------------
// Types & Payloads
// ---------------------------------------------------------------------------

export interface WorkerWelcomePayload {
  toEmail: string;
  name: string;
  username: string;
  tempPassword: string;
}

export interface NotificationEmailPayload {
  toEmail: string;
  recipientName?: string;
  title: string;
  message: string;
  actionUrl?: string;
  actionText?: string;
}

// ---------------------------------------------------------------------------
// Base HTML Layout Helper
// ---------------------------------------------------------------------------

const wrapInEmailTemplate = (contentHtml: string): string => `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1a1a1a; max-width: 560px; margin: 0 auto; padding: 20px;">
    ${contentHtml}
  </div>
`;

// ---------------------------------------------------------------------------
// Core Email Exporters
// ---------------------------------------------------------------------------

/**
 * Account Onboarding / Welcome Email
 */
export const sendWorkerWelcomeEmail = async ({
  toEmail,
  name,
  username,
  tempPassword,
}: WorkerWelcomePayload): Promise<void> => {
  const loginUrl = `${BASE_APP_URL}/api/login`;

  const contentHtml = `
    <h2 style="color: #111; margin-bottom: 16px;">Hello ${name},</h2>
    <p>A new worker account has been created for you. Below are your temporary credentials to access the system:</p>
    
    <div style="background-color: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 8px; padding: 16px; margin: 24px 0;">
      <p style="margin: 0 0 8px 0;"><strong>Username:</strong> ${username}</p>
      <p style="margin: 0;"><strong>Temporary Password:</strong> <code style="background-color: #e4e4e7; padding: 2px 6px; border-radius: 4px; font-family: monospace;">${tempPassword}</code></p>
    </div>

    <p style="color: #71717a; font-size: 14px;"><em>For security purposes, you will be prompted to set a new password on your initial login.</em></p>

    <div style="margin-top: 24px;">
      <a href="${loginUrl}" 
         style="display: inline-block; background-color: #000; color: #fff; text-decoration: none; font-weight: 500; padding: 10px 20px; border-radius: 6px;">
        Log In to Your Account
      </a>
    </div>
  `;

  const { error } = await resend.emails.send({
    from: `Operations Team <${FROM_EMAIL}>`,
    to: [toEmail],
    subject: 'Your Worker Account Credentials',
    html: wrapInEmailTemplate(contentHtml),
  });

  if (error) {
    throw new Error(`Resend email delivery failed: ${error.message}`);
  }
};

/**
 * Generic Notification Email Sender (Used for Single & Bulk Alerts)
 */
export const sendNotificationEmail = async ({
  toEmail,
  recipientName,
  title,
  message,
  actionUrl,
  actionText = 'View in ScheduleSight',
}: NotificationEmailPayload): Promise<void> => {
  const targetUrl = actionUrl || `${BASE_APP_URL}/notifications`;
  const greeting = recipientName ? `Hello ${recipientName},` : 'Hello,';

  const contentHtml = `
    <h2 style="color: #111; margin-bottom: 16px;">${title}</h2>
    <p style="margin-bottom: 12px;">${greeting}</p>
    <p style="color: #3f3f46; margin-bottom: 24px;">${message}</p>
    
    <div style="margin-top: 24px;">
      <a href="${targetUrl}" 
         style="display: inline-block; background-color: #000; color: #fff; text-decoration: none; font-weight: 500; padding: 10px 20px; border-radius: 6px;">
        ${actionText}
      </a>
    </div>
  `;

  const { error } = await resend.emails.send({
    from: `ScheduleSight Notifications <${FROM_EMAIL}>`,
    to: [toEmail],
    subject: `[ScheduleSight] ${title}`,
    html: wrapInEmailTemplate(contentHtml),
  });

  if (error) {
    throw new Error(`Resend notification email failed: ${error.message}`);
  }
};