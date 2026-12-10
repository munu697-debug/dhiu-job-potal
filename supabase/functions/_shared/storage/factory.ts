import type { EnvGetter, StorageProvider, StorageProviderName } from './base.ts'
import { BackblazeB2Provider } from './providers/backblaze.ts'
import { CloudflareR2Provider } from './providers/cloudflare_r2.ts'

export function getStorageProvider(getEnv: EnvGetter): StorageProvider {
  const raw = (getEnv('STORAGE_PROVIDER') ?? 'backblaze').trim().toLowerCase()
  const provider = raw as StorageProviderName

  switch (provider) {
    case 'backblaze':
      return new BackblazeB2Provider(getEnv)
    case 'cloudflare_r2':
      return new CloudflareR2Provider()
    default:
      throw new Error(`Unsupported STORAGE_PROVIDER: "${raw}". Expected "backblaze" or "cloudflare_r2".`)
  }
}
