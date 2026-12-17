//* Geometry shapes shared by the geography model (MarketplaceArea,
//* OperationalZone, restrictions) and its consumers. The legacy Zone and
//* MarketSignal types were removed with their tables in geography slice 12.

//* GeoJSON types (subset of RFC 7946)
export interface GeoJsonPolygon {
  type : "Polygon"
  coordinates: [number, number][][]
}

export interface GeoJsonMultiPolygon {
  type : "MultiPolygon"
  coordinates: [number, number][][][]
}

export interface BoundingBox {
  north: number
  south: number
  east : number
  west : number
}


export interface GeoPoint {
  latitude : number
  longitude: number
}


//* The merchant's coverage and placement, and the ERP's view of where an
//* outlet sits, are the Go backend's since geography slice 9: see
//* MerchantCoverage, MerchantPlacement (geography-evaluation.ts) and
//* OutletGeography (merchant.ts).
