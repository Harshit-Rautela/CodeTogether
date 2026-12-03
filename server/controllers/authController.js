
import bcrypt from "bcryptjs";
import { z } from "zod";
import cookieOptions from "../utils/cookieOptions.js";
import User from "../models/User.js";
import generateToken from "../utils/generateToken.js";
import {
  uploadAvatar,
  deleteCloudinaryImage,
} from "../utils/cloudinaryUpload.js";


const registerSchema = z.object({
  name: z.string().trim().min(2).max(50),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(50),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72),
});

export const updateProfile = async (req, res) => {
  try {
    const validation = updateProfileSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid name (2–50 characters).",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { name: validation.data.name },
      {
        new: true,
        runValidators: true,
      }
    ).select("_id name email avatarUrl");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to update profile.",
    });
  }
};

export const updateAvatar = async (req, res) => {
  let uploadedImage;
  let avatarSaved = false;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select an image to upload.",
      });
    }

    const currentUser = await User.findById(req.user._id);

    if (!currentUser) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Preserve the old image before replacing it.
    const previousAvatarPublicId = currentUser.avatarPublicId;

    // Upload the new image to Cloudinary.
    uploadedImage = await uploadAvatar(req.file.buffer);

    // Update the user's avatar details.
    currentUser.avatarUrl = uploadedImage.url;
    currentUser.avatarPublicId = uploadedImage.publicId;

    await currentUser.save();
    avatarSaved = true;

    // Delete the old image only after MongoDB is updated.
    if (
      previousAvatarPublicId &&
      previousAvatarPublicId !== uploadedImage.publicId
    ) {
      try {
        await deleteCloudinaryImage(previousAvatarPublicId);
      } catch (error) {
        console.error("Unable to delete previous avatar:", error.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Profile picture updated successfully.",
      user: {
        id: currentUser._id,
        name: currentUser.name,
        email: currentUser.email,
        avatarUrl: currentUser.avatarUrl,
      },
    });
  } catch (error) {
    // If MongoDB update failed, remove the newly uploaded image.
    if (uploadedImage?.publicId && !avatarSaved) {
      try {
        await deleteCloudinaryImage(uploadedImage.publicId);
      } catch (cleanupError) {
        console.error("Unable to clean up uploaded avatar:", cleanupError.message);
      }
    }

    console.error("Avatar update failed:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to update profile picture.",
    });
  }
};
export const register = async (req, res) => {
  try {
    const validation = registerSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const { name, email, password } = validation.data;
    const normalizedEmail = email.toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      email: normalizedEmail,
      passwordHash,
    });

    const token = generateToken(user._id.toString());

    res.cookie("token", token, cookieOptions);

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to register account",
    });
  }
};

export const login = async (req, res) => {
  try {
    const validation = loginSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid login details",
      });
    }

    const { email, password } = validation.data;

    const user = await User.findOne({
      email: email.toLowerCase(),
    }).select("+passwordHash");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const token = generateToken(user._id.toString());

    res.cookie("token", token, cookieOptions);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to log in",
    });
  }
};

export const logout = (req, res) => {
  res.clearCookie("token", {
    ...cookieOptions,
    maxAge: undefined,
  });

  return res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
};

export const changePassword = async (req, res) => {
  try {
    const validation = changePasswordSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid password details.",
      });
    }

    const { currentPassword, newPassword } = validation.data;

    // Retrieve the password hash explicitly because its schema
    // configuration has select: false.
    const user = await User.findById(req.user._id)
      .select("+passwordHash");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Verify the existing password.
    const passwordMatches = await bcrypt.compare(
      currentPassword,
      user.passwordHash
    );

    if (!passwordMatches) {
      return res.status(400).json({
        success: false,
        message: "Your current password is incorrect.",
      });
    }

    // Prevent changing the password to the same password.
    const isSamePassword = await bcrypt.compare(
      newPassword,
      user.passwordHash
    );

    
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "Your new password must be different from your current password.",
      });
    }

    // Hash and save the new password.
    user.passwordHash = await bcrypt.hash(newPassword, 12);

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully.",
    });
  } catch (error) {
    console.error("Change password error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to change password.",
    });
  }
};

export const getCurrentUser = async (req, res) => {
  return res.status(200).json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      avatarUrl: req.user.avatarUrl,
    },
  });
};
