const config = require("../config/config");

const globalErrorHandler = (err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    const code = err.code || "INTERNAL";
    const traceId = req.traceId || "";

    if (req.traceId) {
        res.set("X-Trace-Id", req.traceId);
    }

    return res.status(statusCode).json({
        status: statusCode,
        code,
        message: err.message,
        traceId,
        errorStack: config.nodeEnv === "development" ? err.stack : ""
    })
}

module.exports = globalErrorHandler;
