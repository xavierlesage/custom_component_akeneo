/**
 * Récupère le code de l'entité référentielle et le code de l'enregistrement
 * affichés dans la page courante.
 *
 * La position `pim.reference-entity-record.tab` est documentée, mais pas la
 * forme exacte de `PIM.context` pour cette position (le fichier global.d.ts du
 * SDK ne décrit que product / category / productGrid). Pour les extensions
 * iframe, Akeneo transmet `reference_entity[code]` et `record[code]` : on
 * cherche donc ces clés sous leurs différentes écritures possibles, puis on se
 * rabat sur l'URL de la page (#/reference-entity/<entité>/record/<code>/...).
 */

export type RecordIdentifier = {referenceEntityCode: string; recordCode: string};

type Bag = Record<string, unknown>;

const isBag = (value: unknown): value is Bag => typeof value === 'object' && value !== null;

const readCode = (value: unknown, ...keys: string[]): string | null => {
  if (typeof value === 'string' && value !== '') return value;
  if (!isBag(value)) return null;
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate !== '') return candidate;
  }
  return null;
};

const fromContext = (context: unknown): RecordIdentifier | null => {
  if (!isBag(context)) return null;

  const record =
    context.record ?? context.referenceEntityRecord ?? context.reference_entity_record ?? context.referenceEntityRecordCode;
  const referenceEntity = context.referenceEntity ?? context.reference_entity ?? context.referenceEntityCode;

  const recordCode =
    readCode(record, 'code', 'recordCode', 'record_code') ?? readCode(context, 'recordCode', 'record_code');
  const referenceEntityCode =
    readCode(referenceEntity, 'code', 'identifier') ??
    readCode(record, 'referenceEntityCode', 'reference_entity_code', 'referenceEntityIdentifier') ??
    readCode(context, 'referenceEntityCode', 'reference_entity_code');

  return recordCode && referenceEntityCode ? {referenceEntityCode, recordCode} : null;
};

const fromUrl = (): RecordIdentifier | null => {
  try {
    const href = String(globalThis.location?.href ?? '');
    const match = /reference-entity\/([^/?#]+)\/record\/([^/?#]+)/.exec(href);
    return match ? {referenceEntityCode: decodeURIComponent(match[1]), recordCode: decodeURIComponent(match[2])} : null;
  } catch {
    // Le bac à sable SES peut interdire l'accès à location : ce n'est pas bloquant.
    return null;
  }
};

export const resolveRecordIdentifier = (): RecordIdentifier | null =>
  fromContext(globalThis.PIM.context) ?? fromUrl();
