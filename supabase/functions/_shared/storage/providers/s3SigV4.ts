const encoder = new TextEncoder()

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? encoder.encode(data) : data
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const hash = await crypto.subtle.digest('SHA-256', copy)
  return toHex(hash)
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const keyBytes = key instanceof Uint8Array ? new Uint8Array(key) : key
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data))
}

async function getSigningKey(
  secretKey: string,
  dateStamp: string,
  region: string,
  service: string,
): Promise<ArrayBuffer> {
  const kDate = await hmacSha256(encoder.encode(`AWS4${secretKey}`), dateStamp)
  const kRegion = await hmacSha256(kDate, region)
  const kService = await hmacSha256(kRegion, service)
  return hmacSha256(kService, 'aws4_request')
}

export interface S3Config {
  endpointUrl: string
  region: string
  bucketName: string
  accessKeyId: string
  secretAccessKey: string
}

function encodeObjectKey(objectKey: string): string {
  return objectKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

export async function createS3PresignedUrl(
  config: S3Config,
  params: {
    method: 'GET' | 'PUT'
    objectKey: string
    expiresSeconds?: number
    contentType?: string
  },
): Promise<string> {
  const endpoint = new URL(config.endpointUrl)
  const host = endpoint.host
  const basePath = endpoint.pathname.replace(/\/$/, '')
  const region = config.region
  const service = 's3'
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const expires = String(params.expiresSeconds ?? 120)
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`

  const canonicalUri = `${basePath}/${config.bucketName}/${encodeObjectKey(params.objectKey)}`
  const signedHeaders = params.contentType ? 'content-type;host' : 'host'
  const canonicalHeaders = params.contentType
    ? `content-type:${params.contentType}\nhost:${host}\n`
    : `host:${host}\n`

  const queryParams = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': expires,
    'X-Amz-SignedHeaders': signedHeaders,
  })
  queryParams.sort()
  const canonicalQueryString = queryParams.toString()

  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = await getSigningKey(config.secretAccessKey, dateStamp, region, service)
  const signature = toHex(await hmacSha256(signingKey, stringToSign))

  return `${endpoint.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`
}

export async function signedS3Fetch(
  config: S3Config,
  params: {
    method: 'GET' | 'PUT' | 'HEAD' | 'DELETE'
    objectKey: string
    body?: Uint8Array
    contentType?: string
  },
): Promise<Response> {
  const endpoint = new URL(config.endpointUrl)
  const host = endpoint.host
  const basePath = endpoint.pathname.replace(/\/$/, '')
  const region = config.region
  const service = 's3'
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`

  const canonicalUri = `${basePath}/${config.bucketName}/${encodeObjectKey(params.objectKey)}`
  const payloadHash = await sha256Hex(params.body ?? '')

  const headersMap: Record<string, string> = {
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  }
  if (params.contentType) {
    headersMap['content-type'] = params.contentType
  }

  const sortedKeys = Object.keys(headersMap).sort()
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersMap[k]}\n`).join('')
  const signedHeaders = sortedKeys.join(';')

  const canonicalRequest = [
    params.method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = await getSigningKey(config.secretAccessKey, dateStamp, region, service)
  const signature = toHex(await hmacSha256(signingKey, stringToSign))

  const fetchHeaders: Record<string, string> = {
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
  if (params.contentType) {
    fetchHeaders['content-type'] = params.contentType
  }

  const bodyCopy = params.body ? new Uint8Array(params.body) : undefined
  return fetch(`${endpoint.origin}${canonicalUri}`, {
    method: params.method,
    headers: fetchHeaders,
    body: bodyCopy,
  })
}
