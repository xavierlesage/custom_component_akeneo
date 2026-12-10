/**
 * Repère, dans l'attribut tableau des ingrédients d'une recette, les lignes
 * dont la colonne « Lien produit » pointe vers une famille interdite.
 *
 * Format d'une valeur tableau renvoyée par l'API :
 *   [{locale, scope, data: [{auto_incremented_id: "3", produit_lie: {id: "<uuid>", type: "product"}, ...}]}]
 * Pour un modèle de produit, `type` vaut "product_model" et `id` est son code.
 */

export type LinkType = 'product' | 'product_model';
export type ProductLink = {id: string; type: LinkType};

export type TableRow = Record<string, unknown>;
export type TableValue = {locale?: string | null; scope?: string | null; data?: TableRow[] | null};

export type LinkedRow = {
  locale: string | null;
  scope: string | null;
  /** Numéro de ligne (colonne auto-incrémentée), ou position dans le tableau. */
  rowNumber: string;
  /** Libellé de l'ingrédient, pour que l'utilisateur retrouve la ligne. */
  ingredient: string;
  link: ProductLink;
};

/**
 * Famille, libellé et statut du produit lié, une fois chargés.
 * `enabled` vaut null pour un modèle de produit (pas de statut activé / désactivé).
 */
export type LinkedEntity = {family: string | null; familyLabel: string | null; label: string; enabled: boolean | null};

/** Ligne avec son produit lié chargé. */
export type RowWithEntity = LinkedRow & {entity: LinkedEntity};
export type ForbiddenRow = RowWithEntity;
export type DisabledRow = RowWithEntity;

const isProductLink = (value: unknown): value is ProductLink => {
  if (typeof value !== 'object' || value === null) return false;
  const {id, type} = value as Record<string, unknown>;
  return typeof id === 'string' && id !== '' && (type === 'product' || type === 'product_model');
};

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

/** Toutes les lignes du tableau qui ont un produit lié. */
export const extractLinkedRows = (values: TableValue[] | undefined, linkColumn: string): LinkedRow[] =>
  (values ?? []).flatMap(value =>
    (value.data ?? []).flatMap((row, index): LinkedRow[] => {
      const link = row[linkColumn];
      if (!isProductLink(link)) return [];
      return [
        {
          locale: value.locale ?? null,
          scope: value.scope ?? null,
          rowNumber: text(row.auto_incremented_id) ?? String(index + 1),
          ingredient: text(row.titre_ingredients_diff) ?? text(row.nom_ingredient) ?? '—',
          link: {id: link.id, type: link.type},
        },
      ];
    }),
  );

export const linkKey = (link: ProductLink): string => `${link.type}:${link.id}`;

/**
 * Lignes interdites. Un produit lié introuvable (supprimé, ou que
 * l'utilisateur n'a pas le droit de voir) n'est pas signalé : on ne peut pas
 * connaître sa famille.
 */
/** Lignes dont le produit lié est désactivé dans le PIM. */
export const findDisabledRows = (rows: LinkedRow[], entities: Map<string, LinkedEntity>): DisabledRow[] =>
  rows.flatMap(row => {
    const entity = entities.get(linkKey(row.link));
    return entity && entity.enabled === false ? [{...row, entity}] : [];
  });

export const findForbiddenRows = (
  rows: LinkedRow[],
  entities: Map<string, LinkedEntity>,
  forbiddenFamilies: string[],
): ForbiddenRow[] =>
  rows.flatMap(row => {
    const entity = entities.get(linkKey(row.link));
    return entity && entity.family !== null && forbiddenFamilies.includes(entity.family) ? [{...row, entity}] : [];
  });
