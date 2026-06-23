import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dbPath = join(__dirname, 'dishes.json');

let dishes = [];

function loadData() {
  try {
    if (fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, 'utf8');
      const loaded = JSON.parse(raw);
      
      // Normalize data types to look exactly like SQLite rows
      dishes = loaded.map(item => ({
        dishId: String(item.dishId),
        dishName: String(item.dishName),
        imageUrl: String(item.imageUrl),
        isPublished: item.isPublished === true || item.isPublished === 1 ? 1 : 0,
        price: typeof item.price === 'number' ? item.price : 199.00,
        rating: typeof item.rating === 'number' ? item.rating : 4.5,
        prepTime: String(item.prepTime || '20 mins'),
        category: String(item.category || 'Main Course')
      }));
    } else {
      dishes = [];
    }
  } catch (err) {
    console.error('Error loading dishes JSON:', err);
    dishes = [];
  }
}

function saveData() {
  try {
    // Save to file for persistence (reads and writes back as JSON)
    fs.writeFileSync(dbPath, JSON.stringify(dishes, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving dishes JSON:', err);
  }
}

// Helper wrapper to run insert/update/delete queries
export function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    const sqlLower = sql.toLowerCase();
    
    if (sqlLower.includes('insert into dishes')) {
      const [dishId, dishName, imageUrl, isPublished, price, rating, prepTime, category] = params;
      
      // Remove any existing item with the same ID to prevent duplicates
      dishes = dishes.filter(d => d.dishId !== String(dishId));
      
      dishes.push({
        dishId: String(dishId),
        dishName: String(dishName),
        imageUrl: String(imageUrl),
        isPublished: isPublished === 1 || isPublished === true ? 1 : 0,
        price: typeof price === 'number' ? price : 199.00,
        rating: typeof rating === 'number' ? rating : 4.5,
        prepTime: String(prepTime || '20 mins'),
        category: String(category || 'Main Course')
      });
      saveData();
      resolve({ lastID: dishId });
      
    } else if (sqlLower.includes('update dishes set ispublished')) {
      const [isPublished, dishId] = params;
      const dish = dishes.find(d => d.dishId === String(dishId));
      if (dish) {
        dish.isPublished = isPublished === 1 || isPublished === true ? 1 : 0;
        saveData();
      }
      resolve();
      
    } else if (sqlLower.includes('delete from dishes')) {
      const [dishId] = params;
      dishes = dishes.filter(d => d.dishId !== String(dishId));
      saveData();
      resolve();
      
    } else {
      // Stub for DROP TABLE, CREATE TABLE
      resolve();
    }
  });
}

// Helper wrapper to fetch all rows
export function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    const sqlLower = sql.toLowerCase();
    
    if (sqlLower.includes('pragma table_info')) {
      // Mock SQLite columns info so server.js schema checks pass
      resolve([
        { name: 'dishId' },
        { name: 'dishName' },
        { name: 'imageUrl' },
        { name: 'isPublished' },
        { name: 'price' },
        { name: 'rating' },
        { name: 'prepTime' },
        { name: 'category' }
      ]);
    } else if (sqlLower.includes('select * from dishes')) {
      resolve([...dishes]);
    } else {
      resolve([]);
    }
  });
}

// Helper wrapper to fetch a single row
export function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    const sqlLower = sql.toLowerCase();
    
    if (sqlLower.includes('pragma table_info')) {
      resolve({ name: 'category' });
      
    } else if (sqlLower.includes('select count(*)')) {
      resolve({ count: dishes.length });
      
    } else if (sqlLower.includes('select max(cast(dishid as integer))')) {
      const max = dishes.reduce((acc, curr) => {
        const idNum = parseInt(curr.dishId, 10);
        return isNaN(idNum) ? acc : Math.max(acc, idNum);
      }, 0);
      resolve({ maxId: max > 0 ? String(max) : null });
      
    } else if (sqlLower.includes('select * from dishes where dishid = ?')) {
      const [dishId] = params;
      const dish = dishes.find(d => d.dishId === String(dishId));
      resolve(dish || null);
      
    } else {
      resolve(null);
    }
  });
}

// Initialize database structure and load data
export async function initDatabase() {
  loadData();
  console.log(`Initialized JSON database. Loaded ${dishes.length} dishes successfully.`);
}

// Close database connection
export function closeDatabase() {
  return Promise.resolve();
}

