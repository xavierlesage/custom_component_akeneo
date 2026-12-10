import {validateJson, type JsonValidationResult} from './jsonValidator.ts';

export type RecordValue = {locale?: string | null; channel?: string | null; data: string | string[] | null};
export type RecordValues = Record<string, RecordValue[]>;
export type AttributeInfo = {code: string; type: string; labels?: Record<string, string>};

export type ValueCheck = {
  attributeCode: string;
  locale: string | null;
  channel: string | null;
  /** null quand l'attribut n'a aucune valeur saisie. */
  result: JsonValidationResult | null;
};

/**
 * Contrôle chaque valeur (par locale / canal) des attributs demandés.
 * Un attribut sans valeur est signalé comme « vide ».
 */
export const checkRecord = (values: RecordValues, attributeCodes: string[]): ValueCheck[] =>
  attributeCodes.flatMap((attributeCode): ValueCheck[] => {
    const entries = (values[attributeCode] ?? []).filter(
      (entry): entry is RecordValue & {data: string} => typeof entry.data === 'string' && entry.data.trim() !== '',
    );
    if (entries.length === 0) {
      return [{attributeCode, locale: null, channel: null, result: null}];
    }
    return entries.map(entry => ({
      attributeCode,
      locale: entry.locale ?? null,
      channel: entry.channel ?? null,
      result: validateJson(entry.data),
    }));
  });
