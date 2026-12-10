/** Famille des produits contrôlés : l’onglet ne fait rien sur les autres familles. */
export const RECIPE_FAMILY = 'recette';

/** Attribut tableau des ingrédients et sa colonne « Lien produit ». */
export const TABLE_ATTRIBUTE = 'ingredients';
export const PRODUCT_LINK_COLUMN = 'produit_lie';

/** Familles interdites pour les produits liés. */
export const FORBIDDEN_FAMILIES = ['specifique', 'recette'];

/** Colonne commune aux tableaux : code de l'enregistrement de l'entité Ingrédients. */
export const INGREDIENT_COLUMN = 'nom_ingredient';

/** Entité référentielle des ingrédients (pour afficher leurs libellés). */
export const INGREDIENTS_ENTITY = 'ingredients';

/** Attributs tableau des étapes, dans l'ordre : etape_1_ingredients … etape_10_ingredients. */
export const STEP_ATTRIBUTES = Array.from({length: 10}, (_, index) => `etape_${index + 1}_ingredients`);
