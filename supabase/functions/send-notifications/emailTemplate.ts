function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const EVENT_BADGES: Record<string, string> = {
  registration_successful: 'Account Registration',
  verification_approved: 'DHIU Verification Approved',
  verification_rejected: 'DHIU Verification Update',
  institution_registration: 'Institution Registration',
  institution_verification_result: 'Institution Verification',
  opportunity_approved: 'Opportunity Published',
  opportunity_rejected: 'Opportunity Review',
  application_submitted: 'Application Confirmation',
  new_application_received: 'New Applicant Alert',
  application_shortlisted: 'Application Shortlisted',
  application_interview: 'Interview Scheduled',
  application_accepted: 'Application Accepted',
  application_rejected: 'Application Decision',
}

export function getEventBadge(eventType: string): string {
  return EVENT_BADGES[eventType] ?? 'Official Notification'
}

export function buildOfficialEmailHtml(params: {
  eventType: string
  subject: string
  body: string
  portalUrl?: string
}): string {
  const badge = getEventBadge(params.eventType)
  const portalUrl = params.portalUrl ?? 'https://dhiu.in'

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <!-- Official University Header -->
          <tr>
            <td style="background-color:#1d4ed8;padding:24px 32px;text-align:left;">
              <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#dbeafe;">
                Darul Huda Islamic University
              </p>
              <h1 style="margin:6px 0 0 0;font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-0.2px;">
                DHIU Career Connect
              </h1>
            </td>
          </tr>

          <!-- Content Body -->
          <tr>
            <td style="padding:32px;">
              <span style="display:inline-block;background-color:#eff6ff;color:#1d4ed8;font-size:11px;font-weight:700;padding:5px 12px;border-radius:999px;border:1px solid #dbeafe;">
                ${escapeHtml(badge)}
              </span>

              <h2 style="margin:18px 0 12px 0;font-size:19px;font-weight:700;line-height:1.35;color:#0f172a;">
                ${escapeHtml(params.subject)}
              </h2>

              <div style="background-color:#f8fafc;border-left:4px solid #1d4ed8;border-radius:8px;padding:16px 18px;margin:16px 0 24px 0;">
                <p style="margin:0;font-size:14.5px;line-height:1.65;color:#334155;">
                  ${escapeHtml(params.body)}
                </p>
              </div>

              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="border-radius:999px;background-color:#1d4ed8;">
                    <a href="${escapeHtml(portalUrl)}" target="_blank" style="display:inline-block;padding:12px 24px;font-size:13px;font-weight:700;color:#ffffff;text-decoration:none;">
                      Open DHIU Career Connect
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin:24px 0 0 0;font-size:12px;line-height:1.6;color:#64748b;">
                This is an automated official notification from DHIU Career Connect. Please do not share confidential documents or credentials outside the secure portal.
              </p>
            </td>
          </tr>

          <!-- Official Footer -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:20px 32px;text-align:left;">
              <p style="margin:0;font-size:12px;font-weight:700;color:#1e293b;">
                Darul Huda Islamic University — Career Connect
              </p>
              <p style="margin:4px 0 0 0;font-size:11px;color:#64748b;line-height:1.5;">
                Hidaya Nagar, Chemmad, Malappuram, Kerala · Support: ogea@dhiu.in
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}
