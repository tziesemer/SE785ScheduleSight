// utils/emailService.ts
import { Resend } from 'resend';

// Initialized automatically using your API key from environment variables
const resend = new Resend(process.env.RESEND_API_KEY);

interface WorkerWelcomePayload {
  toEmail: string;
  name: string;
  username: string;
  tempPassword: string;
}

export const sendWorkerWelcomeEmail = async ({
  toEmail,
  name,
  username,
  tempPassword,
}: WorkerWelcomePayload): Promise<void> => {
  // During testing, if you haven't verified a custom domain yet,
  // Resend requires using: 'onboarding@resend.dev'
  const fromEmail = process.env.EMAIL_FROM || 'notifications@mail.schedulesight.party';
  const loginUrl = process.env.APP_URL ? `${process.env.APP_URL}/login` : 'https://app.yourdomain.com/login';

  const { error } = await resend.emails.send({
    from: `Operations Team <notifications@schedulesight.party>`,
    to: [toEmail],
    subject: 'Your Worker Account Credentials',
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1a1a1a; max-width: 560px; margin: 0 auto; padding: 20px;">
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
      </div>
    `,
  });

  // Resend returns an error object rather than throwing for API-level failures
  if (error) {
    throw new Error(`Resend email delivery failed: ${error.message}`);
  }
};