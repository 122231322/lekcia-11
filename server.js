const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const envFile = ['.env', 'mong.env']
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

function pickFields(source, fields) {
  const result = {};
  for (const field of fields) {
    if (source && Object.prototype.hasOwnProperty.call(source, field)) {
      result[field] = source[field];
    }
  }
  return result;
}

function handleApiError(res, error, fallbackMessage) {
  if (error.name === 'ValidationError') {
    const errorMessages = Object.values(error.errors).map((err) => err.message);
    return res.status(400).json({
      message: 'ვალიდაციის შეცდომა',
      errors: errorMessages,
    });
  }

  if (error.name === 'CastError') {
    return res.status(400).json({
      message: 'არასწორი ID ფორმატი',
    });
  }

  return res.status(500).json({
    message: fallbackMessage,
    error: error.message,
  });
}

function registerApiRoutes(basePath, Model, { fields, itemKey, label }) {
  app.post(basePath, async (req, res) => {
    try {
      const created = await Model.create(pickFields(req.body, fields));
      res.status(201).json({
        message: `${label} წარმატებით შეინახა ბაზაში`,
        [itemKey]: created,
      });
    } catch (error) {
      handleApiError(res, error, 'სერვერის შეცდომა მონაცემების შენახვისას');
    }
  });

  app.get(basePath, async (req, res) => {
    try {
      const items = await Model.find();
      res.status(200).json(items);
    } catch (error) {
      handleApiError(res, error, 'სერვერის შეცდომა მონაცემების წამოღებისას');
    }
  });

  app.get(`${basePath}/:id`, async (req, res) => {
    try {
      const item = await Model.findById(req.params.id);
      if (!item) {
        return res.status(404).json({ message: `${label} ვერ მოიძებნა` });
      }
      res.status(200).json(item);
    } catch (error) {
      handleApiError(res, error, 'სერვერის შეცდომა მონაცემის წამოღებისას');
    }
  });

  app.put(`${basePath}/:id`, async (req, res) => {
    try {
      const updated = await Model.findByIdAndUpdate(
        req.params.id,
        pickFields(req.body, fields),
        { returnDocument: 'after', runValidators: true }
      );
      if (!updated) {
        return res.status(404).json({ message: `${label} ვერ მოიძებნა` });
      }
      res.status(200).json({
        message: `${label} წარმატებით განახლდა`,
        [itemKey]: updated,
      });
    } catch (error) {
      handleApiError(res, error, 'სერვერის შეცდომა მონაცემის განახლებისას');
    }
  });

  app.delete(`${basePath}/:id`, async (req, res) => {
    try {
      const deleted = await Model.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return res.status(404).json({ message: `${label} ვერ მოიძებნა` });
      }
      res.status(200).json({
        message: `${label} წარმატებით წაიშალა`,
        [itemKey]: deleted,
      });
    } catch (error) {
      handleApiError(res, error, 'სერვერის შეცდომა მონაცემის წაშლისას');
    }
  });
}

// 1. მომხმარებლების რესურსი (MongoDB CRUD)
registerApiRoutes('/api/users', User, {
  fields: ['firstName', 'lastName', 'age', 'position', 'email'],
  itemKey: 'user',
  label: 'მომხმარებელი',
});
app.use('/users', createCrudRouter(User, 'User'));
app.use('/user', createSingletonRouter(User, 'User'));

// 2. პროექტების რესურსი (MongoDB CRUD)
registerApiRoutes('/api/projects', Project, {
  fields: ['title', 'description', 'technologies', 'link'],
  itemKey: 'project',
  label: 'პროექტი',
});
app.use('/projects', createCrudRouter(Project, 'Project'));

// 3. კონტაქტების რესურსი (MongoDB CRUD)
registerApiRoutes('/api/contacts', Contact, {
  fields: ['email', 'phone', 'location', 'github', 'linkedin'],
  itemKey: 'contact',
  label: 'კონტაქტი',
});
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
