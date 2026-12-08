import * as React from 'react';
import { Link as AriaLink } from 'react-aria-components';
import { IconArrowRight } from '../icons';
import { cn } from '../../lib';

type CardArticleBaseProps = {
  /** Category label (e.g. "Article", "News") */
  label?: string;
  /** Link action text shown before the arrow */
  actionText?: string;
  /** Icon shown alongside the link action text */
  actionIcon?: React.ReactNode;
  /** Card title */
  title: string;
  /** Image element rendered at the top of the card */
  image?: React.ReactNode;
  className?: string;
};

export type CardArticleProps =
  | (CardArticleBaseProps & { href: string } & Omit<
    React.AnchorHTMLAttributes<HTMLAnchorElement>,
    'color'
  >)
  | (CardArticleBaseProps & {
    href?: never;
  } & React.HTMLAttributes<HTMLDivElement>);

const CardArticle = React.forwardRef<HTMLElement, CardArticleProps>(
  ({ className, label, actionText, actionIcon, title, image, ...props }, ref) => {
    const href = 'href' in props ? props.href : undefined;

    const content = (
      <>
        {image && <div className="card-article-image">{image}</div>}
        <div className="card-article-copy">
          {label && <span className="card-article-label">{label}</span>}
          <span className="card-article-title">{title}</span>
        </div>
        {actionText || actionIcon
          ? (
            <span className="card-article-action">
              {actionText && <span>{actionText}</span>}
              {actionIcon && (
                <span className="card-article-type-icon">{actionIcon}</span>
              )}
              <IconArrowRight className="card-article-icon" aria-hidden="true" />
            </span>
          )
          : <IconArrowRight className="card-article-icon" aria-hidden="true" />}
      </>
    );

    if (href) {
      return (
        <AriaLink
          href={href}
          ref={ref as React.RefObject<HTMLAnchorElement>}
          className={cn('card-article', className)}
        >
          {content}
        </AriaLink>
      );
    }

    return (
      <div
        ref={ref as React.RefObject<HTMLDivElement>}
        className={cn('card-article', className)}
        {...(props as React.HTMLAttributes<HTMLDivElement>)}
      >
        {content}
      </div>
    );
  },
);
CardArticle.displayName = 'CardArticle';

export { CardArticle };
