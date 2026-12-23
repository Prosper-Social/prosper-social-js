/** An error answered by the API. `code` is stable; `message` is written for people, in French. */
export class ProsperSocialError extends Error {
  override readonly name = 'ProsperSocialError'
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

/** The webhook signature is missing, wrong or too old: do not trust the request. */
export class WebhookSignatureError extends Error {
  override readonly name = 'WebhookSignatureError'
}
