import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { buildOfficialEmailHtml, getEventBadge } from './emailTemplate.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface OutboxRow {
  id: string
  event_type: string
  recipient_email: string | null
  subject: string | null
  body: string | null
  idempotency_key: string
  attempts: number
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseSecretKey =
      Deno.env.get('SUPABASE_SECRET_KEY') ??
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const resendKey = Deno.env.get('RESEND_API_KEY')
    const fromEmail =
      Deno.env.get('RESEND_FROM_EMAIL') ?? 'DHIU Career Connect <noreply@dhiu.in>'

    const isServiceCall = authHeader === `Bearer ${supabaseSecretKey}`
    if (!isServiceCall) {
      const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      })
      const { data: { user }, error: authError } = await userClient.auth.getUser()
      if (authError || !user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    if (!resendKey) {
      return new Response(
        JSON.stringify({ processed: 0, skipped: 'RESEND_API_KEY not configured' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const adminClient = createClient(supabaseUrl, supabaseSecretKey)
    const portalUrl = Deno.env.get('APP_BASE_URL') ?? 'https://dhiu.in'
    const templateId = Deno.env.get('RESEND_TEMPLATE_ID')
    const { data: pendingRows, error: fetchError } = await adminClient
      .from('notifications')
      .select('id, event_type, recipient_email, subject, body, idempotency_key, attempts')
      .eq('channel', 'email')
      .in('delivery_status', ['pending', 'failed'])
      .lt('attempts', 5)
      .order('created_at', { ascending: true })
      .limit(25)

    if (fetchError) throw new Error(fetchError.message)
    const rows = (pendingRows ?? []) as OutboxRow[]

    let sent = 0
    let failed = 0

    for (const row of rows) {
      if (!row.recipient_email) continue

      const { data: claimed } = await adminClient
        .from('notifications')
        .update({
          delivery_status: 'processing',
          attempts: row.attempts + 1,
        })
        .eq('id', row.id)
        .in('delivery_status', ['pending', 'failed'])
        .select('id')
        .maybeSingle()

      if (!claimed) continue

      const subject = row.subject ?? 'DHIU Career Connect Notification'
      const bodyText = row.body ?? ''

      try {
        const emailPayload = templateId
          ? {
              from: fromEmail,
              to: [row.recipient_email],
              subject,
              template: {
                id: templateId,
                variables: {
                  badge: getEventBadge(row.event_type),
                  subject,
                  body: bodyText,
                  portal_url: portalUrl,
                },
              },
            }
          : {
              from: fromEmail,
              to: [row.recipient_email],
              subject,
              text: bodyText,
              html: buildOfficialEmailHtml({
                eventType: row.event_type,
                subject,
                body: bodyText,
                portalUrl,
              }),
            }

        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': row.idempotency_key,
          },
          body: JSON.stringify(emailPayload),
        })

        const payload = await resendRes.json()
        if (!resendRes.ok) {
          throw new Error(payload?.message ?? `Resend HTTP ${resendRes.status}`)
        }

        await adminClient
          .from('notifications')
          .update({
            delivery_status: 'sent',
            provider_message_id: payload?.id ?? null,
            last_error: null,
            sent_at: new Date().toISOString(),
          })
          .eq('id', row.id)

        sent++
      } catch (err) {
        await adminClient
          .from('notifications')
          .update({
            delivery_status: 'failed',
            last_error: err instanceof Error ? err.message : 'Resend delivery error',
          })
          .eq('id', row.id)
        failed++
      }
    }

    return new Response(
      JSON.stringify({ processed: rows.length, sent, failed }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Notification processing failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
