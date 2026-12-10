import type {
  EnvGetter,
  PresignedDownloadOptions,
  PresignedUploadOptions,
  StorageObjectMetadata,
  StorageProvider,
} from '../base.ts'
import { createS3PresignedUrl, signedS3Fetch, type S3Config } from './s3SigV4.ts'

export class BackblazeB2Provider implements StorageProvider {
  readonly providerName = 'backblaze' as const
  private readonly config: S3Config

  constructor(getEnv: EnvGetter) {
    const accessKeyId = getEnv('BACKBLAZE_KEY_ID')
    const secretAccessKey = getEnv('BACKBLAZE_APPLICATION_KEY')
    const bucketName = getEnv('BACKBLAZE_BUCKET_NAME')
    const endpointUrl = getEnv('BACKBLAZE_ENDPOINT_URL')
    const region = getEnv('BACKBLAZE_REGION')

    if (!accessKeyId || !secretAccessKey || !bucketName || !endpointUrl || !region) {
      throw new Error(
        'Backblaze B2 environment variables (BACKBLAZE_KEY_ID, BACKBLAZE_APPLICATION_KEY, BACKBLAZE_BUCKET_NAME, BACKBLAZE_ENDPOINT_URL, BACKBLAZE_REGION) are not configured.',
      )
    }

    this.config = {
      accessKeyId,
      secretAccessKey,
      bucketName,
      endpointUrl,
      region,
    }
  }

  createPresignedUploadUrl(options: PresignedUploadOptions): Promise<string> {
    return createS3PresignedUrl(this.config, {
      method: 'PUT',
      objectKey: options.objectKey,
      contentType: options.contentType,
      expiresSeconds: options.expiresSeconds ?? 180,
    })
  }

  createPresignedDownloadUrl(options: PresignedDownloadOptions): Promise<string> {
    return createS3PresignedUrl(this.config, {
      method: 'GET',
      objectKey: options.objectKey,
      expiresSeconds: options.expiresSeconds ?? 60,
    })
  }

  async uploadFile(objectKey: string, body: Uint8Array, contentType: string): Promise<void> {
    const res = await signedS3Fetch(this.config, {
      method: 'PUT',
      objectKey,
      body,
      contentType,
    })
    if (!res.ok) {
      throw new Error(`Backblaze B2 upload failed (HTTP ${res.status})`)
    }
  }

  async downloadFile(objectKey: string): Promise<Uint8Array> {
    const res = await signedS3Fetch(this.config, {
      method: 'GET',
      objectKey,
    })
    if (!res.ok) {
      throw new Error(`Backblaze B2 download failed (HTTP ${res.status})`)
    }
    return new Uint8Array(await res.arrayBuffer())
  }

  async deleteFile(objectKey: string): Promise<void> {
    const res = await signedS3Fetch(this.config, {
      method: 'DELETE',
      objectKey,
    })
    if (!res.ok && res.status !== 404) {
      throw new Error(`Backblaze B2 delete failed (HTTP ${res.status})`)
    }
  }

  async fileExists(objectKey: string): Promise<boolean> {
    const res = await signedS3Fetch(this.config, {
      method: 'HEAD',
      objectKey,
    })
    return res.ok
  }

  async getFileMetadata(objectKey: string): Promise<StorageObjectMetadata | null> {
    const res = await signedS3Fetch(this.config, {
      method: 'HEAD',
      objectKey,
    })
    if (!res.ok) return null
    const lengthHeader = res.headers.get('content-length')
    return {
      objectKey,
      contentType: res.headers.get('content-type') ?? undefined,
      contentLength: lengthHeader ? Number(lengthHeader) : undefined,
      etag: res.headers.get('etag') ?? undefined,
      lastModified: res.headers.get('last-modified') ?? undefined,
    }
  }
}
