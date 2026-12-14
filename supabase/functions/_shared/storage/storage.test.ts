import { describe, expect, it, vi } from 'vitest'
import { getStorageProvider } from './factory.ts'
import {
  assertSafeObjectKey,
  buildSafeObjectKey,
  StorageService,
  validateUploadInput,
} from './services.ts'
import type { StorageProvider } from './base.ts'

function makeB2Env(overrides: Record<string, string> = {}) {
  const env: Record<string, string> = {
    STORAGE_PROVIDER: 'backblaze',
    BACKBLAZE_KEY_ID: '005demoKeyId',
    BACKBLAZE_APPLICATION_KEY: 'K005demoSecretKey',
    BACKBLAZE_BUCKET_NAME: 'dhiu-private-docs',
    BACKBLAZE_ENDPOINT_URL: 'https://s3.us-west-004.backblazeb2.com',
    BACKBLAZE_REGION: 'us-west-004',
    ...overrides,
  }
  return (key: string) => env[key]
}

describe('Storage Provider Factory', () => {
  it('selects Backblaze B2 by default', () => {
    const provider = getStorageProvider(makeB2Env())
    expect(provider.providerName).toBe('backblaze')
  })

  it('throws clear placeholder error when STORAGE_PROVIDER=cloudflare_r2', () => {
    const provider = getStorageProvider(makeB2Env({ STORAGE_PROVIDER: 'cloudflare_r2' }))
    expect(provider.providerName).toBe('cloudflare_r2')
    expect(() =>
      provider.createPresignedDownloadUrl({ objectKey: 'users/u1/cv.pdf' }),
    ).toThrow(/placeholder/i)
  })

  it('rejects unknown storage providers', () => {
    expect(() =>
      getStorageProvider(makeB2Env({ STORAGE_PROVIDER: 'unknown_s3' })),
    ).toThrow(/Unsupported STORAGE_PROVIDER/i)
  })
})

describe('Backblaze B2 Presigned URLs & S3 Operations', () => {
  it('generates short-lived presigned upload and download URLs with SigV4 params', async () => {
    const storage = new StorageService(getStorageProvider(makeB2Env()))

    const uploadUrl = await storage.createUploadUrl(
      'users/user-1/cv.pdf',
      'application/pdf',
      180,
    )
    const downloadUrl = await storage.generateDownloadUrl('users/user-1/cv.pdf', 60)

    const up = new URL(uploadUrl)
    expect(up.origin).toBe('https://s3.us-west-004.backblazeb2.com')
    expect(up.pathname).toBe('/dhiu-private-docs/users/user-1/cv.pdf')
    expect(up.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256')
    expect(up.searchParams.get('X-Amz-Expires')).toBe('180')
    expect(up.searchParams.get('X-Amz-Signature')).toBeTruthy()

    const down = new URL(downloadUrl)
    expect(down.searchParams.get('X-Amz-Expires')).toBe('60')
    expect(down.searchParams.get('X-Amz-Signature')).toBeTruthy()
  })

  it('performs upload, download, exists, metadata, and delete via mocked S3 responses', async () => {
    const fetchMock = vi
      .fn()
      // PUT upload
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      // GET download
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
      // HEAD exists
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      // HEAD metadata
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: {
            'content-type': 'application/pdf',
            'content-length': '2048',
            etag: '"abc123"',
          },
        }),
      )
      // DELETE
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    const originalFetch = globalThis.fetch
    globalThis.fetch = fetchMock as unknown as typeof fetch

    try {
      const storage = new StorageService(getStorageProvider(makeB2Env()))
      await storage.uploadFile(
        'users/u1/doc.pdf',
        new Uint8Array([1, 2, 3]),
        'application/pdf',
      )
      const bytes = await storage.downloadFile('users/u1/doc.pdf')
      expect(Array.from(bytes)).toEqual([1, 2, 3])
      expect(await storage.fileExists('users/u1/doc.pdf')).toBe(true)

      const meta = await storage.getFileMetadata('users/u1/doc.pdf')
      expect(meta?.contentType).toBe('application/pdf')
      expect(meta?.contentLength).toBe(2048)

      await storage.deleteFile('users/u1/doc.pdf')
      expect(fetchMock).toHaveBeenCalledTimes(5)
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})

describe('File Storage Security & Validation', () => {
  it('rejects invalid declared file sizes', () => {
    for (const fileSize of [NaN, Infinity, 1.5, 0, -1]) {
      expect(() => validateUploadInput({
        documentType: 'cv', originalFilename: 'cv.pdf',
        mimeType: 'application/pdf', fileSize,
      })).toThrow(/file size/i)
    }
  })
  it('rejects disallowed file extensions and MIME types', () => {
    expect(() =>
      validateUploadInput({
        documentType: 'cv',
        originalFilename: 'malware.exe',
        mimeType: 'application/x-msdownload',
        fileSize: 1024,
      }),
    ).toThrow(/Allowed formats/i)
  })

  it('rejects files exceeding 9 MB', () => {
    expect(() =>
      validateUploadInput({
        documentType: 'cv',
        originalFilename: 'cv.pdf',
        mimeType: 'application/pdf',
        fileSize: 9 * 1024 * 1024 + 1,
      }),
    ).toThrow(/9 MB/i)
  })

  it('prevents path traversal in object keys and filenames', () => {
    expect(() => assertSafeObjectKey('../secret.pdf')).toThrow(/Invalid object key/i)
    expect(() => assertSafeObjectKey('/etc/passwd')).toThrow(/Invalid object key/i)
    const safeKey = buildSafeObjectKey('user-123', '../../my cv.pdf')
    expect(safeKey.startsWith('users/user-123/')).toBe(true)
    expect(safeKey.includes('..')).toBe(false)
  })

  it('works identically with any mock StorageProvider implementation', async () => {
    const mockProvider: StorageProvider = {
      providerName: 'backblaze',
      createPresignedUploadUrl: async ({ objectKey }) => `https://mock.local/put/${objectKey}`,
      createPresignedDownloadUrl: async ({ objectKey }) => `https://mock.local/get/${objectKey}`,
      uploadFile: async () => {},
      downloadFile: async () => new Uint8Array([9]),
      deleteFile: async () => {},
      fileExists: async () => true,
      getFileMetadata: async (objectKey) => ({ objectKey, contentLength: 1 }),
    }
    const service = new StorageService(mockProvider)
    expect(await service.generateDownloadUrl('users/u1/cv.pdf')).toBe(
      'https://mock.local/get/users/u1/cv.pdf',
    )
    expect(await service.fileExists('users/u1/cv.pdf')).toBe(true)
  })
})
