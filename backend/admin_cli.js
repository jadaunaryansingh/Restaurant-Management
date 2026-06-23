import sqlite3 from 'sqlite3';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = join(__dirname, 'dishes.db');

// Parse CLI Arguments
const args = process.argv.slice(2);
let dishId = null;
let publishStatus = null;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--id' && args[i + 1]) {
    dishId = args[i + 1];
    i++;
  } else if (args[i] === '--publish' && args[i + 1]) {
    publishStatus = args[i + 1] === 'true';
    i++;
  }
}

if (!dishId || publishStatus === null) {
  console.log(`
============================================================
Dish Database - Direct Backend Update CLI Tool
============================================================
Usage:
  node admin_cli.js --id <dishId> --publish <true|false>

Examples:
  node admin_cli.js --id 3 --publish false
  node admin_cli.js --id 4 --publish true
============================================================
  `);
  process.exit(1);
}

// Connect directly to the SQLite database
const db = new sqlite3.Database(dbPath, async (err) => {
  if (err) {
    console.error('Error opening database directly:', err);
    process.exit(1);
  }

  const isPublishedInt = publishStatus ? 1 : 0;

  // Run update query directly
  db.run(
    'UPDATE dishes SET isPublished = ? WHERE dishId = ?',
    [isPublishedInt, dishId],
    async function (err) {
      if (err) {
        console.error('Failed to update database:', err);
        db.close();
        process.exit(1);
      }

      if (this.changes === 0) {
        console.error(`Error: Dish with ID "${dishId}" not found in database.`);
        db.close();
        process.exit(1);
      }

      console.log(`\n[SQLite DIRECT UPDATE] Success: Set dishId "${dishId}" isPublished = ${publishStatus}`);
      db.close();

      // Trigger Webhook/Broadcast
      console.log('Sending broadcast notification to running Express server...');
      try {
        const response = await fetch('http://localhost:5000/api/internal/trigger-update', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dishId })
        });
        
        if (response.ok) {
          const result = await response.json();
          console.log(`[Broadcast Triggered] Server responded:`, result);
          console.log('Dashboard should now reflect this update in real-time!\n');
        } else {
          console.warn(`[Warning] Broadcast not triggered (Server might not be running).`);
          console.warn(`Database updated successfully, but WebSocket clients won't see it until next refresh.`);
        }
      } catch (err) {
        console.warn(`[Warning] Could not contact running server: ${err.message}`);
        console.warn(`Database updated successfully, but WebSocket clients won't see it until next refresh.`);
      }
    }
  );
});
