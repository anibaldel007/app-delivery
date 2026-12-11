require('dotenv').config();
const express = require('express');
const globalErrorHandler = require("./middlewares/globalErrorHandler");
const notFound = require('./middlewares/notFound');
const healthRouter = require('./routes/health');
const ordersRouter = require('./routes/orders');
const catalogRouter = require('./routes/catalog');
const eventsRouter = require('./routes/events');
const connectDB = require('./config/database');
const config = require('./config/config');
const cors = require("cors");
const requestTrace = require('./middlewares/requestTrace');
const dns = require("dns");
const app = express();
const PORT = config.port;

if (process.env.NODE_ENV !== "production") {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
}
connectDB();

// Middlewares
app.use(cors({
    credentials: true,
    origin: config.clientOrigin.split(",").map((origin) => origin.trim())
}))
app.use(requestTrace);
app.use(express.json());

// Root endpoint
app.get('/', (req, res) => {
  res.json({ message: 'Hello, World POS server!' });
});

// Health check
app.use('/api/health', healthRouter);

// API REST
app.use('/api/orders', ordersRouter);
app.use('/api/events', eventsRouter);
app.use('/api', catalogRouter);

// Rutas inexistentes → globalErrorHandler
app.use(notFound);

// Global Error Handler
app.use(globalErrorHandler);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});