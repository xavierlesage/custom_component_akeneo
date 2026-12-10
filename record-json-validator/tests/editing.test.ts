import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildUpsert, currentText, targetFor, upsertError} from '../src/editing.ts';

const values = {
  mode_expression: [
    {locale: 'fr_FR', channel: null, data: '{"fr": 1}'},
    {locale: 'en_US', channel: null, data: '{"en": 1}'},
    {locale: 'fr_FR', channel: 'ecommerce', data: '{"fr_eco": 1}'},
  ],
};

test('cible : locale et canal seulement si l’attribut en dépend', () => {
  assert.deepEqual(targetFor({valuePerLocale: false, valuePerChannel: false}, 'fr_FR', 'ecommerce'), {locale: null, channel: null});
  assert.deepEqual(targetFor({valuePerLocale: true, valuePerChannel: false}, 'fr_FR', 'ecommerce'), {locale: 'fr_FR', channel: null});
  assert.deepEqual(targetFor({valuePerLocale: true, valuePerChannel: true}, 'fr_FR', 'ecommerce'), {locale: 'fr_FR', channel: 'ecommerce'});
});

test('valeur courante : celle de la locale / du canal ciblés', () => {
  assert.equal(currentText(values, 'mode_expression', {locale: 'en_US', channel: null}), '{"en": 1}');
  assert.equal(currentText(values, 'mode_expression', {locale: 'fr_FR', channel: 'ecommerce'}), '{"fr_eco": 1}');
  assert.equal(currentText(values, 'mode_expression', {locale: 'de_DE', channel: null}), '');
  assert.equal(currentText({}, 'mode_expression', {locale: null, channel: null}), '');
});

test('upsert : n’envoie que l’attribut édité ; texte vide = suppression', () => {
  assert.deepEqual(buildUpsert('ingredients', 'sel', 'mode_expression', {locale: 'fr_FR', channel: null}, '{"a": 1}'), {
    referenceEntityCode: 'ingredients',
    data: [{code: 'sel', values: {mode_expression: [{locale: 'fr_FR', channel: null, data: '{"a": 1}'}]}}],
  });
  const cleared = buildUpsert('ingredients', 'sel', 'mode_expression', {locale: null, channel: null}, '   ');
  assert.equal(cleared.data[0].values.mode_expression[0].data, null);
});

test('réponse upsert : succès et erreurs du PIM', () => {
  assert.equal(upsertError({items: [{code: 'sel', status: 'success'}]}, 'sel'), null);
  assert.equal(upsertError(undefined, 'sel'), null);
  assert.equal(
    upsertError({items: [{code: 'sel', status: 'error', message: 'Validation failed.', errors: [{property: 'values', message: 'Trop long'}]}]}, 'sel'),
    'Validation failed. — Trop long',
  );
  assert.equal(upsertError({items: [{code: 'sel', status: 'error'}]}, 'sel'), 'Erreur inconnue renvoyée par le PIM.');
});
