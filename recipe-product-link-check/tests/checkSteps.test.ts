import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkSteps} from '../src/checkSteps.ts';
import {INGREDIENT_COLUMN, STEP_ATTRIBUTES, TABLE_ATTRIBUTE} from '../src/config.ts';

const table = (...rows: Array<Record<string, unknown>>) => [{locale: null, scope: null, data: rows}];
const check = (values: Record<string, ReturnType<typeof table> | undefined>) =>
  checkSteps(values, TABLE_ATTRIBUTE, STEP_ATTRIBUTES, INGREDIENT_COLUMN);

test('configuration : 10 étapes, de etape_1 à etape_10', () => {
  assert.equal(STEP_ATTRIBUTES.length, 10);
  assert.equal(STEP_ATTRIBUTES[0], 'etape_1_ingredients');
  assert.equal(STEP_ATTRIBUTES[9], 'etape_10_ingredients');
});

test('recette cohérente : chaque ingrédient du tableau général est dans une étape, et inversement', () => {
  const result = check({
    ingredients: table({auto_incremented_id: '1', nom_ingredient: '194'}, {auto_incremented_id: '2', nom_ingredient: '340'}),
    etape_1_ingredients: table({nom_ingredient: '194'}),
    etape_3_ingredients: table({nom_ingredient: '340'}, {nom_ingredient: '194'}),
  });
  assert.equal(result.hasSteps, true);
  assert.equal(result.mainCount, 2);
  assert.deepEqual(result.unusedInSteps, []);
  assert.deepEqual(result.missingFromMain, []);
});

test('ingrédient du tableau général utilisé dans aucune étape', () => {
  const result = check({
    ingredients: table(
      {auto_incremented_id: '1', nom_ingredient: '194'},
      {auto_incremented_id: '2', nom_ingredient: '138', titre_ingredients_diff: 'Sel et Poivre'},
    ),
    etape_1_ingredients: table({nom_ingredient: '194'}),
  });
  assert.deepEqual(result.unusedInSteps, [{code: '138', title: 'Sel et Poivre', rowNumbers: ['2']}]);
  assert.deepEqual(result.missingFromMain, []);
});

test('ingrédient cité dans des étapes mais absent du tableau général (étapes dédoublonnées)', () => {
  const result = check({
    ingredients: table({auto_incremented_id: '1', nom_ingredient: '194'}),
    etape_1_ingredients: table({nom_ingredient: '194'}, {nom_ingredient: '373'}),
    etape_2_ingredients: table({nom_ingredient: '373'}, {nom_ingredient: '373'}),
    etape_10_ingredients: table({nom_ingredient: '373'}),
  });
  assert.deepEqual(result.missingFromMain, [{code: '373', steps: [1, 2, 10]}]);
  assert.deepEqual(result.unusedInSteps, []);
});

test('ingrédient en double dans le tableau général : une seule entrée, toutes ses lignes', () => {
  const result = check({
    ingredients: table({auto_incremented_id: '1', nom_ingredient: '138'}, {auto_incremented_id: '4', nom_ingredient: '138'}),
    etape_1_ingredients: table({nom_ingredient: '194'}),
  });
  assert.deepEqual(result.unusedInSteps, [{code: '138', title: null, rowNumbers: ['1', '4']}]);
});

test('aucune étape renseignée : hasSteps = false', () => {
  const result = check({ingredients: table({nom_ingredient: '194'})});
  assert.equal(result.hasSteps, false);
});

test('lignes sans nom_ingredient ignorées', () => {
  const result = check({
    ingredients: table({auto_incremented_id: '1', titre_ingredients_diff: 'Titre seul'}, {nom_ingredient: '194'}),
    etape_1_ingredients: table({nom_ingredient: '194'}, {nom_ingredient: ''}),
  });
  assert.equal(result.mainCount, 1);
  assert.deepEqual(result.unusedInSteps, []);
  assert.deepEqual(result.missingFromMain, []);
});
