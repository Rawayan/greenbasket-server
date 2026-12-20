
import nodemailer from "nodemailer";

const createEmailTransport = () => {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASSWORD,
  } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD) {
    throw new Error("SMTP email configuration is incomplete.");
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASSWORD,
    },
  });
};

export const sendPasswordResetEmail = async ({ email, name, resetUrl }) => {
  const transporter = createEmailTransport();

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: email,
    subject: "GreenBasket - Password Reset",
    text: `Hello ${name},

We received a request to reset your GreenBasket password.

Use this link to reset your password:
${resetUrl}

This link expires in 15 minutes.

If you did not request this change, you can ignore this email.

GreenBasket Team`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#24352b">
        <h2 style="color:#218c55">GreenBasket</h2>
        <h3>Password Reset Request</h3>
        <p>Hello ${escapeHtml(name)},</p>
        <p>We received a request to reset your GreenBasket password.</p>
        <p>
          <a href="${escapeHtml(resetUrl)}"
             style="display:inline-block;background:#218c55;color:white;padding:12px 22px;text-decoration:none;border-radius:6px">
            Reset Password
          </a>
        </p>
        <p>This link expires in 15 minutes.</p>
        <p>If you did not request this change, you can ignore this email.</p>
        <p>GreenBasket Team</p>
      </div>
    `,
  });
};

const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
