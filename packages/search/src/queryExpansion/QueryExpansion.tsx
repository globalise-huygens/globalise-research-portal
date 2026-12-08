import { Fragment, useId, useRef, useState } from 'react';
import { Button, Dialog } from 'react-aria-components';
import { DialogTrigger, Popover } from 'react-aria-components/Popover';
import { Checkbox, ExpandCollapseIcon } from '@globalise/design';
import type { QueryExpansion, SourceExpansion } from './getQueryExpansionQueryOptions';
import { useTermSelection } from './TermSelectionProvider';
import Hint from '../Hint';
import classes from './QueryExpansion.module.css';

const explanation = 'Spelling variants and synonyms from kweepeer.globalise.nl, for the words you typed. '
  + 'Fields, wildcards and fuzzy words are not expanded.';

/**
 * At the end of the line under the search bar: whether the words of the query are also searched in their variants, of which
 * words and how many, and a list to untick variants in. The wording and what the list shows are
 * those of the prototype (`globalise-search-prototype/unified/proposal3`). The list opens under
 * this line, at its end: on the right, where the line is (Lodewijk, 8 December).
 */
export default function QueryExpansion() {
  const { queryExpansion, expandableTerms, variantsFailed, isExpanding, setIsExpanding, countSelected } = useTermSelection();
  const [isOpen, setIsOpen] = useState(false);
  // What the list of variants opens under: all of this line, not its button alone
  const lineRef = useRef<HTMLDivElement>(null);
  const explanationId = useId();

  // A query of pills only has no words to expand
  if (expandableTerms.length === 0) {
    return null;
  }
  // The line is there while the variants are looked up, so that what is under it does not move
  const isLoading = queryExpansion === undefined;
  const terms = Object.keys(queryExpansion?.terms ?? {});
  const hasVariants = isExpanding && terms.length > 0;

  return (
    <div className={classes.queryExpansion} ref={lineRef} data-test="query-expansion">
      {/* The explanation is the tooltip for a pointer, and the description for a screen reader */}
      <Hint label={explanation} placement="bottom start">
        <Checkbox className={classes.checkbox} isSelected={isExpanding} onChange={setIsExpanding}
          aria-describedby={explanationId}>
          Expand words
        </Checkbox>
        <span id={explanationId} hidden>{explanation}</span>
      </Hint>

      <p role="status" className={classes.summary}>
        {!isExpanding && 'Off: only the words as typed are searched.'}
        {isExpanding && isLoading && 'Looking up variants…'}
        {isExpanding && !isLoading && terms.length === 0 && (variantsFailed
          ? 'The expansion service could not be reached; the words are searched as typed.'
          : 'No variants found for these words.')}
        {hasVariants && (
          <>
            Also searching variants of{' '}
            {terms.map((term, at) => (
              <Fragment key={term}>
                {at > 0 && ', '}
                <strong>{term}</strong> <span className={classes.count}>+{countSelected(term).toLocaleString('en-US')}</span>
              </Fragment>
            ))}
          </>
        )}
      </p>

      {hasVariants && queryExpansion && (
        <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
          <Button className={classes.showVariants}>
            {isOpen ? 'Hide variants' : 'Show variants'}
            <ExpandCollapseIcon isExpanded={isOpen} className={classes.icon}/>
          </Button>

          <Popover triggerRef={lineRef} placement="bottom end" offset={8} className={classes.popover}>
            <Dialog aria-label="Variants of the words" className={classes.variants}>
              {terms.map((term) => <TermVariants key={term} term={term} sources={queryExpansion.terms[term]}/>)}
            </Dialog>
          </Popover>
        </DialogTrigger>
      )}
    </div>
  );
}

// The number of variants as it is read out: the number alone runs into the word before it
const toVariantsText = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'variant' : 'variants'}`;

// A word with its variants per method. All of it is shown at once: nothing to open first
function TermVariants({ term, sources }: { term: string; sources: SourceExpansion[] }) {
  const { termIsSelected, toggleTerm } = useTermSelection();
  const termState = termIsSelected(term);
  // Counted once each, also when two methods give the same variant
  const total = new Set(sources.flatMap((source) => source.expansions.map((variant) => variant.toLowerCase()))).size;

  return (
    <section className={classes.term} aria-label={term}>
      <Checkbox name={term} className={classes.checkbox} aria-label={`${term}, ${toVariantsText(total)}`}
        isSelected={termState === 'all'} isIndeterminate={termState === 'some'} onChange={() => toggleTerm(term)}>
        <strong>{term}</strong>
        <span className={classes.count}>{total.toLocaleString('en-US')}</span>
      </Checkbox>

      {sources.map((source) => <MethodVariants key={source.source_id} term={term} source={source}/>)}
    </section>
  );
}

function MethodVariants({ term, source }: { term: string; source: SourceExpansion }) {
  const { sourceIsSelected, toggleSource, isSelected, toggle } = useTermSelection();
  const sourceState = sourceIsSelected(term, source.source_id);

  return (
    <div className={classes.method}>
      <Checkbox name={`${term}_${source.source_id}`} className={classes.checkbox}
        aria-label={`${source.source_name}, ${toVariantsText(source.expansions.length)}`}
        isSelected={sourceState === 'all'} isIndeterminate={sourceState === 'some'}
        onChange={() => toggleSource(term, source.source_id)}>
        <span className={classes.methodName}>{source.source_name}</span>
        <span className={classes.count}>{source.expansions.length.toLocaleString('en-US')}</span>
      </Checkbox>

      <ul className={classes.variantList}>
        {source.expansions.map((variant) => (
          <li key={variant}>
            <Checkbox name={`${term}_${source.source_id}_${variant}`} className={classes.checkbox}
              isSelected={isSelected(term, source.source_id, variant)}
              onChange={() => toggle(term, source.source_id, variant)}>
              {variant}
            </Checkbox>
          </li>
        ))}
      </ul>
    </div>
  );
}
