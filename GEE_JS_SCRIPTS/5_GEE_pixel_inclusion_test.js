// ============================================================
// BATU-HA | Item 8: pixel-inclusion test (script 5)
// Script 3 showed more cells than QGIS even on the native grid. Hypothesis: when a
// weighted reducer (mean) is combined with minMax/count, every pixel that touches the
// polygon enters with a fractional weight, so min/max also see edge pixels. QGIS uses
// pixel centres only. Here every reducer is unweighted.
// Original header of script 3 follows:
// Same 5 basins and SRTM GL1 as the desktop comparison. The app currently calls
// reduceRegion with scale: 30, which GEE evaluates on a 30 m grid in EPSG:4326
// that is not the native 1 arc-second SRTM grid. Here the native projection is
// passed (crs = srtm.projection(), no scale), so the cells are those of the
// GeoTIFFs used in QGIS. Output: GEE_native_grid_test.csv (Drive/BATUHA_desktop)
// ============================================================
// --- the five basins, taken from the same assets and names as GEE_Uygulama_Kodu.js
var Esmahanim = ee.FeatureCollection('projects/geeornek1/assets/Esmahanim');
var BabuFinal = ee.FeatureCollection('projects/geeornek1/assets/Babu_Final');
var misir     = ee.FeatureCollection('projects/geeornek1/assets/MISIR');
var NAZF      = ee.FeatureCollection('projects/geeornek1/assets/NAZF');
function pick(fc, name, label) {
  return ee.Feature(fc.filter(ee.Filter.eq('name', name)).first().geometry(), {Basin: label});
}
var NAME = 'Basin';
var fc = ee.FeatureCollection([
  pick(Esmahanim, '10',               'Esmahanim_10'),
  pick(BabuFinal, 'Kannankuzhi',      'Kannankuzhi_Kerala'),
  pick(misir,     'b',                'Wadi_El_Salwely'),
  pick(NAZF,      'KARGI_VEZIRKOPRU', 'NAFZ_KargiVezirkopru'),
  pick(NAZF,      'TOSYA_ILGAZ',      'NAFZ_TosyaIlgaz')
]);

// sequential, uncached timing of one reduceRegion request per job
var out = [];
function runJobs(jobs, exportName, done) {
  function next(i) {
    if (i >= jobs.length) {
      Export.table.toDrive({collection: ee.FeatureCollection(out.map(function(r){ return ee.Feature(null, r); })),
        description: exportName, folder: 'BATUHA_desktop', fileFormat: 'CSV', selectors: COLS});
      print('All runs finished. Start the task ' + exportName + ' in the Tasks tab.');
      return;
    }
    var j = jobs[i];
    var t0 = Date.now();
    j.image.set('nonce', Date.now() + '_' + Math.random())
      .reduceRegion(j.args).evaluate(function(res, err){
        var rec = j.meta; rec.seconds = (Date.now() - t0) / 1000; rec.error = err ? String(err) : '';
        rec.n = -1; rec.min = -9999; rec.max = -9999; rec.mean_w = -9999; rec.mean_u = -9999;
        rec.M1_w = -9999; rec.M1_u = -9999;
        if (res && res.elevation_count) {
          rec.n = res.elevation_count; rec.min = res.elevation_min; rec.max = res.elevation_max;
          rec.mean_w = res.elevation_mean; rec.mean_u = res.elevation_mean_u;
          rec.M1_w = (res.elevation_mean - res.elevation_min) / (res.elevation_max - res.elevation_min);
          rec.M1_u = (res.elevation_mean_u - res.elevation_min) / (res.elevation_max - res.elevation_min);
        }
        out.push(rec);
        print(rec);
        next(i + 1);
      });
  }
  next(0);
}
// minMax and count are unweighted (pixel centre inside the polygon, as in QGIS);
// mean is reported both area-weighted (GEE default, used by the app) and unweighted
var RED_W = ee.Reducer.minMax()                          // as in the app (mean weighted)
  .combine(ee.Reducer.mean(), '', true)
  .combine(ee.Reducer.mean().unweighted().setOutputs(['mean_u']), '', true)
  .combine(ee.Reducer.count(), '', true);
var RED_U = ee.Reducer.minMax().unweighted()                // every component unweighted
  .combine(ee.Reducer.mean().unweighted(), '', true)
  .combine(ee.Reducer.mean().unweighted().setOutputs(['mean_u']), '', true)
  .combine(ee.Reducer.count().unweighted(), '', true);

var COLS = ['basin','grid','seconds','n','min','max','mean_w','mean_u','M1_w','M1_u','error'];
var srtm = ee.Image('USGS/SRTMGL1_003').select('elevation');
var proj = srtm.projection();
var jobs = [];
['Esmahanim_10','Kannankuzhi_Kerala','Wadi_El_Salwely','NAFZ_KargiVezirkopru','NAFZ_TosyaIlgaz'].forEach(function(n){
  var g = fc.filter(ee.Filter.eq(NAME, n)).geometry();
  jobs.push({image: srtm, meta: {basin: n, grid: 'native_weighted'},
             args: {reducer: RED_W, geometry: g, crs: proj, maxPixels: 1e13, tileScale: 4}});
  jobs.push({image: srtm, meta: {basin: n, grid: 'native_unweighted'},
             args: {reducer: RED_U, geometry: g, crs: proj, maxPixels: 1e13, tileScale: 4}});
  jobs.push({image: srtm, meta: {basin: n, grid: 'scale30_unweighted'},
             args: {reducer: RED_U, geometry: g, scale: 30, maxPixels: 1e13, tileScale: 4}});
});
runJobs(jobs, 'GEE_pixel_inclusion_test');
