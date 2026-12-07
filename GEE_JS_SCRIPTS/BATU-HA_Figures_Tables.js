// ═══════════════════════════════════════════════════════════════
// BATU-HA — FIGURES AND TABLES OF THE MANUSCRIPT
// ═══════════════════════════════════════════════════════════════
// Uses the same computation as the BATU-HA application (v25):
//   • every DEM on its NATIVE grid (crs = native projection, no scale)
//   • all reducers UNWEIGHTED (a cell counts if its centre lies inside the basin)
//   • min, max, mean, count and 51 percentiles in ONE reduceRegion call per DEM and basin
//   • optional depression filling with ee.Terrain.fillMinima (neighbourhood 50 px)
//
// Output (numbers refer to the revised manuscript):
//   Figure 4  HI (M1) of every basin for the five DEMs, with the published HI
//   Figure 5  hypsometric curves of each study area (SRTM GL1 by default), panels (a)–(h)
//   Figure 6  HI of the 51-point curve vs HI of the complete empirical curve, one panel per DEM
//   Figure 7  published vs computed HI, (a) M1 and (b) M2
//   Table 9   |M1 − M2| per DEM and basin, with global statistics
//   Table 10  M1 per DEM and basin (Appendix A: M1 and M2)
//   Table 11  inter-DEM consistency by region
//   Table 12  validation summary by publication and country
//   Table 13  HI statistics by geomorphological stage
//   plus per-basin elevation statistics and inter-DEM elevation spread
//   Test-case tables (moved from the application): published vs computed HI with ΔM1,
//     and Min, Max, Mean, Range and area per basin, for the DEM in TESTCASE_TABLE_DEM
//   Optional batch exports (moved from the application, Tasks tab → Run):
//     RUN_FULLCURVE_BATCH → BATU_HA_FullCurve_vs_51pt.csv (complete vs 51-point curve)
//     RUN_REVISION_BATCH  → BATU_HA_revision_batch.csv (raw, filled and complete-curve statistics;
//                            the data of Supplementary Tables S1 to S3)
//
// The code is ES5 (the Code Editor does not support ES6 syntax).
// ═══════════════════════════════════════════════════════════════

// ─── SETTINGS ──────────────────────────────────────────────────
var FILL_DEPRESSIONS      = false;  // true = all statistics from depression-filled DEMs (Section 4.7)
var FILL_NEIGHBORHOOD     = 50;     // pixels, as in the application
var FIGURE5_DEMS          = ['SRTM']; // DEMs for which Figure 5 curves are drawn; e.g. ['SRTM','COPERNICUS']
var RUN_VECTOR_COMPARISON = false;  // contour-band (vector) HI test; not used in the revised manuscript
var COMPUTE_FULL_CURVE    = true;   // HI of the complete empirical curve (1 m bins, all cells) for Figure 6; slower
var EXPORT_CSV            = false;  // true = also export all values as CSV (Tasks tab → Run)
var TESTCASE_TABLE_DEM    = 'SRTM'; // DEM of the test-case tables (published vs computed HI, elevation statistics)
var RUN_FULLCURVE_BATCH   = false;  // complete vs 51-point curve for every basin (printed for one DEM, exported always)
var FULLCURVE_BATCH_DEMS  = ['SRTM']; // e.g. ['SRTM','COPERNICUS','ALOS','NASADEM','ASTER']
var RUN_REVISION_BATCH    = false;  // export task BATU_HA_revision_batch (five DEMs, raw and filled)

// Figures: no size settings except the legend text size, which is set in each chart

// Chart heights in the console (the full-page view is not affected)
var CONSOLE_H4 = '1400px';  // Figure 4, basins on the vertical axis (47 basins)
var CONSOLE_H4H = '650px';  // Figure 4, basins on the horizontal axis
// Figure 4 layout: 'vertical' = basins on the vertical axis (horizontal bars),
// 'horizontal' = basins on the horizontal axis (vertical columns), 'both' = draw both
var FIGURE4_LAYOUT = 'both';
var CONSOLE_H5 = '600px';   // Figure 5
var CONSOLE_H6 = '550px';   // Figure 6
var CONSOLE_H7 = '700px';   // Figure 7

// Text sizes in Figures 6 and 7 (pixels). Google Charts draws text at a fixed pixel size,
// so text does not grow when the chart is enlarged in the full-page view.
// For the full-page view or a PNG export, raise FIG67_TEXT_SCALE (e.g. 1.6 or 2).
var FIG67_TEXT_SCALE  = 2.0;
var FIG67_TITLE_SIZE  = Math.round(20 * FIG67_TEXT_SCALE);
var FIG67_LEGEND_SIZE = Math.round(18 * FIG67_TEXT_SCALE);
var FIG67_AXIS_TITLE  = Math.round(18 * FIG67_TEXT_SCALE);
var FIG67_TICK_SIZE   = Math.round(16 * FIG67_TEXT_SCALE);
var FIG67_LABEL_SIZE  = Math.round(16 * FIG67_TEXT_SCALE);   // annotations in Figure 7

print('═══════════════════════════════════════════════════════════════');
print('BATU-HA — figures and tables of the manuscript');
print('Native grid, unweighted reducers' + (FILL_DEPRESSIONS ? ', DEPRESSIONS FILLED' : ', raw DEMs'));
print('═══════════════════════════════════════════════════════════════');

// ═══════════════════════════════════════════════════════════════
// BASIN GEOMETRIES (47 validation basins)
// ═══════════════════════════════════════════════════════════════
var hybas8 = ee.FeatureCollection('WWF/HydroSHEDS/v1/Basins/hybas_8');
var hybas9 = ee.FeatureCollection('WWF/HydroSHEDS/v1/Basins/hybas_9');

var Sainj   = hybas9.filter(ee.Filter.inList('HYBAS_ID', [4090712300, 4090710420, 4090710760])).union().first().geometry();
var Tirthan = hybas9.filter(ee.Filter.eq('HYBAS_ID', 4090712410)).first().geometry();
var Havran  = hybas8.filter(ee.Filter.eq('HYBAS_ID', 2080002950)).first().geometry();
var Wahig   = hybas8.filter(ee.Filter.eq('HYBAS_ID', 5080027250)).first().geometry();
var Loboc   = hybas8.filter(ee.Filter.eq('HYBAS_ID', 5080027200)).first().geometry();

var BabuFinal = ee.FeatureCollection('projects/geeornek1/assets/Babu_Final');
var Chalakudy    = BabuFinal.filter(ee.Filter.eq('name', 'Chalakudy')).first().geometry();
var Karapara     = BabuFinal.filter(ee.Filter.eq('name', 'Karapara')).first().geometry();
var kannankuzhi  = BabuFinal.filter(ee.Filter.eq('name', 'Kannankuzhi')).first().geometry();
var kuriarkutti  = BabuFinal.filter(ee.Filter.eq('name', 'Kuriarkutti')).first().geometry();
var Parambikolam = BabuFinal.filter(ee.Filter.eq('name', 'Parambikolam')).first().geometry();
var Sholaiar     = BabuFinal.filter(ee.Filter.eq('name', 'Sholaiar')).first().geometry();

var Esmahanim = ee.FeatureCollection('projects/geeornek1/assets/Esmahanim');
function esm(n) { return Esmahanim.filter(ee.Filter.eq('name', String(n))).first().geometry(); }

var NAZF = ee.FeatureCollection('projects/geeornek1/assets/NAZF');
function nafz(n) { return NAZF.filter(ee.Filter.eq('name', n)).first().geometry(); }

var misir = ee.FeatureCollection('projects/geeornek1/assets/MISIR');
var m1a = misir.filter(ee.Filter.eq('name', 'a')).first().geometry();
var m1b = misir.filter(ee.Filter.eq('name', 'b')).first().geometry();

var Grenada = ee.FeatureCollection('projects/geeornek1/assets/GRENADA_GEE');
function gr(n) { return Grenada.filter(ee.Filter.eq('name', n)).first().geometry(); }

// ═══════════════════════════════════════════════════════════════
// TEST CASES — same IDs, names and published values as the application
// category = stage reported in the source publication (Table 4)
// ═══════════════════════════════════════════════════════════════
var SARP = 'Sarp et al., 2011', AVCI = 'Avci, 2023', OZD = 'Ozdemir, 2007', SINGH = 'Singh et al., 2008',
    BABU = 'Babu et al., 2014', TORR = 'Torrefranca I. and Otadoy R.E, 2024', KHAT = 'Khattab et al., 2023',
    PP = 'Perez-Pena et al., 2009';

var testCases = [
  { id: 1,  name: '1. NAFZ Bolu',           shortName: 'NAFZ_Bolu',            region: nafz('BOLU'),             expectedHI: 0.36, category: 'Mature',      reference: SARP },
  { id: 2,  name: '2. NAFZ Seben',          shortName: 'NAFZ_Seben',           region: nafz('SEBEN'),            expectedHI: 0.43, category: 'Mature',      reference: SARP },
  { id: 3,  name: '3. NAFZ Yenicaga',       shortName: 'NAFZ_Yenicaga',        region: nafz('YENICAGA'),         expectedHI: 0.41, category: 'Mature',      reference: SARP },
  { id: 4,  name: '4. NAFZ Dortdivan',      shortName: 'NAFZ_Dortdivan',       region: nafz('DORTDIVAN'),        expectedHI: 0.32, category: 'Old',         reference: SARP },
  { id: 5,  name: '5. NAFZ Eskipazar',      shortName: 'NAFZ_Eskipazar',       region: nafz('ESKIPAZAR'),        expectedHI: 0.49, category: 'Mature',      reference: SARP },
  { id: 6,  name: '6. NAFZ Cerkes',         shortName: 'NAFZ_Cerkes',          region: nafz('CERKES'),           expectedHI: 0.40, category: 'Mature',      reference: SARP },
  { id: 7,  name: '7. NAFZ Ovacik',         shortName: 'NAFZ_Ovacik',          region: nafz('OVACIK'),           expectedHI: 0.44, category: 'Mature',      reference: SARP },
  { id: 8,  name: '8. NAFZ Arac',           shortName: 'NAFZ_Arac',            region: nafz('ARAC'),             expectedHI: 0.36, category: 'Mature',      reference: SARP },
  { id: 9,  name: '9. NAFZ TosyaIlgaz',     shortName: 'NAFZ_TosyaIlgaz',      region: nafz('TOSYA_ILGAZ'),      expectedHI: 0.43, category: 'Mature',      reference: SARP },
  { id: 10, name: '10. NAFZ Kastamonu',     shortName: 'NAFZ_Kastamonu',       region: nafz('KASTAMONU'),        expectedHI: 0.27, category: 'Old',         reference: SARP },
  { id: 11, name: '11. NAFZ Kayabasi',      shortName: 'NAFZ_Kayabasi',        region: nafz('KAYABASI'),         expectedHI: 0.56, category: 'Late Mature', reference: SARP },
  { id: 12, name: '12. NAFZ Boyabat',       shortName: 'NAFZ_Boyabat',         region: nafz('BOYABAT'),          expectedHI: 0.44, category: 'Mature',      reference: SARP },
  { id: 13, name: '13. NAFZ Sara',          shortName: 'NAFZ_Sara',            region: nafz('SARA'),             expectedHI: 0.44, category: 'Mature',      reference: SARP },
  { id: 14, name: '14. NAFZ KargiVezirkopru', shortName: 'NAFZ_KargiVezirkopru', region: nafz('KARGI_VEZIRKOPRU'), expectedHI: 0.37, category: 'Mature',     reference: SARP },

  { id: 15, name: '15. Sainj Watershed',    shortName: 'Sainj_India',          region: Sainj,   expectedHI: 0.51, category: 'Mature', reference: SINGH },
  { id: 16, name: '16. Tirthan Watershed',  shortName: 'Tirthan_India',        region: Tirthan, expectedHI: 0.44, category: 'Mature', reference: SINGH },

  // stage 'Old' as listed in Table 4 (the application leaves this category empty)
  { id: 17, name: '17. Havran river basin', shortName: 'Havran',               region: Havran,  expectedHI: 0.27, category: 'Old',    reference: OZD },

  { id: 18, name: '18. Esmahanim 1',  shortName: 'Esmahanim_1',  region: esm(1),  expectedHI: 0.40, category: 'Mature',      reference: AVCI },
  { id: 19, name: '19. Esmahanim 2',  shortName: 'Esmahanim_2',  region: esm(2),  expectedHI: 0.45, category: 'Mature',      reference: AVCI },
  { id: 20, name: '20. Esmahanim 3',  shortName: 'Esmahanim_3',  region: esm(3),  expectedHI: 0.41, category: 'Mature',      reference: AVCI },
  { id: 21, name: '21. Esmahanim 4',  shortName: 'Esmahanim_4',  region: esm(4),  expectedHI: 0.53, category: 'Mature',      reference: AVCI },
  { id: 22, name: '22. Esmahanim 5',  shortName: 'Esmahanim_5',  region: esm(5),  expectedHI: 0.44, category: 'Mature',      reference: AVCI },
  { id: 23, name: '23. Esmahanim 6',  shortName: 'Esmahanim_6',  region: esm(6),  expectedHI: 0.49, category: 'Mature',      reference: AVCI },
  { id: 24, name: '24. Esmahanim 7',  shortName: 'Esmahanim_7',  region: esm(7),  expectedHI: 0.44, category: 'Mature',      reference: AVCI },
  { id: 25, name: '25. Esmahanim 8',  shortName: 'Esmahanim_8',  region: esm(8),  expectedHI: 0.56, category: 'Late Mature', reference: AVCI },
  { id: 26, name: '26. Esmahanim 9',  shortName: 'Esmahanim_9',  region: esm(9),  expectedHI: 0.50, category: 'Mature',      reference: AVCI },
  { id: 27, name: '27. Esmahanim 10', shortName: 'Esmahanim_10', region: esm(10), expectedHI: 0.55, category: 'Late Mature', reference: AVCI },
  { id: 28, name: '28. Esmahanim 11', shortName: 'Esmahanim_11', region: esm(11), expectedHI: 0.51, category: 'Mature',      reference: AVCI },
  { id: 29, name: '29. Esmahanim 12', shortName: 'Esmahanim_12', region: esm(12), expectedHI: 0.50, category: 'Mature',      reference: AVCI },

  { id: 30, name: '30. Wahig-Inabanga',  shortName: 'Wahig_Inabanga', region: Wahig, expectedHI: 0.22, category: 'Old',    reference: TORR },
  { id: 31, name: '31. Loboc Watershed', shortName: 'Loboc',          region: Loboc, expectedHI: 0.37, category: 'Mature', reference: TORR },

  { id: 32, name: '32. Wadi Talat Hamdh', shortName: 'Wadi_Talat_Hamdh', region: m1a, expectedHI: 0.63, category: 'Late Youth', reference: KHAT },
  { id: 33, name: '33. Wadi El-Salwely',  shortName: 'Wadi_El_Salwely',  region: m1b, expectedHI: 0.23, category: 'Old',        reference: KHAT },

  { id: 34, name: '47. Abrucena River - N slope',   shortName: 'Abrucena_N_Spain',   region: gr('AbrucenaRiver'),   expectedHI: 0.40,   category: 'Mature',     reference: PP },
  { id: 35, name: '48. Hueneja River - N slope',    shortName: 'Hueneja_N_Spain',    region: gr('Hueneja'),         expectedHI: 0.32,   category: 'Old',        reference: PP },
  { id: 36, name: '49. Nacimiento River - N slope', shortName: 'Nacimiento_N_Spain', region: gr('Nacimiento'),      expectedHI: 0.35,   category: 'Mature',     reference: PP },
  { id: 37, name: '50. Santillana Creek - N slope', shortName: 'Santillana_N_Spain', region: gr('SantillanaCreek'), expectedHI: 0.47,   category: 'Late Youth', reference: PP },
  { id: 38, name: '51. Alcolea River - S slope',    shortName: 'Alcolea_S_Spain',    region: gr('Alcolea'),         expectedHI: 0.50,   category: 'Mature',     reference: PP },
  { id: 39, name: '52. Andarax River - S slope',    shortName: 'Andarax_S_Spain',    region: gr('AndaraxRiver'),    expectedHI: 0.51,   category: 'Mature',     reference: PP },
  { id: 40, name: '53. Chico River - S slope',      shortName: 'Chico_S_Spain',      region: gr('ChicoRiver'),      expectedHI: 0.50,   category: 'Mature',     reference: PP },
  { id: 41, name: '54. Tices Creek - S slope',      shortName: 'Tices_S_Spain',      region: gr('TicesCreek'),      expectedHI: 0.4607, category: 'Mature',     reference: PP },

  { id: 42, name: '34. Chalakudy Basin',        shortName: 'Chalakudy_Kerala',   region: Chalakudy,    expectedHI: 0.4824, category: 'Mature',   reference: BABU },
  { id: 43, name: '35. Karapara Sub-basin',     shortName: 'Karapara_Kerala',    region: Karapara,     expectedHI: 0.6160, category: 'Youthful', reference: BABU },
  { id: 44, name: '36. Kannankuzhi Sub-basin',  shortName: 'Kannankuzhi_Kerala', region: kannankuzhi,  expectedHI: 0.4377, category: 'Mature',   reference: BABU },
  { id: 45, name: '37. Kuriarkutti Sub-basin',  shortName: 'Kuriarkutti',        region: kuriarkutti,  expectedHI: 0.4824, category: 'Mature',   reference: BABU },
  { id: 46, name: '38. Parambikolam Sub-basin', shortName: 'Parambikolam',       region: Parambikolam, expectedHI: 0.4796, category: 'Mature',   reference: BABU },
  { id: 47, name: '39. Sholaiar Sub-basin',     shortName: 'Sholaiar',           region: Sholaiar,     expectedHI: 0.4388, category: 'Mature',   reference: BABU }
];

// ═══════════════════════════════════════════════════════════════
// DEM SOURCES — the five global DEMs (NED is US-only; no US basin in the validation set)
// ═══════════════════════════════════════════════════════════════
var demSources = [
  { id: 'SRTM',       name: 'SRTM GL1',         image: 'USGS/SRTMGL1_003',                         bandName: 'elevation', color: '#D32F2F' },
  { id: 'COPERNICUS', name: 'Copernicus GLO30', image: 'COPERNICUS/DEM/GLO30',                     bandName: 'DEM',       color: '#1976D2' },
  { id: 'ALOS',       name: 'ALOS World 3D',    image: 'JAXA/ALOS/AW3D30/V4_1',                    bandName: 'DSM',       color: '#388E3C' },
  { id: 'NASADEM',    name: 'NASADEM',          image: 'NASA/NASADEM_HGT/001',                     bandName: 'elevation', color: '#F57C00' },
  { id: 'ASTER',      name: 'ASTER GDEM v3',    image: 'projects/sat-io/open-datasets/ASTER/GDEM', bandName: 'b1',        color: '#9C27B0' }
];
var demIds = demSources.map(function(s) { return s.id; });
var demShort = { SRTM: 'SRTM ', COPERNICUS: 'COPE ', ALOS: 'ALOS ', NASADEM: 'NASA ', ASTER: 'ASTER' };

// ═══════════════════════════════════════════════════════════════
// COMPUTATION — identical to the application
// ═══════════════════════════════════════════════════════════════
function getDEM(src) {
  var dem;
  if (src.id === 'COPERNICUS' || src.id === 'ALOS') {
    dem = ee.ImageCollection(src.image).select(src.bandName).mosaic();
  } else {
    dem = ee.Image(src.image).select(src.bandName);
  }
  if (FILL_DEPRESSIONS) {
    // filled on the unclipped image, so that depressions at the basin edge are handled correctly
    dem = ee.Terrain.fillMinima(dem.round().toInt16(), null, FILL_NEIGHBORHOOD);
  }
  return dem.rename('elevation');
}

// native grid of each DEM (for tiled collections: the tile under the basin)
function nativeProj_(src, region) {
  if (src.id === 'COPERNICUS' || src.id === 'ALOS') {
    return ee.ImageCollection(src.image).filterBounds(region).first().select(src.bandName).projection();
  }
  return ee.Image(src.image).select(src.bandName).projection();
}

// cell-centre rule: every reducer unweighted
function hypsoStatsReducer_() {
  return ee.Reducer.minMax().unweighted()
    .combine({reducer2: ee.Reducer.mean().unweighted(), sharedInputs: true})
    .combine({reducer2: ee.Reducer.percentile(ee.List.sequence(0, 100, 2)).unweighted(), sharedInputs: true})
    .combine({reducer2: ee.Reducer.count().unweighted(), sharedInputs: true});
}

function computeSiteStats(dem, src, site) {
  return dem.clip(site.region).reduceRegion({
    reducer:    hypsoStatsReducer_(),
    geometry:   site.region,
    crs:        nativeProj_(src, site.region),
    maxPixels:  1e9,
    bestEffort: true
  });
}


// basin area (m²) as the sum of the cell areas on the native grid, as in the revision batch
function basinArea_(src, region) {
  return ee.Image.pixelArea().reduceRegion({
    reducer: ee.Reducer.sum(), geometry: region.region || region, crs: nativeProj_(src, region.region || region),
    maxPixels: 1e13, tileScale: 4
  }).get('area');
}

// HI of the complete empirical curve: fixed 1 m histogram of every cell (no bestEffort),
// as in the full-curve check of the application
var FC_LO = -500.5, FC_HI = 9000.5, FC_STEPS = 9501;
function fullCurveHI(dem, src, site) {
  var proj = nativeProj_(src, site.region);
  // a mosaic has no projection of its own; give it the native grid before the histogram pass
  var h = dem.setDefaultProjection(proj).clip(site.region).reduceRegion({
    reducer:   ee.Reducer.fixedHistogram(FC_LO, FC_HI, FC_STEPS).unweighted(),
    geometry:  site.region,
    crs:       proj,
    maxPixels: 1e13,
    tileScale: 4
  }).get('elevation');
  return ee.Algorithms.If(h, (function() {
    var a = ee.Array(h);
    var centers = a.slice(1, 0, 1).project([0]).add(0.5);
    var counts  = a.slice(1, 1, 2).project([0]);
    var N    = ee.Number(counts.reduce(ee.Reducer.sum(), [0]).get([0]));
    var nz   = counts.gt(0);
    var zmin = ee.Number(centers.mask(nz).reduce(ee.Reducer.min(), [0]).get([0]));
    var zmax = ee.Number(centers.mask(nz).reduce(ee.Reducer.max(), [0]).get([0]));
    return ee.Number(centers.subtract(zmin).multiply(counts).reduce(ee.Reducer.sum(), [0]).get([0]))
             .divide(N).divide(zmax.subtract(zmin));
  })(), null);
}

// M2: trapezoidal integral of the 51-point percentile curve
function hiFromPercentiles(perc, minV, maxV) {
  if (!perc || perc.length !== 51 || maxV === minV) return null;
  var area = 0;
  for (var i = 0; i < 50; i++) {
    var y1 = (perc[i] - minV) / (maxV - minV);
    var y2 = (perc[i + 1] - minV) / (maxV - minV);
    area += 0.5 * (y1 + y2) * 0.02;
  }
  return area;
}

// ─── formatting helpers ────────────────────────────────────────
var pad = function(str, length) { return ('                         ' + str).slice(-length); };
var padRight = function(str, length) { return (str + '                         ').slice(0, length); };
var fx = function(v, d) { return (v === null || v === undefined || isNaN(v)) ? '--' : (+v).toFixed(d); };
var mean = function(a) { return (!a || !a.length) ? null : a.reduce(function(s, v) { return s + v; }, 0) / a.length; };
var amax = function(a) { return (!a || !a.length) ? null : Math.max.apply(null, a); };
var amin = function(a) { return (!a || !a.length) ? null : Math.min.apply(null, a); };

var demCache = {};      // demCache[demId][siteId] = {min,max,mean,count,perc[]}
var hi = {};            // hi[siteId][demId] = {M1, M2}

// sequential processing of the DEMs (stays below the concurrent-aggregation limit)
function processDem(k) {
  if (k >= demSources.length) { reportAll(); return; }
  var src = demSources[k];
  print('▸ ' + src.name + ' ...');
  var dem = getDEM(src);
  var fc = ee.FeatureCollection(testCases.map(function(site) {
    var f = ee.Feature(null, computeSiteStats(dem, src, site)).set('__id', site.id);
    if (src.id === TESTCASE_TABLE_DEM) f = f.set('Area', basinArea_(src, site));   // basin area for the test-case table
    return COMPUTE_FULL_CURVE ? f.set('HI_full', fullCurveHI(dem, src, site)) : f;
  }));
  fc.evaluate(function(res, err) {
    demCache[src.id] = {};
    if (err || !res || !res.features) {
      print('  ✗ ' + src.name + ': ' + err);
      processDem(k + 1);
      return;
    }
    res.features.forEach(function(f) {
      var p = f.properties, id = p.__id;
      var mn = p.elevation_min, mx = p.elevation_max, me = p.elevation_mean;
      if (mn === null || mx === null || me === null || mn === undefined || mx === mn) { demCache[src.id][id] = null; return; }
      var perc = [];
      for (var q = 0; q <= 100; q += 2) perc.push(p['elevation_p' + q]);
      demCache[src.id][id] = {min: mn, max: mx, mean: me, count: p.elevation_count, perc: perc,
                              area: (p.Area === undefined || p.Area === null) ? null : p.Area};
      if (!hi[id]) hi[id] = {};
      hi[id][src.id] = { M1: (me - mn) / (mx - mn), M2: hiFromPercentiles(perc, mn, mx),
                         full: (p.HI_full === undefined) ? null : p.HI_full };
    });
    var nValid = Object.keys(demCache[src.id]).filter(function(id) { return demCache[src.id][id]; }).length;
    print('  ✓ ' + src.name + ': ' + nValid + ' of ' + testCases.length + ' basins with valid statistics');
    if (!COMPUTE_FULL_CURVE) { processDem(k + 1); return; }
    // basins whose complete-curve HI did not come back in the batch request are recomputed one by one,
    // so that a failure in one basin does not empty the whole DEM and its error message is shown
    var missing = testCases.filter(function(s) {
      var h = (hi[s.id] || {})[src.id];
      return h && (h.full === null || h.full === undefined);
    });
    if (!missing.length) {
      print('    complete curve: ' + nValid + ' of ' + nValid + ' basins');
      processDem(k + 1);
      return;
    }
    print('    complete curve missing for ' + missing.length + ' basins; recomputing basin by basin ...');
    fillMissingFull(src, dem, missing, 0, function() {
      var nFull = testCases.filter(function(s) {
        var h = (hi[s.id] || {})[src.id];
        return h && h.full !== null && h.full !== undefined;
      }).length;
      print('    complete curve: ' + nFull + ' of ' + nValid + ' basins');
      processDem(k + 1);
    });
  });
}

// one request per basin; prints the reason when a basin still has no complete-curve HI
function fillMissingFull(src, dem, list, i, done) {
  if (i >= list.length) { done(); return; }
  var site = list[i];
  ee.Dictionary({v: fullCurveHI(dem, src, site)}).evaluate(function(r, err) {
    if (err) {
      print('    ✗ ' + site.shortName + ' (' + src.name + '): ' + err);
    } else if (!r || r.v === null || r.v === undefined) {
      print('    ✗ ' + site.shortName + ' (' + src.name + '): empty histogram');
    } else {
      hi[site.id][src.id].full = r.v;
    }
    fillMissingFull(src, dem, list, i + 1, done);
  });
}

// ═══════════════════════════════════════════════════════════════
// FIGURES AND TABLES
// ═══════════════════════════════════════════════════════════════
// Figure 5 panels in the order of the manuscript
var figure5Panels = [
  { letter: '(a)', title: 'NAFZ Sub Basins (Türkiye)',                     ref: SARP },
  { letter: '(b)', title: 'Esmahanım Sub Basins (Türkiye)',                ref: AVCI },
  { letter: '(c)', title: 'Lesser Himalayan Sub Basins (India)',           ref: SINGH },
  { letter: '(d)', title: 'Sierra Nevada Sub Basins (Spain)',              ref: PP },
  { letter: '(e)', title: 'Red Sea Rift-Flank Wadis (Egypt-Saudi Arabia)', ref: KHAT },
  { letter: '(f)', title: 'Kerala Sub Basins (India)',                     ref: BABU },
  { letter: '(g)', title: 'Bohol Island Watersheds (Philippines)',         ref: TORR },
  { letter: '(h)', title: 'Havran Sub Basin (Türkiye)',                    ref: OZD }
];

// Table 11 regions (labels and order as in the manuscript)
var regions = [
  { country: 'Türkiye',                region: 'North Anatolian Fault Zone (NAFZ) Basins',  ref: SARP },
  { country: 'Türkiye',                region: 'Esmahanım Creek Basin (Western Black Sea)', ref: AVCI },
  { country: 'Türkiye',                region: 'Havran River Basin',                        ref: OZD },
  { country: 'India',                  region: 'Lesser Himalayan Basins',                   ref: SINGH },
  { country: 'India',                  region: 'Western Ghats Basins',                      ref: BABU },
  { country: 'Philippines',            region: 'Bohol Island Watersheds',                   ref: TORR },
  { country: 'Egypt and Saudi Arabia', region: 'Red Sea Rift',                              ref: KHAT },
  { country: 'Spain',                  region: 'Sierra Nevada (Spain)',                     ref: PP }
];

// Table 12 groups (labels and order as in the manuscript)
var pubs = [
  { pub: 'Sarp et al., 2011',                   country: 'Turkey',                 ref: SARP },
  { pub: 'Singh et al., 2008',                  country: 'India (Himalaya)',       ref: SINGH },
  { pub: 'Ozdemir, 2007',                       country: 'Turkey',                 ref: OZD },
  { pub: 'Avci, 2023',                          country: 'Turkey',                 ref: AVCI },
  { pub: 'Torrefranca I. and Otadoy R.E, 2024', country: 'Philippines',            ref: TORR },
  { pub: 'Khattab et al., 2023',                country: 'Egypt and Saudi Arabia', ref: KHAT },
  { pub: 'Perez-Pena et al., 2009',             country: 'Spain',                  ref: PP },
  { pub: 'Babu et al., 2014',                   country: 'India (Kerala)',         ref: BABU }
];

var sitesOf = function(ref) { return testCases.filter(function(s) { return s.reference === ref; }); };

function reportAll() {
  drawFigure4();
  drawFigure5();
  printTestCaseTables();
  printTable10();
  printTable9();
  printElevationStats();
  if (COMPUTE_FULL_CURVE) drawFigure6();
  drawFigure7();
  printCorrelationStats();
  printTable11();
  printTable13();
  printTable12();
  if (EXPORT_CSV) exportFigureData();
  print('✅ Done');
  if (RUN_VECTOR_COMPARISON) runVectorComparison();
  if (RUN_FULLCURVE_BATCH) runFullCurveBatch();
}

// ─── Figure 4: HI (M1) by basin for the five DEMs, with the published HI ─
// Grouped bars, one per DEM, basins in ID order; the published HI is drawn
// as black diamonds (a series with lineWidth 0). FIGURE4_LAYOUT selects the layout.
function figure4Data_() {
  var cols = [{id: 'basin', type: 'string', label: 'Basin'}];
  demSources.forEach(function(src, i) {
    cols.push({id: 'd' + i, type: 'number', label: src.name});
  });
  cols.push({id: 'pub', type: 'number', label: 'Published HI'});
  var rows = testCases.map(function(s) {
    var c = hi[s.id] || {};
    var cells = [{v: s.shortName.replace(/_/g, ' ')}];
    demSources.forEach(function(src) {
      var v = c[src.id] ? c[src.id].M1 : null;
      cells.push({v: (v === null || v === undefined || isNaN(v)) ? null : +v});
    });
    cells.push({v: +s.expectedHI});
    return {c: cells};
  });
  var series = {};
  demSources.forEach(function(src, i) { series[i] = {type: 'bars', color: src.color}; });
  series[demSources.length] = {type: 'line', lineWidth: 0, pointSize: 8, pointShape: 'diamond', color: '#000000'};
  return {table: {cols: cols, rows: rows}, series: series};
}

var FIG4_HI_AXIS = {title: 'Hypsometric integral (HI)', viewWindow: {min: 0, max: 0.7},
                    ticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7], gridlines: {color: '#dddddd'},
                    baselineColor: '#000000', titleTextStyle: {italic: false, bold: false}};

function drawFigure4() {
  print('');
  print('═══ FIGURE 4 — HI (M1) by basin for the five DEMs, with the published HI ═══');
  var d = figure4Data_();
  var title = FILL_DEPRESSIONS ? 'Depression-filled DEMs' : '';

  if (FIGURE4_LAYOUT === 'vertical' || FIGURE4_LAYOUT === 'both') {
    // basins on the vertical axis, horizontal bars
    var chartV = ui.Chart(d.table).setChartType('ComboChart').setOptions({
      title: title,
      orientation: 'vertical',
      seriesType: 'bars',
      series: d.series,
      bar: {groupWidth: '80%'},
      hAxis: FIG4_HI_AXIS,
      vAxis: {textStyle: {fontSize: 11}},
      legend: {position: 'top', maxLines: 2, textStyle: {fontSize: 14}},
      tooltip: {trigger: 'focus'}
    });
    chartV.style().set({stretch: 'horizontal', height: CONSOLE_H4});   // console view only
    print(chartV);
  }

  if (FIGURE4_LAYOUT === 'horizontal' || FIGURE4_LAYOUT === 'both') {
    // basins on the horizontal axis, vertical columns (fits a wide window or a landscape page)
    var chartH = ui.Chart(d.table).setChartType('ComboChart').setOptions({
      title: title,
      seriesType: 'bars',
      series: d.series,
      bar: {groupWidth: '80%'},
      vAxis: FIG4_HI_AXIS,
      hAxis: {slantedText: true, slantedTextAngle: 90, showTextEvery: 1, textStyle: {fontSize: 11}},
      chartArea: {left: '6%', top: '10%', width: '92%', height: '60%'},
      legend: {position: 'top', maxLines: 2, textStyle: {fontSize: 14}},
      tooltip: {trigger: 'focus'}
    });
    chartH.style().set({stretch: 'horizontal', height: CONSOLE_H4H});   // console view only
    print(chartH);
  }
}

// ─── Figure 5: hypsometric curves by study area ───────────────
function drawFigure5() {
  print('');
  print('═══ FIGURE 5 — hypsometric curves by study area ═══');
  var pal = ['#3366cc', '#dc3912', '#ff9900', '#109618', '#990099', '#0099c6', '#dd4477',
             '#66aa00', '#b82e2e', '#316395', '#994499', '#22aa99', '#aaaa11', '#6633cc'];
  var xLabels = [];
  for (var i = 0; i <= 100; i += 2) xLabels.push(i / 100);   // a/A from 0 to 1

  demSources.forEach(function(src) {
    if (FIGURE5_DEMS.indexOf(src.id) === -1) return;
    var cache = demCache[src.id] || {};
    figure5Panels.forEach(function(panel) {
      var sites = sitesOf(panel.ref).filter(function(s) { return cache[s.id]; });
      if (!sites.length) return;
      // percentile p (p = 0 lowest cell) lies at a/A = 1 − p/100
      var y = xLabels.map(function(x, r) {
        return sites.map(function(s) {
          var c = cache[s.id];
          return (c.perc[50 - r] - c.min) / (c.max - c.min);
        });
      });
      var chart = ui.Chart.array.values({array: y, axis: 0, xLabels: xLabels})
        .setSeriesNames(sites.map(function(s) { return s.shortName; }))
        .setChartType('LineChart')
        .setOptions({
          title: panel.letter + ' ' + panel.title + '  [' + src.name + ']',
          titleTextStyle: {bold: true},
          hAxis: {title: 'Relative area (a/A)', viewWindow: {min: 0, max: 1}, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1],
                  titleTextStyle: {italic: false, bold: true}},
          vAxis: {title: 'Relative height (h/H)', viewWindow: {min: 0, max: 1}, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1],
                  titleTextStyle: {italic: false, bold: true}},
          // ui.Chart.array.values draws no lines unless lineWidth is set (its default is a scatter chart)
          lineWidth: 2.5, pointSize: 0, curveType: 'function',
          colors: pal.slice(0, sites.length),
          // built-in legend (also shown in the full-page view and in PNG/SVG downloads)
          legend: {position: 'right', alignment: 'start', textStyle: {fontSize: 16, bold: true, color: '#222222'}}
        });
      chart.style().set({stretch: 'horizontal', height: CONSOLE_H5});   // console view only; the full-page view fills the window
      print(chart);
    });
  });
}

// ─── Test-case tables (formerly printed by the application) ───
// (1) published vs computed HI with ΔM1 = M1 − published HI
// (2) elevation statistics and basin area
// both for the DEM in TESTCASE_TABLE_DEM
function printTestCaseTables() {
  var d = TESTCASE_TABLE_DEM;
  var src = demSources.filter(function(x) { return x.id === d; })[0];
  var nm = src ? src.name : d;
  var sgn = function(v, k) { return (v === null || v === undefined || isNaN(v)) ? '--' : (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(k); };
  print('');
  print('═══ TEST CASES (1) — published vs computed HI, ' + nm + ' ═══');
  print('│ ID │ Basin                │ Reference                            │  Pub   │   M1   │   M2   │   ΔM1   │');
  testCases.forEach(function(s) {
    var h = (hi[s.id] || {})[d];
    print('│ ' + pad(s.id, 2) + ' │ ' + padRight(s.shortName, 20) + ' │ ' + padRight(s.reference, 36) + ' │ ' +
      pad(fx(s.expectedHI, 4), 6) + ' │ ' + pad(h ? fx(h.M1, 4) : '--', 6) + ' │ ' + pad(h ? fx(h.M2, 4) : '--', 6) + ' │ ' +
      pad(h ? sgn(h.M1 - s.expectedHI, 4) : '--', 7) + ' │');
  });
  print('');
  print('═══ TEST CASES (2) — elevation statistics per basin, ' + nm + ' ═══');
  print('│ ID │ Basin                │  Min (m) │  Max (m) │ Mean (m) │ Range (m) │ Area (km²) │');
  testCases.forEach(function(s) {
    var c = (demCache[d] || {})[s.id];
    if (!c) { print('│ ' + pad(s.id, 2) + ' │ ' + padRight(s.shortName, 20) + ' │ no data'); return; }
    print('│ ' + pad(s.id, 2) + ' │ ' + padRight(s.shortName, 20) + ' │ ' + pad(fx(c.min, 0), 8) + ' │ ' + pad(fx(c.max, 0), 8) + ' │ ' +
      pad(fx(c.mean, 0), 8) + ' │ ' + pad(fx(c.max - c.min, 0), 9) + ' │ ' + pad(c.area === null ? '--' : fx(c.area / 1e6, 2), 10) + ' │');
  });
}

// ─── Table 10 / Appendix A: M1 and M2 per DEM ─────────────────
function printTable10() {
  print('');
  print('═══ TABLE 10 / APPENDIX A — HI per DEM (M1 | M2) ═══');
  print('│ ID │ Basin                │ Pub  │ ' + demIds.map(function(d) { return padRight(demShort[d], 11); }).join(' │ ') + ' │');
  testCases.forEach(function(s) {
    var c = hi[s.id] || {};
    print('│ ' + pad(s.id, 2) + ' │ ' + padRight(s.shortName, 20) + ' │ ' + fx(s.expectedHI, 2) + ' │ ' +
      demIds.map(function(d) { return c[d] ? fx(c[d].M1, 3) + ' ' + fx(c[d].M2, 3) : '   --   -- '; }).join(' │ ') + ' │');
  });
}

// ─── Table 9: |M1 − M2| ───────────────────────────────────────
function printTable9() {
  print('');
  print('═══ TABLE 9 — |M1 − M2| per DEM and basin ═══');
  print('│ ID │ Basin                │ ' + demIds.map(function(d) { return demShort[d]; }).join(' │ ') + ' │');
  var all = [];
  testCases.forEach(function(s) {
    var c = hi[s.id] || {};
    var row = demIds.map(function(d) {
      if (!c[d] || c[d].M2 === null) return '  -- ';
      var v = Math.abs(c[d].M1 - c[d].M2); all.push(v); return fx(v, 3);
    });
    print('│ ' + pad(s.id, 2) + ' │ ' + padRight(s.shortName, 20) + ' │ ' + row.join(' │ ') + ' │');
  });
  var m = mean(all);
  var sd = Math.sqrt(mean(all.map(function(v) { return (v - m) * (v - m); })));
  print('n = ' + all.length + '  mean = ' + fx(m, 4) + '  sd = ' + fx(sd, 4) + '  min = ' + fx(amin(all), 4) + '  max = ' + fx(amax(all), 4));
}

// ─── elevation statistics and inter-DEM spread ────────────────
function printElevationStats() {
  print('');
  print('═══ ELEVATION STATISTICS per DEM and basin (m) ═══');
  print('│ ID │ Basin                │ DEM   │   Min │   Max │  Mean │ Relief │   Cells │');
  testCases.forEach(function(s) {
    var first = true;
    demIds.forEach(function(d) {
      var c = (demCache[d] || {})[s.id];
      if (!c) return;
      print('│ ' + (first ? pad(s.id, 2) : '  ') + ' │ ' + padRight(first ? s.shortName : '', 20) + ' │ ' + demShort[d] + ' │ ' +
        pad(Math.round(c.min), 5) + ' │ ' + pad(Math.round(c.max), 5) + ' │ ' + pad(Math.round(c.mean), 5) + ' │ ' +
        pad(Math.round(c.max - c.min), 6) + ' │ ' + pad(c.count, 7) + ' │');
      first = false;
    });
  });
  print('');
  print('═══ INTER-DEM ELEVATION SPREAD per basin (max − min across DEMs, m) ═══');
  print('│ ID │ Basin                │ ΔMin │ ΔMax │ ΔRelief │');
  testCases.forEach(function(s) {
    var mins = [], maxs = [], rel = [];
    demIds.forEach(function(d) {
      var c = (demCache[d] || {})[s.id];
      if (c) { mins.push(c.min); maxs.push(c.max); rel.push(c.max - c.min); }
    });
    if (!mins.length) return;
    print('│ ' + pad(s.id, 2) + ' │ ' + padRight(s.shortName, 20) + ' │ ' + pad(Math.round(amax(mins) - amin(mins)), 4) + ' │ ' +
      pad(Math.round(amax(maxs) - amin(maxs)), 4) + ' │ ' + pad(Math.round(amax(rel) - amin(rel)), 7) + ' │');
  });
}


// ─── helpers for publication-style scatter panels ─────────────
// Panels are LineCharts on a continuous x axis: points are series with lineWidth 0,
// reference lines are defined on every row, the ±0.10 band is an 'area' interval.
// No size settings: legends, labels and statistics are drawn by Google Charts inside the chart.
var AX_MIN = 0.15, AX_MAX = 0.70, AX_TICKS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7];

// hollow marker: white fill, coloured outline
function hollow(color, shape, rotation) {
  return 'point {shape-type: ' + shape + '; fill-color: #ffffff; stroke-color: ' + color + '; stroke-width: 1.6' +
         (rotation ? '; shape-rotation: ' + rotation : '') + '}';
}
function axisOpts(title) {
  return {title: title, viewWindow: {min: AX_MIN, max: AX_MAX}, ticks: AX_TICKS, gridlines: {color: '#ffffff'},
          baselineColor: '#000000', titleTextStyle: {italic: false, bold: false, fontSize: FIG67_AXIS_TITLE},
          textStyle: {fontSize: FIG67_TICK_SIZE}};
}
function ols(pts) {
  var n = pts.length, sx = 0, sy = 0, sxy = 0, sxx = 0;
  pts.forEach(function(p) { sx += p.x; sy += p.y; sxy += p.x * p.y; sxx += p.x * p.x; });
  var b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n, my = sy / n, ssr = 0, sst = 0;
  pts.forEach(function(p) { ssr += Math.pow(p.y - (a + b * p.x), 2); sst += Math.pow(p.y - my, 2); });
  return {a: a, b: b, r2: 1 - ssr / sst, n: n};
}

// ─── Figure 6: HI of the 51-point curve vs complete curve, one panel per DEM ─
function drawFigure6() {
  print('');
  print('═══ FIGURE 6 — HI of the 51-point percentile curve vs HI of the complete empirical curve ═══');
  demSources.forEach(function(src) {
    var pts = [];
    testCases.forEach(function(s) {
      var h = (hi[s.id] || {})[src.id];
      if (h && h.full !== null && h.full !== undefined && h.M2 !== null) pts.push({x: h.full, y: h.M2});
    });
    if (pts.length < 3) { print(src.name + ': not enough full-curve values'); return; }
    var f = ols(pts);
    var rmse = Math.sqrt(mean(pts.map(function(p) { return (p.y - p.x) * (p.y - p.x); })));   // relative to the 1:1 line
    var cols = [{id: 'x', type: 'number', label: 'HI, complete empirical curve'},
                {id: 'y', type: 'number', label: 'Basins'},
                {id: 'o', type: 'number', label: '1:1 line'},
                {id: 'f', type: 'number', label: 'OLS fit'}];
    var xs = pts.map(function(p) { return p; }).concat([{x: AX_MIN, y: null}, {x: AX_MAX, y: null}]);
    xs.sort(function(p, q) { return p.x - q.x; });
    var rows = xs.map(function(p) {
      return {c: [{v: p.x}, {v: p.y}, {v: p.x}, {v: f.a + f.b * p.x}]};
    });
    var chart = ui.Chart({cols: cols, rows: rows}).setChartType('LineChart').setOptions({
      title: src.name + '     y = ' + f.b.toFixed(4) + 'x ' + (f.a >= 0 ? '+ ' : '− ') + Math.abs(f.a).toFixed(4) +
             ',  R² = ' + f.r2.toFixed(5) + ',  RMSE = ' + rmse.toFixed(4) + ',  n = ' + f.n,
      fontSize: FIG67_TICK_SIZE, titleTextStyle: {bold: false, fontSize: FIG67_TITLE_SIZE},
      hAxis: axisOpts('HI, complete empirical curve'), vAxis: axisOpts('HI, 51-point percentile curve'),
      // no colour or size settings; pointSize/lineWidth 0 only switch points or lines on and off
      series: {0: {lineWidth: 0, pointSize: 7, visibleInLegend: false},
               1: {pointSize: 0, lineDashStyle: [4, 3]},
               2: {pointSize: 0}},
      legend: {position: 'bottom', textStyle: {fontSize: FIG67_LEGEND_SIZE}}, tooltip: {trigger: 'none'}
    });
    chart.style().set({stretch: 'horizontal', height: CONSOLE_H6});   // console view only
    print(chart);   // each DEM as a separate chart
  });
}

// ─── Figure 7: published vs computed HI, (a) M1 and (b) M2 as separate charts ─
function figure7Panel(method, title, withLegend) {
  var shapes = ['circle', 'square', 'triangle', 'diamond', 'triangle'];
  var rot    = [0, 0, 0, 0, 180];   // ASTER: downward triangle
  var cols = [{id: 'x', type: 'number', label: 'Published HI'}];
  demSources.forEach(function(s, i) {
    cols.push({id: 'd' + i, type: 'number', label: s.name});
    cols.push({id: 's' + i, type: 'string', role: 'style'});
  });
  cols.push({id: 'one', type: 'number', label: '1:1 line'});
  cols.push({id: 'lo', type: 'number', role: 'interval'});
  cols.push({id: 'hi', type: 'number', role: 'interval'});
  cols.push({id: 'up', type: 'number', label: '±0.10 tolerance'});
  cols.push({id: 'dn', type: 'number', label: '-0.10'});
  cols.push({id: 't', type: 'number', label: 'labels'});
  cols.push({id: 'ta', type: 'string', role: 'annotation'});
  var rows = [];
  var lineCells = function(x) { return [{v: x}, {v: x - 0.10}, {v: x + 0.10}, {v: x + 0.10}, {v: x - 0.10}]; };
  var noLabel = [{v: null}, {v: null}];
  testCases.forEach(function(s) {
    var c = hi[s.id] || {};
    var x = +s.expectedHI;
    var cells = [{v: x}];
    demSources.forEach(function(src, i) {
      var v = c[src.id] ? c[src.id][method] : null;
      var ok = !(v === null || v === undefined || isNaN(v));
      cells.push({v: ok ? +v : null});
      cells.push({v: ok ? hollow(src.color, shapes[i], rot[i]) : null});
    });
    rows.push({c: cells.concat(lineCells(x)).concat(noLabel)});
  });
  [0.10, 0.75].forEach(function(x) {
    var cells = [{v: x}];
    demSources.forEach(function() { cells.push({v: null}); cells.push({v: null}); });
    rows.push({c: cells.concat(lineCells(x)).concat(noLabel)});
  });
  // text labels drawn as annotations of an invisible series (centred on the given point)
  [{x: 0.23, y: 0.44, t: 'Wadi El-Salwely ↓'},
   {x: 0.53, y: 0.225, t: '↖ Kerala basins (Babu et al., 2014) ↗'}].forEach(function(L) {
    var cells = [{v: L.x}];
    demSources.forEach(function() { cells.push({v: null}); cells.push({v: null}); });
    rows.push({c: cells.concat(lineCells(L.x)).concat([{v: L.y}, {v: L.t}])});
  });
  rows.sort(function(p, q) { return p.c[0].v - q.c[0].v; });
  var series = {};
  demSources.forEach(function(s, i) { series[i] = {lineWidth: 0, pointSize: 7, color: s.color}; });
  series[5] = {pointSize: 0, color: '#000000'};
  series[6] = {pointSize: 0, color: '#8a8a8a', lineDashStyle: [5, 4]};
  series[7] = {pointSize: 0, color: '#8a8a8a', lineDashStyle: [5, 4], visibleInLegend: false};
  series[8] = {lineWidth: 0, pointSize: 0, color: '#ffffff', visibleInLegend: false, enableInteractivity: false};
  var chart = ui.Chart({cols: cols, rows: rows}).setChartType('LineChart').setOptions({
    title: title, fontSize: FIG67_TICK_SIZE, titleTextStyle: {bold: false, fontSize: FIG67_TITLE_SIZE},
    hAxis: axisOpts('Published HI'), vAxis: axisOpts('Computed HI'),
    series: series, intervals: {style: 'area', color: '#9e9e9e', fillOpacity: 0.15, lineWidth: 0},
    annotations: {stem: {length: 0, color: 'transparent'}, textStyle: {color: '#333333', auraColor: 'none', fontSize: FIG67_LABEL_SIZE}},
    legend: withLegend ? {position: 'top', maxLines: 3, textStyle: {fontSize: FIG67_LEGEND_SIZE}} : {position: 'none'},
    tooltip: {trigger: 'none'}
  });
  chart.style().set({stretch: 'horizontal', height: CONSOLE_H7});   // console view only
  return chart;
}
function drawFigure7() {
  print('');
  print('═══ FIGURE 7 — published vs computed HI ═══');
  print(figure7Panel('M1', '(a) M1, elevation–relief ratio', true));
  print(figure7Panel('M2', '(b) M2, integral of the 51-point curve', false));
}

function printCorrelationStats() {
  print('');
  print('Per-DEM statistics, published vs computed (n = ' + testCases.length + ')');
  print('│ DEM              │ Method │   R²   │  RMSE  │  MAE   │ within ±0.10 │');
  ['M1', 'M2'].forEach(function(m) {
    demSources.forEach(function(src) {
      var pts = [];
      testCases.forEach(function(s) {
        var c = (hi[s.id] || {})[src.id];
        if (c && c[m] !== null) pts.push({x: +s.expectedHI, y: c[m]});
      });
      var n = pts.length, sx = 0, sy = 0, sxy = 0, sxx = 0;
      pts.forEach(function(p) { sx += p.x; sy += p.y; sxy += p.x * p.y; sxx += p.x * p.x; });
      var b = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = (sy - b * sx) / n, my = sy / n;
      var ssr = 0, sst = 0;
      pts.forEach(function(p) { ssr += Math.pow(p.y - (a + b * p.x), 2); sst += Math.pow(p.y - my, 2); });
      var mae = mean(pts.map(function(p) { return Math.abs(p.y - p.x); }));
      var within = pts.filter(function(p) { return Math.abs(p.y - p.x) <= 0.10; }).length;
      print('│ ' + padRight(src.name, 16) + ' │   ' + m + '   │ ' + fx(1 - ssr / sst, 4) + ' │ ' + fx(Math.sqrt(ssr / n), 4) +
        ' │ ' + fx(mae, 4) + ' │ ' + pad(within + '/' + n, 12) + ' │');
    });
  });
}

// ─── Table 11: inter-DEM consistency by region ────────────────
function printTable11() {
  print('');
  print('═══ TABLE 11 — inter-DEM consistency by region (five global DEMs) ═══');
  print('│ Country                │ Region                                    │  n │ Mean HI │ Mean ΔHI │ Max ΔHI │ Mean Δmin │ Mean Δmax │ Mean Δrelief │');
  var P = {n: 0, m1: [], dhi: [], dmin: [], dmax: [], drel: []};
  regions.forEach(function(r) {
    var g = {n: 0, m1: [], dhi: [], dmin: [], dmax: [], drel: []};
    sitesOf(r.ref).forEach(function(s) {
      var v = [], mins = [], maxs = [], rel = [];
      demIds.forEach(function(d) {
        var h = (hi[s.id] || {})[d], c = (demCache[d] || {})[s.id];
        if (h) { v.push(h.M1); g.m1.push(h.M1); }
        if (c) { mins.push(c.min); maxs.push(c.max); rel.push(c.max - c.min); }
      });
      if (v.length >= 2) g.dhi.push(amax(v) - amin(v));
      if (mins.length >= 2) { g.dmin.push(amax(mins) - amin(mins)); g.dmax.push(amax(maxs) - amin(maxs)); g.drel.push(amax(rel) - amin(rel)); }
      g.n++;
    });
    ['m1', 'dhi', 'dmin', 'dmax', 'drel'].forEach(function(k) { P[k] = P[k].concat(g[k]); });
    P.n += g.n;
    print('│ ' + padRight(r.country, 22) + ' │ ' + padRight(r.region, 41) + ' │ ' + pad(g.n, 2) + ' │  ' + fx(mean(g.m1), 3) +
      '  │  ' + fx(mean(g.dhi), 4) + '  │ ' + fx(amax(g.dhi), 4) + '  │ ' + pad(fx(mean(g.dmin), 1), 9) + ' │ ' +
      pad(fx(mean(g.dmax), 1), 9) + ' │ ' + pad(fx(mean(g.drel), 1), 12) + ' │');
  });
  print('│ ' + padRight('ALL REGIONS', 22) + ' │ ' + padRight('(pooled)', 41) + ' │ ' + pad(P.n, 2) + ' │  ' + fx(mean(P.m1), 3) +
    '  │  ' + fx(mean(P.dhi), 4) + '  │ ' + fx(amax(P.dhi), 4) + '  │ ' + pad(fx(mean(P.dmin), 1), 9) + ' │ ' +
    pad(fx(mean(P.dmax), 1), 9) + ' │ ' + pad(fx(mean(P.drel), 1), 12) + ' │');
}

// ─── Table 13: HI by geomorphological stage ───────────────────
function stageOf(category) {
  var c = (category || '').toLowerCase();
  if (c.indexOf('youth') !== -1) return 'Young';     // youthful, late youth
  if (c.indexOf('mature') !== -1) return 'Mature';   // includes late mature
  if (c.indexOf('old') !== -1) return 'Old';
  return null;
}
function printTable13() {
  print('');
  print('═══ TABLE 13 — HI statistics by geomorphic stage (M1) ═══');
  print('│ DEM              │ Stage  │  n │  Min  │  Max  │  Mean │');
  demSources.forEach(function(src) {
    ['Young', 'Mature', 'Old'].forEach(function(st, i) {
      var v = [];
      testCases.forEach(function(s) {
        var h = (hi[s.id] || {})[src.id];
        if (h && stageOf(s.category) === st) v.push(h.M1);
      });
      print('│ ' + padRight(i === 0 ? src.name : '', 16) + ' │ ' + padRight(st, 6) + ' │ ' + pad(v.length, 2) + ' │ ' +
        fx(amin(v), 3) + ' │ ' + fx(amax(v), 3) + ' │ ' + fx(mean(v), 3) + ' │');
    });
  });
}

// ─── Table 12: validation summary by publication ──────────────
function printTable12() {
  print('');
  print('═══ TABLE 12 — validation by publication and country (|M1 − published HI|, five DEMs) ═══');
  print('│ Reference                             │ Country                │  n │ Mean |ΔHI| │ Max |ΔHI| │');
  var all = [], N = 0;
  pubs.forEach(function(p) {
    var dev = [], n = 0;
    sitesOf(p.ref).forEach(function(s) {
      var any = false;
      demIds.forEach(function(d) {
        var h = (hi[s.id] || {})[d];
        if (h) { dev.push(Math.abs(h.M1 - s.expectedHI)); any = true; }
      });
      if (any) n++;
    });
    all = all.concat(dev); N += n;
    print('│ ' + padRight(p.pub, 37) + ' │ ' + padRight(p.country, 22) + ' │ ' + pad(n, 2) + ' │   ' + fx(mean(dev), 3) + '    │   ' + fx(amax(dev), 3) + '   │');
  });
  print('│ ' + padRight('OVERALL', 37) + ' │ ' + padRight('', 22) + ' │ ' + pad(N, 2) + ' │   ' + fx(mean(all), 3) + '    │   ' + fx(amax(all), 3) + '   │');
}


// ─── optional CSV of all values (one row per basin and DEM) ──
function exportFigureData() {
  var feats = [];
  testCases.forEach(function(s) {
    demSources.forEach(function(src) {
      var c = (demCache[src.id] || {})[s.id], h = (hi[s.id] || {})[src.id];
      if (!c || !h) return;
      feats.push(ee.Feature(null, {
        ID: s.id, Basin: s.shortName, Reference: s.reference, Stage: stageOf(s.category) || '',
        DEM: src.id, Pub_HI: s.expectedHI, HI_M1: h.M1, HI_M2: h.M2, HI_full: h.full,
        Min: c.min, Max: c.max, Mean: c.mean, Count: c.count,
        Filled: FILL_DEPRESSIONS ? 1 : 0
      }));
    });
  });
  Export.table.toDrive({
    collection: ee.FeatureCollection(feats),
    description: FILL_DEPRESSIONS ? 'BATU_HA_figure_data_filled' : 'BATU_HA_figure_data',
    fileFormat: 'CSV',
    selectors: ['ID', 'Basin', 'Reference', 'Stage', 'DEM', 'Pub_HI', 'HI_M1', 'HI_M2', 'HI_full', 'Min', 'Max', 'Mean', 'Count', 'Filled']
  });
  print('CSV export task created (' + feats.length + ' rows): open the Tasks tab and press Run.');
}

// ═══════════════════════════════════════════════════════════════
// OPTIONAL: contour-band (vector) HI, SRTM GL1 — not used in the revised manuscript
// ═══════════════════════════════════════════════════════════════
var VECTOR_CONTOUR_M = 50;
function runVectorComparison() {
  print('');
  print('═══ VECTOR (contour-band) HI, SRTM GL1, ' + VECTOR_CONTOUR_M + ' m ═══');
  var srtm = ee.Image('USGS/SRTMGL1_003').select('elevation');
  var proj = srtm.projection();
  function next(i) {
    if (i >= testCases.length) { print('vector comparison done'); return; }
    var s = testCases[i], c = (demCache.SRTM || {})[s.id];
    if (!c) { next(i + 1); return; }
    var range = c.max - c.min, nB = Math.ceil(range / VECTOR_CONTOUR_M), bw = range / nB;
    var cls = srtm.expression('min(floor((b("elevation") - minV) / bw), N - 1)', {minV: c.min, bw: bw, N: nB})
      .rename('band').toInt().clip(s.region);
    var polys = cls.reduceToVectors({geometry: s.region, crs: proj, geometryType: 'polygon', maxPixels: 1e9,
      labelProperty: 'band', reducer: ee.Reducer.countEvery(), bestEffort: true, tileScale: 4})
      .map(function(f) { return f.set('area_m2', f.geometry().area(3)); });
    polys.evaluate(function(fc, err) {
      if (err || !fc) { print('  ✗ ' + s.shortName + ': ' + err); next(i + 1); return; }
      var A = {}, T = 0;
      fc.features.forEach(function(f) { var b = f.properties.band; A[b] = (A[b] || 0) + f.properties.area_m2; T += f.properties.area_m2; });
      var pts = [{x: 0, y: 1}], cum = 0;
      for (var b = nB - 1; b >= 0; b--) { if (!A[b]) continue; cum += A[b]; pts.push({x: cum / T, y: b * bw / range}); }
      pts.push({x: 1, y: 0});
      pts.sort(function(p, q) { return p.x - q.x; });
      var h3 = 0;
      for (var j = 0; j < pts.length - 1; j++) h3 += 0.5 * (pts[j].y + pts[j + 1].y) * (pts[j + 1].x - pts[j].x);
      var m2 = ((hi[s.id] || {}).SRTM || {}).M2;
      print('  ' + padRight(s.shortName, 22) + ' M2 = ' + fx(m2, 4) + '  vector = ' + fx(h3, 4) + '  pub = ' + fx(s.expectedHI, 2));
      next(i + 1);
    });
  }
  next(0);
}

// ═══════════════════════════════════════════════════════════════
// BATCH EXPORTS (moved from the application; Code Editor only)
// ═══════════════════════════════════════════════════════════════
// DEM for the batches, with explicit filling (independent of FILL_DEPRESSIONS)
function getDEMBatch_(src, region, fill) {
  var dem;
  if (src.id === 'COPERNICUS' || src.id === 'ALOS') {
    dem = ee.ImageCollection(src.image).select(src.bandName).mosaic();
  } else {
    dem = ee.Image(src.image).select(src.bandName);
  }
  if (fill) dem = ee.Terrain.fillMinima(dem.round().toInt16(), null, FILL_NEIGHBORHOOD);
  return dem.clip(region).rename('elevation');
}

// Complete empirical curve vs 51-point percentile curve (as in the application).
// Every cell inside the basin is binned at 1 m with fixedHistogram over -500 … 9000 m (no bestEffort,
// native grid). The curves are compared at 101 positions of relative area: even positions are the
// percentile nodes, odd positions lie halfway between them.
var FC_BIN_WIDTH = 1;
function round6_(x) { return ee.Number(x).multiply(1e6).round().divide(1e6); }

function fullCurveCore_(hist, stats) {
  var lows    = hist.slice(1, 0, 1).project([0]);
  var counts  = hist.slice(1, 1, 2).project([0]);
  var centers = lows.add(FC_BIN_WIDTH / 2);
  var N = ee.Number(counts.reduce(ee.Reducer.sum(), [0]).get([0]));

  var body = (function() {
    var nz    = counts.gt(0);
    var zmin  = ee.Number(centers.mask(nz).reduce(ee.Reducer.min(), [0]).get([0]));
    var zmax  = ee.Number(centers.mask(nz).reduce(ee.Reducer.max(), [0]).get([0]));
    var range = zmax.subtract(zmin);
    var hiFull = ee.Number(centers.subtract(zmin).multiply(counts)
                   .reduce(ee.Reducer.sum(), [0]).get([0])).divide(N).divide(range);
    var F = counts.accum(0).divide(N);
    var pMin   = ee.Number(stats.get('elevation_min'));
    var pMax   = ee.Number(stats.get('elevation_max'));
    var pMean  = ee.Number(stats.get('elevation_mean'));
    var pRange = pMax.subtract(pMin);
    var m1 = pMean.subtract(pMin).divide(pRange);
    var ys = ee.List.sequence(0, 100, 2).map(function(p) {
      var e = ee.Number(stats.get(ee.String('elevation_p').cat(ee.Number(p).format('%d'))));
      return e.subtract(pMin).divide(pRange);
    });
    var ySum = ee.Number(ys.reduce(ee.Reducer.sum()));
    var m2 = ySum.subtract(ee.Number(ys.get(0)).add(ee.Number(ys.get(50))).divide(2)).multiply(0.02);
    var rows = ee.List.sequence(0, 100).map(function(k) {
      k = ee.Number(k);
      var p   = k.divide(100);
      var thr = p.max(1e-9).min(ee.Number(1).subtract(1e-9));
      var idx = ee.Number(F.gte(thr).argmax().get(0));
      var hFull = ee.Number(centers.get(ee.List([idx]))).subtract(zmin).divide(range);
      var jLo = k.divide(2).floor().multiply(2);
      var jHi = k.divide(2).ceil().multiply(2);
      var eLo = ee.Number(stats.get(ee.String('elevation_p').cat(jLo.format('%d'))));
      var eHi = ee.Number(stats.get(ee.String('elevation_p').cat(jHi.format('%d'))));
      var h51 = eLo.add(eHi).divide(2).subtract(pMin).divide(pRange);
      return ee.List([p, hFull, h51]);
    });
    var R  = ee.Array(rows);
    var dh = R.slice(1, 2, 3).subtract(R.slice(1, 1, 2)).project([0]);
    var absMax = function(a) { return ee.Number(a.abs().reduce(ee.Reducer.max(), [0]).get([0])); };
    var nodes = dh.slice(0, 0, 101, 2);
    var mids  = dh.slice(0, 1, 101, 2);
    var rmse  = ee.Number(dh.pow(2).reduce(ee.Reducer.mean(), [0]).get([0])).sqrt();
    return ee.Dictionary({
      ok: 1, N_full: N, N_pct: ee.Number(stats.get('elevation_count')),
      Min_full: zmin, Max_full: zmax, Relief_full: range,
      HI_full: round6_(hiFull), HI_M1: round6_(m1), HI_M2: round6_(m2),
      dM1_full: round6_(m1.subtract(hiFull)), dM2_full: round6_(m2.subtract(hiFull)),
      MaxAbs_dh: round6_(absMax(dh)), MaxAbs_dh_node: round6_(absMax(nodes)),
      MaxAbs_dh_mid: round6_(absMax(mids)), RMSE_dh: round6_(rmse), curve: rows
    });
  })();
  return ee.Algorithms.If(N.gt(0), body, ee.Dictionary({ok: 0}));
}

function fullCurveCompare(dem, region, proj, stats) {
  var raw = dem.reduceRegion({
    reducer: ee.Reducer.fixedHistogram(FC_LO, FC_HI, FC_STEPS).unweighted(),
    geometry: region, crs: proj, maxPixels: 1e13, tileScale: 4
  }).get('elevation');
  var valid = ee.Algorithms.If(stats.get('elevation_mean'), raw, null);
  return ee.Dictionary(ee.Algorithms.If(valid, fullCurveCore_(ee.Array(raw), stats), ee.Dictionary({ok: 0})));
}

// Table 3 of the application: complete vs 51-point curve, one row per basin and DEM.
// Runs after the figures and tables; printed only for a single DEM (Code Editor concurrency limit),
// always exported as BATU_HA_FullCurve_vs_51pt.
function runFullCurveBatch() {
  var feats = [];
  testCases.forEach(function(tc) {
    demSources.forEach(function(src) {
      if (FULLCURVE_BATCH_DEMS.indexOf(src.id) === -1) return;
      var region = ee.Geometry(tc.region);
      var dem = getDEMBatch_(src, region, FILL_DEPRESSIONS);
      var stats = dem.reduceRegion({reducer: hypsoStatsReducer_(), geometry: region,
                                    crs: nativeProj_(src, region), maxPixels: 1e9, bestEffort: true});
      var d = fullCurveCompare(dem, region, nativeProj_(src, region), stats).remove(['curve'], true);
      feats.push(ee.Feature(null, d.combine({ID: tc.id, Basin: tc.shortName, DEM: src.id, Pub_HI: tc.expectedHI})));
    });
  });
  var fcFull = ee.FeatureCollection(feats);
  var cols = ['ID','Basin','DEM','Relief_full','N_full','N_pct','HI_full','HI_M1','HI_M2','dM1_full','dM2_full',
              'MaxAbs_dh','MaxAbs_dh_node','MaxAbs_dh_mid','RMSE_dh','Pub_HI','ok'];
  print('');
  print('═══ FULL-CURVE BATCH — complete vs 51-point percentile curve (' + FULLCURVE_BATCH_DEMS.join(', ') + ') ═══');
  print('dM2_full = M2 − HI(full) | MaxAbs_dh / RMSE_dh in h/H units | N_pct/N_full < 1 → bestEffort coarsening');
  if (FULLCURVE_BATCH_DEMS.length === 1) {
    print(fcFull.select(cols));
  } else {
    print('Multi-DEM run: table not printed (Code Editor concurrency limit); use the export task.');
  }
  Export.table.toDrive({collection: fcFull, description: 'BATU_HA_FullCurve_vs_51pt', fileFormat: 'CSV', selectors: cols});
  print('Tasks tab: run "BATU_HA_FullCurve_vs_51pt".');
}

// Revision batch of the application: one CSV for the 47 basins × five global DEMs with raw statistics,
// the same with depressions filled, and the complete-curve check (Supplementary Tables S1 to S3).
// Only creates the export task; the computation runs when the task is started in the Tasks tab.
function createRevisionBatchExport() {
  var feats = [];
  testCases.forEach(function(tc) {
    demSources.forEach(function(src) {
      var region = ee.Geometry(tc.region);
      var proj = nativeProj_(src, region);
      var args = {reducer: hypsoStatsReducer_(), geometry: region, crs: proj, maxPixels: 1e13, tileScale: 4};
      var demRaw  = getDEMBatch_(src, region, false);
      var demFill = getDEMBatch_(src, region, true);
      var st  = demRaw.reduceRegion(args);
      var stF = demFill.reduceRegion(args);
      var d   = fullCurveCompare(demRaw, region, proj, st).remove(['curve'], true);
      var mnF = ee.Number(stF.get('elevation_min')), mxF = ee.Number(stF.get('elevation_max'));
      var meF = ee.Number(stF.get('elevation_mean'));
      var area = ee.Image.pixelArea().reduceRegion({reducer: ee.Reducer.sum(), geometry: region,
                   crs: proj, maxPixels: 1e13, tileScale: 4}).get('area');
      feats.push(ee.Feature(null, d.combine({
        ID: tc.id, Basin: tc.shortName, DEM: src.id, Pub_HI: tc.expectedHI,
        Area_km2: ee.Number(area).divide(1e6),
        Min: st.get('elevation_min'), Max: st.get('elevation_max'), Mean: st.get('elevation_mean'),
        Min_filled: mnF, Max_filled: mxF, Mean_filled: meF,
        HI_M1_filled: meF.subtract(mnF).divide(mxF.subtract(mnF))
      }, true)));
    });
  });
  Export.table.toDrive({
    collection: ee.FeatureCollection(feats), description: 'BATU_HA_revision_batch', fileFormat: 'CSV',
    selectors: ['ID','Basin','DEM','Pub_HI','Area_km2','Min','Max','Mean','HI_M1','HI_M2',
                'Min_filled','Max_filled','Mean_filled','HI_M1_filled','N_pct','N_full','Relief_full',
                'HI_full','dM1_full','dM2_full','MaxAbs_dh','MaxAbs_dh_node','MaxAbs_dh_mid','RMSE_dh','ok']
  });
  print('Revision batch: run "BATU_HA_revision_batch" in the Tasks tab.');
}

// ─── start ─────────────────────────────────────────────────────
if (RUN_REVISION_BATCH) createRevisionBatchExport();
print('Basins: ' + testCases.length + '  |  DEMs: ' + demSources.length);
processDem(0);