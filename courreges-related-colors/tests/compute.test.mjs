import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attributeLevel, buildPlan, toCsv, valueFor } from '../lib/compute.mjs';

const sm = (code, groupKey, articleCode = code, currentValue = null) => ({
  code, groupKey, articleCode, currentValue, family: 'f', familyVariant: 'fv', parent: groupKey,
});

test('valueFor : valeurs non localisables, localisables et vides', () => {
  const values = {
    a: [{ locale: null, scope: null, data: ' X1 ' }],
    b: [{ locale: 'en_US', scope: null, data: 'en' }, { locale: 'fr_FR', scope: null, data: 'fr' }],
    c: [{ locale: null, scope: null, data: '' }],
  };
  assert.equal(valueFor(values, 'a'), 'X1');
  assert.equal(valueFor(values, 'b', { locale: 'fr_FR' }), 'fr');
  assert.equal(valueFor(values, 'c'), null);
  assert.equal(valueFor(values, 'absent'), null);
  assert.equal(valueFor(undefined, 'a'), null);
});

test('attributeLevel : niveau de l’attribut dans la variante de famille', () => {
  const fv = {
    variant_attribute_sets: [
      { level: 1, axes: ['couleur'], attributes: ['couleur', 'related_colors'] },
      { level: 2, axes: ['taille'], attributes: ['taille', 'sku'] },
    ],
  };
  assert.deepEqual(attributeLevel(fv, 'related_colors'), { level: 1, levels: 2, level1Axes: ['couleur'] });
  assert.equal(attributeLevel(fv, 'description').level, 0);
  assert.equal(attributeLevel(fv, 'sku').level, 2);
});

test('buildPlan : liste les autres couleurs du même modèle matière, triées, séparées par ;', () => {
  const plan = buildPlan([sm('C3', 'M1'), sm('C1', 'M1'), sm('C2', 'M1'), sm('D1', 'M2')]);
  const byCode = Object.fromEntries(plan.map((r) => [r.code, r]));
  assert.equal(byCode.C1.newValue, 'C2;C3');
  assert.equal(byCode.C3.newValue, 'C1;C2');
  assert.equal(byCode.C1.status, 'à créer');
  assert.equal(byCode.D1.newValue, null, 'seule couleur du groupe : rien à lister');
  assert.equal(byCode.D1.status, 'inchangé');
});

test('buildPlan : statuts inchangé / à modifier / à vider', () => {
  const plan = buildPlan([
    sm('A', 'M', 'A', 'B'),
    sm('B', 'M', 'B', 'X;Y'),
    sm('Z', 'N', 'Z', 'ancien'),
  ]);
  const byCode = Object.fromEntries(plan.map((r) => [r.code, r]));
  assert.equal(byCode.A.status, 'inchangé');
  assert.equal(byCode.B.status, 'à modifier');
  assert.equal(byCode.B.newValue, 'A');
  assert.equal(byCode.Z.status, 'à vider');
});

test('buildPlan : même liste dans un autre ordre = inchangé', () => {
  const plan = buildPlan([sm('A', 'M', 'A', 'C ; B'), sm('B', 'M'), sm('C', 'M')]);
  assert.equal(plan[0].status, 'inchangé');
});

test('buildPlan : includeSelf, codes articles absents, doublons, groupe inconnu', () => {
  const plan = buildPlan(
    [sm('A', 'M', 'ART1'), sm('B', 'M', null), sm('C', 'M', 'ART1'), sm('D', null)],
    { includeSelf: true },
  );
  const byCode = Object.fromEntries(plan.map((r) => [r.code, r]));
  assert.equal(byCode.A.newValue, 'ART1', 'dédoublonné');
  assert.match(byCode.A.note, /absent sur : B/);
  assert.match(byCode.B.note, /absent sur ce sous-modèle/);
  assert.equal(byCode.D.status, 'ignoré');
});

test('buildPlan : valeur trop longue pour l’attribut', () => {
  const plan = buildPlan([sm('AAAA', 'M'), sm('BBBB', 'M'), sm('CCCC', 'M')], { maxLength: 6 });
  assert.equal(plan[0].status, 'erreur');
});

test('toCsv : BOM, séparateur ; et guillemets', () => {
  const csv = toCsv([{ a: 'x;y', b: 'il dit "oui"' }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]);
  assert.ok(csv.startsWith('﻿"A";"B"'));
  assert.ok(csv.includes('"x;y";"il dit ""oui"""'));
});
