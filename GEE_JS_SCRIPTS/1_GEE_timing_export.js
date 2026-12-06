// ============================================================
// BATU-HA  |  Madde 8-9: desktop comparison and timing
// 1) exports 5 basin boundaries (GeoJSON) and SRTM GL1 clips (GeoTIFF, native grid)
// 2) times the BATU-HA computation (M1 + 51 percentiles) at 30, 10 and 3 m
//    and exports all runs as GEE_timing_results.csv (Drive/BATUHA_desktop)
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
var SELECT = ['Esmahanim_10','Kannankuzhi_Kerala','Wadi_El_Salwely',
              'NAFZ_KargiVezirkopru','NAFZ_TosyaIlgaz'];
print('selected basins', fc.aggregate_array(NAME));
print('areas (km2)', fc.map(function(f){ return f.set('km2', f.geometry().area(1).divide(1e6)); })
                       .aggregate_array('km2'));

var srtm = ee.Image('USGS/SRTMGL1_003').select('elevation');
var tr = srtm.projection().getInfo().transform;     // native SRTM grid

// ---------- exports ----------
if (false) Export.table.toDrive({collection: fc, description: 'basins5', fileFormat: 'GeoJSON',
                      folder: 'BATUHA_desktop'});
if (false) SELECT.forEach(function(n){
  var g = fc.filter(ee.Filter.eq(NAME, n)).geometry();
  Export.image.toDrive({image: srtm, description: 'SRTM_' + n, folder: 'BATUHA_desktop',
    region: g.bounds().buffer(500), crs: 'EPSG:4326', crsTransform: tr,
    maxPixels: 1e10, fileFormat: 'GeoTIFF'});
});

// ---------- timing ----------
var pct = []; for (var p = 0; p <= 100; p += 2) pct.push(p);
var red = ee.Reducer.minMax().combine(ee.Reducer.mean(), '', true)
            .combine(ee.Reducer.count(), '', true)
            .combine(ee.Reducer.percentile(pct), '', true);
var jobs = [];
SELECT.forEach(function(n){ [30, 10, 3].forEach(function(s){ [1,2,3].forEach(function(r){
  jobs.push({name: n, scale: s, rep: r}); }); }); });
var out = [];
function next(i){
  if (i >= jobs.length) {
    // all runs finished: make a downloadable CSV table (Tasks tab -> RUN)
    var feats = out.map(function(r){
      return ee.Feature(null, {basin: r.basin, scale_m: r.scale, rep: r.rep, seconds: r.seconds,
        n_pixels: r.n === undefined ? -1 : r.n, min: r.min === undefined ? -9999 : r.min,
        max: r.max === undefined ? -9999 : r.max, mean: r.mean === undefined ? -9999 : r.mean,
        M1: r.M1 === undefined ? -9999 : r.M1, error: r.error ? String(r.error) : ''});
    });
    Export.table.toDrive({collection: ee.FeatureCollection(feats), description: 'GEE_timing_results_nocache',
      folder: 'BATUHA_desktop', fileFormat: 'CSV',
      selectors: ['basin','scale_m','rep','seconds','n_pixels','min','max','mean','M1','error']});
    print('All runs finished. Start the task GEE_timing_results in the Tasks tab to download the CSV.');
    return;
  }
  var j = jobs[i];
  var g = fc.filter(ee.Filter.eq(NAME, j.name)).geometry();
  var t0 = Date.now();
  // nonce: a metadata property that changes the request graph on every run,
  // so GEE cannot answer from its result cache (pixel values are unchanged)
  var img = srtm.set('nonce', Date.now() + '_' + Math.random());
  img.reduceRegion({reducer: red, geometry: g, scale: j.scale, maxPixels: 1e13, tileScale: 4})
    .evaluate(function(res, err){
      var dt = (Date.now() - t0) / 1000;
      var rec = {basin: j.name, scale: j.scale, rep: j.rep, seconds: dt, error: err || null};
      if (res) { rec.n = res.elevation_count; rec.min = res.elevation_min;
                 rec.max = res.elevation_max; rec.mean = res.elevation_mean;
                 rec.M1 = (res.elevation_mean - res.elevation_min) /
                          (res.elevation_max - res.elevation_min); }
      out.push(rec);
      print(j.name + ' | ' + j.scale + ' m | run ' + j.rep + ' | ' + dt.toFixed(1) + ' s' + (err ? ' | ERROR: ' + err : ''));
      next(i + 1);
    });
}
next(0);
