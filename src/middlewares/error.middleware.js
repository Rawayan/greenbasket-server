
const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = error.statusCode || 500;
  let message = error.message || "Internal server error.";
  let errors = error.details;

  if (error.name === "ZodError") {
    statusCode = 400;
    message = "Request validation failed.";

    errors = error.issues?.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
  }

  if (error.name === "ValidationError") {
    statusCode = 400;
    message = "Database validation failed.";

    errors = Object.values(error.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  }

  if (error.code === 11000) {
    statusCode = 409;
    message = "A record with this value already exists.";

    const duplicateField = Object.keys(error.keyPattern || {})[0];

    if (duplicateField) {
      errors = [{
        field: duplicateField,
        message: `${duplicateField} must be unique.`,
      }];
    }
  }

  if (error.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource identifier.";
  }

  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    "body" in error
  ) {
    statusCode = 400;
    message = "Invalid JSON request body.";
  }

  if (error.message === "Origin is not allowed by CORS.") {
    statusCode = 403;
    message = error.message;
  }

  if (error.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large.";
  }

  if (statusCode >= 500) {
    console.error("[API ERROR]", {
      method: req.method,
      path: req.originalUrl,
      message: error.message,
      stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
    });

    message = "Internal server error.";
  }

  const response = {
    success: false,
    message,
  };

  if (errors && process.env.NODE_ENV !== "production") {
    response.errors = errors;
  }

  if (process.env.NODE_ENV === "development" && statusCode < 500) {
    response.stack = error.stack;
  }

  res.status(statusCode).json(response);
};

export default errorHandler;
