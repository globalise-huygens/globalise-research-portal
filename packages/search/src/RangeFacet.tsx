import { useEffect, useMemo, useState, useDeferredValue, type CSSProperties } from 'react';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { Slider, SliderTrack, SliderThumb, Group, Button, NumberField, Input, Label } from 'react-aria-components';
import { useFacet } from '@knaw-huc/faceted-search-react';
import { cn, IconAdd, IconExpandSection, Tooltip } from '@globalise/design';
import { toYears } from './elasticsearch/facetFilters';
import type { RangeFacet as RangeFacetDefinition } from './fields/facets';
import rangeFacetItemsQueryOptions, { rangeFacetItemsQueryKey } from './queries/rangeFacetItemsQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { useLatestGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import Facet from './Facet';
import Histogram from './Histogram';
import classes from './RangeFacet.module.css';
import { useActiveIndex } from './utils/useActiveIndex';
import { showsWhereItGoes, useAddToSearch } from './utils/useAddToSearch';
import AddToSearchHint from './AddToSearchHint';

type RangeFacetProps = {
  facet: RangeFacetDefinition;
  // The key of the facet in the url
  stateKey: string;
};

/** A facet for a period in years: a histogram of the results per period, a slider and two years */
export default function RangeFacet(props: RangeFacetProps) {
  const activeIndex = useActiveIndex();
  const isFetching = useIsFetching({ queryKey: rangeFacetItemsQueryKey(activeIndex, props.facet.key) }) > 0;

  return (
    <Facet label={props.facet.label} isPending={isFetching}>
      <RangeSlider {...props}/>
    </Facet>
  );
}

// Until the first search can run, and for a query with an error, the facet is empty: a histogram
// of everything would be asked for and shown for a moment, or next to "not searched"
function RangeSlider(props: RangeFacetProps) {
  const searchState = useLatestGlobaliseSearchState();
  return searchState ? <RangeOfSearch {...props} searchState={searchState}/> : null;
}

function RangeOfSearch({ facet, stateKey, searchState }: RangeFacetProps & { searchState: GlobaliseSearchState }) {
  const activeIndex = useActiveIndex();
  const { data: terms } = useSuspenseQuery(rangeFacetItemsQueryOptions(activeIndex, facet.key, useDeferredValue(searchState)));

  const min = terms[0].start;
  const max = terms[terms.length - 1].end;

  const { values, setValues } = useFacet(stateKey, '');
  const [selected] = Array.isArray(values) ? values : [values];
  // The period that is filtered on, as the url has it: a link can have years outside the slider
  const period = useMemo(() => toYears(selected), [selected]);
  const addToSearch = useAddToSearch(stateKey);
  const [curMinMax, setCurMinMax] = useState<[number, number]>([min, max]);

  // The slider follows the selected period, also when its chip takes it away. It shows the part
  // of the period that it has
  useEffect(() => {
    const within = (year: number) => Math.min(Math.max(year, min), max);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurMinMax(period ? [within(period[0]), within(period[1])] : [min, max]);
  }, [period, min, max]);

  function select(from: number, to: number) {
    // An emptied field is no year
    if (!Number.isFinite(from) || !Number.isFinite(to)) {
      return;
    }
    const chosen: [number, number] = [Math.max(from, min), Math.min(to, max)];
    setCurMinMax(chosen);
    // All years is no filter: what has no date, or one outside these years, stays in the results
    setValues(chosen[0] === min && chosen[1] === max ? [] : `${chosen[0]}:${chosen[1]}`);
  }

  return (
    <>
      <Slider aria-label="Years" value={curMinMax} minValue={min} maxValue={max} step={1}
        // A year, not a number: 1605, not 1,605
        formatOptions={{ useGrouping: false }}
        onChange={setCurMinMax} onChangeEnd={([from, to]) => select(from, to)}>
        <Histogram terms={terms} curMinMax={curMinMax} onSelect={select}/>
        <RangeSliderTrack/>
        <RangeInputs min={min} max={max} curMinMax={curMinMax} onRangeChange={select}/>
      </Slider>

      {/* The years of the filter itself, not the part of them that the slider shows */}
      {facet.pill && period && period[0] <= period[1] && (
        <Tooltip label={<AddToSearchHint term={`${facet.pill}:${period[0]}-${period[1]}`}/>} placement="top" className={classes.addHint}>
          <Button className={classes.add} data-test="add-to-search" {...showsWhereItGoes}
            onPress={() => addToSearch(`${facet.pill}:${period[0]}-${period[1]}`)}>
            <IconAdd aria-hidden="true"/>Add {period[0]}–{period[1]} to the search
          </Button>
        </Tooltip>
      )}
    </>
  );
}

function RangeSliderTrack() {
  return (
    <SliderTrack className={classes.sliderTrack}>
      {({ state }) => <>
        <div className={classes.fill} style={{
          '--start': (state.getThumbPercent(0) * 100).toString() + '%',
          '--size': ((state.getThumbPercent(1) - state.getThumbPercent(0)) * 100).toString() + '%',
        } as CSSProperties}/>

        {['From year', 'To year'].map((label, idx) =>
          <SliderThumb key={label} index={idx} aria-label={label} className={classes.thumb}/>,
        )}
      </>}
    </SliderTrack>
  );
}

function RangeInputs({ min, max, curMinMax, onRangeChange }: {
  min: number;
  max: number;
  curMinMax: [number, number];
  onRangeChange: (min: number, max: number) => void;
}) {
  return (
    <Group className={classes.rangeInputs}>
      <NumberInputSlot label="From" min={min} max={curMinMax[1]}
        current={curMinMax[0]} onChange={(value) => onRangeChange(value, curMinMax[1])}/>
      <NumberInputSlot label="To" min={curMinMax[0]} max={max}
        current={curMinMax[1]} onChange={(value) => onRangeChange(curMinMax[0], value)}/>
    </Group>
  );
}

function NumberInputSlot({ label, min, max, current, onChange }: {
  label: string;
  min: number;
  max: number;
  current: number,
  onChange: (value: number) => void
}) {
  return (
    <NumberField className={classes.numberInputSlot} formatOptions={{ useGrouping: false }}
      minValue={min} maxValue={max} step={1} value={current} onChange={onChange}>
      <Label>{label}</Label>

      <Group className={classes.numberInput}>
        <Input className={classes.input}/>

        <div className={classes.stepperButtons}>
          <StepperButton isIncrement={true}/>
          <StepperButton isIncrement={false}/>
        </div>
      </Group>
    </NumberField>
  );
}

function StepperButton({ isIncrement }: { isIncrement: boolean }) {
  return (
    <Button slot={isIncrement ? 'increment' : 'decrement'}
      className={cn(classes.button, isIncrement && classes.increment)}>
      <IconExpandSection/>
    </Button>
  );
}
