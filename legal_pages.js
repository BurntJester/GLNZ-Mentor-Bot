// Public, unauthenticated HTML pages for Terms of Service (/terms) and Privacy Policy (/privacy)
// required by Google OAuth Consent Screen, Clerk, and Polar.sh.

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderPageShell({ title, subtitle, badge, basePath = '/', bodyHtml }) {
  const rawBase = String(basePath || '/');
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const safeBase = escapeHtml(normalizedBase);
  const safeTitle = escapeHtml(title);
  const safeSubtitle = escapeHtml(subtitle);
  const safeBadge = escapeHtml(badge);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/png" sizes="32x32" href="${safeBase}favicon-32x32.png" />
    <link rel="icon" type="image/png" sizes="64x64" href="${safeBase}favicon.png" />
    <link rel="apple-touch-icon" sizes="180x180" href="${safeBase}apple-touch-icon.png" />
    <title>${safeTitle} — Freemason Mentor | Stormforge Industries</title>
    <style>
      :root { color-scheme: dark; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100vh;
        background-color: #0a0a0a;
        color: #e5e5e5;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        line-height: 1.65;
      }
      a { color: #ffffff; text-decoration: underline; }
      a:hover { color: #dfbfc2; }
      .topbar {
        background: #40070c;
        border-bottom: 1px solid rgba(255,255,255,0.16);
        padding: 14px 24px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
        text-decoration: none;
        color: #ffffff;
      }
      .brand-badge {
        width: 34px;
        height: 34px;
        border-radius: 8px;
        background: rgba(10,10,10,0.75);
        padding: 5px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(255,255,255,0.22);
      }
      .brand-badge img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
      }
      .brand span {
        font-weight: 800;
        font-size: 14px;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }
      .nav-links {
        display: flex;
        align-items: center;
        gap: 18px;
        font-size: 12px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .nav-links a { text-decoration: none; color: #efe0e1; }
      .nav-links a:hover { color: #ffffff; }
      .container { max-width: 820px; margin: 36px auto 64px; padding: 0 20px; }
      .card {
        background: #171717;
        border: 1px solid #262626;
        border-top: 3px solid #781c24;
        border-radius: 16px;
        padding: 28px 28px 32px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
      }
      .header-row {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        padding-bottom: 20px;
        margin-bottom: 24px;
        border-bottom: 1px solid #262626;
      }
      h1 {
        margin: 0 0 4px;
        font-size: 22px;
        font-weight: 800;
        color: #ffffff;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      .subtitle { margin: 0; font-size: 13px; color: #a3a3a3; }
      .badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 9999px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        background: #40070c;
        color: #ffffff;
        border: 1px solid #781c24;
      }
      .alert-box {
        background: rgba(127, 29, 29, 0.25);
        border: 1px solid rgba(244, 63, 94, 0.45);
        border-radius: 12px;
        padding: 16px 18px;
        margin-bottom: 24px;
        color: #fff1f2;
        font-size: 13px;
      }
      .alert-title {
        font-weight: 800;
        font-size: 12px;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #fecdd3;
        margin-bottom: 8px;
      }
      h2 {
        font-size: 13px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #ffffff;
        margin: 24px 0 8px;
      }
      p, li { font-size: 13.5px; color: #e5e5e5; margin: 0 0 10px; }
      ul { margin: 6px 0 12px; padding-left: 20px; }
      .footer-note {
        margin-top: 28px;
        padding-top: 18px;
        border-top: 1px solid #262626;
        font-size: 12px;
        color: #a3a3a3;
        display: flex;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
      }
    </style>
  </head>
  <body>
    <header class="topbar">
      <a class="brand" href="${safeBase}">
        <div class="brand-badge"><img src="${safeBase}logo-filled.png" alt="Freemason Mentor logo" /></div>
        <span>Freemason Mentor</span>
      </a>
      <nav class="nav-links">
        <a href="${safeBase}">Open Mentor</a>
        <a href="${safeBase}privacy">Privacy Policy</a>
        <a href="${safeBase}terms">Terms of Service</a>
        <a href="https://stormforge.industries" target="_blank" rel="noopener noreferrer">Stormforge Industries</a>
      </nav>
    </header>
    <main class="container">
      <article class="card">
        <div class="header-row">
          <div>
            <h1>${safeTitle}</h1>
            <p class="subtitle">${safeSubtitle}</p>
          </div>
          <span class="badge">${safeBadge}</span>
        </div>
        ${bodyHtml}
        <div class="footer-note">
          <span>Operated by Stormforge Industries (New Zealand)</span>
          <span>Questions? Email <a href="mailto:info@stormforge.industries">info@stormforge.industries</a></span>
        </div>
      </article>
    </main>
  </body>
</html>`;
}

export function renderTermsHtml(basePath = '/') {
  return renderPageShell({
    title: 'Terms & Conditions of Use',
    subtitle: 'Freemason Mentor — Operated by Stormforge Industries (Version 1.0)',
    badge: 'v1.0',
    basePath,
    bodyHtml: `
      <div class="alert-box">
        <div class="alert-title">Zero-Tolerance Policy: Prohibited Use, Google ToS &amp; Law</div>
        <p><strong>No prompt or message may be submitted that is designed to cause, or that results in, content violating Google&apos;s Terms of Service, Google&apos;s Generative AI Prohibited Use Policy, New Zealand Law, or United States Law.</strong></p>
        <p style="margin-bottom:0;">Violations will result in account suspension or permanent termination, and where unlawful conduct occurs, relevant records may be reported to the appropriate authorities.</p>
      </div>

      <h2>1. Acceptance of Terms &amp; Eligibility</h2>
      <p>By accessing or using the Freemason Mentor web application operated by Stormforge Industries (&ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;Stormforge&rdquo;), you represent that you are at least eighteen (18) years of age and agree to these Terms &amp; Conditions.</p>

      <h2>2. Educational AI Companion Disclaimer</h2>
      <p>The Freemason Mentor is an <strong>independent AI-powered educational and mentoring companion</strong> designed to support personal study and reflection. It is <strong>not</strong> an official publication or authoritative ruling body of the Grand Lodge of New Zealand (GLNZ). Always verify matters of Masonic law, ritual, protocol, or constitutional interpretation with your Lodge&apos;s Worshipful Master, Secretary, Region Grand Superintendent, or official GLNZ publications.</p>

      <h2>3. Masonic Obligations &amp; Confidential Information</h2>
      <p>Out of respect for your obligations and the privacy of others, <strong>please do not enter private modes of recognition, esoteric secrets bound by obligation, confidential Lodge business, or private personal information about other Brethren</strong> into this service.</p>

      <h2>4. Acceptable Use &amp; Automated Moderation</h2>
      <p>This service uses Google&apos;s Gemini API and OpenAI&apos;s Moderation API to maintain safe, lawful operation. You consent to automated abuse screening and acknowledge that flagged prompts may be blocked and logged for administrator compliance review.</p>

      <h2>5. Subscriptions, Free Tier &amp; Quotas</h2>
      <p>The service offers a Free Tier and a paid Member Access plan (NZD $5/month or NZD $50/year) processed by Polar.sh as Merchant of Record. We reserve the right to enforce thread limits and hourly/weekly message quotas, and to modify or discontinue features as the platform evolves.</p>

      <h2>6. Account Responsibility &amp; Limitation of Liability</h2>
      <p>Your account is personal and non-transferable. The service is provided &ldquo;AS IS&rdquo; and &ldquo;AS AVAILABLE&rdquo; without warranties of any kind. Stormforge Industries is not liable for indirect, incidental, consequential, or punitive damages arising from use of the service.</p>
    `
  });
}

export function renderPrivacyHtml(basePath = '/') {
  return renderPageShell({
    title: 'Privacy Policy',
    subtitle: 'Freemason Mentor — How We Handle Account, Study & Safety Data',
    badge: 'Effective Dec 2026',
    basePath,
    bodyHtml: `
      <p>Stormforge Industries (&ldquo;we&rdquo;, &ldquo;us&rdquo;, or &ldquo;Stormforge&rdquo;) operates the Freemason Mentor web application. This Privacy Policy explains what information we collect, how it is used, and the third-party services involved.</p>

      <h2>1. Information We Collect</h2>
      <ul>
        <li><strong>Account &amp; Authentication Data:</strong> When you sign in via Clerk (email or Google OAuth), we receive your Clerk user identifier, verified email address, and optional display name/avatar. We never store third-party passwords.</li>
        <li><strong>Conversation, Notes &amp; Mentoring Profile Data:</strong> Your study threads, messages, personal study notes, central Mentor style slider preferences, Masonic Passport progress and achievements, and an internal 10-category mentoring profile used to tailor responses consistently across all threads.</li>
        <li><strong>Usage &amp; Agreement Records:</strong> Message timestamps (for hourly/weekly quota enforcement) and Terms acceptance versions/timestamps/user-agent strings.</li>
        <li><strong>Safety &amp; Moderation Logs:</strong> If a message triggers automated safety screening, the flagged message, category scores, and brief thread context are logged for administrator compliance review.</li>
      </ul>

      <h2>2. How We Use Information</h2>
      <ul>
        <li>To authenticate your account, save your study threads, and maintain consistent Mentor memory and style preferences across all threads.</li>
        <li>To track Masonic Passport progress and achievements and enforce plan entitlements and quotas.</li>
        <li>To process subscriptions via Polar.sh and deliver essential compliance notices.</li>
      </ul>

      <h2>3. Third-Party Service Providers</h2>
      <ul>
        <li><strong>Clerk (Authentication):</strong> Sign-in, sign-up, OAuth verification, and session tokens.</li>
        <li><strong>Google Gemini API (AI Generation):</strong> Processes messages, relevant cross-thread context, style preferences, and profile summaries to generate mentoring replies.</li>
        <li><strong>OpenAI Moderation API (Safety Screening):</strong> Screens user messages before they are processed by the Mentor.</li>
        <li><strong>Polar.sh (Billing):</strong> Handles NZD subscription checkout, invoices, and taxes. Stormforge Industries never receives your card details.</li>
        <li><strong>SMTP / Email Provider:</strong> Delivers essential compliance and administrative alerts.</li>
      </ul>

      <h2>4. Data Export, Retention &amp; Deletion</h2>
      <p>You can export any conversation to Markdown or delete individual threads directly inside the Dashboard. To request full account deletion (except where records must be retained by law or for compliance incidents), contact <a href="mailto:info@stormforge.industries">info@stormforge.industries</a>.</p>

      <h2>5. Contact</h2>
      <p>For privacy questions or data requests, email <a href="mailto:info@stormforge.industries">info@stormforge.industries</a>.</p>
    `
  });
}
