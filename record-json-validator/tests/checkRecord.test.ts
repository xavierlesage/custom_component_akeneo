import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkRecord} from '../src/checkRecord.ts';
import {resolveRecordIdentifier} from '../src/recordContext.ts';
import {ATTRIBUTE_CODE} from '../src/config.ts';

const values = {
  mode_expression: [
    {locale: 'fr_FR', channel: null, data: '{"ok": true}'},
    {locale: 'en_US', channel: null, data: '{"ok": true,}'},
  ],
  autre_json: [{locale: null, channel: null, data: '[1, 2'}],
};

test('seul mode_expression est contrôlé, pour chaque locale', () => {
  const checks = checkRecord(values, [ATTRIBUTE_CODE]);
  assert.deepEqual(
    checks.map(c => [c.attributeCode, c.locale, c.result?.ok]),
    [
      ['mode_expression', 'fr_FR', true],
      ['mode_expression', 'en_US', false],
    ],
  );
});

test('mode_expression sans valeur : signalé vide', () => {
  assert.deepEqual(checkRecord({autre_json: values.autre_json}, [ATTRIBUTE_CODE]), [
    {attributeCode: 'mode_expression', locale: null, channel: null, result: null},
  ]);
});

test('mode_expression contenant du texte non JSON : invalide', () => {
  const [check] = checkRecord({mode_expression: [{locale: null, channel: null, data: 'Un texte'}]}, [ATTRIBUTE_CODE]);
  assert.equal(check.result?.ok, false);
});

const withContext = (context: unknown) => {
  (globalThis as Record<string, unknown>).PIM = {context};
  return resolveRecordIdentifier();
};

test('contexte : plusieurs écritures possibles sont reconnues', () => {
  const expected = {referenceEntityCode: 'brand', recordCode: 'acme'};
  assert.deepEqual(withContext({referenceEntity: {code: 'brand'}, record: {code: 'acme'}}), expected);
  assert.deepEqual(withContext({reference_entity: {code: 'brand'}, record: {code: 'acme'}}), expected);
  assert.deepEqual(withContext({record: {code: 'acme', referenceEntityCode: 'brand'}}), expected);
  assert.deepEqual(withContext({referenceEntityCode: 'brand', recordCode: 'acme'}), expected);
  assert.equal(withContext({position: 'pim.reference-entity-record.tab'}), null);
});
