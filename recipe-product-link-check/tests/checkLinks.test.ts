import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractLinkedRows, findDisabledRows, findForbiddenRows, linkKey, type LinkedEntity} from '../src/checkLinks.ts';
import {FORBIDDEN_FAMILIES} from '../src/config.ts';

// Extrait réel d'une recette du sandbox (format de l'API).
const ingredients = [
  {
    locale: null,
    scope: null,
    data: [
      {auto_incremented_id: '1', nom_ingredient: '194', titre_ingredients_diff: 'Cumin'},
      {auto_incremented_id: '3', nom_ingredient: '1', titre_ingredients_diff: 'Coriandre', produit_lie: {id: 'uuid-fl', type: 'product'}},
      {auto_incremented_id: '8', nom_ingredient: '55', produit_lie: {id: 'uuid-spe', type: 'product'}},
      {auto_incremented_id: '9', titre_ingredients_diff: 'Pâte brisée', produit_lie: {id: 'uuid-recette', type: 'product'}},
      {auto_incremented_id: '10', titre_ingredients_diff: 'Inconnu', produit_lie: {id: 'uuid-supprime', type: 'product'}},
      {auto_incremented_id: '11', produit_lie: {id: '', type: 'product'}},
      {auto_incremented_id: '12', produit_lie: {id: 'x', type: 'autre'}},
    ],
  },
];

test('extraction : seules les lignes avec un lien produit valide', () => {
  const rows = extractLinkedRows(ingredients, 'produit_lie');
  assert.deepEqual(
    rows.map(row => [row.rowNumber, row.ingredient, row.link.id]),
    [
      ['3', 'Coriandre', 'uuid-fl'],
      ['8', '55', 'uuid-spe'],
      ['9', 'Pâte brisée', 'uuid-recette'],
      ['10', 'Inconnu', 'uuid-supprime'],
    ],
  );
});

test('extraction : attribut absent ou vide', () => {
  assert.deepEqual(extractLinkedRows(undefined, 'produit_lie'), []);
  assert.deepEqual(extractLinkedRows([{locale: null, scope: null, data: null}], 'produit_lie'), []);
});

test('familles interdites : specifique et recette ; produit introuvable ignoré', () => {
  const rows = extractLinkedRows(ingredients, 'produit_lie');
  const entities = new Map<string, LinkedEntity>([
    [linkKey({type: 'product', id: 'uuid-fl'}), {family: 'fl', familyLabel: 'FL', label: 'Coriandre bouquet', enabled: false}],
    [linkKey({type: 'product', id: 'uuid-spe'}), {family: 'specifique', familyLabel: 'Produit spécifique', label: 'Mélange maison', enabled: true}],
    [linkKey({type: 'product', id: 'uuid-recette'}), {family: 'recette', familyLabel: 'Recette', label: 'Pâte brisée', enabled: null}],
  ]);
  const forbidden = findForbiddenRows(rows, entities, FORBIDDEN_FAMILIES);
  assert.deepEqual(
    forbidden.map(row => [row.rowNumber, row.entity.family]),
    [
      ['8', 'specifique'],
      ['9', 'recette'],
    ],
  );
});

test('configuration : les deux familles demandées sont interdites', () => {
  assert.deepEqual([...FORBIDDEN_FAMILIES].sort(), ['recette', 'specifique']);
});

test('produits désactivés : seuls ceux dont le statut est « désactivé » (pas les modèles ni les introuvables)', () => {
  const rows = extractLinkedRows(ingredients, 'produit_lie');
  const entities = new Map<string, LinkedEntity>([
    [linkKey({type: 'product', id: 'uuid-fl'}), {family: 'fl', familyLabel: 'FL', label: 'Coriandre bouquet', enabled: false}],
    [linkKey({type: 'product', id: 'uuid-spe'}), {family: 'specifique', familyLabel: 'Produit spécifique', label: 'Mélange maison', enabled: true}],
    [linkKey({type: 'product', id: 'uuid-recette'}), {family: 'recette', familyLabel: 'Recette', label: 'Pâte brisée', enabled: null}],
  ]);
  assert.deepEqual(
    findDisabledRows(rows, entities).map(row => [row.rowNumber, row.ingredient, row.entity.label]),
    [['3', 'Coriandre', 'Coriandre bouquet']],
  );
});
