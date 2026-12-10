import {useCallback, useEffect, useMemo, useState} from 'react';
import {Badge, Button, CheckRoundIcon, DangerIcon, Helper, SectionTitle, TextAreaInput} from 'akeneo-design-system';
import {ATTRIBUTE_CODE} from './config.ts';
import {resolveRecordIdentifier, type RecordIdentifier} from './recordContext.ts';
import {checkRecord, type RecordValues, type ValueCheck} from './checkRecord.ts';
import {validateJson, type JsonValidationResult} from './jsonValidator.ts';
import {buildUpsert, currentText, targetFor, upsertError, type ValueTarget} from './editing.ts';

type Loaded = {
  status: 'loaded';
  label: string;
  target: ValueTarget;
  savedText: string;
  /** Contrôle de toutes les valeurs enregistrées (toutes locales / canaux). */
  savedChecks: ValueCheck[];
};
type LoadState = {status: 'loading'} | {status: 'error'; message: string} | Loaded;

const RED = '#d4604f';
const GREEN = '#67b373';

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const describeTarget = ({locale, channel}: {locale: string | null; channel: string | null}): string =>
  [locale, channel].filter(Boolean).join(' · ');

const ErrorDetails = ({result}: {result: Extract<JsonValidationResult, {ok: false}>}) => (
  <div style={{marginTop: 6}}>
    <div style={{color: RED, fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: 6}}>
      <DangerIcon size={18} color={RED} />
      Ligne {result.line}, colonne {result.column} : {result.message}
    </div>
    {result.hint && <div style={{marginTop: 4}}>💡 {result.hint}</div>}
    <pre style={styles.excerpt}>{result.excerpt}</pre>
  </div>
);

const ValidMessage = () => (
  <div style={{color: GREEN, display: 'flex', alignItems: 'center', gap: 6, marginTop: 6}}>
    <CheckRoundIcon size={18} color={GREEN} />
    JSON valide
  </div>
);

function App() {
  const identifier = useMemo<RecordIdentifier | null>(resolveRecordIdentifier, []);
  const {catalog_locale: catalogLocale, catalog_scope: catalogScope} = globalThis.PIM.context.user;

  const [state, setState] = useState<LoadState>({status: 'loading'});
  const [text, setText] = useState('');
  /** Résultat du dernier contrôle (fait à la sortie du champ) ; null = rien à afficher. */
  const [validation, setValidation] = useState<JsonValidationResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const check = (value: string): JsonValidationResult | null => (value.trim() === '' ? null : validateJson(value));

  const load = useCallback(async () => {
    if (identifier === null) return;
    setState({status: 'loading'});
    try {
      const [record, attribute] = await Promise.all([
        globalThis.PIM.api.reference_entity_record_v1.get(identifier),
        globalThis.PIM.api.reference_entity_attribute_v1.get({
          referenceEntityCode: identifier.referenceEntityCode,
          attributeCode: ATTRIBUTE_CODE,
        }),
      ]);
      const values = ((record as unknown as Record<string, unknown>).values ?? {}) as RecordValues;
      const target = targetFor(
        {valuePerLocale: Boolean(attribute.valuePerLocale), valuePerChannel: Boolean(attribute.valuePerChannel)},
        catalogLocale,
        catalogScope,
      );
      const savedText = currentText(values, ATTRIBUTE_CODE, target);
      setState({
        status: 'loaded',
        label: attribute.labels?.[catalogLocale] ?? ATTRIBUTE_CODE,
        target,
        savedText,
        savedChecks: checkRecord(values, [ATTRIBUTE_CODE]),
      });
      setText(savedText);
      // La valeur déjà enregistrée est contrôlée tout de suite, pour signaler un JSON existant mal formé.
      setValidation(check(savedText));
      setSaveError(null);
    } catch (error) {
      setState({status: 'error', message: errorMessage(error)});
    }
  }, [identifier, catalogLocale, catalogScope]);

  useEffect(() => {
    void load();
  }, [load]);

  if (identifier === null) {
    return (
      <Helper level="error">
        Impossible de déterminer l’enregistrement affiché. Cet onglet doit être installé à la position
        « pim.reference-entity-record.tab ». Contexte reçu :
        <pre style={styles.excerpt}>{JSON.stringify(globalThis.PIM.context, null, 2)}</pre>
      </Helper>
    );
  }
  if (state.status === 'loading') return <p>Chargement…</p>;
  if (state.status === 'error') {
    return (
      <Helper level="error">
        Impossible de charger l’enregistrement ou l’attribut « {ATTRIBUTE_CODE} » : {state.message}
      </Helper>
    );
  }

  const dirty = text !== state.savedText;
  const invalid = validation?.ok === false;

  const handleChange = (value: string) => {
    setText(value);
    setSaveError(null);
    // Le contrôle est refait à la sortie du champ : on masque l'ancien résultat pendant la saisie.
    setValidation(null);
  };

  const handleBlur = () => setValidation(check(text));

  const handleSave = async () => {
    const result = check(text);
    setValidation(result);
    if (result?.ok === false) return;

    setSaving(true);
    setSaveError(null);
    try {
      const response = await globalThis.PIM.api.reference_entity_record_v1.upsert(
        buildUpsert(identifier.referenceEntityCode, identifier.recordCode, ATTRIBUTE_CODE, state.target, text),
      );
      const error = upsertError(response, identifier.recordCode);
      if (error) {
        setSaveError(error);
        return;
      }
      // Recharge la page pour que le formulaire Akeneo affiche la nouvelle valeur
      // (sinon un « Enregistrer » ultérieur dans ce formulaire réécrirait l'ancienne).
      globalThis.PIM.navigate.refresh();
    } catch (error) {
      setSaveError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const otherChecks = state.savedChecks.filter(
    savedCheck => savedCheck.result !== null && (savedCheck.locale !== state.target.locale || savedCheck.channel !== state.target.channel),
  );
  const targetLabel = describeTarget(state.target);

  return (
    <div style={{padding: '10px 0'}}>
      <SectionTitle>
        <SectionTitle.Title>
          {state.label}
          {targetLabel && <span style={{color: '#a1a9b7', fontWeight: 'normal'}}> ({targetLabel})</span>}
        </SectionTitle.Title>
      </SectionTitle>

      <Helper level="warning">
        Saisissez « {state.label} » ici plutôt que dans l’onglet d’enrichissement : le JSON est contrôlé à la sortie du champ
        et ne peut pas être enregistré s’il est mal formé. Enregistrer recharge la page : enregistrez d’abord vos
        éventuelles autres modifications.
      </Helper>

      <div style={{marginTop: 16}}>
        <TextAreaInput
          value={text}
          onChange={handleChange}
          onBlur={handleBlur}
          invalid={invalid}
          placeholder='{"cle": "valeur"}'
          resizable
          readOnly={saving}
          style={{fontFamily: 'monospace', minHeight: 200}}
        />
        {validation !== null && (validation.ok ? <ValidMessage /> : <ErrorDetails result={validation} />)}
      </div>

      {saveError && (
        <div style={{marginTop: 10}}>
          <Helper level="error">Le PIM a refusé l’enregistrement : {saveError}</Helper>
        </div>
      )}

      <div style={{display: 'flex', gap: 10, marginTop: 16}}>
        <Button level="primary" onClick={() => void handleSave()} disabled={!dirty || invalid || saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
        <Button level="tertiary" ghost onClick={() => void load()} disabled={!dirty || saving}>
          Annuler les modifications
        </Button>
      </div>

      {otherChecks.length > 0 && (
        <div style={{marginTop: 30}}>
          <SectionTitle>
            <SectionTitle.Title level="secondary">Autres valeurs enregistrées</SectionTitle.Title>
          </SectionTitle>
          <p>
            Pour les modifier, changez de locale ou de canal dans le PIM. Seule la valeur de la locale et du canal sélectionnés
            est modifiable ici.
          </p>
          {otherChecks.map(other => (
            <div key={`${other.locale}|${other.channel}`} style={styles.row}>
              <Badge level="tertiary">{describeTarget(other) || 'sans locale ni canal'}</Badge>
              {other.result?.ok ? <ValidMessage /> : other.result && <ErrorDetails result={other.result} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const styles = {
  excerpt: {
    background: '#f6f7fb',
    border: '1px solid #c7cbd4',
    borderRadius: 2,
    padding: 8,
    margin: '6px 0 0',
    fontFamily: 'monospace',
    fontSize: 12,
    whiteSpace: 'pre',
    overflowX: 'auto',
  },
  row: {
    borderBottom: '1px solid #f0f1f3',
    padding: '12px 0',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    alignItems: 'flex-start',
  },
} as const;

export default App;
