import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { 
  Wifi, WifiOff, ChefHat, Sparkles, CheckCircle2, 
  Trash2, Plus, Search, ShieldAlert, User, ShoppingBag, 
  RefreshCw, Star, Clock, Layers, X, Utensils, Activity, BookOpen, AlertTriangle
} from 'lucide-react';
import './App.css';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';

function App() {
  // Parse URL path to divide User and Admin portals
  const getInitialView = () => {
    if (window.location.pathname.startsWith('/admin')) {
      return 'admin';
    }
    return 'user';
  };

  const [view, setView] = useState(getInitialView());
  const [dishes, setDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [latency, setLatency] = useState('0ms');
  const [toasts, setToasts] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [updatedDishId, setUpdatedDishId] = useState(null);
  
  // Drawer states
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState(false);

  // Cart state
  const [cart, setCart] = useState([]);

  // Kitchen Logs
  const [logs, setLogs] = useState([
    { id: 1, time: '14:50:21', type: 'system', text: 'Secure SQLite engine loaded.' },
    { id: 2, time: '14:50:22', type: 'system', text: 'Real-time WebSocket broker initiated.' },
    { id: 3, time: '14:50:23', type: 'system', text: 'Gourmet menu database sync successful.' }
  ]);

  // Form states for creating new dish
  const [newDishName, setNewDishName] = useState('');
  const [newDishImage, setNewDishImage] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('');
  const [newDishRating, setNewDishRating] = useState('4.8');
  const [newDishPrepTime, setNewDishPrepTime] = useState('20 mins');
  const [newDishCategory, setNewDishCategory] = useState('Main Course');
  const [newDishPublished, setNewDishPublished] = useState(true);

  // Toast notifier helper
  const showToast = (message, isBackendUpdate = false) => {
    const id = Date.now() + Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, isBackendUpdate }]);
    
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Add kitchen log helper
  const addLog = (type, text) => {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    const id = Date.now();
    setLogs((prev) => [{ id, time, type, text }, ...prev.slice(0, 15)]);
  };

  // Fetch all dishes
  const fetchDishes = async () => {
    const start = Date.now();
    try {
      setLoading(true);
      const res = await fetch(`${BACKEND_URL}/api/dishes`);
      if (!res.ok) throw new Error('Response failure');
      const data = await res.json();
      setDishes(data);
      setLatency(`${Date.now() - start}ms`);
    } catch (err) {
      console.error('Error fetching dishes:', err);
      showToast('Error syncing with database. Server active?', false);
    } finally {
      setLoading(false);
    }
  };

  // Navigate function (push browser history state and update view)
  const navigateTo = (path) => {
    window.history.pushState({}, '', path);
    if (path.startsWith('/admin')) {
      setView('admin');
    } else {
      setView('user');
    }
    setSelectedCategory('All');
    setSearchQuery('');
  };

  // Latency timer check
  useEffect(() => {
    const interval = setInterval(async () => {
      const start = Date.now();
      try {
        const res = await fetch(`${BACKEND_URL}/api/dishes`);
        if (res.ok) {
          setLatency(`${Date.now() - start}ms`);
        }
      } catch (err) {
        setLatency('offline');
      }
    }, 8000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchDishes();

    // Browser back/forward navigation handler
    const handlePopState = () => {
      if (window.location.pathname.startsWith('/admin')) {
        setView('admin');
      } else {
        setView('user');
      }
    };
    window.addEventListener('popstate', handlePopState);

    // Socket.io connection setup
    const socket = io(BACKEND_URL);

    socket.on('connect', () => {
      setConnected(true);
      addLog('network', `WebSocket channel opened: ${socket.id}`);
    });

    socket.on('disconnect', () => {
      setConnected(false);
      addLog('network', 'WebSocket lost connectivity. Reconnecting...');
    });

    // Sync: Dish Update Event
    socket.on('dish_updated', (updatedDish) => {
      setDishes((prev) => prev.map((d) => (d.dishId === updatedDish.dishId ? updatedDish : d)));
      
      setUpdatedDishId(updatedDish.dishId);
      setTimeout(() => setUpdatedDishId(null), 1000);

      const statusText = updatedDish.isPublished ? 'Active Menu' : 'Draft Mode';
      addLog('db', `Catalog [${updatedDish.dishName}] publication set to ${statusText.toUpperCase()}`);
      showToast(`[Sync] "${updatedDish.dishName}" toggled to ${statusText.toUpperCase()}`, true);
    });

    // Sync: Dish Added Event
    socket.on('dish_added', (newDish) => {
      setDishes((prev) => {
        if (prev.some((d) => d.dishId === newDish.dishId)) return prev;
        return [...prev, newDish];
      });

      addLog('db', `New catalog entry: ID ${newDish.dishId} ("${newDish.dishName}")`);
      showToast(`[New Item] "${newDish.dishName}" added in kitchen!`, true);
    });

    // Sync: Dish Deleted Event
    socket.on('dish_deleted', ({ dishId }) => {
      setDishes((prev) => prev.filter((d) => d.dishId !== dishId));
      setCart((prev) => prev.filter((c) => c.dishId !== dishId));

      addLog('db', `Catalog record purged: ID ${dishId}`);
      showToast(`[Purge Sync] Dish (ID: ${dishId}) removed from database.`, true);
    });

    return () => {
      window.removeEventListener('popstate', handlePopState);
      socket.disconnect();
    };
  }, []);

  // Handle toggling dish state
  const handleToggle = async (dishId) => {
    try {
      // Optimistic updates
      setDishes((prev) =>
        prev.map((d) => (d.dishId === dishId ? { ...d, isPublished: !d.isPublished } : d))
      );

      const res = await fetch(`${BACKEND_URL}/api/dishes/${dishId}/toggle`, { method: 'POST' });
      if (!res.ok) throw new Error('Toggle error');
      const updatedDish = await res.json();
      setDishes((prev) => prev.map((d) => (d.dishId === dishId ? updatedDish : d)));
    } catch (err) {
      console.error(err);
      showToast('Toggle failed. Synchronizing with server...', false);
      fetchDishes();
    }
  };

  // Add new dish
  const handleAddDish = async (e) => {
    e.preventDefault();
    if (!newDishName.trim() || !newDishImage.trim()) {
      showToast('Name and Image URL are required.', false);
      return;
    }

    try {
      const res = await fetch(`${BACKEND_URL}/api/dishes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dishName: newDishName.trim(),
          imageUrl: newDishImage.trim(),
          isPublished: newDishPublished,
          price: newDishPrice ? parseFloat(newDishPrice) : 199.00,
          rating: newDishRating ? parseFloat(newDishRating) : 4.5,
          prepTime: newDishPrepTime || '20 mins',
          category: newDishCategory || 'Main Course'
        })
      });

      if (!res.ok) throw new Error('Creation failed');
      const data = await res.json();

      setDishes((prev) => {
        if (prev.some((d) => d.dishId === data.dishId)) return prev;
        return [...prev, data];
      });

      showToast(`"${data.dishName}" added in catalog!`, false);
      setAddDrawerOpen(false);

      // Reset form
      setNewDishName('');
      setNewDishImage('');
      setNewDishPrice('');
      setNewDishRating('4.8');
      setNewDishPrepTime('20 mins');
      setNewDishCategory('Main Course');
      setNewDishPublished(true);
    } catch (err) {
      console.error(err);
      showToast('Failed to insert new dish record.', false);
    }
  };

  // Delete dish record
  const handleDeleteDish = async (dishId) => {
    if (!window.confirm('Delete this dish record permanently from database?')) return;

    try {
      setDishes((prev) => prev.filter((d) => d.dishId !== dishId));
      const res = await fetch(`${BACKEND_URL}/api/dishes/${dishId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Deletion failed');
      showToast('Record deleted.', false);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete. Reverting...', false);
      fetchDishes();
    }
  };

  // Cart logic
  const handleAddToCart = (dish) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.dishId === dish.dishId);
      if (existing) {
        return prev.map((item) =>
          item.dishId === dish.dishId ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { dishId: dish.dishId, dishName: dish.dishName, price: dish.price || 199.00, quantity: 1 }];
    });
    showToast(`"${dish.dishName}" added to order summary!`, false);
  };

  const handleRemoveFromCart = (dishId) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.dishId === dishId);
      if (existing.quantity === 1) {
        return prev.filter((item) => item.dishId !== dishId);
      }
      return prev.map((item) =>
        item.dishId === dishId ? { ...item, quantity: item.quantity - 1 } : item
      );
    });
  };

  const handlePlaceOrder = () => {
    if (cart.length === 0) return;
    setCheckoutSuccess(true);
    setCart([]);
    addLog('system', `Order dispatched: ${cart.reduce((acc, c) => acc + c.quantity, 0)} items.`);
  };

  // Filter listings
  const filteredDishes = dishes.filter((dish) => {
    const matchesSearch = dish.dishName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          dish.dishId.includes(searchQuery);
    const matchesCategory = selectedCategory === 'All' || dish.category === selectedCategory;

    if (view === 'user') {
      return dish.isPublished && matchesSearch && matchesCategory;
    }
    return matchesSearch && matchesCategory;
  });

  const categoriesList = ['All', ...new Set(dishes.map((d) => d.category).filter(Boolean))];
  const totalSeeded = dishes.length;
  const activeCount = dishes.filter((d) => d.isPublished).length;
  const draftCount = totalSeeded - activeCount;
  const averageRating = totalSeeded > 0 
    ? (dishes.reduce((acc, curr) => acc + (curr.rating || 4.5), 0) / totalSeeded).toFixed(1)
    : '0.0';

  const cartTotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const cartItemsCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  // Helper dietary tags
  const getDietaryPills = (dish) => {
    const pills = [];
    const name = dish.dishName.toLowerCase();
    
    if (name.includes('chicken') || name.includes('biryani') || name.includes('mutton') || name.includes('fish')) {
      pills.push(<span key="spicy" className="diet-pill spicy">🌶️ Spicy Rating</span>);
    } else {
      pills.push(<span key="vegan" className="diet-pill vegan">🟢 Vegetarian</span>);
    }
    
    if (dish.rating >= 4.8) {
      pills.push(<span key="chef" className="diet-pill chef">🌟 Chef Recommended</span>);
    }
    
    return pills;
  };

  const themeClass = view === 'admin' ? 'admin-theme' : 'user-theme';

  return (
    <div className={`dashboard-layout ${themeClass}`}>
      {/* Navigation Sidebar */}
      <aside className={`sidebar ${themeClass}`}>
        <div className="sidebar-brand">
          <div className="brand-icon-wrapper">
            <ChefHat size={22} color="#ffffff" />
          </div>
          <div className="brand-text-container">
            <h1 className="brand-name">Gourmet Live</h1>
            <span className="brand-tagline">Real-Time Kitchen Sync</span>
          </div>
        </div>

        <nav className="sidebar-menu">
          {view === 'user' ? (
            <div className="menu-item active">
              <div className="menu-item-left">
                <BookOpen size={16} />
                <span>Customer Menu Portal</span>
              </div>
            </div>
          ) : (
            <div className="menu-item active">
              <div className="menu-item-left">
                <ShieldAlert size={16} />
                <span>Admin Operations Desk</span>
              </div>
              <span className="badge-count">{totalSeeded}</span>
            </div>
          )}
        </nav>

        {/* Portal-Switch Card: Isolated Portals routing links */}
        <div className="portal-switch-card">
          <span className="portal-switch-title">Split Portal Router</span>
          {view === 'user' ? (
            <button className="portal-switch-btn" onClick={() => navigateTo('/admin')}>
              <ShieldAlert size={14} />
              <span>Access Admin Portal</span>
            </button>
          ) : (
            <button className="portal-switch-btn" onClick={() => navigateTo('/')}>
              <User size={14} />
              <span>View Customer Menu</span>
            </button>
          )}
        </div>

        <div className="sidebar-footer">
          <div className={`connection-indicator-panel ${connected ? 'connected' : 'disconnected'}`}>
            <div className="connection-info">
              <span className="connection-dot"></span>
              <span className="connection-label">
                {connected ? 'Live Sync' : 'Offline'}
              </span>
            </div>
            <span className="latency-display">{latency}</span>
          </div>
        </div>
      </aside>

      {/* Main Panel Content */}
      <div className="main-content">
        
        {/* Header Title with Search box */}
        <header className="content-header">
          <div className="view-title-container">
            <h2 className="view-title">
              {view === 'user' ? 'Gourmet Restaurant Menu' : 'Menu Operations Dashboard'}
            </h2>
            <p className="view-desc">
              {view === 'user' 
                ? 'Explore fresh culinary delicacies, synced directly with our active kitchen.' 
                : 'Manage dish visibility, add pricing models, and delete catalog records.'}
            </p>
          </div>

          <div className="header-actions">
            {view === 'admin' && (
              <button className="btn-floating-add" onClick={() => setAddDrawerOpen(true)}>
                <Plus size={16} />
                <span>Add New Dish</span>
              </button>
            )}

            <div className="search-wrapper">
              <Search size={16} className="search-icon-inside" />
              <input 
                type="text"
                className="search-field"
                placeholder={view === 'user' ? "Search delicious foods..." : "Search catalog ID / Name..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </header>

        {/* Admin Dashboard Graphics & Logs */}
        {view === 'admin' && (
          <>
            <section className="stats-container">
              <div className="stat-card blue">
                <div className="stat-icon-wrapper">
                  <Utensils size={20} />
                </div>
                <div className="stat-info">
                  <span className="stat-value">{totalSeeded}</span>
                  <span className="stat-label">Total catalog</span>
                </div>
              </div>
              <div className="stat-card teal">
                <div className="stat-icon-wrapper">
                  <Activity size={20} />
                </div>
                <div className="stat-info">
                  <span className="stat-value">{activeCount}</span>
                  <span className="stat-label">Published active</span>
                </div>
              </div>
              <div className="stat-card rose">
                <div className="stat-icon-wrapper">
                  <X size={20} />
                </div>
                <div className="stat-info">
                  <span className="stat-value">{draftCount}</span>
                  <span className="stat-label">Draft status</span>
                </div>
              </div>
              <div className="stat-card gold">
                <div className="stat-icon-wrapper">
                  <Star size={20} />
                </div>
                <div className="stat-info">
                  <span className="stat-value">{averageRating} ★</span>
                  <span className="stat-label">Average rating</span>
                </div>
              </div>
            </section>

            {/* SVG Charts and Real-Time Kitchen Log Rows */}
            <div className="analytics-row">
              <div className="analytics-chart-panel">
                <h3 className="panel-title">
                  <Activity size={16} color="#06b6d4" />
                  Hourly Order Volume & Traffic
                </h3>
                
                <div className="chart-svg-container">
                  <svg viewBox="0 0 500 180" width="100%" height="100%">
                    <defs>
                      <linearGradient id="chart-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.0" />
                      </linearGradient>
                      <filter id="glow-filter" x="-20%" y="-20%" width="140%" height="140%">
                        <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#06b6d4" floodOpacity="0.3" />
                      </filter>
                    </defs>
                    
                    {/* Grid lines */}
                    <line x1="10" y1="160" x2="490" y2="160" stroke="rgba(255,255,255,0.04)" />
                    <line x1="10" y1="120" x2="490" y2="120" stroke="rgba(255,255,255,0.04)" />
                    <line x1="10" y1="80" x2="490" y2="80" stroke="rgba(255,255,255,0.04)" />
                    <line x1="10" y1="40" x2="490" y2="40" stroke="rgba(255,255,255,0.04)" />
                    
                    {/* Area fill */}
                    <path 
                      d="M 10 160 Q 90 70, 170 110 T 330 50 T 490 60 L 490 160 Z" 
                      fill="url(#chart-grad)" 
                    />
                    
                    {/* Line path */}
                    <path 
                      d="M 10 160 Q 90 70, 170 110 T 330 50 T 490 60" 
                      stroke="#06b6d4" 
                      strokeWidth="3.5" 
                      fill="none" 
                      filter="url(#glow-filter)"
                    />
                    
                    {/* Dots */}
                    <circle cx="90" cy="80" r="4.5" fill="#ffffff" stroke="#06b6d4" strokeWidth="2.5" />
                    <circle cx="250" cy="80" r="4.5" fill="#ffffff" stroke="#06b6d4" strokeWidth="2.5" />
                    <circle cx="410" cy="55" r="4.5" fill="#ffffff" stroke="#06b6d4" strokeWidth="2.5" />
                  </svg>
                </div>
              </div>

              <div className="kitchen-logs-panel">
                <h3 className="panel-title">
                  <Utensils size={16} color="#10b981" />
                  Kitchen Event Streams
                </h3>
                
                <div className="logs-feed-container">
                  {logs.map((log) => (
                    <div key={log.id} className="log-item">
                      <div className="log-time-row">
                        <span>{log.time}</span>
                        <span style={{ 
                          color: log.type === 'db' ? '#10b981' : log.type === 'network' ? '#06b6d4' : '#9ca3af',
                          textTransform: 'uppercase',
                          fontWeight: '800'
                        }}>
                          {log.type}
                        </span>
                      </div>
                      <span className="log-text">{log.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Category Filter Pills */}
        {categoriesList.length > 1 && (
          <div className="filters-bar">
            {categoriesList.map((cat) => (
              <button
                key={cat}
                className={`filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Main Dishes Grid */}
        {loading ? (
          <div className="loader"></div>
        ) : filteredDishes.length === 0 ? (
          <div className="empty-state">
            <ChefHat size={48} />
            <h3>No culinary dishes found</h3>
            <p>
              {view === 'user' 
                ? 'No items match your category search filters.' 
                : 'Your menu catalog is empty. Click the button to add a new dish.'}
            </p>
          </div>
        ) : (
          <main className="dishes-grid-layout">
            {filteredDishes.map((dish) => (
              <article 
                key={dish.dishId} 
                id={`dish-card-${dish.dishId}`}
                className={`premium-dish-card ${updatedDishId === dish.dishId ? 'pulse-on-update' : ''}`}
              >
                <div className="card-media-wrapper">
                  <img 
                    src={dish.imageUrl} 
                    alt={dish.dishName} 
                    className="card-media-image"
                    loading="lazy"
                  />
                  <div className="card-image-gradient"></div>
                  
                  {/* Overlay tags */}
                  <span className="category-tag-badge">{dish.category || 'Main Course'}</span>
                  <span className="rating-overlay-badge">
                    <Star size={12} fill="#090b11" />
                    <span>{dish.rating || '4.5'}</span>
                  </span>
                </div>

                <div className="card-body">
                  <div className="dietary-labels-row">
                    {getDietaryPills(dish)}
                  </div>

                  <div className="card-title-row">
                    <h3 className="dish-title">{dish.dishName}</h3>
                    <span className="dish-price-text">₹{dish.price || '199'}</span>
                  </div>
                  
                  <div className="dish-meta-row">
                    <div className="meta-item">
                      <Clock size={12} />
                      <span>{dish.prepTime || '20 mins'}</span>
                    </div>
                    <div className="meta-item">
                      <Layers size={12} />
                      <span>ID: {dish.dishId}</span>
                    </div>
                  </div>

                  {/* Actions Area */}
                  {view === 'admin' ? (
                    <div className="admin-action-container">
                      <div className="admin-status-wrap">
                        <span className="status-subtext">Catalog State</span>
                        <span className={`status-maintext ${dish.isPublished ? 'published' : 'draft'}`}>
                          {dish.isPublished ? 'Active Menu' : 'Draft / Offline'}
                        </span>
                      </div>
                      
                      <div className="admin-buttons-wrap">
                        <label className="admin-switch" title="Toggle publication status">
                          <input
                            type="checkbox"
                            checked={dish.isPublished}
                            onChange={() => handleToggle(dish.dishId)}
                          />
                          <span className="admin-slider"></span>
                        </label>
                        
                        <button 
                          className="btn-trash"
                          onClick={() => handleDeleteDish(dish.dishId)}
                          title="Delete dish permanently"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="customer-action-container">
                      <button 
                        className="btn-purchase"
                        onClick={() => handleAddToCart(dish)}
                      >
                        <ShoppingBag size={15} />
                        <span>Order Now</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </main>
        )}
      </div>

      {/* Floating Checkout trigger */}
      {view === 'user' && cartItemsCount > 0 && (
        <button className="btn-floating-cart" onClick={() => { setCheckoutSuccess(false); setCartDrawerOpen(true); }}>
          <ShoppingBag size={16} />
          <span>Checkout Order</span>
          <span className="cart-floating-badge">{cartItemsCount}</span>
        </button>
      )}

      {/* Slide Drawer for Adding Dishes (Admin) */}
      {addDrawerOpen && (
        <div className="drawer-overlay" onClick={() => setAddDrawerOpen(false)}>
          <div className="drawer-container" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <h3 className="drawer-title">
                <Plus size={20} color="#06b6d4" />
                Add Premium Dish
              </h3>
              <button className="btn-close-drawer" onClick={() => setAddDrawerOpen(false)}>
                <X size={22} />
              </button>
            </div>

            <form className="drawer-form" onSubmit={handleAddDish}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span className="form-group-label">Dish Details</span>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '1.25rem' }}>
                  <input
                    type="text"
                    className="drawer-input"
                    placeholder="Dish Name (e.g. Tandoori Roti)"
                    value={newDishName}
                    onChange={(e) => setNewDishName(e.target.value)}
                    required
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '1.25rem' }}>
                  <input
                    type="url"
                    className="drawer-input"
                    placeholder="Image URL from Unsplash"
                    value={newDishImage}
                    onChange={(e) => setNewDishImage(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1 }}>
                  <span className="form-group-label">Price (₹)</span>
                  <input
                    type="number"
                    className="drawer-input"
                    placeholder="e.g. 150"
                    value={newDishPrice}
                    onChange={(e) => setNewDishPrice(e.target.value)}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <span className="form-group-label">Category</span>
                  <select 
                    className="drawer-input"
                    value={newDishCategory}
                    onChange={(e) => setNewDishCategory(e.target.value)}
                    style={{ background: '#0a0c16', cursor: 'pointer' }}
                  >
                    <option value="Main Course">Main Course</option>
                    <option value="South Indian">South Indian</option>
                    <option value="Breads">Breads</option>
                    <option value="Desserts">Desserts</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 1 }}>
                  <span className="form-group-label">Mock Rating</span>
                  <input
                    type="text"
                    className="drawer-input"
                    placeholder="e.g. 4.8"
                    value={newDishRating}
                    onChange={(e) => setNewDishRating(e.target.value)}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <span className="form-group-label">Prep Time</span>
                  <input
                    type="text"
                    className="drawer-input"
                    placeholder="e.g. 15 mins"
                    value={newDishPrepTime}
                    onChange={(e) => setNewDishPrepTime(e.target.value)}
                  />
                </div>
              </div>

              <label className="drawer-checkbox-row">
                <input
                  type="checkbox"
                  checked={newDishPublished}
                  onChange={(e) => setNewDishPublished(e.target.checked)}
                />
                <span>Publish directly on active menu</span>
              </label>

              <button type="submit" className="btn-submit-drawer">
                Create Menu Item
              </button>
            </form>
          </div>
        </div>
      )}

      {/* User Shopping Cart Drawer */}
      {cartDrawerOpen && (
        <div className="drawer-overlay" onClick={() => setCartDrawerOpen(false)}>
          <div className="drawer-container" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <h3 className="drawer-title">
                <ShoppingBag size={20} color="#8b5cf6" />
                Your Order Summary
              </h3>
              <button className="btn-close-drawer" onClick={() => setCartDrawerOpen(false)}>
                <X size={22} />
              </button>
            </div>

            {checkoutSuccess ? (
              <div className="success-checkout-container">
                <div className="success-icon-wrapper">
                  <CheckCircle2 size={48} />
                </div>
                <h3 style={{ color: '#fff', fontSize: '1.4rem', fontFamily: 'var(--font-display)', letterSpacing: '0.02em', textTransform: 'uppercase' }}>Order Placed!</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '0.5rem', fontWeight: 500 }}>
                  Your request has been routed to the active kitchen station.
                </p>
                <button 
                  className="btn-submit-drawer" 
                  style={{ width: '100%', marginTop: '2rem' }}
                  onClick={() => setCartDrawerOpen(false)}
                >
                  Return to Menu
                </button>
              </div>
            ) : cart.length === 0 ? (
              <div className="empty-state" style={{ border: 'none', background: 'transparent', padding: '4rem 1rem' }}>
                <ShoppingBag size={48} style={{ opacity: 0.3 }} />
                <h3>Your Cart is Empty</h3>
                <p>Add fresh dishes from the public menu view to compile an order.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span className="form-group-label" style={{ marginBottom: '1rem' }}>Ordered Delicacies</span>
                
                <div className="cart-summary-card">
                  {cart.map((item) => (
                    <div key={item.dishId} className="cart-item-row">
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ color: '#fff', fontWeight: 700 }}>{item.dishName}</span>
                        <span style={{ fontSize: '0.725rem', color: 'var(--text-muted)' }}>₹{item.price} each</span>
                      </div>
                      
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <button 
                          onClick={() => handleRemoveFromCart(item.dishId)}
                          style={{ background: 'rgba(255,255,255,0.05)', border: 'none', color: '#fff', borderRadius: '4px', width: '22px', height: '22px', cursor: 'pointer', fontWeight: 800 }}
                        >
                          -
                        </button>
                        <span style={{ fontWeight: '800' }}>{item.quantity}</span>
                        <button 
                          onClick={() => handleAddToCart({ dishId: item.dishId, dishName: item.dishName, price: item.price })}
                          style={{ background: 'rgba(255,255,255,0.05)', border: 'none', color: '#fff', borderRadius: '4px', width: '22px', height: '22px', cursor: 'pointer', fontWeight: 800 }}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                  
                  <div className="cart-total-row">
                    <span>Grand Total:</span>
                    <span style={{ color: 'var(--accent-teal)' }}>₹{cartTotal}</span>
                  </div>
                </div>

                <button className="btn-place-order" onClick={handlePlaceOrder}>
                  Place Kitchen Order
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Real-time Toast Sync System */}
      <div className="toast-container">
        {toasts.map((toast) => (
          <div 
            key={toast.id} 
            className={`toast ${toast.isBackendUpdate ? 'updated-backend' : ''}`}
          >
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="toast-message-title">
                {toast.isBackendUpdate ? 'Live Kitchen Sync' : 'User Notification'}
              </span>
              <span className="toast-message-desc">{toast.message}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
