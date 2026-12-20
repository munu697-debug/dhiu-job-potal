import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface CreateInstitutionPayload {
  name?: string
  institution_type?: string
  official_email?: string
  password?: string
  phone?: string | null
  address?: string | null
  website?: string | null
  description?: string | null
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Missing Authorization header' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseSecretKey =
      Deno.env.get('SUPABASE_SECRET_KEY') ??
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser()

    if (authError || !user) {
      return jsonResponse({ error: 'Unauthorized' }, 401)
    }

    const adminClient = createClient(supabaseUrl, supabaseSecretKey)

    const [{ data: roleRow }, { data: profileRow }] = await Promise.all([
      adminClient.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
      adminClient.from('profiles').select('account_status').eq('id', user.id).maybeSingle(),
    ])

    if (roleRow?.role !== 'admin' || profileRow?.account_status !== 'active') {
      return jsonResponse({ error: 'Administrator access is required' }, 403)
    }

    const payload = (await req.json()) as CreateInstitutionPayload
    const name = String(payload.name ?? '').trim()
    const institutionType = String(payload.institution_type ?? 'institute').trim()
    const officialEmail = String(payload.official_email ?? '').trim().toLowerCase()
    const password = String(payload.password ?? '')
    const phone = payload.phone ? String(payload.phone).trim() : null
    const address = payload.address ? String(payload.address).trim() : null
    const website = payload.website ? String(payload.website).trim() : null
    const description = payload.description ? String(payload.description).trim() : null

    if (name.length < 2 || name.length > 200) {
      return jsonResponse({ error: 'Provide a valid institution name (2–200 characters).' }, 400)
    }
    if (!['institute', 'mosque', 'smf', 'other'].includes(institutionType)) {
      return jsonResponse({ error: 'Select a valid institution type.' }, 400)
    }
    if (
      officialEmail.length < 3 ||
      officialEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail)
    ) {
      return jsonResponse({ error: 'Provide a valid official email.' }, 400)
    }
    if (password.length < 6 || password.length > 128) {
      return jsonResponse({ error: 'Password must be between 6 and 128 characters.' }, 400)
    }

    const { data: createdUserData, error: createUserError } =
      await adminClient.auth.admin.createUser({
        email: officialEmail,
        password,
        email_confirm: true,
        user_metadata: {
          registration_role: 'institution',
          full_name: name,
          phone: phone || null,
        },
      })

    if (createUserError || !createdUserData.user) {
      return jsonResponse(
        { error: createUserError?.message ?? 'Could not create institution login account.' },
        400,
      )
    }

    const createdUserId = createdUserData.user.id

    const { data: institutionRow, error: instError } = await adminClient
      .from('institutions')
      .insert({
        name,
        institution_type: institutionType,
        description: description || null,
        official_email: officialEmail,
        phone: phone || null,
        address: address || null,
        website: website || null,
        verification_status: 'approved',
        verified_by: user.id,
        verified_at: new Date().toISOString(),
      })
      .select('id')
      .single()

    if (instError || !institutionRow) {
      await adminClient.auth.admin.deleteUser(createdUserId)
      return jsonResponse(
        { error: instError?.message ?? 'Could not create institution record.' },
        400,
      )
    }

    const { error: memberError } = await adminClient.from('institution_members').insert({
      institution_id: institutionRow.id,
      user_id: createdUserId,
      member_role: 'owner',
    })

    if (memberError) {
      await adminClient.from('institutions').delete().eq('id', institutionRow.id)
      await adminClient.auth.admin.deleteUser(createdUserId)
      return jsonResponse(
        { error: memberError.message ?? 'Could not link institution login account.' },
        400,
      )
    }

    await adminClient.from('audit_logs').insert({
      actor_id: user.id,
      action: 'institution_created_by_admin',
      entity_type: 'institution',
      entity_id: institutionRow.id,
      old_values: null,
      new_values: {
        name,
        institution_type: institutionType,
        verification_status: 'approved',
        with_login_account: true,
      },
    })

    return jsonResponse({
      ok: true,
      institutionId: institutionRow.id,
      userId: createdUserId,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error'
    return jsonResponse({ error: message }, 500)
  }
})
