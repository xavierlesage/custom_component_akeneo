import {useCallback, useEffect, useState} from 'react';
import {Button, DangerIcon, Helper, SectionTitle, Table} from 'akeneo-design-system';
import {ATTRIBUTE_CODE, REFERENCE_ENTITY_CODE} from './config.ts';
import {fetchAllRecords, findInvalidRecords, recordPath, type InvalidRecord} from './report.ts';

type State =
  | {status: 'loading'; loaded: number}
  | {status: 'error'; message: string}
  | {status: 'done'; total: number; invalid: InvalidRecord[]; analysedAt: Date};

const RED = '#d4604f';

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function App() {
  const locale = globalThis.PIM.context.user.catalog_locale;
  const [state, setState] = useState<State>({status: 'loading', loaded: 0});

  const analyse = useCallback(async () => {
    setState({status: 'loading', loaded: 0});
    try {
      const records = await fetchAllRecords(REFERENCE_ENTITY_CODE, loaded => setState({status: 'loading', loaded}));
      setState({
        status: 'done',
        total: records.length,
        invalid: findInvalidRecords(records, ATTRIBUTE_CODE, locale),
        analysedAt: new Date(),
      });
    } catch (error) {
      setState({status: 'error', message: errorMessage(error)});
    }
  }, [locale]);

  useEffect(() => {
    void analyse();
  }, [analyse]);

  const open = (recordCode: string) => globalThis.PIM.navigate.internal(recordPath(REFERENCE_ENTITY_CODE, recordCode));

  return (
    <div style={{padding: 20}}>
      <SectionTitle>
        <SectionTitle.Title>Ingrédients : JSON « {ATTRIBUTE_CODE} » mal formé</SectionTitle.Title>
        <SectionTitle.Spacer />
        <Button level="tertiary" ghost onClick={() => void analyse()} disabled={state.status === 'loading'}>
          Relancer l’analyse
        </Button>
      </SectionTitle>

      {state.status === 'loading' && <p>Analyse en cours… {state.loaded} enregistrement(s) lu(s).</p>}

      {state.status === 'error' && (
        <Helper level="error">
          Impossible de lire les enregistrements de l’entité « {REFERENCE_ENTITY_CODE} » : {state.message}
        </Helper>
      )}

      {state.status === 'done' && (
        <>
          {state.invalid.length === 0 ? (
            <Helper level="success">
              Aucun JSON mal formé parmi les {state.total} enregistrement(s) analysé(s).
            </Helper>
          ) : (
            <Helper level="error">
              {state.invalid.length} enregistrement(s) sur {state.total} ont un JSON mal formé. Cliquez sur une ligne pour
              ouvrir l’ingrédient, puis corrigez-le dans l’onglet « Contrôle JSON ».
            </Helper>
          )}
          <p style={{color: '#a1a9b7'}}>Analyse du {state.analysedAt.toLocaleString('fr-FR')}</p>

          {state.invalid.length > 0 && (
            <Table>
              <Table.Header>
                <Table.HeaderCell> </Table.HeaderCell>
                <Table.HeaderCell>Ingrédient</Table.HeaderCell>
                <Table.HeaderCell>Locale / canal</Table.HeaderCell>
                <Table.HeaderCell>Erreur</Table.HeaderCell>
                <Table.HeaderCell> </Table.HeaderCell>
              </Table.Header>
              <Table.Body>
                {state.invalid.flatMap(record =>
                  record.invalidValues.map(value => (
                    <Table.Row key={`${record.code}|${value.locale}|${value.channel}`} onClick={() => open(record.code)}>
                      <Table.Cell>
                        <DangerIcon size={20} color={RED} title="JSON mal formé" />
                      </Table.Cell>
                      <Table.Cell>
                        <div>
                          <strong>{record.label}</strong>
                          {record.label !== record.code && <div style={{color: '#a1a9b7'}}>{record.code}</div>}
                        </div>
                      </Table.Cell>
                      <Table.Cell>{[value.locale, value.channel].filter(Boolean).join(' · ') || '—'}</Table.Cell>
                      <Table.Cell>
                        <span style={{color: RED}}>
                          Ligne {value.result.line}, colonne {value.result.column} : {value.result.message}
                        </span>
                      </Table.Cell>
                      <Table.Cell>
                        <span style={{color: '#5992c7', whiteSpace: 'nowrap'}}>Ouvrir →</span>
                      </Table.Cell>
                    </Table.Row>
                  )),
                )}
              </Table.Body>
            </Table>
          )}
        </>
      )}
    </div>
  );
}

export default App;
