# BATU-HA

**A Web-Based Interactive Tool Using Google Earth Engine for Global DEM Comparison and Accessible Geomorphometry**

BATU-HA computes the hypsometric curve and the hypsometric integral (HI) of any drainage basin or user-defined region in Google Earth Engine (GEE). The same basin can be analysed with several digital elevation models (DEMs) in a single run, without installing software or downloading elevation data.

* **Application (no Earth Engine account needed):** https://ee-mynet34.projects.earthengine.app/view/batu-ha
* **Source code:** `BATU-HA-GEE-Code.js` in this repository
* **User guide:** `[USER GUIDE FILE NAME]` in this repository
* **Validation basin boundaries (47 basins, with provenance):** https://doi.org/10.5281/zenodo.19521732

Contact: [mehmet.arslanoglu@batman.edu.tr](mailto:mehmet.arslanoglu@batman.edu.tr)

---

## Contents

1. [Quick start](#quick-start)
2. [Running the code in the Code Editor](#running-the-code-in-the-code-editor)
3. [Requirements](#requirements)
4. [Inputs](#inputs)
5. [Options](#options)
6. [Outputs](#outputs)
7. [Method in brief](#method-in-brief)
8. [Built-in test cases](#built-in-test-cases)
9. [Reproducing the results of the paper](#reproducing-the-results-of-the-paper)
10. [Limitations](#limitations)
11. [Citation](#citation)
12. [License](#license)

---

## Quick start

1. Open the application link above in a web browser. No Earth Engine account is required.
2. Define a region in one of four ways (see [Inputs](#inputs)).
3. Select one or more DEMs.
4. Click **Calculate Hypsometric Curves**.
5. To start again, click **Clear Results**.

The user guide (`[BATU-HA_User_Guide.docx]`) explains every step with screenshots, including a worked example on depression filling and a troubleshooting table.

## Running the code in the Code Editor

An Earth Engine account is needed only for this route, not for the application.

1. Sign in to the Earth Engine Code Editor: https://code.earthengine.google.com/
2. Create a new script and paste the content of `BATU-HA-GEE-Code.js`.
3. Click **Run**. The interface opens in the Code Editor map panel.

Earth Engine documentation: https://developers.google.com/earth-engine/guides/getstarted

## Requirements

* **Application:** a current web browser and an internet connection.
* **Code Editor:** an Earth Engine account. The code uses only public Earth Engine datasets and public assets; no local installation is needed.
* **Data used by the code (Earth Engine catalogue IDs):**

| DEM | Earth Engine ID | Coverage |
|---|---|---|
| SRTM GL1 (30 m) | `USGS/SRTMGL1_003` | Global |
| Copernicus GLO30 (30 m) | `COPERNICUS/DEM/GLO30` | Global |
| ALOS World 3D (30 m) | `JAXA/ALOS/AW3D30/V4_1` | Global |
| NASADEM (30 m) | `NASA/NASADEM_HGT/001` | Global |
| ASTER GDEM v3 (30 m) | `projects/sat-io/open-datasets/ASTER/GDEM` | Global |
| USGS NED (10 m) | `USGS/NED` | United States only |

Boundary catalogues offered for selection: HydroSHEDS basins and the US Watershed Boundary Dataset (HUC units).

## Inputs

A region can be defined in four ways:

1. **Watershed click:** select a dataset (HydroSHEDS or HUC) and a level, then click a watershed on the map.
2. **GeoJSON paste:** click **Import GeoJSON Boundary...**, paste a Polygon, MultiPolygon, Feature or FeatureCollection in WGS 84 longitude and latitude, then click **Load Boundary & Run Analysis**. A published Earth Engine App cannot read local files, so Shapefile or KML boundaries must first be converted to GeoJSON (for example in QGIS, ArcGIS or geojson.io).
3. **Draw on map:** use the Earth Engine geometry tools at the top left of the map.
4. **Quick test cases:** select one of the built-in basins (see [Built-in test cases](#built-in-test-cases)).

Code Editor users can also analyse their own table assets by using the asset in place of the pasted geometry.

## Options

* **Compare with full empirical curve:** computes the complete empirical hypsometric curve from all cells inside the region and compares it with the 51-point percentile curve (slower for very large regions).
* **Fill DEM depressions:** fills local depressions with `ee.Terrain.fillMinima` before the analysis. Use it when a few spurious low cells on the basin floor distort the minimum elevation; do not use it by default, because real closed depressions are also filled.
* **Map tints:** basin-relative hypsometric tints (default) or absolute elevation tints in atlas classes.
* **Normalized curve:** switch the chart between absolute and dimensionless (a/A against h/H) curves.

## Outputs

* Hypsometric curves of all selected DEMs in one chart.
* HI of each DEM from two formulations: M1, the elevation-relief ratio, and M2, the trapezoidal integral of the 51-point percentile curve. M1 and M2 are mathematically equivalent; their difference is an internal numerical check of the percentile sampling, not an independent validation.
* Minimum, maximum and mean elevation and the relief of each DEM; the range of these values among DEMs helps to detect DEM artefacts on the basin floor.
* Optional comparison with the complete empirical curve.
* Elevation-band table (area per elevation band).
* Map layers: hypsometric tints with hillshade, contour lines, colour legend, north arrow and scale bar.
* KML downloads of the basin boundary and the contour lines.

## Method in brief

* All statistics are computed on the native grid of each DEM with unweighted reducers, so a cell enters a statistic only if its centre lies inside the region. This is the same cell-inclusion rule as zonal statistics in QGIS.
* The hypsometric curve is sampled at 51 percentiles (0, 2, ..., 100) of the elevation distribution, obtained in a single server-side reduction per DEM.
* The complete empirical curve, when selected, is computed from all cells inside the region with 1 m elevation bins.
* The adaptive elevation intervals (250, 100, 50 or 20 m, depending on relief) are used only for the contour lines and the elevation-band table; they do not affect the curve or HI.

The paper describes the method, the validation and the comparison with desktop tools in detail.

## Built-in test cases

The code contains 53 test cases:

* **47 validation basins** whose HI values were published in peer-reviewed studies (Türkiye, India, Spain, the Philippines, Egypt and Saudi Arabia). These are the basins used in the paper. Their boundaries are archived with provenance at https://doi.org/10.5281/zenodo.19521732.
* **6 illustrative sites in the United States** without a published HI. They are kept as examples for the USGS NED option and are **not** part of the validation.

When the script is run in the Code Editor, the console prints summary tables for all test cases (published HI, HI computed from SRTM GL1, and elevation statistics). The raw table can be sorted in the console and exported as a CSV file through the Tasks tab.

## Reproducing the results of the paper

The main results of the paper (HI of the 47 validation basins with five global DEMs, the values after depression filling and the comparison with the complete curve) come from one batch export in the main code:

1. Open `BATU-HA-GEE-Code.js` in the Code Editor.
2. Set `RUN_REVISION_BATCH = true` at the top of the script and click **Run**.
3. Open the **Tasks** tab and run the task `BATU_HA_revision_batch`. The result is a CSV file in Google Drive with one row per basin and DEM (235 rows).
4. Set the flag back to `false` before publishing the script as an App.

A second batch, `RUN_FULLCURVE_BATCH = true`, exports the comparison of the complete and the 51-point curves for the DEMs listed in `FULLCURVE_BATCH_DEMS`.

The additional tests of the paper are provided as separate scripts in `[GEE_JS_SCRIPTS]`:

| Script | Output file | Used in the paper |
|---|---|---|
| `[1_GEE_timing_export.js]` | `GEE_timing_results_nocache.csv` | Section 4.3, Table 4, Table A.2 |
| `[2_QGIS_desktop_HI.py]` (QGIS Python console) | `QGIS_results.csv` | Section 4.2, Table 4 |
| `[3_GEE_native_grid_test.js]` | `GEE_native_grid_test.csv` | Section 4.2 |
| `[4_GEE_highres_England.js]` | `GEE_highres_England.csv` | Section 4.3, Table 6 |
| `[5_GEE_pixel_inclusion_test.js]` | `GEE_pixel_inclusion_test.csv` | Section 4.2 |
| `[6_GEE_pixel_counts.js]` | `GEE_pixel_counts.csv` | Section 4.7 |

All output files are reproduced as tables in the Supplementary Material of the paper.

## Limitations

* The application does not delineate watersheds. The same boundary is applied to every DEM (a fixed-footprint comparison). Where DEM-specific watershed hypsometry is required, delineate the boundary from each conditioned DEM in a desktop GIS and paste it as GeoJSON.
* HydroSHEDS and HUC units and drawn polygons are not basins closed at a chosen outlet; HI values of units of different levels or sizes should not be compared directly.
* Local files cannot be uploaded to a published Earth Engine App; boundaries enter the App as GeoJSON text.
* Interactive Earth Engine requests stop after about five minutes. Very fine grids over large regions are better processed as batch tasks in the Code Editor.

## Citation

If you use BATU-HA, please cite the paper:

`[Citation of the paper, to be added after publication]`

## License

`[LICENSE: name of the license, see the LICENSE file]`

