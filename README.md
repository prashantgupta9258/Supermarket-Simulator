# Supermarket Simulator 3D

A playable 3D cartoon first-person **Supermarket Simulator** built with **React, TypeScript, Three.js, Vite, and Tailwind CSS** for both **PC and Mobile** browsers. Runs 100% client-side with automatic offline progress persistence via `localStorage`.

## Features

- **3D Cartoon Supermarket**: First-person movement, interactive shelves, checkout counter, warehouse storage, lighting, and collision detection.
- **Inventory, Warehouse & Suppliers**: 12-product catalog, box carrying, shelf stocking, dynamic pricing, supplier ordering, and deliveries.
- **AI Customers & Interactive Checkout**: Autonomous shoppers, shopping lists, queue management, barcode scanning, and cash/card billing.
- **Employees & Store Automation**: Hire cashiers, restockers, and cleaners with automated store upkeep and daily payroll.
- **Store Progression, Expansions, Marketing & Loyalty**: 6 store levels, live reputation, permanent uncapped lifetime statistics, unlockable 3D store zones, timed marketing campaigns, and returning Gold/VIP loyal customers.

## Controls

- **PC**: `WASD` / Arrow keys to move, Mouse to look (click canvas to lock pointer), `E` to interact, `Esc` / `P` to pause.
- **Mobile**: On-screen virtual joystick, touch-drag camera look, and dedicated action/office buttons.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Production Build & Type Check

```bash
npm run lint
npm run build
npm run preview
```

## Deploy to GitHub & Vercel

No environment variables or backend servers are required.

1. Push this repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Supermarket Simulator 3D"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. Open [Vercel](https://vercel.com/new) and import your GitHub repository.
3. Vercel automatically detects `vercel.json` and Vite settings:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Click **Deploy**.
