import { Prisma } from "@prisma/client";
import { ApiError } from "../utils/http.js";

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route ${req.method} ${req.originalUrl} was not found.`));
}

export function errorHandler(error, _req, res, _next) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      res.status(409).json({ error: "A record with that unique value already exists." });
      return;
    }

    if (error.code === "P2025") {
      res.status(404).json({ error: "The requested record was not found." });
      return;
    }
  }

  const status = error.status || 500;
  const response = {
    error: status === 500 ? "Unexpected server error." : error.message
  };

  if (error.details) {
    response.details = error.details;
  }

  if (status === 500) {
    console.error(error);
  }

  res.status(status).json(response);
}

