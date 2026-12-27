/*
 * What a content check objected to. The checks themselves are the Go backend's
 * (platform/moderation); Express only delivers the notices about them.
 */

/** One thing the checks objected to. `field` is the input key; `match` is
 *  the specific offending token/phrase/brand when the check can surface it. */
export interface ModerationFlag {
  field  : string
  reason : ModerationReason
  match? : string
}

export type ModerationReason =
  | "INAPPROPRIATE_CONTENT"   // profanity / slur / obscenity
  | "POSSIBLE_IMPERSONATION"  // display name is confusingly close to a known brand
  | "DUPLICATE_DISPLAY_NAME"  // exact same public name as another merchant in-country
