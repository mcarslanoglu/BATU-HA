// ============================================================
// BATU-HA | Section 4.5 case studies: number of low cells on the basin floor
// Same rule as the revised application: native DEM grid, unweighted reducers
// (a cell counts only if its centre lies inside the basin).
// Wadi El-Salwely: cells below 130 m; Kargi-Vezirkopru: cells below 170 m.
// Output: printed table + GEE_pixel_counts.csv (Drive/BATUHA_desktop)
// ============================================================
var misir = ee.FeatureCollection('projects/geeornek1/assets/MISIR');
var NAZF  = ee.FeatureCollection('projects/geeornek1/assets/NAZF');
var BASINS = [
  {name: 'Wadi_El_Salwely',      geom: misir.filter(ee.Filter.eq('name', 'b')).first().geometry(),               thr: 130},
  {name: 'NAFZ_KargiVezirkopru', geom: NAZF.filter(ee.Filter.eq('name', 'KARGI_VEZIRKOPRU')).first().geometry(), thr: 170}
];
var DEMS = [
  {id: 'SRTM',       img: 'USGS/SRTMGL1_003',                          band: 'elevation', coll: false},
  {id: 'COPERNICUS', img: 'COPERNICUS/DEM/GLO30',                      band: 'DEM',       coll: true},
  {id: 'ALOS',       img: 'JAXA/ALOS/AW3D30/V4_1',                     band: 'DSM',       coll: true},
  {id: 'NASADEM',    img: 'NASA/NASADEM_HGT/001',                      band: 'elevation', coll: false},
  {id: 'ASTER',      img: 'projects/sat-io/open-datasets/ASTER/GDEM',  band: 'b1',        coll: false}
];
var rows = [];
BASINS.forEach(function(b) {
  DEMS.forEach(function(d) {
    var dem, proj;
    if (d.coll) {
      var c = ee.ImageCollection(d.img).filterBounds(b.geom).select(d.band);
      dem = c.mosaic(); proj = c.first().projection();
    } else {
      dem = ee.Image(d.img).select(d.band); proj = dem.projection();
    }
    dem = dem.rename('e');
    var args = {geometry: b.geom, crs: proj, maxPixels: 1e13, tileScale: 4};
    var st = dem.reduceRegion(Object.assign({reducer: ee.Reducer.count().unweighted()
               .combine(ee.Reducer.min().unweighted(), '', true)}, args));
    var lo = dem.lt(b.thr).rename('low').reduceRegion(Object.assign({reducer: ee.Reducer.sum().unweighted()}, args));
    var r = {n: st.get('e_count'), min: st.get('e_min'), n_low: lo.get('low')};
    rows.push(ee.Feature(null, {basin: b.name, dem: d.id, threshold_m: b.thr}).set(r));
  });
});
var fc = ee.FeatureCollection(rows);
print(fc);
Export.table.toDrive({collection: fc, description: 'GEE_pixel_counts', folder: 'BATUHA_desktop',
  fileFormat: 'CSV', selectors: ['basin', 'dem', 'threshold_m', 'n', 'n_low', 'min']});
