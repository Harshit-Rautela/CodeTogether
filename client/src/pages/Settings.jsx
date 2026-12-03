
import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useTheme } from "../context/ThemeContext";
import {
  Code2,
  LayoutDashboard,
  FolderCode,
  Settings as SettingsIcon,
  LogOut,
  UserRound,
  Palette,
  Shield,
  Bell,
  SlidersHorizontal,
  ChevronRight,
  Check,
  LockKeyhole,
  Camera,
  Pencil,
  X,
  Save,
  Eye, EyeOff
} from "lucide-react";
import { useEditorSettings } from "../context/EditorSettingsContext.jsx";
import authService from "../services/authService.js";
import { useAuth } from "../context/AuthContext.jsx";

import "../styles/dashboard.css";
import "../styles/settings.css";

const SETTINGS_SECTIONS = [
  {
    id: "profile",
    label: "Profile",
    description: "Manage your personal information",
    icon: UserRound,
  },
  {
    id: "appearance",
    label: "Appearance",
    description: "Customize how CodeTogether looks",
    icon: Palette,
  },
  {
    id: "editor",
    label: "Editor",
    description: "Set your coding preferences",
    icon: SlidersHorizontal,
  },
  {
    id: "security",
    label: "Security",
    description: "Manage your account security",
    icon: Shield,
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Choose what you hear about",
    icon: Bell,
  },
  {
    id: "account",
    label: "Account",
    description: "Manage your CodeTogether account",
    icon: LockKeyhole,
  },
];

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

function Settings() {
  const { user, logout, updateProfile, updateAvatar } = useAuth();
  const navigate = useNavigate();

  const fileInputRef = useRef(null);

  const [activeSection, setActiveSection] = useState("profile");

  const [name, setName] = useState(user?.name || "");
  const [isEditingName, setIsEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState("");
  const [nameSuccess, setNameSuccess] = useState("");

  const [selectedAvatar, setSelectedAvatar] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [avatarSuccess, setAvatarSuccess] = useState("");
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const {
    preferences,
    setTheme,
    setAccent,
    setDensity,
  } = useTheme();
  const {
    settings: editorSettings,
    updateSetting: updateEditorSetting,
    resetSettings: resetEditorSettings,
  } = useEditorSettings();

  useEffect(() => {
    setName(user?.name || "");
  }, [user?.name]);

  useEffect(() => {
    if (!selectedAvatar) {
      setAvatarPreview("");
      return;
    }

    const previewUrl = URL.createObjectURL(selectedAvatar);
    setAvatarPreview(previewUrl);

    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [selectedAvatar]);

  const initials =
    user?.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U";

  const selectedSection = SETTINGS_SECTIONS.find(
    (section) => section.id === activeSection
  );

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();

    setPasswordError("");
    setPasswordSuccess("");

    const {
      currentPassword,
      newPassword,
      confirmPassword,
    } = passwordData;

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Please fill in all password fields.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("Your new password must contain at least 8 characters.");
      return;
    }

    if (newPassword.length > 72) {
      setPasswordError("Your new password cannot exceed 72 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Your new passwords do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError("Your new password must be different from your current password.");
      return;
    }

    try {
      setChangingPassword(true);

      await authService.changePassword({
        currentPassword,
        newPassword,
      });

      setPasswordData({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });

      setPasswordSuccess("Your password has been changed successfully.");
    } catch (error) {
      setPasswordError(
        error.response?.data?.message ||
        "Unable to change your password. Please try again."
      );
    } finally {
      setChangingPassword(false);
    }
  };

  const handleNameSubmit = async (event) => {
    event.preventDefault();

    const trimmedName = name.trim();

    setNameError("");
    setNameSuccess("");

    if (trimmedName.length < 2 || trimmedName.length > 50) {
      setNameError("Name must contain between 2 and 50 characters.");
      return;
    }

    if (trimmedName === user?.name) {
      setIsEditingName(false);
      return;
    }

    try {
      setSavingName(true);

      await updateProfile({ name: trimmedName });

      setNameSuccess("Your display name has been updated.");
      setIsEditingName(false);
    } catch (error) {
      setNameError(
        error.response?.data?.message ||
        "Unable to update your display name. Please try again."
      );
    } finally {
      setSavingName(false);
    }
  };

  const handleCancelNameEdit = () => {
    setName(user?.name || "");
    setNameError("");
    setNameSuccess("");
    setIsEditingName(false);
  };

  const handleAvatarSelection = (event) => {
    const file = event.target.files?.[0];

    setAvatarError("");
    setAvatarSuccess("");

    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setAvatarError("Please select a JPG, PNG, or WebP image.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_AVATAR_SIZE) {
      setAvatarError("Image size must not exceed 5 MB.");
      event.target.value = "";
      return;
    }

    setSelectedAvatar(file);
  };

  const handleAvatarUpload = async () => {
    if (!selectedAvatar) return;

    setAvatarError("");
    setAvatarSuccess("");

    try {
      setUploadingAvatar(true);

      const formData = new FormData();
      formData.append("avatar", selectedAvatar);

      await updateAvatar(formData);

      setSelectedAvatar(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setAvatarSuccess("Your profile picture has been updated.");
    } catch (error) {
      setAvatarError(
        error.response?.data?.message ||
        "Unable to upload your profile picture. Please try again."
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCancelAvatar = () => {
    setSelectedAvatar(null);
    setAvatarError("");
    setAvatarSuccess("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const avatarUrl = avatarPreview || user?.avatarUrl;

  return (
    <div className="dashboard-layout settings-layout">

      {/* Sidebar */}
      <aside className="dashboard-sidebar">

        <NavLink to="/" className="dashboard-brand">
          <span className="dashboard-brand-icon">
            <Code2 size={23} />
          </span>

          <span>CodeTogether</span>
        </NavLink>

        <div className="sidebar-section">
          <span className="sidebar-label">WORKSPACE</span>

          <NavLink
            to="/dashboard"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >
            <LayoutDashboard size={19} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/dashboard#recent-rooms"
            className="sidebar-link"
          >
            <FolderCode size={19} />
            <span>My Rooms</span>
          </NavLink>
        </div>

        <div className="sidebar-section sidebar-bottom">
          <span className="sidebar-label">PREFERENCES</span>

          <NavLink to="/settings" className="sidebar-link active">
            <SettingsIcon size={19} />
            <span>Settings</span>
          </NavLink>
        </div>

        {/* User profile */}
        <div className="sidebar-profile">
          <div className="profile-avatar">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="Profile" />
            ) : (
              initials
            )}
          </div>

          <div className="profile-details">
            <strong>{user?.name || "Developer"}</strong>
            <span>{user?.email || "Your account"}</span>
          </div>

          <button
            className="logout-icon-button"
            onClick={handleLogout}
            title="Log out"
            aria-label="Log out"
          >
            <LogOut size={18} />
          </button>
        </div>

      </aside>

      {/* Main content */}
      <main className="dashboard-main settings-main">

        <header className="dashboard-topbar">
          <div className="dashboard-breadcrumb">
            <span>Preferences</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Settings</strong>
          </div>

          <div className="dashboard-user">
            <span className="online-indicator" />
            <span>Personal Workspace</span>
          </div>
        </header>

        <div className="settings-content">

          {/* Page heading */}
          <div className="settings-page-heading">
            <div>
              <span className="settings-eyebrow">
                PREFERENCES
              </span>

              <h1>Settings</h1>

              <p>
                Manage your account and customize your
                CodeTogether experience.
              </p>
            </div>
          </div>

          {/* Settings layout */}
          <div className="settings-shell">

            {/* Settings navigation */}
            <nav
              className="settings-nav"
              aria-label="Settings sections"
            >
              <span className="settings-nav-heading">
                PERSONAL SETTINGS
              </span>

              {SETTINGS_SECTIONS.map((section) => {
                const Icon = section.icon;
                const isActive = activeSection === section.id;

                return (
                  <button
                    type="button"
                    key={section.id}
                    className={`settings-nav-item ${isActive ? "active" : ""
                      }`}
                    onClick={() => setActiveSection(section.id)}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <Icon size={18} />

                    <span className="settings-nav-copy">
                      <strong>{section.label}</strong>
                      <small>{section.description}</small>
                    </span>

                    <ChevronRight size={16} />
                  </button>
                );
              })}
            </nav>

            {/* Selected settings section */}
            <section className="settings-panel">

              <div className="settings-panel-heading">
                <div className="settings-panel-icon">
                  {selectedSection && (
                    <selectedSection.icon size={21} />
                  )}
                </div>

                <div>
                  <h2>{selectedSection?.label}</h2>
                  <p>{selectedSection?.description}</p>
                </div>
              </div>

              {/* Profile section */}
              {activeSection === "profile" ? (
                <div className="settings-section-content">

                  {/* Profile picture */}
                  <div className="settings-profile-card">

                    <div className="settings-avatar-wrapper">
                      <div className="settings-large-avatar">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt="Profile"
                          />
                        ) : (
                          initials
                        )}
                      </div>

                      <button
                        type="button"
                        className="settings-avatar-edit"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingAvatar}
                        aria-label="Choose profile picture"
                        title="Change profile picture"
                      >
                        <Camera size={15} />
                      </button>
                    </div>

                    <div className="settings-profile-details">
                      <strong>
                        {user?.name || "Developer"}
                      </strong>

                      <span>
                        {user?.email || "No email available"}
                      </span>

                      <small>
                        JPG, PNG or WebP. Maximum 5 MB.
                      </small>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAvatarSelection}
                        hidden
                      />
                    </div>
                  </div>

                  {avatarError && (
                    <div className="settings-feedback error">
                      {avatarError}
                    </div>
                  )}

                  {avatarSuccess && (
                    <div className="settings-feedback success">
                      <Check size={15} />
                      {avatarSuccess}
                    </div>
                  )}

                  {selectedAvatar && (
                    <div className="settings-avatar-actions">
                      <span>
                        Selected: {selectedAvatar.name}
                      </span>

                      <div>
                        <button
                          type="button"
                          className="settings-secondary-button"
                          onClick={handleCancelAvatar}
                          disabled={uploadingAvatar}
                        >
                          <X size={15} />
                          Cancel
                        </button>

                        <button
                          type="button"
                          className="settings-primary-button"
                          onClick={handleAvatarUpload}
                          disabled={uploadingAvatar}
                        >
                          {uploadingAvatar ? (
                            "Uploading..."
                          ) : (
                            <>
                              <Camera size={15} />
                              Upload picture
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Personal information */}
                  <div className="settings-info-group">

                    <div className="settings-info-heading">
                      <div>
                        <h3>Personal information</h3>

                        <p>
                          Manage the information associated
                          with your CodeTogether account.
                        </p>
                      </div>

                      {!isEditingName && (
                        <button
                          type="button"
                          className="settings-edit-button"
                          onClick={() => {
                            setName(user?.name || "");
                            setNameError("");
                            setNameSuccess("");
                            setIsEditingName(true);
                          }}
                        >
                          <Pencil size={14} />
                          Edit name
                        </button>
                      )}
                    </div>

                    {/* Display name */}
                    <form onSubmit={handleNameSubmit}>
                      {isEditingName ? (
                        <div className="settings-name-editor">
                          <label htmlFor="display-name">
                            Display name
                          </label>

                          <input
                            id="display-name"
                            type="text"
                            value={name}
                            onChange={(event) => {
                              setName(event.target.value);
                              setNameError("");
                              setNameSuccess("");
                            }}
                            minLength={2}
                            maxLength={50}
                            autoFocus
                            disabled={savingName}
                          />

                          <div className="settings-name-actions">
                            <button
                              type="button"
                              className="settings-secondary-button"
                              onClick={handleCancelNameEdit}
                              disabled={savingName}
                            >
                              <X size={15} />
                              Cancel
                            </button>

                            <button
                              type="submit"
                              className="settings-primary-button"
                              disabled={savingName}
                            >
                              {savingName ? (
                                "Saving..."
                              ) : (
                                <>
                                  <Save size={15} />
                                  Save changes
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="settings-field">
                          <span>Display name</span>

                          <strong>
                            {user?.name || "Not provided"}
                          </strong>
                        </div>
                      )}
                    </form>

                    {nameError && (
                      <div className="settings-feedback error">
                        {nameError}
                      </div>
                    )}

                    {nameSuccess && (
                      <div className="settings-feedback success">
                        <Check size={15} />
                        {nameSuccess}
                      </div>
                    )}

                    {/* Email */}
                    <div className="settings-field">
                      <span>Email address</span>

                      <strong>
                        {user?.email || "Not provided"}
                      </strong>
                    </div>

                    <div className="settings-note">
                      <LockKeyhole size={16} />

                      <span>
                        Your email address is currently read-only.
                        Profile changes are saved to your account.
                      </span>
                    </div>

                  </div>
                </div>
              ) : activeSection === "appearance" ? (

                /* Appearance section */
                <div className="settings-section-content">

                  {/* Theme selection */}
                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Theme</h3>
                      <p>
                        Choose how CodeTogether looks across your device.
                      </p>
                    </div>

                    <div className="appearance-options">
                      {[
                        { value: "dark", label: "Dark" },
                        { value: "light", label: "Light" },
                        { value: "system", label: "System" },
                      ].map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={`appearance-option ${preferences.theme === option.value
                            ? "selected"
                            : ""
                            }`}
                          onClick={() => setTheme(option.value)}
                          aria-pressed={preferences.theme === option.value}
                        >
                          <span>{option.label}</span>

                          {preferences.theme === option.value && (
                            <Check size={16} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Accent colour */}
                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Accent Colour</h3>
                      <p>
                        Customize the highlight colour used throughout
                        the interface.
                      </p>
                    </div>

                    <div className="accent-options">
                      {[
                        {
                          value: "purple",
                          label: "Purple",
                          color: "#8b5cf6",
                        },
                        {
                          value: "blue",
                          label: "Blue",
                          color: "#3b82f6",
                        },
                        {
                          value: "green",
                          label: "Green",
                          color: "#22c55e",
                        },
                        {
                          value: "orange",
                          label: "Orange",
                          color: "#f97316",
                        },
                      ].map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={`accent-option ${preferences.accent === option.value
                            ? "selected"
                            : ""
                            }`}
                          onClick={() => setAccent(option.value)}
                          aria-label={option.label}
                          aria-pressed={preferences.accent === option.value}
                        >
                          <span
                            className="accent-swatch"
                            style={{ backgroundColor: option.color }}
                          />

                          <span>{option.label}</span>

                          {preferences.accent === option.value && (
                            <Check size={16} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interface density */}
                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Interface Density</h3>
                      <p>
                        Adjust the spacing between interface elements.
                      </p>
                    </div>

                    <div className="appearance-options">
                      {[
                        {
                          value: "comfortable",
                          label: "Comfortable",
                          description: "More breathing room",
                        },
                        {
                          value: "compact",
                          label: "Compact",
                          description: "More content on screen",
                        },
                      ].map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={`appearance-option density-option ${preferences.density === option.value
                            ? "selected"
                            : ""
                            }`}
                          onClick={() => setDensity(option.value)}
                          aria-pressed={
                            preferences.density === option.value
                          }
                        >
                          <span className="density-label">
                            {option.label}
                          </span>

                          <small>{option.description}</small>

                          {preferences.density === option.value && (
                            <Check size={16} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                </div>

              ) : activeSection === "editor" ? (

                /* Editor section */
                <div className="settings-section-content">

                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Font Size</h3>
                      <p>Choose the size of your code text.</p>
                    </div>

                    <select
                      className="editor-setting-select"
                      value={editorSettings.fontSize}
                      onChange={(event) =>
                        updateEditorSetting("fontSize", Number(event.target.value))
                      }
                    >
                      {[12, 13, 14, 15, 16, 18, 20].map((size) => (
                        <option key={size} value={size}>
                          {size}px
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Font Family</h3>
                      <p>Select the font used to display your code.</p>
                    </div>

                    <select
                      className="editor-setting-select"
                      value={editorSettings.fontFamily}
                      onChange={(event) =>
                        updateEditorSetting("fontFamily", event.target.value)
                      }
                    >
                      <option value="Consolas">Consolas</option>
                      <option value="Courier New">Courier New</option>
                      <option value="Monaco">Monaco</option>
                      <option value="monospace">System Monospace</option>
                    </select>
                  </div>

                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Tab Size</h3>
                      <p>Number of spaces inserted when you press Tab.</p>
                    </div>

                    <select
                      className="editor-setting-select"
                      value={editorSettings.tabSize}
                      onChange={(event) =>
                        updateEditorSetting("tabSize", Number(event.target.value))
                      }
                    >
                      <option value={2}>2 spaces</option>
                      <option value={4}>4 spaces</option>
                      <option value={8}>8 spaces</option>
                    </select>
                  </div>

                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Word Wrap</h3>
                      <p>Automatically wrap long lines inside the editor.</p>
                    </div>

                    <div className="editor-setting-options">
                      <button
                        type="button"
                        className={`appearance-option ${editorSettings.wordWrap === "on" ? "selected" : ""
                          }`}
                        onClick={() => updateEditorSetting("wordWrap", "on")}
                        aria-pressed={editorSettings.wordWrap === "on"}
                      >
                        On
                        {editorSettings.wordWrap === "on" && <Check size={16} />}
                      </button>

                      <button
                        type="button"
                        className={`appearance-option ${editorSettings.wordWrap === "off" ? "selected" : ""
                          }`}
                        onClick={() => updateEditorSetting("wordWrap", "off")}
                        aria-pressed={editorSettings.wordWrap === "off"}
                      >
                        Off
                        {editorSettings.wordWrap === "off" && <Check size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Minimap</h3>
                      <p>Show a code overview on the right side of the editor.</p>
                    </div>

                    <label className="editor-setting-toggle">
                      <input
                        type="checkbox"
                        checked={editorSettings.minimap}
                        onChange={(event) =>
                          updateEditorSetting("minimap", event.target.checked)
                        }
                      />
                      <span>{editorSettings.minimap ? "Enabled" : "Disabled"}</span>
                    </label>
                  </div>

                  <div className="appearance-group">
                    <div className="appearance-group-info">
                      <h3>Line Numbers</h3>
                      <p>Show or hide line numbers beside your code.</p>
                    </div>

                    <label className="editor-setting-toggle">
                      <input
                        type="checkbox"
                        checked={editorSettings.lineNumbers}
                        onChange={(event) =>
                          updateEditorSetting("lineNumbers", event.target.checked)
                        }
                      />
                      <span>{editorSettings.lineNumbers ? "Enabled" : "Disabled"}</span>
                    </label>
                  </div>

                  <div className="editor-settings-footer">
                    <p>Your preferences are saved automatically.</p>

                    <button
                      type="button"
                      className="settings-secondary-button"
                      onClick={resetEditorSettings}
                    >
                      Reset to defaults
                    </button>
                  </div>

                </div>

              ) : activeSection === "security" ? (

                /* Security section */
                <div className="settings-section-content">

                  <div className="settings-info-group">
                    <div className="settings-info-heading">
                      <div>
                        <h3>Change password</h3>
                        <p>
                          Update your password to keep your account secure.
                        </p>
                      </div>
                    </div>

                    <form
                      className="security-password-form"
                      onSubmit={handlePasswordChange}
                    >

                      {/* Current password */}
                      <div className="security-password-field">
                        <label htmlFor="current-password">
                          Current password
                        </label>

                        <div className="security-password-input">
                          <input
                            id="current-password"
                            type={showPasswords.current ? "text" : "password"}
                            value={passwordData.currentPassword}
                            onChange={(event) => {
                              setPasswordData((current) => ({
                                ...current,
                                currentPassword: event.target.value,
                              }));
                              setPasswordError("");
                              setPasswordSuccess("");
                            }}
                            autoComplete="current-password"
                            disabled={changingPassword}
                            placeholder="Enter your current password"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              setShowPasswords((current) => ({
                                ...current,
                                current: !current.current,
                              }))
                            }
                            aria-label={
                              showPasswords.current
                                ? "Hide current password"
                                : "Show current password"
                            }
                          >
                            {showPasswords.current
                              ? <EyeOff size={18} />
                              : <Eye size={18} />}
                          </button>
                        </div>
                      </div>

                      {/* New password */}
                      <div className="security-password-field">
                        <label htmlFor="new-password">
                          New password
                        </label>

                        <div className="security-password-input">
                          <input
                            id="new-password"
                            type={showPasswords.new ? "text" : "password"}
                            value={passwordData.newPassword}
                            onChange={(event) => {
                              setPasswordData((current) => ({
                                ...current,
                                newPassword: event.target.value,
                              }));
                              setPasswordError("");
                              setPasswordSuccess("");
                            }}
                            autoComplete="new-password"
                            disabled={changingPassword}
                            placeholder="Enter your new password"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              setShowPasswords((current) => ({
                                ...current,
                                new: !current.new,
                              }))
                            }
                            aria-label={
                              showPasswords.new
                                ? "Hide new password"
                                : "Show new password"
                            }
                          >
                            {showPasswords.new
                              ? <EyeOff size={18} />
                              : <Eye size={18} />}
                          </button>
                        </div>

                        <small>Use at least 8 characters.</small>
                      </div>

                      {/* Confirm password */}
                      <div className="security-password-field">
                        <label htmlFor="confirm-password">
                          Confirm new password
                        </label>

                        <div className="security-password-input">
                          <input
                            id="confirm-password"
                            type={showPasswords.confirm ? "text" : "password"}
                            value={passwordData.confirmPassword}
                            onChange={(event) => {
                              setPasswordData((current) => ({
                                ...current,
                                confirmPassword: event.target.value,
                              }));
                              setPasswordError("");
                              setPasswordSuccess("");
                            }}
                            autoComplete="new-password"
                            disabled={changingPassword}
                            placeholder="Enter your new password again"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              setShowPasswords((current) => ({
                                ...current,
                                confirm: !current.confirm,
                              }))
                            }
                            aria-label={
                              showPasswords.confirm
                                ? "Hide confirmation password"
                                : "Show confirmation password"
                            }
                          >
                            {showPasswords.confirm
                              ? <EyeOff size={18} />
                              : <Eye size={18} />}
                          </button>
                        </div>
                      </div>

                      {passwordError && (
                        <div className="settings-feedback error">
                          {passwordError}
                        </div>
                      )}

                      {passwordSuccess && (
                        <div className="settings-feedback success">
                          <Check size={15} />
                          {passwordSuccess}
                        </div>
                      )}

                      <div className="security-password-actions">
                        <button
                          type="submit"
                          className="settings-primary-button"
                          disabled={changingPassword}
                        >
                          {changingPassword
                            ? "Updating password..."
                            : "Update password"}
                        </button>
                      </div>

                    </form>
                  </div>

                  <div className="settings-note">
                    <LockKeyhole size={16} />
                    <span>
                      Your password is securely hashed before being stored.
                      Never share your password with anyone.
                    </span>
                  </div>

                </div>) : (

                /* Other sections */
                <div className="settings-coming-content">

                  <div className="settings-coming-icon">
                    <Check size={22} />
                  </div>

                  <h3>
                    {selectedSection?.label} settings are coming next
                  </h3>

                  <p>
                    This section is part of the settings structure.
                    Its controls will be added in a later step,
                    with preferences saved to your account where
                    appropriate.
                  </p>

                  <span className="settings-planned-label">
                    PLANNED SECTION
                  </span>

                </div>
              )}

            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Settings;
