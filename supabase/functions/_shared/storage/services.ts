import type { StorageObjectMetadata, StorageProvider, StorageProviderName } from './base.ts'

export const ALLOWED_MIME_EXTENSIONS: Record<string, string[]> = {
  'application/pdf': ['.pdf'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
}

export const ALLOWED_DOCUMENT_TYPES = [
  'cv',
  'certificate',
  'transcript',
  'identity_document',
  'other',
] as const

export const MAX_FILE_BYTES = 9 * 1024 * 1024 // 9 MB

export function sanitizeFilename(originalFilename: string): string {
  const baseName = originalFilename.split(/[\\/]/).pop() ?? 'document'
  return baseName.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '_')
}

export function buildSafeObjectKey(userId: string, originalFilename: string): string {
  const safeUser = userId.replace(/[^a-zA-Z0-9-]/g, '')
  if (!safeUser) {
    throw new Error('Invalid user identifier for object key')
  }
  const safeName = sanitizeFilename(originalFilename)
  return `users/${safeUser}/${crypto.randomUUID()}-${safeName}`
}

export function assertSafeObjectKey(objectKey: string): void {
  if (
    !objectKey ||
    objectKey.startsWith('/') ||
    objectKey.includes('..') ||
    objectKey.includes('\\')
  ) {
    throw new Error('Invalid object key')
  }
}

export function validateUploadInput(params: {
  documentType: string
  originalFilename: string
  mimeType: string
  fileSize: number
}): void {
  if (!ALLOWED_DOCUMENT_TYPES.includes(params.documentType as (typeof ALLOWED_DOCUMENT_TYPES)[number])) {
    throw new Error('Invalid document type')
  }

  const allowedExts = ALLOWED_MIME_EXTENSIONS[params.mimeType]
  const lowerName = (params.originalFilename ?? '').toLowerCase()
  if (!allowedExts || !allowedExts.some((ext) => lowerName.endsWith(ext))) {
    throw new Error('Allowed formats: PDF, DOC, DOCX, JPG, PNG')
  }

  if (!Number.isSafeInteger(params.fileSize) || params.fileSize <= 0 || params.fileSize > MAX_FILE_BYTES) {
    throw new Error('File size must not exceed 9 MB')
  }
}

export class StorageService {
  private readonly provider: StorageProvider

  constructor(provider: StorageProvider) {
    this.provider = provider
  }

  get providerName(): StorageProviderName {
    return this.provider.providerName
  }

  createUploadUrl(
    objectKey: string,
    contentType: string,
    expiresSeconds = 180,
  ): Promise<string> {
    assertSafeObjectKey(objectKey)
    return this.provider.createPresignedUploadUrl({
      objectKey,
      contentType,
      expiresSeconds,
    })
  }

  generateDownloadUrl(objectKey: string, expiresSeconds = 60): Promise<string> {
    assertSafeObjectKey(objectKey)
    return this.provider.createPresignedDownloadUrl({
      objectKey,
      expiresSeconds,
    })
  }

  uploadFile(objectKey: string, body: Uint8Array, contentType: string): Promise<void> {
    assertSafeObjectKey(objectKey)
    return this.provider.uploadFile(objectKey, body, contentType)
  }

  downloadFile(objectKey: string): Promise<Uint8Array> {
    assertSafeObjectKey(objectKey)
    return this.provider.downloadFile(objectKey)
  }

  deleteFile(objectKey: string): Promise<void> {
    assertSafeObjectKey(objectKey)
    return this.provider.deleteFile(objectKey)
  }

  fileExists(objectKey: string): Promise<boolean> {
    assertSafeObjectKey(objectKey)
    return this.provider.fileExists(objectKey)
  }

  getFileMetadata(objectKey: string): Promise<StorageObjectMetadata | null> {
    assertSafeObjectKey(objectKey)
    return this.provider.getFileMetadata(objectKey)
  }
}
