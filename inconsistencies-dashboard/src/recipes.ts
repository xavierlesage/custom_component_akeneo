/**
 * Analyse de toutes les recettes du PIM : familles interdites et produits
 * désactivés parmi les produits liés, et cohérence entre le tableau général des
 * ingrédients et les étapes.
 *
 * Les contrôles sont ceux de l'onglet « Suivi des incohérences » (projet
 * recipe-product-link-check), importés tels quels.
 */
import {
  extractLinkedRows,
  findDisabledRows,
  findForbiddenRows,
  linkKey,
  type DisabledRow,
  type ForbiddenRow,
  type LinkedEntity,
  type LinkedRow,
  type TableValue,
} from '../../recipe-product-link-check/src/checkLinks.ts';
import {checkSteps} from '../../recipe-product-link-check/src/checkSteps.ts';
import {
  FORBIDDEN_FAMILIES,
  INGREDIENT_COLUMN,
  PRODUCT_LINK_COLUMN,
  RECIPE_FAMILY,
  STEP_ATTRIBUTES,
  TABLE_ATTRIBUTE,
} from './config.ts';

export type RawProduct = {
  uuid: string;
  identifier?: string | null;
  family?: string | null;
  values?: Record<string, Array<{locale?: string | null; scope?: string | null; data?: unknown}>>;
};

export type Recipe = {uuid: string; label: string};

/** Écart entre le tableau général et les étapes, une ligne par ingrédient. */
export type StepIssue = {
  recipe: Recipe;
  ingredientCode: string;
  ingredient: string;
  kind: 'unused' | 'missing';
  /** Lignes du tableau général (kind = unused) ou numéros d'étape (kind = missing). */
  positions: string[];
};

export type ForbiddenLinkIssue = {recipe: Recipe} & ForbiddenRow;
export type DisabledLinkIssue = {recipe: Recipe} & DisabledRow;

export type RecipesReport = {
  recipeCount: number;
  stepIssues: StepIssue[];
  forbiddenLinks: ForbiddenLinkIssue[];
  /** Produits liés désactivés dans le PIM. */
  disabledLinks: DisabledLinkIssue[];
  /** Produits liés introuvables ou non visibles : non contrôlés. */
  unknownLinks: number;
};

const PAGE_SIZE = 100;

/** Lit toutes les recettes, page par page. */
export const fetchAllRecipes = async (onProgress: (loaded: number) => void): Promise<RawProduct[]> => {
  const recipes: RawProduct[] = [];
  for (let page = 1; ; page++) {
    const response = (await globalThis.PIM.api.product_uuid_v1.list({
      search: {family: [{operator: 'IN', value: [RECIPE_FAMILY]}]},
      limit: PAGE_SIZE,
      page,
    })) as unknown as {items?: RawProduct[]; links?: {next?: unknown}; _links?: {next?: unknown}};
    const items = response.items ?? [];
    recipes.push(...items);
    onProgress(recipes.length);
    const hasNext = Boolean(response.links?.next ?? response._links?.next);
    // Arrêt sur page incomplète, ou sans lien « suivant » quand le SDK en fournit.
    if (items.length < PAGE_SIZE || (response.links !== undefined && !hasNext)) break;
    // Garde-fou : l'API Akeneo plafonne la pagination par numéro de page.
    if (page >= 500) break;
  }
  return recipes;
};

/** Libellé d'une recette : valeur de l'attribut libellé de sa famille, sinon identifiant. */
export const recipeLabel = (product: RawProduct, labelAttribute: string | null, locale: string): string => {
  const candidates = labelAttribute ? (product.values?.[labelAttribute] ?? []) : [];
  const value = candidates.find(candidate => candidate.locale === locale) ?? candidates.find(candidate => typeof candidate.data === 'string');
  if (typeof value?.data === 'string' && value.data.trim() !== '') return value.data.trim();
  return product.identifier || product.uuid;
};

/** Tous les liens produit de toutes les recettes, pour charger leurs familles en une fois. */
export const allLinkedRows = (recipes: RawProduct[]): LinkedRow[] =>
  recipes.flatMap(recipe => extractLinkedRows(recipe.values?.[TABLE_ATTRIBUTE] as TableValue[] | undefined, PRODUCT_LINK_COLUMN));

export const analyseRecipes = (
  recipes: RawProduct[],
  entities: Map<string, LinkedEntity>,
  ingredientLabels: Map<string, string>,
  labelAttribute: string | null,
  locale: string,
): RecipesReport => {
  const stepIssues: StepIssue[] = [];
  const forbiddenLinks: ForbiddenLinkIssue[] = [];
  const disabledLinks: DisabledLinkIssue[] = [];
  let unknownLinks = 0;

  for (const product of recipes) {
    const recipe: Recipe = {uuid: product.uuid, label: recipeLabel(product, labelAttribute, locale)};
    const values = (product.values ?? {}) as Record<string, TableValue[] | undefined>;

    const rows = extractLinkedRows(values[TABLE_ATTRIBUTE], PRODUCT_LINK_COLUMN);
    unknownLinks += rows.filter(row => !entities.has(linkKey(row.link))).length;
    for (const row of findForbiddenRows(rows, entities, FORBIDDEN_FAMILIES)) forbiddenLinks.push({recipe, ...row});
    for (const row of findDisabledRows(rows, entities)) disabledLinks.push({recipe, ...row});

    const steps = checkSteps(values, TABLE_ATTRIBUTE, STEP_ATTRIBUTES, INGREDIENT_COLUMN);
    if (!steps.hasSteps) continue;
    for (const ingredient of steps.unusedInSteps) {
      stepIssues.push({
        recipe,
        ingredientCode: ingredient.code,
        ingredient: ingredientLabels.get(ingredient.code) ?? ingredient.title ?? ingredient.code,
        kind: 'unused',
        positions: ingredient.rowNumbers,
      });
    }
    for (const ingredient of steps.missingFromMain) {
      stepIssues.push({
        recipe,
        ingredientCode: ingredient.code,
        ingredient: ingredientLabels.get(ingredient.code) ?? ingredient.code,
        kind: 'missing',
        positions: [...ingredient.steps].sort((a, b) => a - b).map(String),
      });
    }
  }

  return {recipeCount: recipes.length, stepIssues, forbiddenLinks, disabledLinks, unknownLinks};
};

/** Attribut libellé de la famille des recettes (camelCase ou snake_case selon le SDK). */
export const loadRecipeLabelAttribute = async (): Promise<string | null> => {
  try {
    const family = (await globalThis.PIM.api.family_v1.get({code: RECIPE_FAMILY})) as unknown as Record<string, unknown>;
    const attribute = family.attributeAsLabel ?? family.attribute_as_label;
    return typeof attribute === 'string' ? attribute : null;
  } catch {
    return null;
  }
};

export const productPath = (uuid: string): string => `#/enrich/product/${uuid}`;
