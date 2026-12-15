"use client"

import { useEffect, useRef, useState } from "react"
import mapboxgl from "mapbox-gl"
import MapboxDraw from "@mapbox/mapbox-gl-draw"
import "mapbox-gl/dist/mapbox-gl.css"
import "@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css"
import type { MarketplaceAreaBoundary, MarketplaceAreaState } from "@repo/types/admin-app"

/*
 * The marketplace area map (adapted from CityGeographyWorkspace). Read-only
 * unless `editing`: then Mapbox Draw holds the draft polygons (its polygon
 * and trash controls are shown) and every change is reported through
 * onDraftChange. Other areas in the admin's scope are drawn as context so an
 * overlap is visible before saving; the backend is still the judge
 * (AREA_OVERLAP, including areas the admin cannot see).
 */

export interface ContextArea {
  id        : string
  name      : string
  state     : MarketplaceAreaState
  boundaries: MarketplaceAreaBoundary | null
}

/** A restriction drawn over the map (slice 7): its state colours it. */
export interface RestrictionLayerItem {
  id      : string
  name    : string
  state   : "SCHEDULED" | "ACTIVE" | "EXPIRED" | "LIFTED"
  geometry: MarketplaceAreaBoundary | null
}

interface Props {
  context       : ContextArea[]
  /** The restriction layer: red while active, amber while scheduled, grey once over. */
  restrictions? : RestrictionLayerItem[]
  onSelectRestriction?: (id: string) => void
  current?      : MarketplaceAreaBoundary | null
  editing?      : boolean
  /** Pushed into Draw whenever draftVersion changes (start editing, an OSM preview). */
  draft?        : MarketplaceAreaBoundary | null
  draftVersion? : number
  onDraftChange?: (geom: MarketplaceAreaBoundary | null) => void
  onSelectArea? : (id: string) => void
  /** Point mode (location check, slice 8): any click on the map reports its point. */
  onPickPoint?  : (p: { latitude: number; longitude: number }) => void
  /** A pin at this point. */
  marker?       : { latitude: number; longitude: number } | null
  className?    : string
}

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN
const STYLE = "mapbox://styles/mapbox/light-v11"

function eachPosition(g: MarketplaceAreaBoundary, fn: (p: [number, number]) => void) {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates
  for (const poly of polys) for (const ring of poly) for (const p of ring) fn(p as [number, number])
}

function boundsOf(geoms: (MarketplaceAreaBoundary | null | undefined)[]): mapboxgl.LngLatBounds | null {
  const b = new mapboxgl.LngLatBounds()
  let any = false
  for (const g of geoms) if (g) eachPosition(g, (p) => { b.extend(p); any = true })
  return any ? b : null
}

function fc(features: { id?: string; props?: Record<string, unknown>; geom: MarketplaceAreaBoundary | null | undefined }[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: features.filter((f) => f.geom).map((f) => ({
      type: "Feature", id: f.id, properties: f.props ?? {}, geometry: f.geom as GeoJSON.Geometry,
    })),
  }
}

/** Draw's features as one boundary: one polygon stays a Polygon, several become a MultiPolygon. */
function collect(draw: MapboxDraw): MarketplaceAreaBoundary | null {
  const polys = draw.getAll().features
    .map((f) => f.geometry)
    .filter((g): g is GeoJSON.Polygon => g.type === "Polygon" && (g.coordinates[0]?.length ?? 0) >= 4)
  if (polys.length === 0) return null
  if (polys.length === 1) return { type: "Polygon", coordinates: polys[0]!.coordinates as [number, number][][] }
  return { type: "MultiPolygon", coordinates: polys.map((p) => p.coordinates as [number, number][][]) }
}

export function AreaMap(props: Props) {
  const { context, restrictions, current, editing = false, draft, draftVersion = 0, onDraftChange, onSelectArea, className } = props
  const onSelectRestrictionRef = useRef(props.onSelectRestriction)
  onSelectRestrictionRef.current = props.onSelectRestriction
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const drawRef = useRef<MapboxDraw | null>(null)
  const [ready, setReady] = useState(false)
  const onDraftRef = useRef(onDraftChange)
  onDraftRef.current = onDraftChange
  const onSelectRef = useRef(onSelectArea)
  onSelectRef.current = onSelectArea
  const onPickRef = useRef(props.onPickPoint)
  onPickRef.current = props.onPickPoint
  const markerRef = useRef<mapboxgl.Marker | null>(null)

  // Init once.
  useEffect(() => {
    if (!TOKEN || !containerRef.current || mapRef.current) return
    mapboxgl.accessToken = TOKEN
    const map = new mapboxgl.Map({
      container: containerRef.current, style: STYLE, center: [20, 5], zoom: 2, attributionControl: false,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right")
    map.addControl(new mapboxgl.AttributionControl({ compact: true }))
    drawRef.current = new MapboxDraw({ displayControlsDefault: false, controls: { polygon: true, trash: true } })

    map.on("load", () => {
      map.addSource("context", { type: "geojson", data: fc([]) })
      map.addSource("current", { type: "geojson", data: fc([]) })
      map.addSource("restrictions", { type: "geojson", data: fc([]) })
      map.addLayer({ id: "context-fill", type: "fill", source: "context",
        paint: { "fill-color": ["match", ["get", "state"], "AUTHORIZED", "#0d9488", "#94a3b8"], "fill-opacity": 0.15 } })
      map.addLayer({ id: "context-line", type: "line", source: "context",
        paint: { "line-color": ["match", ["get", "state"], "AUTHORIZED", "#0f766e", "#64748b"], "line-width": 1.5 } })
      map.addLayer({ id: "context-label", type: "symbol", source: "context",
        layout: { "text-field": ["get", "name"], "text-size": 12, "text-font": ["Open Sans Regular", "Arial Unicode MS Regular"] },
        paint: { "text-color": "#0f172a", "text-halo-color": "#ffffff", "text-halo-width": 1.5 } })
      map.addLayer({ id: "restriction-fill", type: "fill", source: "restrictions",
        paint: { "fill-color": ["match", ["get", "state"], "ACTIVE", "#dc2626", "SCHEDULED", "#d97706", "#94a3b8"], "fill-opacity": 0.3 } })
      map.addLayer({ id: "restriction-line", type: "line", source: "restrictions",
        paint: { "line-color": ["match", ["get", "state"], "ACTIVE", "#b91c1c", "SCHEDULED", "#b45309", "#64748b"], "line-width": 2, "line-dasharray": [2, 1] } })
      map.addLayer({ id: "current-fill", type: "fill", source: "current", paint: { "fill-color": "#4f46e5", "fill-opacity": 0.15 } })
      map.addLayer({ id: "current-line", type: "line", source: "current", paint: { "line-color": "#4338ca", "line-width": 2.5 } })
      setReady(true)
    })
    map.on("click", "restriction-fill", (e) => {
      const id = e.features?.[0]?.properties?.["id"]
      if (typeof id === "string") onSelectRestrictionRef.current?.(id)
    })
    map.on("click", (e) => {
      onPickRef.current?.({ latitude: e.lngLat.lat, longitude: e.lngLat.lng })
    })
    map.on("click", "context-fill", (e) => {
      const id = e.features?.[0]?.properties?.["id"]
      if (typeof id === "string") onSelectRef.current?.(id)
    })
    const report = () => { if (drawRef.current) onDraftRef.current?.(collect(drawRef.current)) }
    map.on("draw.create", report)
    map.on("draw.update", report)
    map.on("draw.delete", report)

    const ro = new ResizeObserver(() => mapRef.current?.resize())
    ro.observe(containerRef.current)
    return () => {
      ro.disconnect()
      markerRef.current = null
      map.remove()
      mapRef.current = null
      drawRef.current = null
    }
  }, [])

  // Data layers.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    ;(map.getSource("context") as mapboxgl.GeoJSONSource).setData(
      fc(context.map((a) => ({ id: a.id, props: { id: a.id, name: a.name, state: a.state }, geom: a.boundaries }))))
    ;(map.getSource("current") as mapboxgl.GeoJSONSource).setData(fc(editing ? [] : [{ geom: current }]))
    ;(map.getSource("restrictions") as mapboxgl.GeoJSONSource).setData(
      fc((restrictions ?? []).map((r) => ({ id: r.id, props: { id: r.id, name: r.name, state: r.state }, geom: r.geometry }))))
  }, [context, restrictions, current, editing, ready])

  // The pin.
  const markerLat = props.marker?.latitude
  const markerLng = props.marker?.longitude
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (markerLat === undefined || markerLng === undefined) {
      markerRef.current?.remove()
      markerRef.current = null
      return
    }
    if (!markerRef.current) markerRef.current = new mapboxgl.Marker({ color: "#4338ca" })
    markerRef.current.setLngLat([markerLng, markerLat]).addTo(map)
  }, [markerLat, markerLng, ready])

  // Fit once the map is ready: the current shape, else every context area.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const b = boundsOf(current ? [current] : [...context.map((a) => a.boundaries), ...(restrictions ?? []).map((r) => r.geometry)])
    if (b) map.fitBounds(b, { padding: 48, duration: 0, maxZoom: 13 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first fit only
  }, [ready])

  // Editing: Draw on the map while editing, off otherwise.
  useEffect(() => {
    const map = mapRef.current
    const draw = drawRef.current
    if (!map || !draw || !ready) return
    const attached = map.hasControl(draw as unknown as mapboxgl.IControl)
    if (editing && !attached) map.addControl(draw as unknown as mapboxgl.IControl, "top-left")
    if (!editing && attached) map.removeControl(draw as unknown as mapboxgl.IControl)
  }, [editing, ready])

  // Push an external draft into Draw (start of editing, an OSM preview).
  useEffect(() => {
    const map = mapRef.current
    const draw = drawRef.current
    if (!map || !draw || !ready || !editing) return
    draw.deleteAll()
    if (draft) {
      const polys = draft.type === "Polygon" ? [draft.coordinates] : draft.coordinates
      for (const coordinates of polys) draw.add({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates } })
      const b = boundsOf([draft])
      if (b) map.fitBounds(b, { padding: 48, duration: 300, maxZoom: 14 })
    }
    onDraftRef.current?.(collect(draw))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- driven by draftVersion
  }, [draftVersion, editing, ready])

  if (!TOKEN) {
    return (
      <div className={`flex items-center justify-center rounded-lg border bg-muted/30 p-6 text-sm text-muted-foreground ${className ?? "h-[420px]"}`}>
        The map needs NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN.
      </div>
    )
  }
  return <div ref={containerRef} className={`overflow-hidden rounded-lg border ${className ?? "h-[420px]"}`} />
}

export default AreaMap
