# Medina Drawing

**A screensaver for your devices:** an endless hillside medina (whitewashed houses, domes, minarets, kasbah
towers, palms, city gates and camel caravans) drawn live, stroke by stroke, by a crew of 30 brush cursors.
Black ink on paper with gold and blue accents, or chalk on indigo at night. The city never repeats: it keeps
scrolling and growing for as long as the screen is on.

![Medina Drawing in progress](docs/screenshot.jpg)

## ▶ Open it now

**<https://laith-droid.github.io/medina-drawing/>**

That's all you need: it runs in the browser, there's nothing to install. Press `F`
for fullscreen. Each device below just needs that link (or the screensaver link) opened the right way.

Two ready-made links:

| Link | Use it for |
| --- | --- |
| [`…/medina-drawing/?tv`](https://laith-droid.github.io/medina-drawing/?tv) | **Screensaver link**: no toolbar, just the drawing |
| [`…/medina-drawing/?tv&awake`](https://laith-droid.github.io/medina-drawing/?tv&awake) | **Tablet / phone on a stand**: same, and the screen won't go to sleep |

## ⬇ Download and run it offline

The whole app is one file, `index.html`: no install, no internet needed once you have it, and it loads nothing from
outside the file. **[Download index.html](https://github.com/laith-droid/medina-drawing/raw/master/index.html)**
(if the browser shows text instead of saving it, save the page from the browser menu: Ctrl+S / ⌘S on a computer, or the menu's Download / Share option on a phone. Keep the name `index.html`).

| Device | Run the downloaded file |
| --- | --- |
| **Windows, Mac, Linux, Chromebook** | Double-click `index.html` (or drag it into a browser window). Press `F` for fullscreen. |
| **Android** | Open **Files** → **Downloads**, tap `index.html` and choose **Chrome**. |
| **iPhone / iPad** | The Files app only previews web pages and won't run them, so use **Add to Home Screen** below instead. |
| **TVs** | TV browsers can't open local files: use the screensaver link below. |

## Get it on your device

<details>
<summary><b>iPhone or iPad</b>: add it to your Home Screen</summary>

1. Open the link above in **Safari**.
2. Tap the **Share** button (the square with an arrow), then **Add to Home Screen**, then **Add**.
3. Open it from the new **Medina** icon. It runs fullscreen, starts a new city every time and keeps the screen
   on while it is open.

Tip: to lock an iPad to it (a wall or kitchen display), turn on **Settings → Accessibility → Guided Access**,
open Medina and triple-click the side or home button.
</details>

<details>
<summary><b>Android phone or tablet</b>: install it as an app</summary>

1. Open the link above in **Chrome**.
2. Tap the **⋮** menu, then **Add to Home screen** (or **Install app**).
3. Open it from the new **Medina** icon. It runs fullscreen and keeps the screen on while it is open.
</details>

<details>
<summary><b>Mac</b>: use it as your screensaver</summary>

1. Install the free [WebViewScreenSaver](https://github.com/liquidx/webviewscreensaver). With
   [Homebrew](https://brew.sh): `brew install --cask webviewscreensaver`, or download it from its releases page.
2. Open **System Settings → Screen Saver**, choose **WebViewScreenSaver**, click **Options…**
3. Add the screensaver link: `https://laith-droid.github.io/medina-drawing/?tv`

WebViewScreenSaver isn't signed by Apple, so macOS may block it the first time: allow it under
**System Settings → Privacy & Security** ("Open Anyway").
</details>

<details>
<summary><b>Windows</b>: use it as your screensaver (or live wallpaper)</summary>

1. Install the free [Lively Wallpaper](https://www.rocksdanister.com/lively/) (its page links to the
   Microsoft Store; avoid look-alike copies with other names).
2. In Lively, click **+**, paste the screensaver link
   `https://laith-droid.github.io/medina-drawing/?tv` and add it.
3. To use it as the screensaver too, turn on the screensaver option in Lively's settings: any Lively wallpaper
   can be the screensaver.
</details>

<details>
<summary><b>Smart TV, Fire TV or Android TV</b>: open it in the TV's browser</summary>

1. Open the TV's web browser: **Internet** / **Web Browser** on LG and Samsung TVs, **Silk Browser** on
   Fire TV (free in the Amazon Appstore), or any browser on Android TV / Google TV.
2. Go to `laith-droid.github.io/medina-drawing/?tv` and switch the browser to fullscreen if it has the option.
3. If the TV stutters, add `&maxw=1280` to the end of the link.

No browser on your TV (Apple TV, Chromecast)? Open the link on a phone, tablet or computer and **AirPlay** or
**cast** the screen to the TV.
</details>

<details>
<summary><b>Any computer, spare monitor, kiosk or Raspberry Pi</b></summary>

- Open the link in any modern browser and press `F` for fullscreen.
- Kiosk / Raspberry Pi: `chromium --kiosk "https://laith-droid.github.io/medina-drawing/?tv"`
</details>

<details>
<summary><b>Offline, or on your own server</b></summary>

The whole program is one file, [`index.html`](index.html), with no dependencies and no server code.

- **Keep a copy:** [download `index.html`](https://github.com/laith-droid/medina-drawing/raw/master/index.html)
  (see [Download and run it offline](#-download-and-run-it-offline)). The saved file runs offline; just
  double-click it.
- **Host it yourself:** put `index.html` on any static web server or free static host. Copy
  `manifest.webmanifest` and `assets/` next to it if you also want the Home Screen icon.
- **Rebuild it from source:** clone this repo and run `./build.sh`.
</details>

### URL options

| Option | Effect |
| --- | --- |
| `?tv` | Screensaver mode: no toolbar, no name tags, render width capped for TVs |
| `?seed=anything` | Draw a specific city (the same seed always gives the same city) |
| `?night` | Night version: chalk lines on indigo, lit windows, crescent moon and stars |
| `?night=auto` | Night from sunset to sunrise when `lat`/`lon` are given, otherwise between 19:00 and 07:00 local time |
| `?lat=`, `?lon=` | Location for `?night=auto`'s sunrise and sunset (decimal degrees, east positive) |
| `?awake` | Keep the screen from sleeping while it is open (on by default when opened from a Home Screen icon) |
| `?brushes=N` | Crew size, 1 to 60 (default 30); `0` hides the brushes and the drawing appears on its own |
| `?maxw=1280` | Cap the render width in device pixels (helps slow TVs and sticks) |
| `?composite=0` | Old per-layer renderer (slower; for debugging) |

### Keys

`Space` pause · `1` `2` `3` speed · `L` brush names · `M` night · `N` new city · `H` toolbar · `F` fullscreen

## How it works

- `build/medina-lib.js` generates the city as SVG, one object at a time: sky, two mountain ridges, a hazy far
  skyline, desert dunes where the city thins out, eleven rows of buildings up a hill whose height follows noise,
  and in front a crenellated city wall with a horseshoe gate, or palms in the open desert. Pen lines are thin
  ribbons, white fills are bodies that hide what lies behind them, and other fills are colour or ink washes.
- `build/parse.js` turns each SVG object into ordered drawing primitives, and `build/vis.js` drops whatever is
  hidden behind nearer buildings, so the brushes only paint lines you will actually see.
- `build/app.js` is the brush engine: it schedules the strokes across the 30 cursors, grows the ink behind each
  brush tip, layers the result by depth and moves the camera along the city. The SVG itself is never shown.
- `./build.sh` assembles `build/` into the single self-contained `index.html`.

### Development

- `node tools/preview.js SEED WIDTH out.svg` dumps the generator's raw SVG (no swarm) for fast iteration
  (`rsvg-convert out.svg -o out.png` to view it).
- `node tools/cdp-shot.js URL out.png SECONDS [W H]` runs the real page in headless Chromium and screenshots it.

## Built on open source

Medina Drawing uses and is inspired by other open-source projects. See [CREDITS.md](CREDITS.md) for details.

- **[shan-shui-inf](https://github.com/LingDong-/shan-shui-inf)** by Lingdong Huang (MIT): the seeded PRNG and
  Perlin noise, the SVG output format the engine reads, and the method of procedural pen strokes with white
  bodies that hide what lies behind them.
- **[swarm-cursors](https://github.com/DhvanilPatel/swarm-cursors)** by Dhvanil Patel and **Swarm** by Joel Califa:
  the idea of a swarm of cursors drawing together. No code from them is used.

## Authors

- **[laith-droid](https://github.com/laith-droid)**: author.
- **Claude** (Anthropic's AI assistant, via Claude Code): contributor. Claude co-wrote the generator and the
  brush engine; its commits carry a `Co-Authored-By` trailer.

## License

[MIT](LICENSE) © 2026 laith-droid. The bundled shan-shui-inf code keeps its own MIT licence
([build/SHANSHUI-LICENSE](build/SHANSHUI-LICENSE)).
