const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    type: 'OAuth2',
    user: process.env.EMAIL_USER,
    clientId: process.env.CLIENT_ID,
    clientSecret: process.env.CLIENT_SECRET,
    refreshToken: process.env.REFRESH_TOKEN,
  },
});

const isConfigured = () =>
  ["EMAIL_USER", "CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN"].every((key) => process.env[key]);

// Verify the connection configuration
if (isConfigured()) {
  transporter.verify((error) => {
    if (error) {
      console.error('Error connecting to email server:', error.message);
    } else {
      console.log('Email server is ready to send messages');
    }
  });
} else {
  console.warn('Email is not configured, no emails will be sent');
}

// Names are typed by users, so they must not be treated as HTML
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Function to send email
const sendEmail = async (to, subject, text, html) => {
  if (!isConfigured()) return;
  try {
    const info = await transporter.sendMail({
      from: `"Backend Ledger" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text,
      html,
    });

    console.log("Message sent:", info.messageId);
  } catch (error) {
    console.error("Error sending email:", error.message);
  }
};

async function sendRegistrationEmail(userEmail, name){
  const subject = 'Welcome to Backend Ledger!';
  const text = `Hi ${name},\n\nThank you for registering with Backend Ledger! We're excited to have you on board.\n\nBest regards,\nThe Backend Ledger Team`;
  const html = `<p>Hi ${escapeHtml(name)},</p><p>Thank you for registering with Backend Ledger! We're excited to have you on board.</p><p>Best regards,<br>The Backend Ledger Team</p>`;

  await sendEmail(userEmail, subject, text, html);
}


async function sendTransactionEmail(userEmail, name, amount, toAccount) {
  const subject = "Transaction Successful!";
  const text = `Hello ${name},

Your transaction of ₹${amount} to account ${toAccount} was completed successfully.

Thank you,
The Backend Ledger Team`;

  const html = `
    <h2>Transaction Successful </h2>
    <p>Hello <strong>${escapeHtml(name)}</strong>,</p>
    <p>
      Your transaction of <strong>₹${amount}</strong>
      to account <strong>${toAccount}</strong>
      was completed successfully.
    </p>
    <p>Thank you,<br>The Backend Ledger Team</p>
  `;
  await sendEmail(userEmail, subject, text, html);
}

async function sendTransactionFailureEmail(userEmail, name, amount, toAccount){
  const subject='Transaction Failed!'
  const text = `Hello ${name},

We could not process your transaction of ₹${amount} to account ${toAccount}.

Please check your account balance and try again.

Backend Ledger Team`;

 const html = `
    <h2>Transaction Failed </h2>
    <p>Hello <strong>${escapeHtml(name)}</strong>,</p>
    <p>
      We could not process your transaction of
      <strong>₹${amount}</strong> to account
      <strong>${toAccount}</strong>.
    </p>
    <p>Please check your account balance and try again.</p>
    <p>Backend Ledger Team</p>
  `;

  await sendEmail(userEmail, subject, text, html);

}


module.exports = {
  sendRegistrationEmail,
  sendTransactionEmail,
  sendTransactionFailureEmail
}