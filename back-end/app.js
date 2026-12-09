require('dotenv').config();
const express = require('express');
const globalErrorHandler = require("./middlewares/globalErrorHandler");
const notFound = require('./middlewares/notFound');
const healthRouter = require('./routes/health');
const connectDB = require('./config/database');
const config = require('./config/config');
const cors = require("cors");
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
app.use(express.json());

// Root endpoint
app.get('/', (req, res) => {
  res.json({ message: 'Hello, World POS server!' });
});

// Health check
app.use('/api/health', healthRouter);

// Rutas inexistentes → globalErrorHandler
app.use(notFound);

// Global Error Handler
app.use(globalErrorHandler);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});