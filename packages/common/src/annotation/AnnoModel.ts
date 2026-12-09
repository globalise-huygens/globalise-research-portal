import type {
  Annotation as IiifAnnotation,
  AnnotationPage as IiifAnnotationPage,
  AnnotationTarget as IiifAnnotationTarget,
  Body as IiifBody,
  TextPositionSelector,
} from '@iiif/parser/presentation-3/types';
import { EntityBody } from './EntityModel.ts';
import { EventBody } from './EventModel.ts';
import { Id } from './Id.ts';

export type CanvasAnnotationPage =
  | EmbeddedCanvasAnnotationPage
  | CanvasAnnotationPageReference;

export type EmbeddedCanvasAnnotationPage = Omit<IiifAnnotationPage, 'partOf' | 'items'> & {
  partOf?: PartOf;
  items: Annotation[];
};

export type CanvasAnnotationPageReference = {
  id: Id;
  type: 'AnnotationPage';
};

export const isEmbeddedAnnotationPage = (
  page: CanvasAnnotationPage,
): page is EmbeddedCanvasAnnotationPage => 'items' in page;

export type Annotation<BODY extends Body = Body> = Omit<IiifAnnotation, 'body' | 'target'> & {
  body: BODY[] | BODY;
  target: AnnotationTarget[];
};

export type AnnotationTarget = IiifAnnotationTarget | AnnotationResourceTarget;

type BlockWithLabel = {
  id: Id;
  textGranularity: 'block';
  source: {
    label: string;
  };
};

export type Body = IiifBody | BlockWithLabel | TextualBody | EntityBody | EventBody;

export const isBlockWithLabel = (toTest?: Body): toTest is BlockWithLabel => !!(toTest as BlockWithLabel)?.source.label;

export type TextualBody = {
  type: 'TextualBody';
  value: string;
  format?: string;
  language?: string;
  purpose: string;
};

export type SpecificResourceTarget = {
  type: 'SpecificResource';
  source: AnnotationResourceTarget;
  selector: Selector;
};
export type Selector = ValueSelector | TextPositionSelector;

export type ValueSelector = {
  type: string;
  value: string;
};

export type PartOf = {
  id: string;
  type: 'Canvas';
  height: number;
  width: number;
};

export type AnnotationResourceTarget = {
  id: string;
  type: 'Annotation';
};
