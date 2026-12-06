import { ScrollRestoration } from "react-router-dom";

/**
 * The reader's place on each page they pass through.
 *
 * Going back used to put the reader at the top of the page they came from: the
 * browser does keep the place, but restores it before a page drawn on demand
 * has grown to its length, and a place three thousand pixels down a page that
 * is still short becomes the top. The router restores it instead, at the moment
 * the page is drawn, and the pages are drawn whole at once from data already
 * read in the visit.
 *
 * Going forward lands at the top of the new page, as following a link on any
 * site does. It did so before only by accident, because a card was short while
 * it loaded; a card already read in the visit is drawn at once and would have
 * opened at the place the reader had reached on the page before.
 *
 * A change the reader makes within a page, such as a filter written into the
 * address, keeps the place: those changes say so where they are made.
 */
export function ScrollMemory() {
  return <ScrollRestoration />;
}
