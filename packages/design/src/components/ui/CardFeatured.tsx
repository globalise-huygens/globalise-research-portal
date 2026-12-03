import { cn } from '../../lib';
import * as React from 'react';
import { Button as AriaButton, Link as AriaLink } from 'react-aria-components';
import { IconArrowRight } from '../icons/IconArrowRight';
import { IconShowMore } from '../icons/IconShowMore';

export type CardFeaturedItem = {
  color: string;
  /** Short category label (e.g. "Collection"), will be displayed above the title */
  label: string;
  /** Title text — supports newlines via \n */
  title: string;
  /** Call-to-action link text */
  cta: string;
  /** URL the expanded card links to */
  href?: string;
  /** Optional background image for the expanded state */
  image?: React.ReactNode;
  /** When true, text on the expanded card will be white (for image/dark backgrounds) */
  darkBackground?: boolean;
};

export type CardFeaturedProps = {
  /** Array of featured items to display */
  items: CardFeaturedItem[];
  /** Which item is expanded by default (index) */
  defaultExpanded?: number;
} & React.HTMLAttributes<HTMLDivElement>;

const CardFeatured = React.forwardRef<HTMLDivElement, CardFeaturedProps>(
  ({ className, items, defaultExpanded = 0, ...props }, ref) => {
    const [expandedIndex, setExpandedIndex] = React.useState(defaultExpanded);

    return (
      <div ref={ref} className={cn('card-featured', className)} {...props}>
        {items.map((item, index) => {
          const isExpanded = index === expandedIndex;

          if (isExpanded) {
            const expandedContent = (
              <>
                {/* Background: image or solid color */}
                {item.image ? (
                  <>
                    {item.image}
                    <div className="overlay" />
                  </>
                ) : (
                  <div
                    className="solid"
                    style={{ backgroundColor: item.color }}
                  />
                )}

                {/* Content */}
                <div className="content">
                  <div className="copy">
                    <span
                      className="label"
                      data-on-dark={item.darkBackground ? 'true' : undefined}
                    >
                      {item.label}
                    </span>
                    <span
                      className="title"
                      data-on-dark={item.darkBackground ? 'true' : undefined}
                    >
                      {item.title}
                    </span>
                  </div>
                  <span
                    className="cta"
                    data-on-dark={item.darkBackground ? 'true' : undefined}
                  >
                    {item.cta}{' '}
                    <IconArrowRight
                      className="icon"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </>
            );

            if (item.href) {
              return (
                <AriaLink
                  key={index}
                  href={item.href}
                  className="expanded"
                >
                  {expandedContent}
                </AriaLink>
              );
            }

            return (
              <div key={index} className="expanded">
                {expandedContent}
              </div>
            );
          }

          return (
            <AriaButton
              key={index}
              className="collapsed"
              style={{ backgroundColor: item.color }}
              onPress={() => setExpandedIndex(index)}
              aria-label={`Expand ${item.label}: ${item.title.replace(/\n/g, ' ')}`}
            >
              <IconShowMore
                className="icon"
                aria-hidden="true"
              />
              <span className="title">
                {item.title.replace(/\n/g, ' ')}
              </span>
            </AriaButton>
          );
        })}
      </div>
    );
  },
);
CardFeatured.displayName = 'CardFeatured';

export { CardFeatured };
