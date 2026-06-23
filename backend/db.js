import sqlite3 from 'sqlite3';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = join(__dirname, 'dishes.db');

const sqlite = sqlite3.verbose();

const db = new sqlite.Database(dbPath, (err) => {
  if (err) {
    console.error('Error opening database:', err);
  } else {
    console.log('Connected to SQLite database.');
  }
});

// Helper wrapper to run queries
export function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

// Helper wrapper to fetch all rows
export function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

// Helper wrapper to fetch a single row
export function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

// Initialize database structure and seed data if empty
export async function initDatabase() {
  // Check if we need to drop the old table structure (if it lacks the new 'category' column)
  try {
    const checkCol = await get("PRAGMA table_info(dishes)");
    // If table info is empty or doesn't have 'category', drop it to recreate
    const columns = await all("PRAGMA table_info(dishes)");
    const hasCategory = columns.some(col => col.name === 'category');
    if (columns.length > 0 && !hasCategory) {
      console.log('Detected legacy database table schema. Recreating with premium fields...');
      await run('DROP TABLE IF EXISTS dishes');
    }
  } catch (e) {
    // Table doesn't exist, proceed to create
  }

  // Create tables with premium fields
  await run(`
    CREATE TABLE IF NOT EXISTS dishes (
      dishId TEXT PRIMARY KEY,
      dishName TEXT NOT NULL,
      imageUrl TEXT NOT NULL,
      isPublished INTEGER DEFAULT 1,
      price REAL DEFAULT 199.00,
      rating REAL DEFAULT 4.5,
      prepTime TEXT DEFAULT '20 mins',
      category TEXT DEFAULT 'Main Course'
    )
  `);

  // Check if seeding is required
  const countRow = await get('SELECT COUNT(*) as count FROM dishes');
  if (countRow.count === 0) {
    console.log('Database empty, seeding initial premium data...');
    try {
      const seedDataPath = join(__dirname, 'dishes.json');
      const seedDataRaw = fs.readFileSync(seedDataPath, 'utf8');
      const dishes = JSON.parse(seedDataRaw);

      for (const dish of dishes) {
        const isPublishedVal = dish.isPublished ? 1 : 0;
        await run(
          `INSERT INTO dishes (
            dishId, dishName, imageUrl, isPublished, price, rating, prepTime, category
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            dish.dishId, 
            dish.dishName, 
            dish.imageUrl, 
            isPublishedVal, 
            dish.price || 199.00, 
            dish.rating || 4.5, 
            dish.prepTime || '20 mins', 
            dish.category || 'Main Course'
          ]
        );
      }
      console.log(`Successfully seeded ${dishes.length} premium dishes.`);
    } catch (err) {
      console.error('Seeding database failed:', err);
    }
  } else {
    console.log(`Database already has ${countRow.count} records. Seeding skipped.`);
  }
}

// Close database connection
export function closeDatabase() {
  return new Promise((resolve, reject) => {
    db.close((err) => {
      if (err) reject(err);
      else {
        console.log('Database connection closed.');
        resolve();
      }
    });
  });
}
