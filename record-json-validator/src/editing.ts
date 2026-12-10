import type {RecordValue, RecordValues} from './checkRecord.ts';

export type AttributeScope = {valuePerLocale: boolean; valuePerChannel: boolean};

/** Locale / canal de la valeur éditée : null quand l'attribut n'en dépend pas. */
export type ValueTarget = {locale: string | null; channel: string | null};

/**
 * Détermine quelle valeur de l'attribut est éditée dans l'onglet : celle de
 * la locale et du canal sélectionnés dans le PIM, si l'attribut est
 * localisable ou dépend du canal.
 */
export const targetFor = (scope: AttributeScope, catalogLocale: string, catalogScope: string): ValueTarget => ({
  locale: scope.valuePerLocale ? catalogLocale : null,
  channel: scope.valuePerChannel ? catalogScope : null,
});

export const currentText = (values: RecordValues, attributeCode: string, target: ValueTarget): string => {
  const entry = (values[attributeCode] ?? []).find(
    (value: RecordValue) => (value.locale ?? null) === target.locale && (value.channel ?? null) === target.channel,
  );
  return typeof entry?.data === 'string' ? entry.data : '';
};

/** Corps de l'appel upsert : un texte vide supprime la valeur. */
export const buildUpsert = (
  referenceEntityCode: string,
  recordCode: string,
  attributeCode: string,
  target: ValueTarget,
  text: string,
) => ({
  referenceEntityCode,
  data: [
    {
      code: recordCode,
      values: {[attributeCode]: [{locale: target.locale, channel: target.channel, data: text.trim() === '' ? null : text}]},
    },
  ],
});

/**
 * Interprète la réponse de l'upsert. Akeneo renvoie un statut par
 * enregistrement ; une erreur de validation côté PIM (longueur max, regex de
 * l'attribut…) arrive dans `errors`.
 */
export const upsertError = (response: unknown, recordCode: string): string | null => {
  const items = (response as {items?: unknown} | null)?.items;
  if (!Array.isArray(items)) return null;
  const item = items.find(candidate => (candidate as {code?: string})?.code === recordCode) ?? items[0];
  if (!item || (item as {status?: string}).status !== 'error') return null;
  const {message, errors} = item as {message?: string; errors?: Array<{property?: string; message?: string}>};
  const details = (errors ?? []).map(error => error.message).filter(Boolean);
  return [message, ...details].filter(Boolean).join(' — ') || 'Erreur inconnue renvoyée par le PIM.';
};
