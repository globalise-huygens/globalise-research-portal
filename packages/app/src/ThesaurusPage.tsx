import { useEffect } from 'react';
import { CardGlance } from '@globalise/design';
import { getPreferredLanguageValue } from '@globalise/common';
import { createObjectCardPath } from '@globalise/common/uri';
import {
  getConceptLabel,
  loadSchemes,
  useSchemes,
  type SkosConcept,
} from '@globalise/object-card';
import '@globalise/design/styles.css';
import './ThesaurusPage.css';

export function ThesaurusPage() {
  const { schemes, isLoading, isReady, error } = useSchemes();

  useEffect(() => {
    void loadSchemes();
  }, []);

  if (error) {
    return <main className="thesaurus-page">Error: {error}</main>;
  }
  if (isLoading || !isReady) {
    return <main className="thesaurus-page">Loading...</main>;
  }

  return (
    <main className="thesaurus-page">
      <header className="thesaurus-header">
        <h1>Thesaurus</h1>
      </header>
      <ul className="thesaurus-scheme-grid" aria-label="Concept schemes">
        {schemes.map((scheme, index) => {
          const definition = getSchemeDefinition(scheme);
          return (
            <li key={scheme.id}>
              <CardGlance
                href={createObjectCardPath(scheme.id) ?? scheme.id}
                heading={getConceptLabel(scheme)}
                subtitle=""
                description={
                  <span className="thesaurus-scheme-definition">
                    {definition}
                  </span>
                }
                cta="Explore the Concept Schema"
                color={schemeCardColors[index % schemeCardColors.length]}
                className="thesaurus-scheme-card"
              />
            </li>
          );
        })}
      </ul>
    </main>
  );
}

const schemeCardColors = ['parchment', 'turquoise', 'vermilion', 'mint'] as const;

function getSchemeDefinition(scheme: SkosConcept): string {
  const definition = scheme.definition?.find(({ '@language': language }) =>
    language.toLowerCase().startsWith('en'),
  ) ?? getPreferredLanguageValue(scheme.definition ?? []);
  return definition?.['@value'] ?? 'No definition available.';
}
