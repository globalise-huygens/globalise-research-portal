import { useEffect, useRef, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { url, type LinkedArtNode } from '@globalise/common';
import { entityResourceQueryOptions } from './RelationValueResolver.ts';
import {
  buildRecordHierarchy,
  containsRecord,
  uniqueRecords,
  type RecordHierarchyNode,
} from './RecordHierarchyModel.ts';

type RecordHierarchyProps = {
  records: LinkedArtNode[];
  focused?: string;
  renderRecord: (record: LinkedArtNode, defaultExpanded: boolean) => ReactNode;
};

export function RecordHierarchy({
  records,
  focused,
  renderRecord,
}: RecordHierarchyProps) {
  const unique = uniqueRecords(records);
  const uris = [...new Set(unique.flatMap((record) => {
    const uri = url(record);
    return uri ? [uri] : [];
  }))];
  const results = useQueries({
    queries: uris.map(entityResourceQueryOptions),
  });
  const resolved = new Map(uris.map((uri, index) => [uri, results[index].data]));
  const hierarchy = buildRecordHierarchy(
    unique.map((record) => resolved.get(url(record) ?? '') ?? record),
  );
  return (
    <>
      {results.some((result) => result.isFetching) && <p role="status">Loading record details…</p>}
      {results.some((result) => result.isError) && <p role="status">Some record details are unavailable.</p>}
      <ol className="person-status-list record-hierarchy">
        {hierarchy.map((node) => (
          <RecordNode
            key={node.key}
            node={node}
            focused={focused}
            renderRecord={renderRecord}
          />
        ))}
      </ol>
    </>
  );
}

function RecordNode({
  node,
  focused,
  renderRecord,
}: Omit<RecordHierarchyProps, 'records'> & { node: RecordHierarchyNode }) {
  const item = useRef<HTMLLIElement>(null);
  const isFocused = !!focused && node.record.id === focused;
  useEffect(() => {
    if (isFocused) {
      item.current?.scrollIntoView({ block: 'start' });
    }
  }, [isFocused]);
  return (
    <li ref={item}>
      {renderRecord(node.record, containsRecord(node, focused))}
      {!!node.children.length && (
        <ol className="nested-list">
          {node.children.map((child) => (
            <RecordNode
              key={child.key}
              node={child}
              focused={focused}
              renderRecord={renderRecord}
            />
          ))}
        </ol>
      )}
    </li>
  );
}
