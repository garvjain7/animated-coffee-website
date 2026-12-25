# SLOSH coffee website

SLOSH is a lightweight, frontend-only coffee ordering demo built with HTML, CSS, JavaScript, Three.js and Vite. It combines an interactive 3D cup, scroll-driven pouring, a customizable menu and a simulated pickup journey.

## Run locally

Install Node.js 20.19+ or 22.12+, then run these commands in this folder.

```sh
npm install
npm run dev
```

Open the URL Vite prints, normally http://localhost:5173/.
The fonts and Three.js are bundled locally after installation.

## Explore the demo

- Scroll through the hero and pour sequence, or drag the glass to interact with it.
- Choose a drink, size and extras in the menu. The bag shows quantities and totals.
- Checkout lets you choose an available pickup time. Payment is at the counter.
- Track Coffee shows Scheduled, In the queue, preparation stages and the ready pickup pass. Preparation runs in real time for up to ten minutes.
- The live status island keeps the current order accessible. Open Order history in the tracker to view receipts and reorder a previous selection.
- In the Beans section, the 3D bag sits above a play control labeled with the selected origin. Opening it flips the bag into a large, lazy-loaded player with clickable Harvest, Ship, Roast and Brew chapters. The same video is available as **Follow the bean** in the tracker while an order is preparing.
- Guest Wi-Fi is a demo reveal-and-copy panel in the tracker.

Orders, tracking and history are simulated in memory and reset on refresh. No order is sent to a café. The bag alone is saved in localStorage and syncs across tabs. There is no backend, database, payment processing or account system.

## Production build

```sh
npm run build
npm run preview
```

The coffee journey video and its preview image live in `public/media/`. The video loads on demand when a viewer opens a player.
