# Architecture

Globalise research portal is a web application to search and explore the transcribed [VOC archives](https://globalise.huygens.knaw.nl/). It contains a search page to search documents, a manifest viewer that shows scans and texts side by side, an 'object card' for metadata on persons, places and events, and a content section with editorial pages. The portal provides a user interface on top of data produced by the GLOBALISE project (HTR, NER, entity linking), served as IIIF, web annotations and Linked Art.

## Overview

```mermaid
flowchart LR
  subgraph browser [browser]
    direction TB
    search[Search]
    manifest[Manifest viewer]
    card[Object cards]
    content[Content pages]
  end
  subgraph server [node server]
    direction TB
    searchFn[search]
    autocomplete[autocomplete]
    hierarchy[hierarchyFacetItems]
    range[rangeFacetItems<br/>stub]
    highlight[highlightDocument]
    contentIndex[getContentIndex]
    contentPage[getContentPage]
    contentSearchIndex[getContentSearchIndex]
  end
  subgraph sources [data sources]
    direction TB
    kweepeer[Kweepeer<br/>query expansion]
    es[(Elasticsearch)]
    facets[(facets.json<br/>labels)]
    db[(SQLite<br/>offset mappings)]
    built[(built content)]
    ld[GLOBALISE linked data<br/>IIIF, annotations, Linked Art]
  end

  search --> searchFn
  search --> autocomplete
  search --> hierarchy
  search --> range
  search -.-> kweepeer
  manifest -->|hit highlights| highlight
  manifest -.-> ld
  card -.-> ld
  content --> contentIndex
  content --> contentPage
  content --> contentSearchIndex

  searchFn --> es
  autocomplete --> es
  hierarchy --> es
  hierarchy --> facets
  highlight --> es
  highlight --> db
  contentIndex --> built
  contentPage --> built
  contentSearchIndex --> built
```

_The portal is one react app with a node backend. Arrows show where each part fetches its data, solid through a server function, dotted with a direct fetch._

## Search page

The search page allows searching in documents with facets, fulltext search and a 'lucene-like' [custom query syntax](packages/searchfield/README.md#query-syntax). It consists of three parts: [`SearchField`](packages/search/src/SearchField.tsx#L28), [`Facets`](packages/search/src/Facets.tsx#L5) and [`Results`](packages/search/src/Results.tsx#L18). The SearchField is a CodeMirror editor that parses the query syntax with a [Lezer grammar](packages/searchfield/src/lucene/lucene.grammar), and suggests entities via autocomplete. Facets shows a [`HierarchyFacet`](packages/search/src/HierarchyFacet.tsx#L44) or [`RangeFacet`](packages/search/src/RangeFacet.tsx#L14) per facet of the active index. Query expansions from [kweepeer](packages/search/src/queryExpansion/getQueryExpansionQueryOptions.ts#L31) can add spelling variants to the query. The url is the single source of truth for search state: [`FacetedSearch`](packages/search/src/Search.tsx#L25) writes every change with [`toSearchState`](packages/search/src/url/searchUrlParams.ts#L8) and [`toSearchUrlParams`](packages/search/src/url/searchUrlParams.ts#L4).

## Manifest page

The manifest page displays the texts, scans and metadata of an inventory. It consists of three panes: [`MetadataPanel`](packages/metadata/src/MetadataPanel.tsx#L13), [`ManifestFacsimileViewer`](packages/manifest/src/facsimile/ManifestFacsimileViewer.tsx#L10) and [`ManifestTranscriptionViewer`](packages/manifest/src/transcription/ManifestTranscriptionViewer.tsx#L23). In the transcription viewer a user can use either the [`ManifestDiplomaticViewer`](packages/manifest/src/transcription/diplomatic/ManifestDiplomaticViewer.tsx#L34) rendering text in the original layout, the [`ManifestLineByLineViewer`](packages/manifest/src/transcription/normalized/ManifestLineByLineViewer.tsx#L22) rendering normalized text or the [`ManifestTranslationViewer`](packages/manifest/src/transcription/translation/ManifestTranslationViewer.tsx#L10) containing the generated translations. The [`useDocumentStore`](packages/common/src/document/DocumentStore.ts#L58) tracks state changes between these three panes. The manifest page reads several sharable url types, so it can display and highlight a clicked search snippet or a search hit by its index.

## Node backend

The backend is a node server built with Tanstack Start: [server.js](packages/app/server.js) serves the static client files with srvx and hands every other request to the tanstack start [entry](packages/app/src/server.ts), partially rendering the routes using ssr. With high traffic load, toobusy-js rejects server function calls with a 503.

- [`autocomplete`](packages/search/src/elasticsearch/autocomplete.server.ts#L29): suggests entities by label prefix, from elasticsearch
- [`getContentIndexServer`](packages/content/src/serve/getContentIndex.server.ts#L6): lists metadata of content pages, json asset
- [`getContentPageServer`](packages/content/src/serve/getContentPage.server.ts#L8): reads one content page by its slug, json asset
- [`getContentSearchIndexServer`](packages/content/src/serve/getContentSearchIndex.server.ts#L6): serves built minisearch content index, json asset
- [`hierarchyFacetItems`](packages/search/src/elasticsearch/hierarchyFacetItems.server.ts#L32): counts facet values, from elasticsearch and facets.json
- [`highlightDocument`](packages/search/src/elasticsearch/highlightDocument.server.ts#L31): locates hits in a document, from elasticsearch and sqlite
- [`rangeFacetItems`](packages/search/src/elasticsearch/rangeFacetItems.server.ts#L22): should count values per range, TODO
- [`search`](packages/search/src/elasticsearch/search.server.ts#L15): queries a page of search results with snippets, from elasticsearch

## Design

The [`design`](packages/design/README.md) package contains the design system: [react-aria-components](https://www.npmjs.com/package/react-aria-components) styled with plain css, design tokens as css variables in [`globals.css`](packages/design/src/styles/globals.css), and [Material Symbols](https://fonts.google.com/icons) icons. It only holds small reusable components, like buttons, popovers, tooltips and cards; feature specific components should be implemented in their own package. Each component has one kebab-case root class with its parts nested inside, and combines classes with `cn`. Styling should be nested and grouped per feature or component. Entities and annotations share one colour scheme in [`annotations.css`](packages/design/src/styles/annotations.css).

## Stack

- _general_: [typescript](https://www.npmjs.com/package/typescript) monorepo with [react](https://www.npmjs.com/package/react), [zustand](https://www.npmjs.com/package/zustand), [tanstack start](https://www.npmjs.com/package/@tanstack/react-start) (ssr), [router](https://www.npmjs.com/package/@tanstack/react-router) and [query](https://www.npmjs.com/package/@tanstack/react-query)
- _search_: [@knaw-huc/faceted-search-react](https://www.npmjs.com/package/@knaw-huc/faceted-search-react), [elasticsearch](https://www.npmjs.com/package/@elastic/elasticsearch), [knaw-huc/annorepo](https://github.com/knaw-huc/annorepo), [knaw-huc/kweepeer](https://github.com/knaw-huc/kweepeer)
- _scans_: render facsimile with [@knaw-huc/osd-iiif-viewer](https://www.npmjs.com/package/@knaw-huc/osd-iiif-viewer) using the [iiif vault](https://www.npmjs.com/package/@iiif/helpers) and [openseadragon](https://www.npmjs.com/package/openseadragon)
- _texts_: segment, render and highlight annotations in the transcription viewers using [@knaw-huc/text-annotation-segmenter](https://www.npmjs.com/package/@knaw-huc/text-annotation-segmenter); render htr text on their original [Loghi](https://github.com/knaw-huc/loghi)-detected positions using [@knaw-huc/original-layout](https://www.npmjs.com/package/@knaw-huc/original-layout)
- _content_: content pages are built from markdown with [unified](https://www.npmjs.com/package/unified) and [remark](https://www.npmjs.com/package/remark)

## Used data formats

- [IIIF Presentation API](https://iiif.io/api/presentation/3.0/): manifests, canvases, ranges and annotation pages
- [IIIF Image API](https://iiif.io/api/image/3.0/): scan tiles for openseadragon
- [W3C Web Annotation](https://www.w3.org/TR/annotation-model/): words, lines, entities and events, served by annorepo
- [Linked Art](https://linked.art/model/): records of documents, persons, places and events
- [SKOS](https://www.w3.org/TR/skos-reference/): thesauri of concepts, e.g. place types and event categories
- [Markdown](https://commonmark.org/) with frontmatter: content pages and blog posts

## Glossary

- _manifest_: IIIF manifest of one archival inventory, listing its scans as canvases
- _inventory_: archival unit (volume) of the VOC archives, one manifest each
- _canvas_: one page or scan in a manifest, carrying its image and annotations
- _document_: logical text within an inventory (e.g. a letter), spanning canvases
- _annotation_: W3C web annotation from annorepo, e.g. a word, line, entity or event
- _htr text_: texts as recognized by Loghi in the scans, rendered by the viewers
- _normalized text_: htr text with line breaks and break markers resolved, indexed for search
- _entity_: person, place or other thing mentioned in the text
- _classified_: entity mention tagged with a category by NER, e.g. person or location
- _identified_: entity or event mention linked to a known record, shown in an object card
- _event_: annotation marking something that happened in the text, highlighted in viewers
- _object card_: page for one identified entity, event or concept, reached via its handle uri
- _handle uri_: persistent handle (hdl) uri, routed to a manifest viewer or an object card
- _facsimile view_: viewer showing the scan image with highlighted annotation regions
- _diplomatic view_: htr text laid out on the page as in the original scan
- _line-by-line_: viewer listing htr text lines next to cutouts of the scan
- _search hit_: matching fragment of normalized text, mapped to htr offsets for highlights
- _query expansion_: extra search terms suggested by kweepeer, e.g. spelling variants
- _content page_: static markdown page or blog post, built from the content submodule
- _annotation page_: IIIF collection of annotations of one type (e.g. words, entities) per canvas
- _range_: IIIF structure grouping canvases into a document, linking its record via seeAlso
- _text position selector_: start and end character offsets of an annotation in the htr text
- _segment_: piece of text between annotation boundaries, used to render nested highlights
- _highlight_: coloured marking of an entity, event or search hit in a viewer
- _preview card_: popover summarising an entity or event, linking to its object card
- _document store_: browser data store composed of slices, managing global manifest viewer state
- _concept_: SKOS concept from a thesaurus, e.g. a place type or event category
- _transcription mode_: choice between the diplomatic and normalized (line-by-line) text
- _reading toolbar_: toolbar of the text viewers, with the transcription mode toggle
- _query syntax_: simple lucene-like search syntax, translated into elasticsearch queries
- _hit navigation_: stepping through the search hits of a document in the manifest viewer
