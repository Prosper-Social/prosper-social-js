/** Field names are those of the Prosper Social API, so they match the reference documentation. */

export interface Account {
  /** Creator identifier, starts with `crt_`. */
  id: string
  username: string | null
  nom: string | null
}

export interface Article {
  id: string
  titre: string | null
  resume: string | null
  couverture: string | null
  categorie: string | null
  premium: boolean
  publie_le: string
  url: string | null
}

export interface Post {
  id: string
  texte: string
  image: string | null
  lien: string | null
  audience: string | null
  communaute_id: string | null
  publie_le: string
  vues: number
  likes: number
  commentaires: number
  reposts: number
  url: string
}

export interface Subscriber {
  /** `null` when the person follows you but did not share their address with you. */
  email: string | null
  nom: string | null
  username: string | null
  type: string
  source: string | null
  depuis: string
}

export interface PaidSubscription {
  id: string
  email: string | null
  nom: string | null
  username: string | null
  /** Price in cents. */
  prix_cents: number | null
  depuis: string
  fin_periode: string | null
  resiliation_programmee: boolean
}

export type Statistics =
  | { available: false; reason: string; subscribers: number }
  | {
      available: true
      period_days: 7 | 30
      subscribers: number
      totals: Record<string, number>
      previous_period_totals: Record<string, number>
      daily: Array<Record<string, string | number>>
    }

export interface Page<T> {
  data: T[]
  page: number
  limite: number
  total: number | null
  /** Subscribers only: `true` while you have too few subscribers for the list to be shown. */
  verrouille?: boolean
}

export interface PageOptions {
  /** Page number, from 1. */
  page?: number
  /** Results per page, from 1 to 50. Default: 20. */
  limite?: number
}

export interface NewArticleDraft {
  titre: string
  texte?: string
  /** `markdown` keeps headings, bold, lists and links. Without it, the text is plain text. */
  format?: 'markdown'
  sous_titre?: string
  categorie?: string
  /** 10 tags at most. */
  tags?: string[]
}

export interface ArticleDraft { id: string; titre: string; statut: 'brouillon' }

export interface NewEpisodeDraft {
  titre: string
  /** Public https address of an audio (MP3, M4A) or video (MP4, MOV, WebM) file, 800 MB at most. */
  fichier_url: string
  /** Channel slug or id. Required if you have several channels. */
  chaine?: string
  description?: string
  saison?: number
  numero?: number
}

export interface EpisodeDraft {
  id: string
  titre: string
  chaine: string
  statut: 'brouillon'
  fichier: 'en_cours_de_recuperation'
}

export interface NewSubscriber {
  email: string
  prenom?: string
  /** Where the consent comes from. Default: the origin declared when the key was created. */
  origine?: string
}

export interface AddedSubscriber {
  email: string
  /** `en_attente`: accepted, but waiting because your import limit is reached. */
  statut: 'ajoute' | 'deja_present' | 'en_attente'
}

export interface WebhookEndpoint {
  id: string
  url: string
  events: WebhookEventName[]
  active: boolean
  created_at: string
}

/** The signing secret is returned only once, when the webhook is created. */
export interface CreatedWebhookEndpoint extends WebhookEndpoint { secret: string }

interface PaidSubscriptionEvent {
  id: string
  email: string | null
  nom: string | null
  username: string | null
  prix_cents: number | null
  statut: string
  fin_periode: string | null
  resiliation_programmee: boolean | null
}

export interface WebhookEventData {
  'subscriber.created': {
    email: string | null; nom: string | null; username: string | null
    type: string; source: string | null; depuis: string
  }
  'subscriber.deleted': {
    email: string | null; nom: string | null; username: string | null
    type: string; abonne_depuis: string; parti_le: string
  }
  'paid_subscription.created': PaidSubscriptionEvent
  'paid_subscription.ended': PaidSubscriptionEvent
  'article.published': {
    id: string; titre: string | null; resume: string | null; couverture: string | null
    premium: boolean; visibilite: string | null; publie_le: string; url: string | null
  }
  'post.published': {
    id: string; contenu: string | null; image: string | null; lien: string | null
    audience: string | null; communaute_id: string | null; publie_le: string; url: string
  }
  'comment.created': {
    id: string; contenu: string | null; auteur: string | null; sur: 'article' | 'post'
    cible_id: string; reponse_a: string | null; url: string | null; cree_le: string
  }
  'tip.received': {
    id: string; type: string; montant_cents: number | null; net_createur_cents: number | null
    devise: string | null; email: string | null; nom: string | null; username: string | null
    contenu_ref: string | null; recu_le: string
  }
}

export type WebhookEventName = keyof WebhookEventData

export type WebhookEvent = {
  [E in WebhookEventName]: { event: E; created_at: string; data: WebhookEventData[E] }
}[WebhookEventName]
