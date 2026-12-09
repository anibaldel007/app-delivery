require("dotenv").config();

const config = Object.freeze({
   port: process.env.PORT || 8000,
   databaseURI: process.env.MONGODB_URI || "mongodb://localhost:27017/anibaldel",
   nodeEnv: process.env.NODE_ENV || "development",
   clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:8080",
});

module.exports = config;