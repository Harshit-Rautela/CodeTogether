import express from "express";

import {
  register,
  login,
  logout,
  getCurrentUser,
  updateProfile,
  updateAvatar,
  changePassword
} from "../controllers/authController.js";

import authMiddleware from "../middleware/authMiddleware.js";
import avatarUpload from "../middleware/avatarUpload.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/logout", authMiddleware, logout);
router.get("/me", authMiddleware, getCurrentUser);

router.patch("/profile", authMiddleware, updateProfile);
router.patch("/password", authMiddleware, changePassword);
router.patch(
  "/profile/avatar",
  authMiddleware,
  (req, res, next) => {
    avatarUpload.single("avatar")(req, res, (error) => {
      if (error) {
        return res.status(400).json({
          success: false,
          message: error.message || "Unable to upload image.",
        });
      }

      next();
    });
  },
  updateAvatar
);

export default router;