# ============================================================
# BATU-HA | Madde 8: the same 5 basins and SRTM clips in QGIS (desktop)
# Run in QGIS > Plugins > Python Console > Show Editor > open this file > Run
# Put basins5.geojson and SRTM_<name>.tif (from GEE Drive export) in the folder below.
# ============================================================
import os, time, csv, glob
import numpy as np
from osgeo import gdal, ogr
import processing
from qgis.core import QgsVectorLayer

BASE = r'C:\Users\mehmet\Desktop\MEHMET_SENER_HOCA\20_HYPSOMETRY\zCLAUDEHYPSO\Madde8_masaustu_karsilastirma'
NAME = 'Basin'                                   # same field as in GEE
vec = QgsVectorLayer(os.path.join(BASE, 'basins5.geojson'), 'basins', 'ogr')
rows = []

def trapz_hi(area_above, elev, emin, emax):
    x = np.asarray(area_above, float); y = (np.asarray(elev, float) - emin) / (emax - emin)
    o = np.argsort(x); x, y = x[o], y[o]
    x = np.r_[0.0, x, 1.0]; y = np.r_[1.0, y, 0.0]          # close the curve at (0,1) and (1,0)
    return float(np.sum(np.diff(x) * (y[1:] + y[:-1]) / 2))

for f in vec.getFeatures():
    name = f[NAME]
    dem = os.path.join(BASE, 'SRTM_%s.tif' % name)
    if not os.path.exists(dem):
        print('SKIPPED (DEM not found):', dem); continue
    one = processing.run('native:extractbyattribute', {'INPUT': vec, 'FIELD': NAME,
            'OPERATOR': 0, 'VALUE': name, 'OUTPUT': 'memory:'})['OUTPUT']

    # (a) elevation-relief ratio from zonal statistics (count, mean, min, max)
    t0 = time.perf_counter()
    zs = processing.run('native:zonalstatisticsfb', {'INPUT': one, 'INPUT_RASTER': dem,
            'RASTER_BAND': 1, 'COLUMN_PREFIX': 'z_', 'STATISTICS': [0, 2, 5, 6],
            'OUTPUT': 'memory:'})['OUTPUT']
    t_zs = time.perf_counter() - t0
    z = next(zs.getFeatures())
    n, mean, emin, emax = z['z_count'], z['z_mean'], z['z_min'], z['z_max']
    err = (mean - emin) / (emax - emin)

    # (b) QGIS 'Zonal histogram' (pixel count for every integer elevation), 1 m classes,
    #     cumulative area above each elevation, trapezoidal integration
    outdir = os.path.join(BASE, 'qgis_curves', name); os.makedirs(outdir, exist_ok=True)
    t0 = time.perf_counter()
    zh = processing.run('native:zonalhistogram', {'INPUT_RASTER': dem, 'RASTER_BAND': 1,
            'INPUT_VECTOR': one, 'COLUMN_PREFIX': 'H_', 'OUTPUT': 'memory:'})['OUTPUT']
    t_hc = time.perf_counter() - t0
    zf = next(zh.getFeatures())
    pairs = []
    for fld in zh.fields().names():
        if fld.startswith('H_') and fld != 'H_NODATA':
            try: pairs.append((float(fld[2:]), float(zf[fld] or 0)))
            except ValueError: pass
    pairs.sort()
    elev = np.array([p[0] for p in pairs]); cnt = np.array([p[1] for p in pairs])
    above = 1.0 - np.cumsum(cnt) / cnt.sum() + cnt / cnt.sum()   # fraction of cells >= each elevation
    with open(os.path.join(outdir, 'zonal_histogram_curve.csv'), 'w', newline='') as fh:
        w = csv.writer(fh); w.writerow(['elevation', 'count', 'area_above_fraction'])
        w.writerows(zip(elev, cnt, above))
    hi_hc = trapz_hi(above, elev, elev.min(), elev.max())

    # (c) complete empirical curve from all cells (numpy), cell centre inside polygon
    t0 = time.perf_counter()
    ds = gdal.Open(dem); band = ds.GetRasterBand(1); gt = ds.GetGeoTransform()
    drv = gdal.GetDriverByName('MEM'); m = drv.Create('', ds.RasterXSize, ds.RasterYSize, 1, gdal.GDT_Byte)
    m.SetGeoTransform(gt); m.SetProjection(ds.GetProjection())
    tmp = os.path.join(outdir, 'one.geojson')
    processing.run('native:savefeatures', {'INPUT': one, 'OUTPUT': tmp})
    v = ogr.Open(tmp); gdal.RasterizeLayer(m, [1], v.GetLayer(), burn_values=[1])
    arr = band.ReadAsArray().astype(float); msk = m.ReadAsArray() == 1
    nd = band.GetNoDataValue()
    vals = arr[msk & (arr != nd)] if nd is not None else arr[msk]
    vals = np.sort(vals)[::-1]
    y = (vals - vals.min()) / (vals.max() - vals.min()); x = np.arange(1, vals.size + 1) / vals.size
    yy = np.r_[1.0, y]; xx = np.r_[0.0, x]
    hi_full = float(np.sum(np.diff(xx) * (yy[1:] + yy[:-1]) / 2))
    t_np = time.perf_counter() - t0

    rows.append([name, n, emin, emax, round(mean, 3), round(err, 4), round(hi_hc, 4),
                 round(hi_full, 4), vals.size, round(t_zs, 2), round(t_hc, 2), round(t_np, 2)])
    print(rows[-1])

with open(os.path.join(BASE, 'QGIS_results.csv'), 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['Basin', 'n_zonal', 'min', 'max', 'mean', 'ERR_zonal', 'HI_qgis_zonalhist_1m',
                'HI_full_numpy', 'n_numpy', 't_zonal_s', 't_curve_s', 't_numpy_s'])
    w.writerows(rows)
print('written', os.path.join(BASE, 'QGIS_results.csv'))
