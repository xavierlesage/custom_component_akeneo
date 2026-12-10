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

export type RawRecord = {code: string; values?: RecordValues};
type RawLink = string | {href?: string} | undefined;
type RawPage = {items?: unknown[]; links?: {next?: RawLink}; _links?: {next?: RawLink}};

/** Libellé de l'enregistrement dans la locale de l'utilisateur, sinon son code. */
const labelOf = (record: RawRecord, locale: string): string => {
  const labels = record.values?.label ?? [];
  const match = labels.find(value => value.locale === locale) ?? labels.find(value => typeof value.data === 'string');
  return typeof match?.data === 'string' && match.data !== '' ? match.data : record.code;
};

/** Libellé de chaque ingrédient (code → libellé), pour les autres sections du tableau de bord. */
export const ingredientLabels = (records: RawRecord[], locale: string): Map<string, string> =>
  new Map(records.map(record => [record.code, labelOf(record, locale)]));

export const findInvalidRecords = (records: RawRecord[], attributeCode: string, locale: string): InvalidRecord[] =>
  records.flatMap(record => {
    const invalidValues = checkRecord(record.values ?? {}, [attributeCode]).filter(
      (check): check is InvalidValue => check.result?.ok === false,
    );
    return invalidValues.length > 0 ? [{code: record.code, label: labelOf(record, locale), invalidValues}] : [];
  });

const hrefOf = (link: RawLink): string | null =>
  typeof link === 'string' ? link : typeof link?.href === 'string' ? link.href : null;

/**
 * Curseur de la page suivante.
 *
 * Akeneo pagine les enregistrements avec `search_after` = code du dernier
 * enregistrement de la page. On lit d'abord le lien « next » (sous ses
 * différentes formes possibles selon le SDK) ; à défaut, si la page n'est pas
 * vide, on prend le code de son dernier enregistrement. La boucle s'arrête sur
 * une page vide.
 */
export const nextSearchAfter = (page: RawPage): string | null => {
  const items = (page.items ?? []) as Array<{code?: unknown}>;
  if (items.length === 0) return null;

  const href = hrefOf(page.links?.next) ?? hrefOf(page._links?.next);
  if (href) {
    try {
      const cursor = new URL(href, 'https://pim.invalid').searchParams.get('search_after');
      if (cursor) return cursor;
    } catch {
      // URL illisible : on se rabat sur le dernier code.
    }
  }
  const lastCode = items[items.length - 1]?.code;
  return typeof lastCode === 'string' && lastCode !== '' ? lastCode : null;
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
