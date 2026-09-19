# CCTV Viewer Reference

## `src/ui/cctv-viewer.js`

```js
/**
 * WORLDVIEW — CCTV Viewer UI
 * Floating surveillance panel with scanlines and auto-refresh
 */

export class CCTVViewer {
  constructor() {
    this.viewer = document.getElementById('cctv-viewer');
    this.closeBtn = document.getElementById('cctv-close');

    this.bindEvents();
  }

  bindEvents() {
    // Close button
    this.closeBtn.addEventListener('click', () => {
      this.viewer.classList.add('hidden');
      // Find and close from CCTV layer
      if (window.__worldview?.layerManager) {
        const cctvLayer = window.__worldview.layerManager.get('cctv');
        if (cctvLayer) cctvLayer.closeCamera();
      }
    });

    // ESC to close
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!this.viewer.classList.contains('hidden')) {
          this.viewer.classList.add('hidden');
          if (window.__worldview?.layerManager) {
            const cctvLayer = window.__worldview.layerManager.get('cctv');
            if (cctvLayer) cctvLayer.closeCamera();
          }
        }
      }
    });
  }
}
```

## `src/data/cctv-feeds.json`

```json
[
  {
    "id": "nyc-5th-ave",
    "name": "5th Avenue, Manhattan",
    "city": "New York",
    "country": "US",
    "lat": 40.7484,
    "lon": -73.9857,
    "imageUrl": "https://webcams.nyctmc.org/api/cameras/0e1e4051-6e2f-4a0e-acb5-6e30aa4e03af/image",
    "source": "NYC DOT"
  },
  {
    "id": "nyc-times-sq",
    "name": "Times Square",
    "city": "New York",
    "country": "US",
    "lat": 40.758,
    "lon": -73.9855,
    "imageUrl": "https://webcams.nyctmc.org/api/cameras/3c6dc3f4-2a59-4c09-8aaf-1c8fe696725d/image",
    "source": "NYC DOT"
  },
  {
    "id": "dc-capitol",
    "name": "Capitol Hill",
    "city": "Washington DC",
    "country": "US",
    "lat": 38.8899,
    "lon": -77.0091,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1766/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "chicago-michigan",
    "name": "Michigan Avenue",
    "city": "Chicago",
    "country": "US",
    "lat": 41.8879,
    "lon": -87.6235,
    "imageUrl": "https://chicagotraffictracker.com/camera/image/80",
    "source": "Chicago DOT"
  },
  {
    "id": "la-hollywood",
    "name": "Hollywood & Highland",
    "city": "Los Angeles",
    "country": "US",
    "lat": 34.1017,
    "lon": -118.3387,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1103/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "london-trafalgar",
    "name": "Trafalgar Square",
    "city": "London",
    "country": "GB",
    "lat": 51.508,
    "lon": -0.1281,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1667/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "tokyo-shibuya",
    "name": "Shibuya Crossing",
    "city": "Tokyo",
    "country": "JP",
    "lat": 35.6595,
    "lon": 139.7004,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1868/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "paris-eiffel",
    "name": "Eiffel Tower View",
    "city": "Paris",
    "country": "FR",
    "lat": 48.858,
    "lon": 2.2945,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1731/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "dubai-burj",
    "name": "Burj Khalifa View",
    "city": "Dubai",
    "country": "AE",
    "lat": 25.1972,
    "lon": 55.2744,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1806/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "rome-colosseum",
    "name": "Colosseum",
    "city": "Rome",
    "country": "IT",
    "lat": 41.8902,
    "lon": 12.4922,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1876/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "sydney-harbour",
    "name": "Sydney Harbour",
    "city": "Sydney",
    "country": "AU",
    "lat": -33.8568,
    "lon": 151.2153,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1739/current.jpg",
    "source": "EarthCam"
  },
  {
    "id": "moscow-red-sq",
    "name": "Red Square",
    "city": "Moscow",
    "country": "RU",
    "lat": 55.7539,
    "lon": 37.6208,
    "imageUrl": "https://www.earthcam.com/cams/common/icons/archives/1727/current.jpg",
    "source": "EarthCam"
  }
]
```

## `index.html`

`index.html:81`

```html
<script type="module" src="src/main.js"></script>
```

There is no `cctv-viewer.js` reference in `index.html`.

## `src/main.js`

`src/main.js:8-12`

```js
import * as Cesium from 'cesium';
import { createGlobe, flyTo, getCameraPosition, googleTileset, initGoogle3DTiles } from './globe.js';
import { PostProcessing } from './effects/post-processing.js';
import { setMarker, flyToMarker, hasMarker, reclampMarker, restoreMarker } from './layers/user-marker.js';
import landmarkData from './data/landmarks.json';
```

There is no `cctv-viewer.js` or `CCTVViewer` reference in `main.js`.

## Other References

### `README.md:121`

```text
    cctv-viewer.js         Unused CCTV viewer shell
```

### `WORLDVIEW_OVERVIEW.md:86`

```md
- [src/ui/cctv-viewer.js](src/ui/cctv-viewer.js)
  - Defines a floating CCTV viewer shell.
  - It is currently unused, and the expected CCTV DOM elements are absent from `index.html`.
```

### `WORLDVIEW_OVERVIEW.md:222`

```md
- `CCTVViewer`, `HUD`, `Sidebar`, and `Tooltip` are framework-style modules that are not wired into `main.js`.
```

### `WORLDVIEW_OVERVIEW.md:410`

```md
- `cctv-viewer.js` — CCTV panel framework (not currently integrated, extensible for live feeds)
```

### `WORLDVIEW_OVERVIEW.md:477`

```md
- **Future extensibility**: `cctv-viewer.js` and empty UI component slots suggest planned satellite/flight tracking and live CCTV feed integration
```

### `WORLDVIEW_OVERVIEW.md:504`

```md
- **Live CCTV feeds**: Hook `cctv-viewer.js` to actual camera streams
```

### `src/styles/index.css:660`

```css
#cctv-viewer {
```

### `src/styles/index.css:675`

```css
#cctv-viewer.hidden {
```

### `src/styles/index.css:859`

```css
  #cctv-viewer {
```

### `styles.css:538`

```css
  #cctv-viewer {
```

### `src/ui/cctv-viewer.js:6-9`

```js
export class CCTVViewer {
  constructor() {
    this.viewer = document.getElementById('cctv-viewer');
    this.closeBtn = document.getElementById('cctv-close');
```
