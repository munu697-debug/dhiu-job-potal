import { removeUnusedDocument, uploadPrivateDocument } from './documentService'

export interface SelectedProgrammeFile {
  fileName: string
  fileSize: number
  file: File
}

// Replace selected browser files with private, verified document references.
export async function uploadProgrammeFiles(value: unknown, uploadedIds: string[]): Promise<unknown> {
  if (Array.isArray(value)) {
    const result: unknown[] = []
    for (const item of value) result.push(await uploadProgrammeFiles(item, uploadedIds))
    return result
  }
  if (!value || typeof value !== 'object') return value
  const object = value as Record<string, unknown>
  if (object.file instanceof File) {
    const { documentId } = await uploadPrivateDocument(object.file, 'other')
    uploadedIds.push(documentId)
    return { fileName: object.file.name, fileSize: object.file.size, documentId }
  }
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(object)) {
    result[key] = await uploadProgrammeFiles(item, uploadedIds)
  }
  return result
}

export async function cleanupProgrammeFiles(ids: string[]): Promise<void> {
  await Promise.allSettled(ids.map((id) => removeUnusedDocument(id)))
}
