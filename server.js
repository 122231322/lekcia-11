const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const envFile = ['mong.env', '.env']
  .map((name) => path.join(__dirname, name))
  .find((filePath) => fs.existsSync(filePath));

dotenv.config(envFile ? { path: envFile } : undefined);
const express = require('express');
const { connectDB } = require('./config/db');
const { seedDatabase } = require('./seed/initialData');
const { createCrudRouter, createSingletonRouter } = require('./routes/crudRouter');
const User = require('./models/User');
const Project = require('./models/Project');
const Contact = require('./models/Contact');

const app = express();
const port = process.env.PORT || 3002;

app.use(express.json());

// Request logger middleware
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${req.method} ${req.originalUrl}`);
  next();
});

// 1. მომხმარებლების რესურსი (MongoDB CRUD)
app.use('/users', createCrudRouter(User, 'User'));
app.use('/user', createSingletonRouter(User, 'User'));

// 2. პროექტების რესურსი (MongoDB CRUD)
app.use('/projects', createCrudRouter(Project, 'Project'));

// 3. კონტაქტების რესურსი (MongoDB CRUD)
app.use('/contacts', createCrudRouter(Contact, 'Contact'));
app.use('/contact', createSingletonRouter(Contact, 'Contact'));

// Error handling middleware
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ error: err.message });
  }
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

async function startServer() {
  await connectDB();
  await seedDatabase();

  return app.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
}

app.startServer = startServer;
module.exports = app;
