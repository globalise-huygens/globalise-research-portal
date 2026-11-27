import { useEffect, useRef, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { url, type LinkedArtNode } from '@globalise/common';
import { entityResourceQueryOptions } from './RelationValueResolver.ts';
import {
  buildRecordHierarchy,
  containsRecord,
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
  const results = useQueries({
    queries: records.map((record) =>
      entityResourceQueryOptions(url(record) ?? ''),
    ),
  });
  if (results.some((result) => result.isPending)) {
    return null;
  }
  const hierarchy = buildRecordHierarchy(
    records.map((record, index) => results[index].data ?? record),
  );
  return (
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
      item.current?.scrollIntoView({ block: 'center' });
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
