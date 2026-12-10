/**
 * Cohérence entre le tableau général des ingrédients d'une recette et les
 * tableaux de ses étapes (etape_1_ingredients … etape_10_ingredients).
 *
 * Un ingrédient est identifié par la colonne `nom_ingredient` (code de
 * l'enregistrement dans l'entité Ingrédients), présente dans tous ces tableaux.
 */
import type {TableValue} from './checkLinks.ts';

/** Ingrédient du tableau général qui n'apparaît dans aucune étape. */
export type UnusedIngredient = {code: string; title: string | null; rowNumbers: string[]};

/** Ingrédient cité dans une ou plusieurs étapes mais absent du tableau général. */
export type MissingIngredient = {code: string; steps: number[]};

export type StepsCheck = {
  /** Aucune étape renseignée : la comparaison n'a pas de sens. */
  hasSteps: boolean;
  mainCount: number;
  unusedInSteps: UnusedIngredient[];
  missingFromMain: MissingIngredient[];
};

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

const rowsOf = (values: TableValue[] | undefined) => (values ?? []).flatMap(value => value.data ?? []);

export const checkSteps = (
  values: Record<string, TableValue[] | undefined>,
  mainAttribute: string,
  stepAttributes: string[],
  ingredientColumn: string,
): StepsCheck => {
  // Ingrédients du tableau général, dans l'ordre des lignes.
  const main = new Map<string, UnusedIngredient>();
  rowsOf(values[mainAttribute]).forEach((row, index) => {
    const code = text(row[ingredientColumn]);
    if (code === null) return;
    const rowNumber = text(row.auto_incremented_id) ?? String(index + 1);
    const existing = main.get(code);
    if (existing) existing.rowNumbers.push(rowNumber);
    else main.set(code, {code, title: text(row.titre_ingredients_diff), rowNumbers: [rowNumber]});
  });

  // Étapes où chaque ingrédient est cité (numéro d'étape = position dans la liste, à partir de 1).
  const usedIn = new Map<string, number[]>();
  stepAttributes.forEach((attribute, index) => {
    for (const row of rowsOf(values[attribute])) {
      const code = text(row[ingredientColumn]);
      if (code === null) continue;
      const steps = usedIn.get(code) ?? [];
      if (!steps.includes(index + 1)) steps.push(index + 1);
      usedIn.set(code, steps);
    }
  });

  return {
    hasSteps: usedIn.size > 0,
    mainCount: main.size,
    unusedInSteps: [...main.values()].filter(ingredient => !usedIn.has(ingredient.code)),
    missingFromMain: [...usedIn.entries()]
      .filter(([code]) => !main.has(code))
      .map(([code, steps]) => ({code, steps})),
  };
};
