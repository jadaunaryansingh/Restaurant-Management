import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase, all, get, run } from './db.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for frontend integration
app.use(cors({
  origin: '*', // Allow all origins for testing/development
  methods: ['GET', 'POST', 'DELETE']
}));
app.use(express.json());

const httpServer = createServer(app);

// Initialize Socket.io with CORS settings
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'DELETE']
  }
});

// Helper: Convert SQLite row to JS object (integer 1/0 to boolean, parses premium properties)
function formatDish(row) {
  if (!row) return null;
  return {
    dishId: row.dishId,
    dishName: row.dishName,
    imageUrl: row.imageUrl,
    isPublished: row.isPublished === 1,
    price: row.price,
    rating: row.rating,
    prepTime: row.prepTime,
    category: row.category
  };
}

// REST API: Get all dishes
app.get('/api/dishes', async (req, res) => {
  try {
    const rows = await all('SELECT * FROM dishes');
    const formatted = rows.map(formatDish);
    res.json(formatted);
  } catch (err) {
    console.error('Error fetching dishes:', err);
    res.status(500).json({ error: 'Failed to fetch dishes' });
  }
});

// REST API: Add a new dish (Admin)
app.post('/api/dishes', async (req, res) => {
  const { dishName, imageUrl, isPublished, price, rating, prepTime, category } = req.body;
  if (!dishName || !imageUrl) {
    return res.status(400).json({ error: 'dishName and imageUrl are required' });
  }

  try {
    // Generate a unique ID by getting current max + 1
    const countRow = await get('SELECT MAX(CAST(dishId AS INTEGER)) as maxId FROM dishes');
    const nextId = countRow && countRow.maxId ? String(Number(countRow.maxId) + 1) : '1';
    
    const isPublishedVal = isPublished ? 1 : 0;
    const priceVal = price ? Number(price) : 199.00;
    const ratingVal = rating ? Number(rating) : 4.5;
    const prepTimeVal = prepTime || '20 mins';
    const categoryVal = category || 'Main Course';

    await run(
      `INSERT INTO dishes (
        dishId, dishName, imageUrl, isPublished, price, rating, prepTime, category
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [nextId, dishName, imageUrl, isPublishedVal, priceVal, ratingVal, prepTimeVal, categoryVal]
    );

    const newDishRow = await get('SELECT * FROM dishes WHERE dishId = ?', [nextId]);
    const newDish = formatDish(newDishRow);

    // Broadcast the addition in real-time
    io.emit('dish_added', newDish);
    console.log(`Dish ${nextId} ("${dishName}") added successfully (via Admin)`);

    res.status(201).json(newDish);
  } catch (err) {
    console.error('Error adding dish:', err);
    res.status(500).json({ error: 'Failed to add dish' });
  }
});

// REST API: Toggle published status from dashboard
app.post('/api/dishes/:id/toggle', async (req, res) => {
  const { id } = req.params;
  try {
    const dish = await get('SELECT * FROM dishes WHERE dishId = ?', [id]);
    if (!dish) {
      return res.status(404).json({ error: 'Dish not found' });
    }

    const newStatus = dish.isPublished === 1 ? 0 : 1;
    await run('UPDATE dishes SET isPublished = ? WHERE dishId = ?', [newStatus, id]);

    // Fetch the updated dish
    const updatedRow = await get('SELECT * FROM dishes WHERE dishId = ?', [id]);
    const updatedDish = formatDish(updatedRow);

    // Broadcast the change in real-time to all connected Socket.io clients
    io.emit('dish_updated', updatedDish);
    console.log(`Dish ${id} toggled to ${updatedDish.isPublished} (via Dashboard)`);

    res.json(updatedDish);
  } catch (err) {
    console.error('Error toggling dish status:', err);
    res.status(500).json({ error: 'Failed to toggle dish status' });
  }
});

// REST API: Delete a dish (Admin)
app.delete('/api/dishes/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const dish = await get('SELECT * FROM dishes WHERE dishId = ?', [id]);
    if (!dish) {
      return res.status(404).json({ error: 'Dish not found' });
    }

    await run('DELETE FROM dishes WHERE dishId = ?', [id]);

    // Broadcast the deletion in real-time to all clients
    io.emit('dish_deleted', { dishId: id });
    console.log(`Dish ${id} deleted successfully (via Admin)`);

    res.json({ success: true, dishId: id });
  } catch (err) {
    console.error('Error deleting dish:', err);
    res.status(500).json({ error: 'Failed to delete dish' });
  }
});

// INTERNAL API: Trigger real-time broadcast for direct backend changes
app.post('/api/internal/trigger-update', async (req, res) => {
  const { dishId } = req.body;
  if (!dishId) {
    return res.status(400).json({ error: 'dishId is required' });
  }

  try {
    const dishRow = await get('SELECT * FROM dishes WHERE dishId = ?', [dishId]);
    if (!dishRow) {
      return res.status(404).json({ error: 'Dish not found in database' });
    }

    const updatedDish = formatDish(dishRow);
    io.emit('dish_updated', updatedDish);
    console.log(`Dish ${dishId} broadcasted to clients as ${updatedDish.isPublished} (via Backend Update)`);

    res.json({ success: true, dish: updatedDish });
  } catch (err) {
    console.error('Error triggering backend broadcast:', err);
    res.status(500).json({ error: 'Failed to trigger real-time broadcast' });
  }
});

// Socket.io connection events
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// Initialize database and start the server
async function startServer() {
  try {
    await initDatabase();
    httpServer.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
