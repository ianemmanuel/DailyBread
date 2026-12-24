import type { OutletProfile } from "@repo/types/admin-app"

/*
 * What the outlet tells customers in place of its merchant's profile, read only:
 * it is the merchant's to write, and an admin approves the outlet or sends it
 * back. These words are screened with the outlet's own, so a flag may be about them.
 */
const FIELDS = [
  ["displayName", "Public name"], ["tagline", "Tagline"], ["description", "Description"],
  ["publicEmail", "Public email"], ["publicPhone", "Public phone"],
] as const
const IMAGES = [["logoStorageKey", "Logo"], ["coverStorageKey", "Cover photo"]] as const

export function OutletProfileCard({ profile }: { profile: OutletProfile | null }) {
  const own  = profile ? FIELDS.filter(([k]) => profile.source[k] === "OUTLET") : []
  const pics = profile ? IMAGES.filter(([k]) => profile.source[k] === "OUTLET") : []
  const lists = profile
    ? ([["Cuisines", profile.overrides.cuisines], ["Business categories", profile.overrides.businessCategories]] as const).filter(([, c]) => c.length > 0)
    : []

  return (
    <div className="admin-card space-y-3">
      <h2 className="text-sm font-semibold text-foreground">Its own public profile</h2>
      {!profile
        ? <p className="text-xs text-warning">The profile could not be loaded. Reload the page to try again.</p>
        : own.length + pics.length + lists.length === 0
          ? <p className="text-xs text-muted-foreground">None: customers see the merchant&apos;s profile.</p>
          : (
            <dl className="space-y-2 text-xs">
              {own.map(([key, label]) => (
                <div key={key}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="whitespace-pre-line text-foreground">{profile.overrides[key]}</dd>
                  <dd className="text-muted-foreground">Merchant&apos;s: {profile.inherited[key] ?? "none"}</dd>
                </div>
              ))}
              {pics.map(([key, label]) => {
                const url = profile.images[profile.overrides[key] ?? ""]
                return (
                  <div key={key}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd>
                      {url
                        // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed URL
                        ? <img src={url} alt={`The outlet's own ${label.toLowerCase()}`} className="mt-1 max-h-24 rounded-xl border border-border" />
                        : <span className="text-warning">The image could not be loaded</span>}
                    </dd>
                  </div>
                )
              })}
              {lists.map(([label, choices]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-foreground">
                    {choices.map((c) => `${c.mode === "ADD" ? "Also" : "Not"} ${profile.names[c.id] ?? c.id}`).join(", ")}
                  </dd>
                </div>
              ))}
            </dl>
          )}
    </div>
  )
}
