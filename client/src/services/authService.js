
import api from "./api";

const register = async (userData) => {
  const response = await api.post("/auth/register", userData);
  return response.data;
};

const login = async (credentials) => {
  const response = await api.post("/auth/login", credentials);
  return response.data;
};

const logout = async () => {
  const response = await api.post("/auth/logout");
  return response.data;
};

const getCurrentUser = async () => {
  const response = await api.get("/auth/me");
  return response.data;
};

const updateProfile = async (profileData) => {
  const response = await api.patch("/auth/profile", profileData);
  return response.data;
};

const updateAvatar = async (formData) => {
  const response = await api.patch(
    "/auth/profile/avatar",
    formData,
    {
      headers: {
        "Content-Type": undefined,
      },
    }
  );

  return response.data;
};

const changePassword = async (passwordData) => {
  const response = await api.patch(
    "/auth/password",
    passwordData
  );

  return response.data;
};

const authService = {
  register,
  login,
  logout,
  getCurrentUser,
  updateProfile,
  updateAvatar,
  changePassword
};

export default authService;
