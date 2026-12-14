import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getStorageProvider } from '../_shared/storage/factory.ts'
import { StorageService } from '../_shared/storage/services.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser()

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { documentId } = (await req.json()) as { documentId: string }
    const adminClient = createClient(supabaseUrl, supabaseSecretKey)

    const { data: doc, error: docErr } = await adminClient
      .from('documents')
      .select('id, owner_id, object_key, original_filename, mime_type, upload_status')
      .eq('id', documentId)
      .single()

    if (docErr || !doc || doc.upload_status !== 'uploaded') {
      return new Response(JSON.stringify({ error: 'Document not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    let authorised = doc.owner_id === user.id

    if (!authorised) {
      const { data: roleRow } = await adminClient
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .maybeSingle()
      if (roleRow?.role === 'admin') {
        authorised = true
      }
    }

    if (!authorised) {
      const { data: membership } = await adminClient
        .from('institution_members')
        .select('institution_id')
        .eq('user_id', user.id)
        .maybeSingle()

      if (membership?.institution_id) {
        const { data: linked } = await adminClient
          .from('application_documents')
          .select('id, applications!inner(opportunities!inner(institution_id))')
          .eq('document_id', documentId)
          .eq('applications.opportunities.institution_id', membership.institution_id)
          .limit(1)
        if (linked && linked.length > 0) {
          authorised = true
        }
      }
    }

    if (!authorised) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const storage = new StorageService(getStorageProvider((k) => Deno.env.get(k)))
    const downloadUrl = await storage.generateDownloadUrl(doc.object_key, 60)

    return new Response(
      JSON.stringify({
        downloadUrl,
        originalFilename: doc.original_filename,
        mimeType: doc.mime_type,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Download failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
