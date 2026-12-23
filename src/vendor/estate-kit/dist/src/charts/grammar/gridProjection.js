/**
 * The grid projection, apart from geo.ts so that d3-geo's types stay out of the kit's published
 * declarations: a site that type checks the kit needs no @types/d3-geo. Used by AreaMap and
 * LocatorMap; not exported from the root.
 */
import { geoIdentity, geoTransverseMercator } from "d3-geo";
import { isGrid } from "./geo.js";
/**
 * The projection of every UK map (Tom's decision 1, 17 December 2026): British National Grid.
 * Geometry already in grid metres (the registry's) is drawn as it is, north up; longitude and
 * latitude are projected by the transverse Mercator the grid is built on (central meridian
 * 2° W, true origin 49° N) on the sphere, which differs from the grid's Airy ellipsoid by
 * far less than a pixel at any size the kit draws. Either way the projection is fitted to
 * the extent given, and its scale and translate follow the d3 contract the pair relies on.
 */
export function gridProjection(features, extent, fitTo = features) {
    const target = { type: "FeatureCollection", features: Array.isArray(fitTo) ? fitTo : [fitTo] };
    if (isGrid(features))
        return geoIdentity().reflectY(true).fitExtent(extent, target);
    return geoTransverseMercator().rotate([2, -49]).fitExtent(extent, target);
}
