import { ProsperSocialError } from './errors.js'
import type {
  Account, AddedSubscriber, Article, ArticleDraft, CreatedWebhookEndpoint, EpisodeDraft, NewArticleDraft, NewEpisodeDraft,
  NewSubscriber, Page, PageOptions, PaidSubscription, Post, Statistics, Subscriber, WebhookEndpoint, WebhookEventData, WebhookEventName,
} from './types.js'

export interface ProsperSocialOptions {
  /** Key created in Studio › API. Keep it on a server: never ship it to a browser. */
  apiKey: string
  /** Default: https://prosper-social.com/api/v1 */
  baseUrl?: string
  /** Time allowed for each request, in milliseconds. Default: 30000. */
  timeoutMs?: number
  /** Extra attempts for read requests after a network or server error. Default: 2. */
  maxRetries?: number
  /** Replaces the global `fetch`, for tests or proxies. */
  fetch?: typeof fetch
}

type Query = Record<string, string | number | undefined>

class List<T> {
  constructor(protected readonly client: ProsperSocial, private readonly path: string) {}

  /** Returns one page of results. */
  list(options: PageOptions = {}): Promise<Page<T>> {
    return this.client.request<Page<T>>('GET', this.path, { query: { page: options.page, limite: options.limite } })
  }

  /** Goes through every page: `for await (const item of client.articles.all())`. */
  async *all(options: Pick<PageOptions, 'limite'> = {}): AsyncGenerator<T, void, undefined> {
    const limite = options.limite ?? 50
    for (let page = 1; ; page++) {
      const result = await this.list({ page, limite })
      yield* result.data
      // The API can return fewer results than asked on a page: only the total says where the list ends.
      const finished = result.total === null ? result.data.length === 0 : page * result.limite >= result.total
      if (finished || result.verrouille) return
    }
  }
}

class Articles extends List<Article> {
  /** Creates a draft. The API never publishes: you review and publish the article yourself. */
  createDraft(draft: NewArticleDraft): Promise<ArticleDraft> {
    return this.client.data('POST', '/brouillons', { body: draft })
  }
}

class Subscribers extends List<Subscriber> {
  /** Adds a person who agreed to receive your publications. Never changes an existing subscriber. */
  add(subscriber: NewSubscriber): Promise<AddedSubscriber> {
    return this.client.data('POST', '/abonnes', { body: subscriber })
  }
}

export class ProsperSocial {
  readonly articles: Articles
  readonly posts: List<Post>
  readonly subscribers: Subscribers
  readonly paidSubscriptions: List<PaidSubscription>

  readonly episodes = {
    /** Creates an episode draft from a public audio or video file. Never published automatically. */
    createDraft: (draft: NewEpisodeDraft): Promise<EpisodeDraft> => this.data('POST', '/episodes', { body: draft }),
  }

  readonly statistics = {
    /** Key figures over 7 or 30 days, compared with the previous period. */
    get: (options: { periode?: 7 | 30 } = {}): Promise<Statistics> =>
      this.data('GET', '/statistiques', { query: { periode: options.periode } }),
  }

  readonly webhooks = {
    /** Webhooks created through the API. Those created in Studio › API are not listed. */
    list: (): Promise<WebhookEndpoint[]> => this.data('GET', '/webhooks'),
    /** Keep the returned `secret`: it is shown only once. */
    create: (webhook: { url: string; events: WebhookEventName[] }): Promise<CreatedWebhookEndpoint> =>
      this.data('POST', '/webhooks', { body: webhook }),
    delete: (id: string): Promise<{ id: string; supprime: true }> =>
      this.data('DELETE', `/webhooks/${encodeURIComponent(id)}`),
    /** Real examples of an event already sent to your webhooks during the last 30 days. */
    recentEvents: <E extends WebhookEventName>(event: E, options: { limite?: number } = {}): Promise<WebhookEventData[E][]> =>
      this.data('GET', '/evenements', { query: { event, limite: options.limite } }),
  }

  readonly #apiKey: string
  readonly #baseUrl: string
  readonly #timeoutMs: number
  readonly #maxRetries: number
  readonly #fetch: typeof fetch

  constructor(options: ProsperSocialOptions) {
    if (!options?.apiKey) throw new TypeError('An API key is required. Create one in Prosper Social, in Studio › API.')
    this.#apiKey = options.apiKey.trim()
    this.#baseUrl = (options.baseUrl ?? 'https://prosper-social.com/api/v1').replace(/\/+$/, '')
    this.#timeoutMs = options.timeoutMs ?? 30_000
    this.#maxRetries = options.maxRetries ?? 2
    this.#fetch = options.fetch ?? ((input, init) => fetch(input, init))
    this.articles = new Articles(this, '/articles')
    this.posts = new List<Post>(this, '/posts')
    this.subscribers = new Subscribers(this, '/abonnes')
    this.paidSubscriptions = new List<PaidSubscription>(this, '/abonnements-payants')
  }

  /** The account the key belongs to. */
  me(): Promise<Account> {
    return this.data('GET', '/me')
  }

  /** @internal */
  async data<T>(method: string, path: string, options?: { query?: Query; body?: unknown }): Promise<T> {
    return (await this.request<{ data: T }>(method, path, options)).data
  }

  /** @internal */
  async request<T>(method: string, path: string, { query, body }: { query?: Query; body?: unknown } = {}): Promise<T> {
    const url = new URL(this.#baseUrl + path)
    for (const [name, value] of Object.entries(query ?? {})) if (value !== undefined) url.searchParams.set(name, String(value))

    // Only reads are repeated: repeating a write could create a second draft.
    const attempts = method === 'GET' ? this.#maxRetries + 1 : 1
    for (let attempt = 1; ; attempt++) {
      let response: Response
      try {
        response = await this.#fetch(url, {
          method,
          headers: {
            Authorization: `Bearer ${this.#apiKey}`,
            Accept: 'application/json',
            ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(this.#timeoutMs),
        })
      } catch (error) {
        if (attempt >= attempts) throw error
        await pause(attempt)
        continue
      }
      if (response.status >= 500 && attempt < attempts) {
        await response.body?.cancel()
        await pause(attempt)
        continue
      }
      const content = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null
      if (!response.ok || content === null) {
        throw new ProsperSocialError(
          response.status, content?.error?.code ?? 'reponse_inattendue', content?.error?.message ?? `Unexpected response (HTTP ${response.status}).`,
        )
      }
      return content as T
    }
  }
}

function pause(attempt: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 250 * 2 ** attempt))
}
