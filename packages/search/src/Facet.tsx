import { type ReactNode, Suspense, useContext } from 'react';
import { ExpandCollapseIcon, Spinner, cn } from '@globalise/design';
import { Disclosure, DisclosurePanel, Button, DisclosureStateContext } from 'react-aria-components';
import RequestErrorBoundary from './RequestErrorBoundary';
import classes from './Facet.module.css';

export type FacetProps = {
  label: string;
  infoText?: string;
  startOpen?: boolean;
  allowToggle?: boolean;
  isPending?: boolean;
  children: ReactNode;
};

export default function Facet({ label, isPending = false, children }: FacetProps) {
  return (
    <Disclosure className={classes.facet} data-test="facet" data-facet={label} defaultExpanded>
      <FacetHeader label={label} isPending={isPending}/>

      <DisclosurePanel className={classes.body}>
        <div className={classes.content}>
          <RequestErrorBoundary message="This filter could not be loaded.">
            <Suspense>
              {children}
            </Suspense>
          </RequestErrorBoundary>
        </div>
      </DisclosurePanel>
    </Disclosure>
  );
}

function FacetHeader({ label, isPending }: { label: string, isPending: boolean }) {
  const { isExpanded } = useContext(DisclosureStateContext)!;

  return (
    <Button slot="trigger" aria-label={`${isExpanded ? 'Close' : 'Open'} ${label}`} className={classes.header}>
      <span className={classes.label}>
        {label}
        <Spinner className={cn(classes.spinner, isPending && classes.pending)}/>
      </span>

      <ExpandCollapseIcon isExpanded={isExpanded}/>
    </Button>
  );
}
