import { supabase } from '../../lib/supabase/client'

export type DocumentType =
  | 'cv'
  | 'certificate'
  | 'transcript'
  | 'identity_document'
  | 'other'

export interface UserDocument {
  id: string
  document_type: DocumentType
  original_filename: string
  mime_type: string
  file_size: number
  upload_status: 'pending' | 'uploaded' | 'failed'
  created_at: string
}

export async function listMyDocuments(): Promise<UserDocument[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('documents')
    .select('id,document_type,original_filename,mime_type,file_size,upload_status,created_at')
    .eq('upload_status', 'uploaded')
    .order('created_at', { ascending: false })

  if (error || !data) return []
  return data as UserDocument[]
}

const MAX_DOCUMENT_BYTES = 9 * 1024 * 1024 // 9 MB

async function extractFunctionErrorMessage(
  error: unknown,
  dataError: string | undefined,
  fallback: string,
): Promise<string> {
  if (dataError) return dataError
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context?: unknown }).context
    if (ctx instanceof Response) {
      try {
        const body = (await ctx.clone().json()) as { error?: string; message?: string }
        if (body?.error) return body.error
        if (body?.message) return body.message
      } catch {
        // ignore non-JSON body
      }
      if (ctx.status) {
        return `${fallback} (HTTP ${ctx.status})`
      }
    }
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}

export async function uploadPrivateDocument(
  file: File,
  documentType: DocumentType,
): Promise<{ documentId: string }> {
  if (!supabase) throw new Error('Supabase is not configured.')
  if (file.size <= 0 || file.size > MAX_DOCUMENT_BYTES) {
    throw new Error('File size must not exceed 9 MB.')
  }

  const { data, error } = await supabase.functions.invoke<{
    documentId: string
    uploadUrl: string
    error?: string
  }>('upload-document', {
    body: {
      documentType,
      originalFilename: file.name,
      mimeType: file.type,
      fileSize: file.size,
    },
  })

  if (error || !data?.uploadUrl) {
    throw new Error(
      await extractFunctionErrorMessage(error, data?.error, 'Could not initiate upload.'),
    )
  }

  const putRes = await fetch(data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  })

  const { data: confirmation, error: confirmError } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>('upload-document', {
    body: {
      action: 'confirm',
      documentId: data.documentId,
      success: putRes.ok,
    },
  })

  if (!putRes.ok) {
    throw new Error('File upload to private storage failed.')
  }
  if (confirmError || !confirmation?.ok) {
    throw new Error(
      await extractFunctionErrorMessage(
        confirmError,
        confirmation?.error,
        'Could not verify the uploaded file.',
      ),
    )
  }

  return { documentId: data.documentId }
}

export async function openSignedDocument(documentId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const windowRef = window.open('', '_blank')
  if (!windowRef) throw new Error('Please allow pop-ups to open the document.')
  try {
  const { data, error } = await supabase.functions.invoke<{
    downloadUrl: string
    error?: string
  }>('download-document', {
    body: { documentId },
  })

  if (error || !data?.downloadUrl) {
    throw new Error(
      await extractFunctionErrorMessage(
        error,
        data?.error,
        'Unable to generate download link.',
      ),
    )
  }

  windowRef.opener = null
  windowRef.location.replace(data.downloadUrl)
  } catch (error) {
    windowRef.close()
    throw error
  }
}

export async function removeUnusedDocument(documentId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    'upload-document',
    {
      body: { action: 'delete', documentId },
    },
  )
  if (error || !data?.ok) {
    throw new Error(
      await extractFunctionErrorMessage(error, data?.error, 'Could not remove document.'),
    )
  }
}
