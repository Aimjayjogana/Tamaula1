
import { allow } from "./auth.js";

export function requireLgaAdmin(req, res, next) {
  if (req.user?.role !== "lga_admin") {
    return res.status(403).json({
      message: "Only an LGA Admin can access this resource."
    });
  }

  if (!req.user.lga || !String(req.user.lga).trim()) {
    return res.status(403).json({
      message: "Your account has no assigned LGA. Contact the Super Admin."
    });
  }

  return next();
}

export const lgaAdminAccess = [
  allow("lga_admin"),
  requireLgaAdmin
];
