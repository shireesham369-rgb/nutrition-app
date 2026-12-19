import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../shared/cx.ts';
import styles from './Card.module.css';

/**
 * Paddings of the white panels on the approved frames (top right bottom left):
 *   panel   16 20 16 20  Portion, Log to, Tags, Logging, Protein trend
 *   rows    16 20  8 20  Nutrition, Meal total, More nutrients, Other nutrients (rows bring their own padding)
 *   meal    12 12  4 20  Meal · Breakfast and the other meal cards
 *   list     4 12  4 20  Recent foods
 *   summary 16 12  8 20  Day summary
 *   form    16 16  8 20  Create meal · Foods
 */
export type CardPadding = 'panel' | 'rows' | 'meal' | 'list' | 'summary' | 'form';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  padding?: CardPadding;
  /** Gap between children: 0, 4, 8 or 12 (as on the frames). */
  gap?: 0 | 4 | 8 | 12;
  /** card (white) or focus (the apricot "Today after adding" panel). */
  tone?: 'card' | 'focus';
  as?: 'section' | 'div' | 'article';
  children: ReactNode;
}

/** The white 24 px-radius panel repeated across the approved frames (Figma frames, not a component). */
export function Card({ padding = 'panel', gap = 8, tone = 'card', as: Tag = 'section', className, children, ...rest }: CardProps) {
  return (
    <Tag {...rest} className={cx(styles.card, styles[padding], styles[`gap${gap}`], styles[tone], className)}>
      {children}
    </Tag>
  );
}
