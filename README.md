# Dish Management System (Real-Time Live Sync)

A premium, full-stack dish publication management dashboard. This application provides real-time updates across multiple client views when dishes are updated, including direct out-of-band updates performed on the backend database.

## Technology Stack

- **Frontend**: React.js (Vite), Socket.io-client, Lucide-React, custom Neon Glow design.
- **Backend**: Node.js, Express.js, Socket.io (real-time events)
- **Database**: SQLite3 (persistent file-based database)

---

## Portals & Themes

- **Customer Menu Portal (`/`)**: A dark luxury menu with a **Violet/Pink/Gold neon theme**. It displays active dishes, filters, search, and checkout drawers.
- **Admin Operations Desk (`/admin`)**: A high-tech operations panel with a **Cyberpunk Cyan/Teal/Emerald neon theme**. It features catalog metrics, SVG charts, running activity streams, toggles, deletion trashcans, and a slide-out creation drawer.

---

## Setup & Running Instructions

### 1. Run the Backend Server
Open a terminal in the root directory:
```bash
cd backend
npm install
npm start
```
The server will initialize the SQLite database (`dishes.db`), seed the initial dishes from the official assignment file, and start listening on port `5000`.

### 2. Run the React Frontend
Open a new terminal window in the root directory:
```bash
cd frontend
npm install
npm run dev
```
Open your browser and navigate to the address shown (usually [http://localhost:5173/](http://localhost:5173/)).

---

## Testing Real-Time Updates (Bonus Feature)

### Method A: Side-by-Side Verification
Open two browser windows side-by-side:
- **Window A**: Open [http://localhost:5173/](http://localhost:5173/) (Customer View).
- **Window B**: Open [http://localhost:5173/admin](http://localhost:5173/admin) (Admin view).
Toggle a switch on any card in Window B. It will instantly disappear (unpublished) or appear (published) in Window A.

### Method B: Out-of-Band Direct Backend Update (CLI Tool)
You can modify the SQLite database directly from the backend using the included administrative CLI script.
Open a third terminal window:
```bash
cd backend
# Syntax: node admin_cli.js --id <dishId> --publish <true|false>

# Example: Unpublish Chicken Biryani (ID: 4)
node admin_cli.js --id 4 --publish false
```
Observe your browser dashboard. You will see the dish's status update instantly.
