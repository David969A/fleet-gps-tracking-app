import { z } from "zod";

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function sendCreated(res, data) {
  return res.status(201).json({ data });
}

export function getDateWindow(query = {}, defaultDays = 30) {
  const end = query.endDate ? new Date(query.endDate) : new Date();
  const start = query.startDate
    ? new Date(query.startDate)
    : new Date(end.getTime() - defaultDays * 24 * 60 * 60 * 1000);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    throw new ApiError(400, "Use a valid date range where startDate is before endDate.");
  }

  return { start, end };
}

export function optionalNumber(value) {
  if (value === "" || value === null || value === undefined) {
    return undefined;
  }

  return Number(value);
}

export const idParamSchema = z.object({
  id: z.string().min(1)
});

