import {linkKey, type LinkedEntity, type ProductLink} from './checkLinks.ts';

type Values = Record<string, Array<{locale?: string | null; scope?: string | null; data?: unknown}>>;
type RawEntity = {uuid?: string; code?: string; identifier?: string; family?: string | null; enabled?: boolean; values?: Values};

const BATCH_SIZE = 100;

const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({length: Math.ceil(items.length / size)}, (_, index) => items.slice(index * size, (index + 1) * size));

/** Libellé : valeur de l'attribut libellé de la famille, sinon identifiant / code. */
const labelOf = (entity: RawEntity, labelAttribute: string | null, locale: string): string => {
  const candidates = labelAttribute ? (entity.values?.[labelAttribute] ?? []) : [];
  const value = candidates.find(candidate => candidate.locale === locale) ?? candidates.find(candidate => typeof candidate.data === 'string');
  if (typeof value?.data === 'string' && value.data.trim() !== '') return value.data;
  return entity.identifier ?? entity.code ?? entity.uuid ?? '?';
};

type FamilyInfo = {labelAttribute: string | null; label: string | null};

/** Libellé et attribut libellé de chaque famille (le SDK peut renvoyer camelCase ou snake_case). */
const loadFamilies = async (familyCodes: string[], locale: string): Promise<Map<string, FamilyInfo>> => {
  const result = new Map<string, FamilyInfo>();
  await Promise.all(
    familyCodes.map(async code => {
      try {
        const family = (await globalThis.PIM.api.family_v1.get({code})) as unknown as Record<string, unknown>;
        const attribute = family.attributeAsLabel ?? family.attribute_as_label;
        const labels = (family.labels ?? {}) as Record<string, string>;
        result.set(code, {labelAttribute: typeof attribute === 'string' ? attribute : null, label: labels[locale] ?? null});
      } catch {
        result.set(code, {labelAttribute: null, label: null});
      }
    }),
  );
  return result;
};

/**
 * Charge la famille, le libellé et le statut (activé / désactivé) de chaque produit / modèle lié.
 * Les produits sont lus par lots de 100 (un seul appel pour une recette
 * classique) ; les modèles de produit, un par un.
 */
export const loadLinkedEntities = async (links: ProductLink[], locale: string): Promise<Map<string, LinkedEntity>> => {
  const raw = new Map<string, RawEntity>();

  const productIds = [...new Set(links.filter(link => link.type === 'product').map(link => link.id))];
  for (const ids of chunk(productIds, BATCH_SIZE)) {
    const page = (await globalThis.PIM.api.product_uuid_v1.list({
      search: {uuid: [{operator: 'IN', value: ids}]},
      limit: BATCH_SIZE,
    })) as unknown as {items?: RawEntity[]};
    for (const product of page.items ?? []) {
      if (product.uuid) raw.set(linkKey({type: 'product', id: product.uuid}), product);
    }
  }

  const modelCodes = [...new Set(links.filter(link => link.type === 'product_model').map(link => link.id))];
  await Promise.all(
    modelCodes.map(async code => {
      try {
        const model = (await globalThis.PIM.api.product_model_v1.get({code})) as unknown as RawEntity;
        raw.set(linkKey({type: 'product_model', id: code}), model);
      } catch {
        // Modèle introuvable ou non visible : il ne sera pas contrôlé.
      }
    }),
  );

  const families = [...new Set([...raw.values()].map(entity => entity.family).filter((code): code is string => !!code))];
  const familyInfos = await loadFamilies(families, locale);

  const result = new Map<string, LinkedEntity>();
  for (const [key, entity] of raw) {
    const family = entity.family ?? null;
    const info = family ? familyInfos.get(family) : undefined;
    result.set(key, {
      family,
      familyLabel: info?.label ?? null,
      label: labelOf(entity, info?.labelAttribute ?? null, locale),
      enabled: typeof entity.enabled === 'boolean' ? entity.enabled : null,
    });
  }
  return result;
};
