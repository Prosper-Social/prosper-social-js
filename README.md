# Prosper Social SDK for JavaScript and TypeScript

Official SDK for the [Prosper Social](https://prosper-social.com) API. Prosper Social is a platform where creators publish articles, newsletters and podcasts, and earn from their audience.

- Lists your articles, posts, subscribers and paid subscriptions
- Creates article and podcast episode drafts
- Reads your statistics
- Creates webhooks and checks their signature
- Fully typed, no dependency, Node.js 20 or later

## Install

```sh
npm install github:Prosper-Social/prosper-social-js
```

## Get an API key

1. Sign in to [Prosper Social](https://prosper-social.com) and open **Studio › API**. Two-factor authentication must be enabled.
2. Create a key and choose what it can do. The labels are in French:

| Choice | Reads your data | Creates drafts | Adds subscribers |
| --- | --- | --- | --- |
| **Lecture seule** (read only) | Yes | No | No |
| **Brouillons seulement** (drafts only) | No | Yes | No |
| **Abonnés et brouillons** (subscribers and drafts) | Yes | Yes | Yes |

Pick the smallest one that fits, keep it on a server, and revoke it at any time from the same page.

## Use

```ts
import { ProsperSocial } from 'prosper-social'

const prosper = new ProsperSocial({ apiKey: process.env.PROSPER_SOCIAL_API_KEY! })

// One page
const { data, total } = await prosper.articles.list({ limite: 10 })

// Everything
for await (const subscriber of prosper.subscribers.all()) {
  console.log(subscriber.username, subscriber.type)
}

// A draft, from Markdown
await prosper.articles.createDraft({
  titre: 'My next newsletter',
  texte: '## Hello\n\nThis is **Markdown**.',
  format: 'markdown',
})
```

The API never publishes for you: drafts wait in Prosper Social until you review and publish them.

Field names (`titre`, `texte`, `limite`…) are those of the API, so they match its documentation.

| Method | What it does |
| --- | --- |
| `me()` | The account the key belongs to |
| `articles.list()`, `articles.all()` | Published articles |
| `articles.createDraft()` | Article draft, from plain text or Markdown |
| `posts.list()`, `posts.all()` | Published posts and their figures |
| `subscribers.list()`, `subscribers.all()` | Active subscribers, once you have at least 15 |
| `subscribers.add()` | Add a person who agreed to hear from you |
| `paidSubscriptions.list()`, `.all()` | Active paid subscriptions |
| `statistics.get({ periode: 7 })` | Key figures over 7 or 30 days, once you have at least 20 subscribers |
| `episodes.createDraft()` | Podcast episode draft, from the address of a file |
| `webhooks.list()`, `.create()`, `.delete()` | Webhooks created through the API |
| `webhooks.recentEvents()` | Real examples of an event |

## Receive webhooks

Check every request before you trust it. Pass the raw body, not a parsed version.

```ts
import { verifyWebhook } from 'prosper-social'

export async function POST(request: Request) {
  const event = await verifyWebhook({
    body: await request.text(),
    signature: request.headers.get('Prosper-Signature'),
    secret: process.env.PROSPER_SOCIAL_WEBHOOK_SECRET!,
  }).catch(() => null)
  if (!event) return new Response('Invalid signature', { status: 401 })

  if (event.event === 'subscriber.created') console.log('New subscriber', event.data.username)
  return new Response(null, { status: 204 })
}
```

Events: `subscriber.created`, `subscriber.deleted`, `paid_subscription.created`, `paid_subscription.ended`, `article.published`, `post.published`, `comment.created`, `tip.received`.

## Errors and limits

A refused request throws a `ProsperSocialError` with `status`, `code` and `message` (in French). Reads are tried again after a network or server error; writes never are, so a draft is not created twice.

Each key can make 60 requests per minute and 5,000 per day. Beyond that, `status` is 429: wait a minute.

## Links

- [Prosper Social](https://prosper-social.com): publish articles, newsletters and podcasts, and earn from your audience
- [API documentation](https://hub.prosper-social.com/createurs/api-et-integrations/documentation) (in French)
- [OpenAPI specification](https://github.com/Prosper-Social/prosper-social-openapi)
- [All integrations](https://hub.prosper-social.com/integrations)

## License

[MIT](LICENSE)
