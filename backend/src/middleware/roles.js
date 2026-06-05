import { ApiError } from "../utils/http.js";

export const writeRoles = ["OWNER", "ADMIN", "MANAGER", "DISPATCHER"];
export const adminRoles = ["OWNER", "ADMIN"];

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user.role)) {
      next(new ApiError(403, "Your role does not allow this action."));
      return;
    }

    next();
  };
}

