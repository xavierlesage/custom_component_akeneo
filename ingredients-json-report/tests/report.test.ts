import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fetchAllRecords, findInvalidRecords, nextSearchAfter, recordPath} from '../src/report.ts';

const records = [
  {
    code: 'sel',
    values: {
      label: [{locale: 'fr_FR', channel: null, data: 'Sel'}],
      mode_expression: [{locale: null, channel: null, data: '{"a": 1,}'}],
    },
  },
  {code: 'sucre', values: {mode_expression: [{locale: null, channel: null, data: '{"a": 1}'}]}},
  {code: 'eau', values: {}},
  {
    code: 'farine',
    values: {
      mode_expression: [
        {locale: 'fr_FR', channel: null, data: '{"ok": true}'},
        {locale: 'en_US', channel: null, data: "{'ko': true}"},
      ],
    },
  },
];

test('seuls les enregistrements au JSON mal formé sont listés (vides ignorés)', () => {
  const invalid = findInvalidRecords(records, 'mode_expression', 'fr_FR');
  assert.deepEqual(
    invalid.map(record => [record.code, record.label, record.invalidValues.map(value => value.locale)]),
    [
      ['sel', 'Sel', [null]],
      ['farine', 'farine', ['en_US']],
    ],
  );
  assert.equal(invalid[0].invalidValues[0].result.line, 1);
});

test('curseur de pagination', () => {
  assert.equal(
    nextSearchAfter({links: {next: {href: 'https://x.cloud.akeneo.com/api/rest/v1/reference-entities/ingredients/records?search_after=abc%3D'}}}),
    'abc=',
  );
  assert.equal(nextSearchAfter({links: {}}), null);
  assert.equal(nextSearchAfter({}), null);
});

test('lien interne vers la fiche', () => {
  assert.equal(recordPath('ingredients', 'sel fin'), '#/reference-entity/ingredients/record/sel%20fin/enrich');
});

test('toutes les pages sont lues', async () => {
  const calls: unknown[] = [];
  const pages: Record<string, unknown> = {
    first: {items: [{code: 'a'}], links: {next: {href: '/records?search_after=p2'}}},
    p2: {items: [{code: 'b'}], links: {}},
  };
  (globalThis as Record<string, unknown>).PIM = {
    api: {
      reference_entity_record_v1: {
        list: async (params: {searchAfter?: string}) => {
          calls.push(params);
          return pages[params.searchAfter ?? 'first'];
        },
      },
    },
  };
  const progress: number[] = [];
  const all = await fetchAllRecords('ingredients', loaded => progress.push(loaded));
  assert.deepEqual(all.map(record => record.code), ['a', 'b']);
  assert.deepEqual(calls, [{referenceEntityCode: 'ingredients'}, {referenceEntityCode: 'ingredients', searchAfter: 'p2'}]);
  assert.deepEqual(progress, [1, 2]);
});
