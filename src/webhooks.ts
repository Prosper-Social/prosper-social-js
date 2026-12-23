import { WebhookSignatureError } from './errors.js'
import type { WebhookEvent } from './types.js'

export interface VerifyWebhookOptions {
  /** The raw request body, exactly as received. Do not parse then re-serialize it. */
  body: string
  /** Value of the `Prosper-Signature` header. */
  signature: string | null | undefined
  /** The `whsec_…` secret given when the webhook was created. */
  secret: string
  /** Maximum age of the request, in seconds. Default: 300. */
  toleranceSeconds?: number
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return bytes
}

/** Checks the signature and the age of a webhook, then returns its content. Throws otherwise. */
export async function verifyWebhook(options: VerifyWebhookOptions): Promise<WebhookEvent> {
  const { body, signature, secret, toleranceSeconds = 300 } = options
  if (!secret) throw new WebhookSignatureError('The webhook secret is missing.')
  const match = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(signature?.trim() ?? '')
  if (!match) throw new WebhookSignatureError('The Prosper-Signature header is missing or malformed.')
  const [, timestamp, digest] = match as unknown as [string, string, string]

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  // subtle.verify compares in constant time.
  const valid = await crypto.subtle.verify('HMAC', key, fromHex(digest), encoder.encode(`${timestamp}.${body}`))
  if (!valid) throw new WebhookSignatureError('The webhook signature does not match.')
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > toleranceSeconds) {
    throw new WebhookSignatureError('The webhook is too old.')
  }
  return JSON.parse(body) as WebhookEvent
}
