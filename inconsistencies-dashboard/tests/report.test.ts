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

test('curseur de pagination : toutes les formes de lien « next »', () => {
  const items = [{code: 'a'}, {code: '189'}];
  const href = 'https://x.cloud.akeneo.com/api/rest/v1/reference-entities/ingredients/records?search_after=abc%3D';
  assert.equal(nextSearchAfter({items, links: {next: {href}}}), 'abc=');
  assert.equal(nextSearchAfter({items, links: {next: href}}), 'abc=');
  assert.equal(nextSearchAfter({items, _links: {next: {href}}}), 'abc=');
});

test('curseur de pagination : sans lien, code du dernier enregistrement ; page vide = fin', () => {
  assert.equal(nextSearchAfter({items: [{code: 'a'}, {code: '189'}]}), '189');
  assert.equal(nextSearchAfter({items: [{code: 'a'}], links: {}}), 'a');
  assert.equal(nextSearchAfter({items: []}), null);
  assert.equal(nextSearchAfter({}), null);
});

test('lien interne vers la fiche', () => {
  assert.equal(recordPath('ingredients', 'sel fin'), '#/reference-entity/ingredients/record/sel%20fin/enrich');
});

const mockList = (pages: Record<string, unknown>, calls: unknown[]) => {
  (globalThis as Record<string, unknown>).PIM = {
    api: {
      reference_entity_record_v1: {
        list: async (params: {searchAfter?: string}) => {
          calls.push(params.searchAfter ?? null);
          return pages[params.searchAfter ?? 'first'] ?? {items: []};
        },
      },
    },
  };
};

test('toutes les pages sont lues, avec liens « next »', async () => {
  const calls: unknown[] = [];
  mockList(
    {
      first: {items: [{code: 'a'}], links: {next: {href: '/records?search_after=a'}}},
      a: {items: [{code: 'b'}], links: {}},
    },
    calls,
  );
  const progress: number[] = [];
  const all = await fetchAllRecords('ingredients', loaded => progress.push(loaded));
  assert.deepEqual(all.map(record => record.code), ['a', 'b']);
  assert.deepEqual(calls, [null, 'a', 'b']);
  assert.deepEqual(progress, [1, 2, 2]);
});

test('toutes les pages sont lues, même si le SDK ne transmet aucun lien', async () => {
  const calls: unknown[] = [];
  mockList({first: {items: [{code: '1'}, {code: '189'}]}, '189': {items: [{code: 'brocoli'}]}}, calls);
  const all = await fetchAllRecords('ingredients', () => {});
  assert.deepEqual(all.map(record => record.code), ['1', '189', 'brocoli']);
  assert.deepEqual(calls, [null, '189', 'brocoli']);
});
