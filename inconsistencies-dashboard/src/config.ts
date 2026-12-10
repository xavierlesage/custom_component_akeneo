/** Code de l'entité référentielle des ingrédients. */
export const REFERENCE_ENTITY_CODE = 'ingredients';

/** Code de l'attribut JSON contrôlé : le même que dans l'onglet « Contrôle JSON ». */
export {ATTRIBUTE_CODE} from '../../record-json-validator/src/config.ts';

/**
 * Réglages des recettes : les mêmes que dans l'onglet « Suivi des incohérences »
 * de la fiche produit, pour que les deux affichent toujours les mêmes erreurs.
 */
export {
  RECIPE_FAMILY,
  TABLE_ATTRIBUTE,
  PRODUCT_LINK_COLUMN,
  FORBIDDEN_FAMILIES,
  INGREDIENT_COLUMN,
  STEP_ATTRIBUTES,
} from '../../recipe-product-link-check/src/config.ts';
