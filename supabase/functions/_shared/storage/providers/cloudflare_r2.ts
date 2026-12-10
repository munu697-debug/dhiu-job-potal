import type {
  StorageObjectMetadata,
  StorageProvider,
} from '../base.ts'

/**
 * Future Cloudflare R2 provider placeholder.
 * Intentionally unimplemented until a controlled migration from Backblaze B2 is scheduled.
 */
export class CloudflareR2Provider implements StorageProvider {
  readonly providerName = 'cloudflare_r2' as const

  private notImplemented(): never {
    throw new Error(
      'Cloudflare R2 provider is a documented placeholder and is not active yet. Keep STORAGE_PROVIDER=backblaze until migration is completed.',
    )
  }

  createPresignedUploadUrl(): Promise<string> {
    this.notImplemented()
  }

  createPresignedDownloadUrl(): Promise<string> {
    this.notImplemented()
  }

  uploadFile(): Promise<void> {
    this.notImplemented()
  }

  downloadFile(): Promise<Uint8Array> {
    this.notImplemented()
  }

  deleteFile(): Promise<void> {
    this.notImplemented()
  }

  fileExists(): Promise<boolean> {
    this.notImplemented()
  }

  getFileMetadata(): Promise<StorageObjectMetadata | null> {
    this.notImplemented()
  }
}
