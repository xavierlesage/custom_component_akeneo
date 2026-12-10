import {useCallback, useEffect, useState, type ReactNode} from 'react';
import {Button, CheckRoundIcon, DangerIcon, Helper, SectionTitle, Table} from 'akeneo-design-system';
import {loadLinkedEntities} from '../../recipe-product-link-check/src/loadLinkedEntities.ts';
import {ATTRIBUTE_CODE, FORBIDDEN_FAMILIES, REFERENCE_ENTITY_CODE} from './config.ts';
import {fetchAllRecords, findInvalidRecords, ingredientLabels, recordPath, type InvalidRecord} from './report.ts';
import {
  allLinkedRows,
  analyseRecipes,
  fetchAllRecipes,
  loadRecipeLabelAttribute,
  productPath,
  type RecipesReport,
} from './recipes.ts';

type Report = {
  ingredientCount: number;
  invalidJson: InvalidRecord[];
  recipes: RecipesReport;
  analysedAt: Date;
};

type State = {status: 'loading'; step: string} | {status: 'error'; message: string} | {status: 'done'; report: Report};

const RED = '#d4604f';
const GREEN = '#67b373';
const GREY = '#a1a9b7';

const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const plural = (count: number, singular: string, pluralForm: string) => (count > 1 ? pluralForm : singular);

const Danger = () => <DangerIcon size={20} color={RED} title="Incohérence" />;
const Open = () => <span style={{color: '#5992c7', whiteSpace: 'nowrap'}}>Ouvrir →</span>;

const Section = ({title, count, okMessage, children}: {title: string; count: number; okMessage: string; children: ReactNode}) => (
  <div style={{marginTop: 30}}>
    <SectionTitle>
      <SectionTitle.Title>
        {count > 0 && <span style={{color: RED}}>● </span>}
        {title} ({count})
      </SectionTitle.Title>
    </SectionTitle>
    {count === 0 ? (
      <div style={{color: GREEN, display: 'flex', alignItems: 'center', gap: 6, marginTop: 10}}>
        <CheckRoundIcon size={20} color={GREEN} />
        {okMessage}
      </div>
    ) : (
      children
    )}
  </div>
);

const KeyFigure = ({label, value, onClick}: {label: string; value: number; onClick: () => void}) => (
  <button type="button" onClick={onClick} style={{...styles.figure, borderColor: value > 0 ? RED : '#c7cbd4'}}>
    <div style={{fontSize: 28, fontWeight: 'bold', color: value > 0 ? RED : GREEN}}>{value}</div>
    <div>{label}</div>
  </button>
);

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({behavior: 'smooth'});

function App() {
  const locale = globalThis.PIM.context.user.catalog_locale;
  const [state, setState] = useState<State>({status: 'loading', step: ''});

  const analyse = useCallback(async () => {
    const step = (label: string) => setState({status: 'loading', step: label});
    try {
      step('Lecture des ingrédients…');
      const records = await fetchAllRecords(REFERENCE_ENTITY_CODE, loaded => step(`Lecture des ingrédients… ${loaded}`));

      step('Lecture des recettes…');
      const [recipes, labelAttribute] = await Promise.all([
        fetchAllRecipes(loaded => step(`Lecture des recettes… ${loaded}`)),
        loadRecipeLabelAttribute(),
      ]);

      step('Lecture des produits liés aux recettes…');
      const entities = await loadLinkedEntities(
        allLinkedRows(recipes).map(row => row.link),
        locale,
      );

      setState({
        status: 'done',
        report: {
          ingredientCount: records.length,
          invalidJson: findInvalidRecords(records, ATTRIBUTE_CODE, locale),
          recipes: analyseRecipes(recipes, entities, ingredientLabels(records, locale), labelAttribute, locale),
          analysedAt: new Date(),
        },
      });
    } catch (error) {
      setState({status: 'error', message: errorMessage(error)});
    }
  }, [locale]);

  useEffect(() => {
    void analyse();
  }, [analyse]);

  const openRecord = (code: string) => globalThis.PIM.navigate.internal(recordPath(REFERENCE_ENTITY_CODE, code));
  const openProduct = (uuid: string) => globalThis.PIM.navigate.internal(productPath(uuid));

  return (
    <div style={{padding: 20}}>
      <SectionTitle>
        <SectionTitle.Title>Dashboard incohérences</SectionTitle.Title>
        <SectionTitle.Spacer />
        <Button level="tertiary" ghost onClick={() => void analyse()} disabled={state.status === 'loading'}>
          Relancer l’analyse
        </Button>
      </SectionTitle>

      {state.status === 'loading' && <p>Analyse en cours… {state.step}</p>}
      {state.status === 'error' && <Helper level="error">L’analyse a échoué : {state.message}</Helper>}
      {state.status === 'done' && <Dashboard report={state.report} openRecord={openRecord} openProduct={openProduct} />}
    </div>
  );
}

const Dashboard = ({
  report,
  openRecord,
  openProduct,
}: {
  report: Report;
  openRecord: (code: string) => void;
  openProduct: (uuid: string) => void;
}) => {
  const {invalidJson, recipes} = report;
  const jsonCount = invalidJson.reduce((total, record) => total + record.invalidValues.length, 0);
  const stepsCount = recipes.stepIssues.length;
  const linksCount = recipes.forbiddenLinks.length;
  const disabledCount = recipes.disabledLinks.length;
  const total = jsonCount + stepsCount + linksCount + disabledCount;
  const recipesInError = new Set(
    [...recipes.stepIssues, ...recipes.forbiddenLinks, ...recipes.disabledLinks].map(issue => issue.recipe.uuid),
  ).size;

  return (
    <>
      {total === 0 ? (
        <Helper level="success">Aucune incohérence détectée dans le PIM.</Helper>
      ) : (
        <Helper level="error">
          {total} {plural(total, 'incohérence détectée', 'incohérences détectées')} : {invalidJson.length}{' '}
          {plural(invalidJson.length, 'ingrédient', 'ingrédients')} et {recipesInError} {plural(recipesInError, 'recette', 'recettes')} à
          corriger. Cliquez sur une ligne pour ouvrir l’élément concerné.
        </Helper>
      )}
      <p style={{color: GREY}}>
        Analyse du {report.analysedAt.toLocaleString('fr-FR')} : {report.ingredientCount} ingrédients et {recipes.recipeCount} recettes.
      </p>

      <div style={{display: 'flex', gap: 12, flexWrap: 'wrap'}}>
        <KeyFigure label="JSON mal formés (ingrédients)" value={jsonCount} onClick={() => scrollTo('section-json')} />
        <KeyFigure label="Écarts ingrédients / étapes (recettes)" value={stepsCount} onClick={() => scrollTo('section-steps')} />
        <KeyFigure label="Produits de famille interdite (recettes)" value={linksCount} onClick={() => scrollTo('section-links')} />
        <KeyFigure label="Produits désactivés (recettes)" value={disabledCount} onClick={() => scrollTo('section-disabled')} />
      </div>

      <div id="section-json">
        <Section title={`Ingrédients : JSON « ${ATTRIBUTE_CODE} » mal formé`} count={jsonCount} okMessage="Aucun JSON mal formé.">
          <p style={{color: GREY}}>Corrigez le JSON dans l’onglet « Contrôle JSON » de l’ingrédient.</p>
          <Table>
            <Table.Header>
              <Table.HeaderCell> </Table.HeaderCell>
              <Table.HeaderCell>Ingrédient</Table.HeaderCell>
              <Table.HeaderCell>Locale / canal</Table.HeaderCell>
              <Table.HeaderCell>Erreur</Table.HeaderCell>
              <Table.HeaderCell> </Table.HeaderCell>
            </Table.Header>
            <Table.Body>
              {invalidJson.flatMap(record =>
                record.invalidValues.map(value => (
                  <Table.Row key={`${record.code}|${value.locale}|${value.channel}`} onClick={() => openRecord(record.code)}>
                    <Table.Cell>
                      <Danger />
                    </Table.Cell>
                    <Table.Cell>
                      <div>
                        <strong>{record.label}</strong>
                        {record.label !== record.code && <div style={{color: GREY}}>{record.code}</div>}
                      </div>
                    </Table.Cell>
                    <Table.Cell>{[value.locale, value.channel].filter(Boolean).join(' · ') || '—'}</Table.Cell>
                    <Table.Cell>
                      <span style={{color: RED}}>
                        Ligne {value.result.line}, colonne {value.result.column} : {value.result.message}
                      </span>
                    </Table.Cell>
                    <Table.Cell>
                      <Open />
                    </Table.Cell>
                  </Table.Row>
                )),
              )}
            </Table.Body>
          </Table>
        </Section>
      </div>

      <div id="section-steps">
        <Section
          title="Recettes : ingrédients non cités ou inconnus dans les étapes"
          count={stepsCount}
          okMessage="Toutes les recettes sont cohérentes entre le tableau des ingrédients et les étapes."
        >
          <p style={{color: GREY}}>
            Comparaison du tableau « Ingrédients » avec les tableaux des étapes 1 à 10, sur l’ingrédient choisi.
          </p>
          <Table>
            <Table.Header>
              <Table.HeaderCell> </Table.HeaderCell>
              <Table.HeaderCell>Recette</Table.HeaderCell>
              <Table.HeaderCell>Ingrédient</Table.HeaderCell>
              <Table.HeaderCell>Problème</Table.HeaderCell>
              <Table.HeaderCell> </Table.HeaderCell>
            </Table.Header>
            <Table.Body>
              {recipes.stepIssues.map(issue => (
                <Table.Row key={`${issue.recipe.uuid}|${issue.kind}|${issue.ingredientCode}`} onClick={() => openProduct(issue.recipe.uuid)}>
                  <Table.Cell>
                    <Danger />
                  </Table.Cell>
                  <Table.Cell>
                    <strong>{issue.recipe.label}</strong>
                  </Table.Cell>
                  <Table.Cell>{issue.ingredient}</Table.Cell>
                  <Table.Cell>
                    <span style={{color: RED}}>
                      {issue.kind === 'unused'
                        ? `Non cité dans les étapes (tableau « Ingrédients », ${plural(issue.positions.length, 'ligne', 'lignes')} ${issue.positions.join(', ')})`
                        : `Inconnu du tableau « Ingrédients » (cité ${plural(issue.positions.length, 'à l’étape', 'aux étapes')} ${issue.positions.join(', ')})`}
                    </span>
                  </Table.Cell>
                  <Table.Cell>
                    <Open />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </Section>
      </div>

      <div id="section-links">
        <Section
          title="Recettes : produits de famille interdite dans le tableau des ingrédients"
          count={linksCount}
          okMessage="Aucune recette n’utilise un produit d’une famille interdite."
        >
          <p style={{color: GREY}}>Familles interdites : {FORBIDDEN_FAMILIES.join(', ')}.</p>
          <Table>
            <Table.Header>
              <Table.HeaderCell> </Table.HeaderCell>
              <Table.HeaderCell>Recette</Table.HeaderCell>
              <Table.HeaderCell>Ligne · ingrédient</Table.HeaderCell>
              <Table.HeaderCell>Produit lié</Table.HeaderCell>
              <Table.HeaderCell>Famille</Table.HeaderCell>
              <Table.HeaderCell> </Table.HeaderCell>
            </Table.Header>
            <Table.Body>
              {recipes.forbiddenLinks.map(issue => (
                <Table.Row
                  key={`${issue.recipe.uuid}|${issue.locale}|${issue.scope}|${issue.rowNumber}`}
                  onClick={() => openProduct(issue.recipe.uuid)}
                >
                  <Table.Cell>
                    <Danger />
                  </Table.Cell>
                  <Table.Cell>
                    <strong>{issue.recipe.label}</strong>
                  </Table.Cell>
                  <Table.Cell>
                    Ligne {issue.rowNumber} · {issue.ingredient}
                  </Table.Cell>
                  <Table.Cell>{issue.entity.label}</Table.Cell>
                  <Table.Cell>
                    <span style={{color: RED}}>{issue.entity.familyLabel ?? issue.entity.family}</span>
                  </Table.Cell>
                  <Table.Cell>
                    <Open />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
          {recipes.unknownLinks > 0 && (
            <p style={{color: GREY}}>
              {recipes.unknownLinks} produit(s) lié(s) introuvable(s) ou non visible(s) avec vos droits : non contrôlé(s).
            </p>
          )}
        </Section>
      </div>

      <div id="section-disabled">
        <Section
          title="Recettes : produits liés désactivés"
          count={disabledCount}
          okMessage="Aucune recette n’utilise un produit désactivé."
        >
          <p style={{color: GREY}}>
            Remplacez le produit lié dans le tableau « Ingrédients » de la recette, ou réactivez le produit.
          </p>
          <Table>
            <Table.Header>
              <Table.HeaderCell> </Table.HeaderCell>
              <Table.HeaderCell>Recette</Table.HeaderCell>
              <Table.HeaderCell>Ligne · ingrédient</Table.HeaderCell>
              <Table.HeaderCell>Produit lié désactivé</Table.HeaderCell>
              <Table.HeaderCell> </Table.HeaderCell>
            </Table.Header>
            <Table.Body>
              {recipes.disabledLinks.map(issue => (
                <Table.Row
                  key={`${issue.recipe.uuid}|${issue.locale}|${issue.scope}|${issue.rowNumber}`}
                  onClick={() => openProduct(issue.recipe.uuid)}
                >
                  <Table.Cell>
                    <Danger />
                  </Table.Cell>
                  <Table.Cell>
                    <strong>{issue.recipe.label}</strong>
                  </Table.Cell>
                  <Table.Cell>
                    Ligne {issue.rowNumber} · {issue.ingredient}
                  </Table.Cell>
                  <Table.Cell>
                    <span style={{color: RED}}>{issue.entity.label}</span>
                  </Table.Cell>
                  <Table.Cell>
                    <Open />
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </Section>
      </div>
    </>
  );
};

const styles = {
  figure: {
    border: '1px solid',
    borderRadius: 4,
    background: 'white',
    padding: '12px 20px',
    minWidth: 220,
    textAlign: 'left',
    cursor: 'pointer',
    fontFamily: 'inherit',
    color: '#67768a',
  },
} as const;

export default App;
