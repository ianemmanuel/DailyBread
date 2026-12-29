import type { SelectionQuote } from "@repo/types/customer-app"

/*
 * What the meal page does with an answer from `POST /selection-quotes`. Pure;
 * checked by `scripts/check-meal-selection.ts`.
 *
 * `agreed` is the price the customer has been shown and not objected to: its key
 * goes back with the next question, and only the server says whether the same
 * selection still costs that. A changed price replaces it when the customer says
 * so, never by itself.
 */
export interface QuoteState {
  agreed : SelectionQuote | null
  /** The same selection at another price, waiting for the customer. */
  changed: SelectionQuote | null
}

export const NO_QUOTE: QuoteState = { agreed: null, changed: null }

/**
 * `pageListMinor` is the price printed on the page: the first quote of a page that
 * has been open for a while may already differ from it, and that is a changed
 * price too.
 */
export function receiveQuote(state: QuoteState, quote: SelectionQuote, pageListMinor: number): QuoteState {
  if (!state.agreed) {
    const list = quote.lines[0]?.listMinor
    return list !== undefined && list !== pageListMinor ? { agreed: null, changed: quote } : { agreed: quote, changed: null }
  }
  if (quote.review === "PRICE_CHANGED") {
    // Nothing priced is not a new price: the problems say what is wrong.
    return quote.lines.length === 0 ? { agreed: quote, changed: null } : { agreed: state.agreed, changed: quote }
  }
  return { agreed: quote, changed: null }
}

export function acceptQuote(state: QuoteState): QuoteState {
  return { agreed: state.changed ?? state.agreed, changed: null }
}

/** Problems of a basket, not of this meal: said as a note, never as "unavailable". */
export const isNote = (code: string) => code === "BELOW_MINIMUM_ORDER"

/** What changed since the page was drawn, so the page should be read again. */
export const isStale = (code: string) =>
  code === "ITEM_NOT_SOLD_HERE" || code === "CHOICE_NOT_ON_ITEM" || code === "PART_NOT_OFFERED" ||
  code === "CHOICE_UNAVAILABLE" || code === "PART_UNAVAILABLE" || code === "ITEM_SOLD_OUT"
