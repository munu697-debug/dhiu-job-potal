export type StorageProviderName = 'backblaze' | 'cloudflare_r2'

export type EnvGetter = (key: string) => string | undefined

export interface StorageObjectMetadata {
  objectKey: string
  contentType?: string
  contentLength?: number
  etag?: string
  lastModified?: string
}

export interface PresignedUploadOptions {
  objectKey: string
  contentType: string
  expiresSeconds?: number
}

export interface PresignedDownloadOptions {
  objectKey: string
  expiresSeconds?: number
}

export interface StorageProvider {
  readonly providerName: StorageProviderName
  createPresignedUploadUrl(options: PresignedUploadOptions): Promise<string>
  createPresignedDownloadUrl(options: PresignedDownloadOptions): Promise<string>
  uploadFile(objectKey: string, body: Uint8Array, contentType: string): Promise<void>
  downloadFile(objectKey: string): Promise<Uint8Array>
  deleteFile(objectKey: string): Promise<void>
  fileExists(objectKey: string): Promise<boolean>
  getFileMetadata(objectKey: string): Promise<StorageObjectMetadata | null>
}
