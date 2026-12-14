import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { getStorageProvider } from '../_shared/storage/factory.ts'
import {
  buildSafeObjectKey,
  StorageService,
  validateUploadInput,
} from '../_shared/storage/services.ts'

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

    const storage = new StorageService(getStorageProvider((k) => Deno.env.get(k)))
    const adminClient = createClient(supabaseUrl, supabaseSecretKey)
    const body = await req.json()

    if (body.action === 'confirm') {
      const { documentId, success } = body as { documentId: string; success: boolean }
      const { data: doc, error: findErr } = await adminClient
        .from('documents')
        .select('id, owner_id, object_key, mime_type, file_size, upload_status')
        .eq('id', documentId)
        .single()

      if (findErr || !doc || doc.owner_id !== user.id) {
        return new Response(JSON.stringify({ error: 'Document not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      if (typeof success !== 'boolean' || doc.upload_status !== 'pending') {
        return new Response(JSON.stringify({ error: 'Invalid upload confirmation' }), {
          status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      if (success) {
        const metadata = await storage.getFileMetadata(doc.object_key)
        if (!metadata || metadata.contentLength !== doc.file_size || metadata.contentType !== doc.mime_type) {
          return new Response(JSON.stringify({ error: 'Uploaded file could not be verified' }), {
            status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
      }
      const { error: updateError } = await adminClient
        .from('documents')
        .update({ upload_status: success ? 'uploaded' : 'failed' })
        .eq('id', documentId)
        .eq('upload_status', 'pending')
      if (updateError) throw updateError

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (body.action === 'delete') {
      const { documentId } = body as { documentId: string }
      const { data: doc, error: findErr } = await adminClient
        .from('documents')
        .select('id, owner_id, object_key')
        .eq('id', documentId)
        .single()

      if (findErr || !doc || doc.owner_id !== user.id) {
        return new Response(JSON.stringify({ error: 'Document not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const { count, error: countError } = await adminClient
        .from('application_documents')
        .select('id', { count: 'exact', head: true })
        .eq('document_id', documentId)

      if (countError) throw countError
      if ((count ?? 0) > 0) {
        return new Response(
          JSON.stringify({
            error: 'This document is attached to a submitted application and cannot be deleted',
          }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      const { count: programmeCount, error: programmeCountError } = await adminClient
        .from('programme_document_links')
        .select('id', { count: 'exact', head: true })
        .eq('document_id', documentId)
      if (programmeCountError) throw programmeCountError
      if ((programmeCount ?? 0) > 0) {
        return new Response(JSON.stringify({ error: 'This document is attached to a submitted application and cannot be deleted' }), {
          status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      const { error: deleteError } = await adminClient.from('documents').delete().eq('id', documentId)
      if (deleteError) throw deleteError
      await storage.deleteFile(doc.object_key)

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { documentType, originalFilename, mimeType, fileSize } = body as {
      documentType: string
      originalFilename: string
      mimeType: string
      fileSize: number
    }

    try {
      validateUploadInput({ documentType, originalFilename, mimeType, fileSize })
    } catch (validationErr) {
      return new Response(
        JSON.stringify({
          error:
            validationErr instanceof Error ? validationErr.message : 'Invalid file upload',
        }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    const objectKey = buildSafeObjectKey(user.id, originalFilename)

    const { data: inserted, error: insertErr } = await adminClient
      .from('documents')
      .insert({
        owner_id: user.id,
        object_key: objectKey,
        storage_provider: storage.providerName,
        document_type: documentType,
        original_filename: originalFilename,
        mime_type: mimeType,
        file_size: fileSize,
        upload_status: 'pending',
      })
      .select('id, object_key')
      .single()

    if (insertErr || !inserted) {
      throw new Error(insertErr?.message ?? 'Failed to register document')
    }

    const uploadUrl = await storage.createUploadUrl(objectKey, mimeType, 180)

    return new Response(
      JSON.stringify({ documentId: inserted.id, uploadUrl }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Upload failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  }
})
