import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
  keymap,
} from '@codemirror/view';
import { entityTokenRegex, decodeEntityToken } from './entityToken';

import type { Extension } from '@codemirror/state';
import type { DecorationSet } from '@codemirror/view';
import type { AutocompleteConfig } from './SearchFieldConfig';
import type { EntityToken } from './entityToken';

type Range = { from: number; to: number };

export default function createEntitiesPlugin(config: AutocompleteConfig, classNames: {
  entity?: string;
  entityIcon?: string;
  entityCross?: string;
}): Extension {
  const onOpen = config.token?.onOpen;

  class EntityWidget extends WidgetType {
    private readonly entityToken: EntityToken;
    private readonly config: AutocompleteConfig;

    constructor(entity: EntityToken, config: AutocompleteConfig) {
      super();
      this.entityToken = entity;
      this.config = config;
    }

    eq(other: WidgetType) {
      return other instanceof EntityWidget && (
        this.entityToken.type === other.entityToken.type &&
                this.entityToken.id === other.entityToken.id &&
                this.entityToken.label === other.entityToken.label
      );
    }

    toDOM(view: EditorView) {
      const el = document.createElement('span');
      el.classList = `cm-entity ${classNames.entity ?? ''}`.trim();
      el.title = `${this.entityToken.type}: ${this.entityToken.label}`;

      if (this.config.token?.color) {
        const color = this.config.token.color(this.entityToken);
        if (color) {
          el.style.setProperty('--cm-entity-color', color);
        }
      }

      if (this.config.token?.icon) {
        const iconFromConfig = this.config.token.icon(this.entityToken);
        if (iconFromConfig) {
          const icon = iconFromConfig.cloneNode(true) as SVGElement;
          icon.classList = `cm-entity-icon ${classNames.entityIcon ?? ''}`.trim();
          icon.setAttribute('aria-hidden', 'true');
          el.append(icon);
        }
      }

      // The label is an element of its own, so that a label that is longer than the bar is cut off
      const label = document.createElement('span');
      label.classList = 'cm-entity-label';
      label.textContent = this.entityToken.label;

      const cross = document.createElement('span');
      cross.textContent = '✕';
      // For the pointer; a screen reader has the keyboard: Backspace
      cross.setAttribute('aria-hidden', 'true');
      cross.classList = `cm-entity-cross ${classNames.entityCross ?? ''}`.trim();
      cross.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        const range = findEntity(view, view.posAtDOM(el), 'from');
        if (range) {
          view.dispatch({ changes: { ...range, insert: '' } });
        }
        // As a click in the bar does: Enter then searches without the pill
        view.focus();
      });

      if (onOpen) {
        el.classList.add('cm-entity-opens');
        // The click is for the pill: the cursor stays where it is
        el.addEventListener('mousedown', (e) => e.preventDefault());
        el.addEventListener('click', () => open(view, findEntity(view, view.posAtDOM(el), 'from')));
      }

      el.append(label, cross);

      return el;
    }
  }

  const entityMatcher = new MatchDecorator({
    regexp: entityTokenRegex,
    decoration: (match) => {
      const entityToken = decodeEntityToken(match[0]);
      return entityToken ? Decoration.replace({ widget: new EntityWidget(entityToken, config) }) : null;
    },
  });

  const entitiesPlugin = ViewPlugin.fromClass(class {
    entities: DecorationSet;

    constructor(view: EditorView) {
      this.entities = entityMatcher.createDeco(view);
    }

    update(update: ViewUpdate) {
      this.entities = entityMatcher.updateDeco(update, this.entities);
    }
  }, {
    decorations: (instance) => instance.entities,
    // The text of a token is copied as it is, so that a copied query can be pasted back with its pills
    provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.entities ?? Decoration.none),
  });

  // The pill that starts or ends at a position. Two pills can touch: only one of them is meant
  function findEntity(view: EditorView, position: number, side: keyof Range): Range | undefined {
    let found: Range | undefined;
    view.plugin(entitiesPlugin)?.entities.between(position, position, (from, to) => {
      if ({ from, to }[side] === position) {
        found = { from, to };
      }
    });
    return found;
  }

  // Tells the page that a pill is opened, and where it is on the screen
  function open(view: EditorView, range: Range | undefined): boolean {
    const token = range && decodeEntityToken(view.state.sliceDoc(range.from, range.to));
    if (!range || !token || !onOpen) {return false;}

    onOpen({ token, ...range, left: view.coordsAtPos(range.from, 1)?.left ?? view.contentDOM.getBoundingClientRect().left });
    return true;
  }

  // Alt+↓, as it opens a list of choices elsewhere: the pill before the cursor, or else the one after it
  const openKey = keymap.of([{
    key: 'Alt-ArrowDown',
    run: (view) => {
      const { main } = view.state.selection;
      return main.empty && open(view, findEntity(view, main.head, 'to') ?? findEntity(view, main.head, 'from'));
    },
  }]);

  return onOpen ? [entitiesPlugin, openKey] : entitiesPlugin;
}
