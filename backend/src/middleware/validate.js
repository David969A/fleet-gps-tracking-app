import { ApiError } from "../utils/http.js";

export function validate(schema, source = "body") {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req[source]);

    if (!parsed.success) {
      next(
        new ApiError(
          400,
          "Request validation failed.",
          parsed.error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message
          }))
        )
      );
      return;
    }

    req.validated = parsed.data;
    next();
  };
}

