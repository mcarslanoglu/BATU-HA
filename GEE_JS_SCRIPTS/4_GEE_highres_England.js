// ============================================================
// BATU-HA | Item 9: what is lost at 30 m? Test with a real high-resolution DEM
// DEM: Environment Agency LIDAR Composite DTM 2022, 1 m, bare earth
//      ee.Image('UK/EA/ENGLAND_1M_TERRAIN/2022'), band 'dtm', ~99% of England
// Basins: HydroSHEDS level-10 basins (WWF/HydroSHEDS/v1/Basins/hybas_10)
//      containing three upland points (fixed footprints, as in the paper)
// For each basin: DTM at 1 m (native), DTM block-averaged to 5, 10 and 30 m,
//      SRTM GL1 and Copernicus GLO-30 on their native grids.
// All statistics are computed inside one batch export task (no 5-min interactive limit,
// no dependence on the browser staying open). Timing is not measured here; see script 1.
// Output: GEE_highres_England.csv and England_basins.geojson (Drive/BATUHA_desktop)
// ============================================================
var NAME = 'Basin';
var POINTS = [
  ['LakeDistrict', -3.15, 54.50],
  ['YorkshireDales', -2.25, 54.25],
  ['Dartmoor', -3.95, 50.58]
];
var hb = ee.FeatureCollection('WWF/HydroSHEDS/v1/Basins/hybas_10');
var fc = ee.FeatureCollection(POINTS.map(function(p){
  var f = hb.filterBounds(ee.Geometry.Point([p[1], p[2]])).first();
  return ee.Feature(f.geometry(), {Basin: p[0], HYBAS_ID: f.get('HYBAS_ID'), SUB_AREA: f.get('SUB_AREA')});
}));
print('basins (HYBAS_ID, SUB_AREA km2)', fc);
Map.addLayer(fc, {color: 'red'}, 'basins'); Map.centerObject(fc, 6);
Export.table.toDrive({collection: fc, description: 'England_basins', folder: 'BATUHA_desktop', fileFormat: 'GeoJSON'});

// minMax and count are unweighted (pixel centre inside the polygon, as in QGIS);
// mean is reported both area-weighted (GEE default, used by the app) and unweighted
var RED = ee.Reducer.minMax()
  .combine(ee.Reducer.mean(), '', true)
  .combine(ee.Reducer.mean().unweighted().setOutputs(['mean_u']), '', true)
  .combine(ee.Reducer.count(), '', true);

var dtm = ee.Image('UK/EA/ENGLAND_1M_TERRAIN/2022').select(['dtm'], ['elevation']);
var dtmProj = dtm.projection();
var srtm = ee.Image('USGS/SRTMGL1_003').select('elevation');

function row(img, g, args, meta, area) {
  args.reducer = RED; args.geometry = g; args.maxPixels = 1e13;   // plain JS object
  var r = img.reduceRegion(args);
  var mn = ee.Number(r.get('elevation_min')), mx = ee.Number(r.get('elevation_max'));
  var mw = ee.Number(r.get('elevation_mean')), mu = ee.Number(r.get('elevation_mean_u'));
  var n  = ee.Number(r.get('elevation_count'));
  var props = ee.Dictionary(meta).combine({
    n: n, min: mn, max: mx, mean_w: mw, mean_u: mu,
    M1_w: mw.subtract(mn).divide(mx.subtract(mn)),
    M1_u: mu.subtract(mn).divide(mx.subtract(mn)),
    // coverage only meaningful for the EA DTM rows (square metric cells)
    coverage: meta.dem === 'EA_DTM_1m' ? n.multiply(meta.cell_m * meta.cell_m).divide(area) : -1
  });
  return ee.Feature(null, props);
}

var rows = [];
POINTS.forEach(function(p){
  var n = p[0];
  var g = fc.filter(ee.Filter.eq(NAME, n)).geometry();
  var area = g.area(1);                                   // m2
  [1, 5, 10, 30].forEach(function(s){
    var img = s === 1 ? dtm :
      dtm.reduceResolution({reducer: ee.Reducer.mean(), maxPixels: 1024}).reproject({crs: dtmProj, scale: s});
    rows.push(row(img, g, {crs: dtmProj, scale: s, tileScale: 16},
                  {basin: n, dem: 'EA_DTM_1m', cell_m: s}, area));
  });
  rows.push(row(srtm, g, {crs: srtm.projection(), tileScale: 4},
                {basin: n, dem: 'SRTM_GL1', cell_m: 30}, area));
  var copC = ee.ImageCollection('COPERNICUS/DEM/GLO30').filterBounds(g).select(['DEM'], ['elevation']);
  rows.push(row(copC.mosaic(), g, {crs: copC.first().projection(), tileScale: 4},
                {basin: n, dem: 'Copernicus_GLO30', cell_m: 30}, area));
});
Export.table.toDrive({collection: ee.FeatureCollection(rows), description: 'GEE_highres_England',
  folder: 'BATUHA_desktop', fileFormat: 'CSV',
  selectors: ['basin','dem','cell_m','n','coverage','min','max','mean_w','mean_u','M1_w','M1_u']});
print('Start both tasks in the Tasks tab: England_basins and GEE_highres_England.');
