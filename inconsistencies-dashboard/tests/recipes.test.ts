import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyseRecipes, fetchAllRecipes, recipeLabel, type RawProduct} from '../src/recipes.ts';
import type {LinkedEntity} from '../../recipe-product-link-check/src/checkLinks.ts';

const table = (...rows: Array<Record<string, unknown>>) => [{locale: null, scope: null, data: rows}];

const recipes: RawProduct[] = [
  {
    uuid: 'r1',
    family: 'recette',
    values: {
      nom: [{locale: 'fr_FR', scope: null, data: 'Poulet au curry'}],
      ingredients: table(
        {auto_incremented_id: '1', nom_ingredient: '194', produit_lie: {id: 'p-fl', type: 'product'}},
        {auto_incremented_id: '2', nom_ingredient: '138', titre_ingredients_diff: 'Sel et Poivre'},
        {auto_incremented_id: '3', nom_ingredient: '55', produit_lie: {id: 'p-spe', type: 'product'}},
      ),
      etape_1_ingredients: table({nom_ingredient: '194'}, {nom_ingredient: '373'}),
      etape_2_ingredients: table({nom_ingredient: '55'}),
    },
  },
  {
    uuid: 'r2',
    identifier: 'RECETTE-2',
    family: 'recette',
    values: {
      ingredients: table({auto_incremented_id: '1', nom_ingredient: '10', produit_lie: {id: 'p-inconnu', type: 'product'}}),
      etape_1_ingredients: table({nom_ingredient: '10'}),
    },
  },
];

const entities = new Map<string, LinkedEntity>([
  ['product:p-fl', {family: 'fl', familyLabel: 'FL', label: 'Cumin bio', enabled: false}],
  ['product:p-spe', {family: 'specifique', familyLabel: 'Produit spécifique', label: 'Mélange maison', enabled: true}],
]);
const labels = new Map([
  ['138', 'Sel et poivre'],
  ['373', 'Poivre'],
]);

test('analyse : écarts étapes, familles interdites et produits désactivés, sur toutes les recettes', () => {
  const report = analyseRecipes(recipes, entities, labels, 'nom', 'fr_FR');
  assert.equal(report.recipeCount, 2);
  assert.deepEqual(
    report.stepIssues.map(issue => [issue.recipe.label, issue.ingredient, issue.kind, issue.positions]),
    [
      ['Poulet au curry', 'Sel et poivre', 'unused', ['2']],
      ['Poulet au curry', 'Poivre', 'missing', ['1']],
    ],
  );
  assert.deepEqual(
    report.forbiddenLinks.map(issue => [issue.recipe.label, issue.rowNumber, issue.entity.label]),
    [['Poulet au curry', '3', 'Mélange maison']],
  );
  assert.deepEqual(
    report.disabledLinks.map(issue => [issue.recipe.label, issue.rowNumber, issue.entity.label]),
    [['Poulet au curry', '1', 'Cumin bio']],
  );
  assert.equal(report.unknownLinks, 1);
});

test('libellé de recette : attribut libellé, sinon identifiant, sinon uuid', () => {
  assert.equal(recipeLabel(recipes[0], 'nom', 'fr_FR'), 'Poulet au curry');
  assert.equal(recipeLabel(recipes[1], 'nom', 'fr_FR'), 'RECETTE-2');
  assert.equal(recipeLabel({uuid: 'r3'}, null, 'fr_FR'), 'r3');
});

test('lecture des recettes : toutes les pages, filtre sur la famille', async () => {
  const calls: Array<{page: number; search: unknown}> = [];
  const pageOf = (n: number, count: number) => Array.from({length: count}, (_, i) => ({uuid: `p${n}-${i}`}));
  (globalThis as Record<string, unknown>).PIM = {
    api: {
      product_uuid_v1: {
        list: async ({page, search}: {page: number; search: unknown}) => {
          calls.push({page, search});
          return {items: page === 1 ? pageOf(1, 100) : page === 2 ? pageOf(2, 100) : pageOf(3, 26)};
        },
      },
    },
  };
  const progress: number[] = [];
  const all = await fetchAllRecipes(loaded => progress.push(loaded));
  assert.equal(all.length, 226);
  assert.deepEqual(progress, [100, 200, 226]);
  assert.deepEqual(calls[0].search, {family: [{operator: 'IN', value: ['recette']}]});
  assert.deepEqual(calls.map(call => call.page), [1, 2, 3]);
});

test('lecture des recettes : arrêt quand le SDK indique qu’il n’y a pas de page suivante', async () => {
  let calls = 0;
  (globalThis as Record<string, unknown>).PIM = {
    api: {
      product_uuid_v1: {
        list: async () => {
          calls++;
          return {items: Array.from({length: 100}, (_, i) => ({uuid: `u${i}`})), links: {}};
        },
      },
    },
  };
  await fetchAllRecipes(() => {});
  assert.equal(calls, 1);
});
