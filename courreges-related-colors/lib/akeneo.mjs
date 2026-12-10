/**
 * Client minimal de l'API REST Akeneo (Node 18+, aucune dépendance).
 * Le jeton est obtenu à chaque exécution et gardé en mémoire uniquement.
 */

export class AkeneoClient {
  host;
  token = null;
  calls = 0;

  constructor(host) {
    this.host = host.replace(/\/+$/, '');
  }

  async authenticate({ clientId, clientSecret, username, password }) {
    const res = await fetch(`${this.host}/api/oauth/v1/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: JSON.stringify({ grant_type: 'password', username, password }),
    });
    if (!res.ok) throw new Error(`Authentification refusée (${res.status}) : ${await res.text()}`);
    this.token = (await res.json()).access_token;
  }

  async request(method, pathOrUrl, { body, contentType = 'application/json' } = {}) {
    const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${this.host}${pathOrUrl}`;
    for (let attempt = 0; ; attempt++) {
      this.calls++;
      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': contentType },
        body,
      });
      if (res.status === 429 && attempt < 5) {
        const wait = Number(res.headers.get('retry-after') ?? 2) * 1000;
        await new Promise((r) => setTimeout(r, wait));
        continue;
      }
      const text = await res.text();
      if (!res.ok) {
        const err = new Error(`${method} ${url} → ${res.status} : ${text.slice(0, 500)}`);
        err.status = res.status;
        throw err;
      }
      return text;
    }
  }

  async get(path) {
    return JSON.parse(await this.request('GET', path));
  }

  /** Parcourt toutes les pages d'une liste (suit `_links.next.href`). */
  async *paginate(path) {
    let next = path;
    while (next) {
      const page = await this.get(next);
      for (const item of page._embedded?.items ?? []) yield item;
      next = page._links?.next?.href ?? null;
    }
  }

  async all(path) {
    const items = [];
    for await (const item of this.paginate(path)) items.push(item);
    return items;
  }

  /**
   * Mise à jour en masse de modèles produits (100 maximum par appel).
   * Renvoie la réponse ligne par ligne : [{line, code, status_code, message?}].
   */
  async patchProductModels(models) {
    const body = models.map((m) => JSON.stringify(m)).join('\n');
    const text = await this.request('PATCH', '/api/rest/v1/product-models', {
      body,
      contentType: 'application/vnd.akeneo.collection+json',
    });
    return text
      .split('\n')
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l));
  }
}
