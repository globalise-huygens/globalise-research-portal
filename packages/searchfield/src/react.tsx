import React, { type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { default as SF } from './SearchField';
import type SearchFieldConfig from './SearchFieldConfig';
import type { QueryEdit } from './queryEdits';

export type SearchFieldRef = {
  search: () => void;
  undo: () => void;
  redo: () => void;
  clear: () => void;
  focus: () => void;
  edit: (edit: QueryEdit) => void;
  replace: (range: { from: number; to: number }, text: string) => void;
  searchFor: (query: string) => void;
};

export type SearchFieldProps = {
  className?: string;
  ref: Ref<SearchFieldRef>;
} & Partial<SearchFieldConfig>;

/**
 * The search bar as a React component: it makes the editor (SearchField.ts) once, in its own
 * element, and hands its methods to the page through `ref`.
 */
export default function SearchField({ className, ref, ...config }: SearchFieldProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<SF>(null);

  // The editor is made with the config of the first render: its functions have to stay the same
  const configRef = useRef(config);
  useEffect(() => {
    configRef.current = config;
  });

  useEffect(() => {
    const el = elRef.current;
    if (!el) {return;}

    instanceRef.current = new SF(el, configRef.current);

    return () => {
      instanceRef.current?.destroy();
      instanceRef.current = null;
    };
  }, []);

  // Follow the query of the page, for example when the user goes back to an earlier search
  const query = config.query;
  useEffect(() => {
    if (query !== undefined) {
      instanceRef.current?.setQuery(query);
    }
  }, [query]);

  useImperativeHandle(ref, () => ({
    search: () => instanceRef.current?.search(),
    undo: () => instanceRef.current?.undo(),
    redo: () => instanceRef.current?.redo(),
    clear: () => instanceRef.current?.clear(),
    focus: () => instanceRef.current?.focus(),
    edit: (edit) => instanceRef.current?.edit(edit),
    replace: (range, text) => instanceRef.current?.replace(range, text),
    searchFor: (query) => instanceRef.current?.searchFor(query),
  }), []);

  return (
    <div className={className} ref={elRef}/>
  );
}
