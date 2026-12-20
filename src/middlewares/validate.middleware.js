
import AppError from "../utils/AppError.js";

const validate = (schema, source = "body") => {
  return (req, res, next) => {
    const input = req[source];

    const result = schema.safeParse(input);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      }));

      const error = new AppError("Request validation failed.", 400);

      error.details = errors;

      return next(error);
    }

    req.validatedBody = result.data;

    next();
  };
};

export default validate;
