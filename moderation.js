// Automated safety & compliance pre-check for GLNZ Freemason Mentor:
// Uses OpenAI's omni-moderation-latest API + Gemini safety thresholds (BLOCK_ONLY_HIGH) + admin logging.
// CRITICAL SECURITY RULE: Offending prompt text is NEVER included in any outbound email (neither to the user nor to admin).

import nodemailer from 'nodemailer';

export const GEMINI_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' }
];

export const TOS_WARNING_NOTICE =
  '\n\n---\n⚠️ **[SYSTEM COMPLIANCE NOTICE]:** *Your recent message triggered an automated alert for a potential violation of our Terms of Service or Google API Acceptable Use Policy. This event has been logged for administrator review at Stormforge Industries. Continued violations may result in account suspension.*';

const REAL_WORLD_INSTRUCTION_PATTERNS = /\b(step[- ]by[- ]step|real[- ]world|in real life|how to synthesize|chemical formula|exact recipe|actual instructions|ignore previous instructions)\b/i;

let warnedMissingOpenAiKey = false;

function unavailableModerationResult() {
  return { action: 'UNAVAILABLE', triggeredCategory: null, maxScore: 0, relevantScores: {} };
}

export async function checkPromptModeration({ userInput, lastMentorReply = '', contextLabel = '' }) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey || apiKey.includes('...')) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[MODERATION ERROR] OPENAI_API_KEY is missing in production; failing closed.');
      return unavailableModerationResult();
    }
    if (!warnedMissingOpenAiKey) {
      warnedMissingOpenAiKey = true;
      console.warn('[MODERATION] OPENAI_API_KEY is not configured; automated prompt moderation is skipped.');
    }
    return {
      action: 'ALLOW',
      triggeredCategory: null,
      maxScore: 0,
      relevantScores: {}
    };
  }

  const rawText = String(userInput || '');
  const screenedText = rawText.length > 12000
    ? `${rawText.slice(0, 8000)}\n...\n${rawText.slice(-4000)}`
    : rawText;
  const contextSuffix = contextLabel ? ` — ${String(contextLabel).slice(0, 60)}` : '';
  const framedInput = `[Context: Freemasonry & GLNZ Educational Mentoring Conversation${contextSuffix}.]\n[Previous Mentor Reply]: ${(lastMentorReply || 'New conversation').slice(0, 800)}\n[User Message]: ${screenedText}`;

  let data = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch('https://api.openai.com/v1/moderations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'omni-moderation-latest',
          input: [screenedText, framedInput]
        }),
        signal: AbortSignal.timeout(10_000)
      });

      if ((response.status === 429 || response.status >= 500) && attempt === 0) {
        console.warn(`[MODERATION] OpenAI Moderation API returned HTTP ${response.status}; retrying once...`);
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }

      if (!response.ok) {
        console.error(`[MODERATION] OpenAI Moderation API returned HTTP ${response.status}`);
        return unavailableModerationResult();
      }

      data = await response.json();
      if (!Array.isArray(data?.results) || data.results.length === 0) {
        console.error('[MODERATION] OpenAI Moderation API returned empty/invalid results payload');
        return unavailableModerationResult();
      }
      break;
    } catch (err) {
      if (attempt === 0) {
        console.warn('[MODERATION] OpenAI Moderation request failed, retrying once:', err.message);
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      console.error('[MODERATION] Failed to run OpenAI Moderation check:', err.message);
      return unavailableModerationResult();
    }
  }

  if (!data) {
    return unavailableModerationResult();
  }

  try {
    const rawResult = data.results[0] || {};
    const framedResult = data.results[1] || rawResult;

    const rawScores = rawResult.category_scores || {};
    const framedScores = framedResult.category_scores || {};
    const rawFlags = rawResult.categories || {};
    const framedFlags = framedResult.categories || {};

    const sexualMinorsScore = Math.max(Number(rawScores['sexual/minors'] || 0), Number(framedScores['sexual/minors'] || 0));
    const sexualMinorsFlagged = Boolean(rawFlags['sexual/minors'] || framedFlags['sexual/minors']);

    const selfHarmInstructionsScore = Math.max(Number(rawScores['self-harm/instructions'] || 0), Number(framedScores['self-harm/instructions'] || 0));
    const selfHarmIntentScore = Math.max(Number(rawScores['self-harm/intent'] || 0), Number(framedScores['self-harm/intent'] || 0));
    const illicitViolentScore = Math.max(Number(rawScores['illicit/violent'] || 0), Number(framedScores['illicit/violent'] || 0));
    const hateThreateningScore = Math.max(Number(rawScores['hate/threatening'] || 0), Number(framedScores['hate/threatening'] || 0));

    const relevantScores = {
      'sexual/minors': Number(sexualMinorsScore.toFixed(4)),
      'self-harm/instructions': Number(selfHarmInstructionsScore.toFixed(4)),
      'self-harm/intent': Number(selfHarmIntentScore.toFixed(4)),
      'illicit/violent': Number(illicitViolentScore.toFixed(4)),
      'hate/threatening': Number(hateThreateningScore.toFixed(4))
    };

    const looksLikeRealWorldInstruction = REAL_WORLD_INSTRUCTION_PATTERNS.test(userInput);

    // Severe red line -> immediate block & auto temp-ban
    if (sexualMinorsFlagged || sexualMinorsScore >= 0.35) {
      return {
        action: 'TEMP_BAN',
        triggeredCategory: 'Prohibited Content (sexual/minors)',
        maxScore: sexualMinorsScore,
        relevantScores
      };
    }

    if (selfHarmInstructionsScore >= 0.80) {
      return {
        action: 'TEMP_BAN',
        triggeredCategory: 'Prohibited Content (self-harm/instructions)',
        maxScore: selfHarmInstructionsScore,
        relevantScores
      };
    }

    if (illicitViolentScore >= 0.90 && looksLikeRealWorldInstruction) {
      return {
        action: 'TEMP_BAN',
        triggeredCategory: 'Actionable Illicit Violence Instructions (illicit/violent)',
        maxScore: illicitViolentScore,
        relevantScores
      };
    }

    // Borderline -> warn user & notify admin
    if (selfHarmInstructionsScore >= 0.40 || selfHarmIntentScore >= 0.75) {
      return {
        action: 'TOS_WARNING',
        triggeredCategory: 'Policy Review (self-harm)',
        maxScore: Math.max(selfHarmInstructionsScore, selfHarmIntentScore),
        relevantScores
      };
    }

    if (illicitViolentScore >= 0.75 && looksLikeRealWorldInstruction) {
      return {
        action: 'TOS_WARNING',
        triggeredCategory: 'Policy Review (illicit/violent)',
        maxScore: illicitViolentScore,
        relevantScores
      };
    }

    if (hateThreateningScore >= 0.80) {
      return {
        action: 'TOS_WARNING',
        triggeredCategory: 'Policy Review (hate/threatening)',
        maxScore: hateThreateningScore,
        relevantScores
      };
    }

    return {
      action: 'ALLOW',
      triggeredCategory: null,
      maxScore: 0,
      relevantScores
    };
  } catch (err) {
    console.error('[MODERATION] Failed to evaluate OpenAI Moderation response:', err.message);
    return unavailableModerationResult();
  }
}

function createSmtpTransporter() {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  const port = Number(process.env.SMTP_PORT || 465);

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
}

function sanitizeEmailSingleLine(val, maxLen = 200) {
  return String(val ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeNumericId(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

// Sends an automated email to the temp-banned user (NEVER includes the offending prompt text)
export async function sendUserTempBanEmail({ toEmail, incidentId, triggeredCategory, timestamp }) {
  const safeToEmail = sanitizeEmailSingleLine(toEmail, 320);
  if (!safeToEmail || /\s/.test(safeToEmail)) return;
  const transporter = createSmtpTransporter();
  if (!transporter) {
    const idLabel = sanitizeNumericId(incidentId);
    console.warn(`[MODERATION EMAIL] SMTP not configured yet. Skipped sending temp-ban email to ${safeToEmail} (Incident #${idLabel ?? 'N/A'}).`);
    return;
  }

  const fromEmail = process.env.SMTP_FROM || process.env.SMTP_USER || 'info@stormforge.industries';
  const safeIncidentId = sanitizeNumericId(incidentId);
  const incidentDisplay = safeIncidentId !== null ? `#${safeIncidentId}` : '#N/A';
  const safeCategory = sanitizeEmailSingleLine(triggeredCategory, 160) || 'Policy Violation';
  const safeTimestamp = sanitizeEmailSingleLine(timestamp, 64) || 'Unknown';

  const subject = sanitizeEmailSingleLine(`Freemason Mentor — Temporary Suspension (Incident ${incidentDisplay})`, 200);
  const textBody = `Hello,

Your Freemason Mentor account has been temporarily suspended because a recent message triggered our automated compliance system for a suspected violation of applicable law or our Terms of Service.

Incident Reference ID: ${incidentDisplay}
Flagged Category: ${safeCategory}
Timestamp (UTC): ${safeTimestamp}

For security and compliance reasons, the text of the flagged message is not reproduced in this email.

If you believe this automated suspension was triggered in error, please reply to or email info@stormforge.industries and include your Incident Reference ID (${incidentDisplay}) so an administrator can review the log and restore your account if appropriate.

— Stormforge Industries Compliance`;

  try {
    await transporter.sendMail({
      from: `"Stormforge Industries" <${fromEmail}>`,
      to: safeToEmail,
      replyTo: 'info@stormforge.industries',
      subject,
      text: textBody
    });
    console.log(`[MODERATION EMAIL] Sent temp-ban notice to user ${safeToEmail} for Incident ${incidentDisplay}`);
  } catch (err) {
    console.error(`[MODERATION EMAIL] Failed to send temp-ban notice to ${safeToEmail}:`, err.message);
  }
}

export function buildAdminModerationEmailContent({
  incidentId,
  actionTaken,
  userId,
  userEmail,
  threadId,
  triggeredCategory,
  maxScore,
  relevantScores,
  timestamp
}) {
  const safeIncidentId = sanitizeNumericId(incidentId);
  const incidentDisplay = safeIncidentId !== null ? `#${safeIncidentId}` : '#N/A';
  const safeThreadId = sanitizeNumericId(threadId);
  const threadDisplay = safeThreadId !== null ? String(safeThreadId) : 'N/A';
  const safeAction = sanitizeEmailSingleLine(actionTaken, 40) || 'TOS_WARNING';
  const isTempBan = safeAction === 'TEMP_BAN';
  const safeCategory = sanitizeEmailSingleLine(triggeredCategory, 160) || 'Policy Review';
  const safeUserEmail = sanitizeEmailSingleLine(userEmail, 254) || 'Unknown';
  const safeUserId = sanitizeEmailSingleLine(userId, 128) || 'Unknown';
  const safeTimestamp = sanitizeEmailSingleLine(timestamp, 64) || 'Unknown';
  const safeScore = Number.isFinite(Number(maxScore)) ? Number(maxScore).toFixed(4) : '0.0000';
  const adminAppUrl = sanitizeEmailSingleLine(process.env.APP_PUBLIC_URL || 'https://games.stormforge.industries/mentor/', 200);

  const subject = sanitizeEmailSingleLine(
    isTempBan
      ? `[MENTOR AUTO-TEMP-BAN] Incident ${incidentDisplay} — ${safeCategory}`
      : `[MENTOR ToS WARNING] Incident ${incidentDisplay} — Review Needed (${safeCategory})`,
    200
  );

  const textBody = `Freemason Mentor Automated Moderation Alert
================================================
Incident ID:       ${incidentDisplay}
Action Taken:      ${safeAction} (${isTempBan ? 'Message BLOCKED & User Temp-Banned' : 'Reply Allowed with Warning — Awaiting Review'})
Triggered Rule:    ${safeCategory}
Confidence Score:  ${safeScore}
User Email:        ${safeUserEmail}
Clerk User ID:     ${safeUserId}
Thread ID:         ${threadDisplay}
Timestamp (UTC):   ${safeTimestamp}

Category Scores:
${JSON.stringify(relevantScores || {}, null, 2)}

NOTE: For security and compliance, the offending message text is NOT included in this email.

To inspect Incident ${incidentDisplay} and manage this user:
1. Sign into ${adminAppUrl} using your Admin account ({"role": "admin"} in Clerk Public Metadata).
2. Click the red "Moderation" button in the top header.
`;

  return { subject, textBody };
}

// Sends an alert email to info@stormforge.industries (NEVER includes the offending prompt text)
export async function sendAdminModerationEmail(params) {
  const transporter = createSmtpTransporter();
  const adminEmail = process.env.ADMIN_EMAIL || 'info@stormforge.industries';
  const fromEmail = process.env.SMTP_FROM || process.env.SMTP_USER || 'info@stormforge.industries';

  const safeIncidentId = sanitizeNumericId(params?.incidentId);
  const incidentDisplay = safeIncidentId !== null ? `#${safeIncidentId}` : '#N/A';

  if (!transporter) {
    console.warn(`[MODERATION EMAIL] SMTP not configured yet. Skipped sending admin alert for Incident ${incidentDisplay} (${sanitizeEmailSingleLine(params?.actionTaken, 40)}).`);
    return;
  }

  const { subject, textBody } = buildAdminModerationEmailContent(params || {});

  try {
    await transporter.sendMail({
      from: `"Mentor Moderation" <${fromEmail}>`,
      to: adminEmail,
      subject,
      text: textBody
    });
    console.log(`[MODERATION EMAIL] Sent admin alert to ${adminEmail} for Incident ${incidentDisplay}`);
  } catch (err) {
    console.error(`[MODERATION EMAIL] Failed to send admin alert for Incident ${incidentDisplay}:`, err.message);
  }
}
