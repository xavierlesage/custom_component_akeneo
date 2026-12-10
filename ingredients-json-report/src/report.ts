/**
 * Analyse de tous les enregistrements d'une entité référentielle : liste
 * ceux dont l'attribut JSON est mal formé.
 *
 * Le contrôle lui-même est celui de l'onglet « Contrôle JSON »
 * (record-json-validator), pour que les deux extensions disent la même chose.
 */
import {checkRecord, type RecordValues, type ValueCheck} from '../../record-json-validator/src/checkRecord.ts';
import type {JsonValidationResult} from '../../record-json-validator/src/jsonValidator.ts';

export type InvalidValue = ValueCheck & {result: Extract<JsonValidationResult, {ok: false}>};
export type InvalidRecord = {code: string; label: string; invalidValues: InvalidValue[]};

type RawRecord = {code: string; values?: RecordValues};
type RawPage = {items?: unknown[]; links?: {next?: {href?: string}}};

/** Libellé de l'enregistrement dans la locale de l'utilisateur, sinon son code. */
const labelOf = (record: RawRecord, locale: string): string => {
  const labels = record.values?.label ?? [];
  const match = labels.find(value => value.locale === locale) ?? labels.find(value => typeof value.data === 'string');
  return typeof match?.data === 'string' && match.data !== '' ? match.data : record.code;
};

export const findInvalidRecords = (records: RawRecord[], attributeCode: string, locale: string): InvalidRecord[] =>
  records.flatMap(record => {
    const invalidValues = checkRecord(record.values ?? {}, [attributeCode]).filter(
      (check): check is InvalidValue => check.result?.ok === false,
    );
    return invalidValues.length > 0 ? [{code: record.code, label: labelOf(record, locale), invalidValues}] : [];
  });

/** Curseur de la page suivante : paramètre search_after du lien « next ». */
export const nextSearchAfter = (page: RawPage): string | null => {
  const href = page.links?.next?.href;
  if (!href) return null;
  try {
    return new URL(href, 'https://pim.invalid').searchParams.get('search_after');
  } catch {
    return null;
  }
};

/** Chemin interne de la fiche d'un enregistrement, pour PIM.navigate.internal. */
export const recordPath = (referenceEntityCode: string, recordCode: string): string =>
  `#/reference-entity/${encodeURIComponent(referenceEntityCode)}/record/${encodeURIComponent(recordCode)}/enrich`;

/** Parcourt toutes les pages d'enregistrements (100 par page côté API). */
export const fetchAllRecords = async (
  referenceEntityCode: string,
  onProgress: (loaded: number) => void,
): Promise<RawRecord[]> => {
  const records: RawRecord[] = [];
  let searchAfter: string | null = null;
  const seenCursors = new Set<string>();
  do {
    const page = (await globalThis.PIM.api.reference_entity_record_v1.list({
      referenceEntityCode,
      ...(searchAfter ? {searchAfter} : {}),
    })) as unknown as RawPage;
    records.push(...((page.items ?? []) as RawRecord[]));
    onProgress(records.length);
    searchAfter = nextSearchAfter(page);
    // Garde-fou contre une boucle infinie si l'API renvoyait toujours le même curseur.
    if (searchAfter !== null && seenCursors.has(searchAfter)) break;
    if (searchAfter !== null) seenCursors.add(searchAfter);
  } while (searchAfter !== null);
  return records;
};
