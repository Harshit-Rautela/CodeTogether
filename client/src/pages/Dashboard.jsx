import { useCallback, useEffect, useState } from "react";
import { useNavigate, NavLink } from "react-router-dom";
import {
  Code2,
  LayoutDashboard,
  FolderCode,
  Settings,
  Plus,
  LogOut,
  Users,
  Clock3,
  Sparkles,
  ChevronRight,
  Archive,
  RotateCcw,
  Trash2,
} from "lucide-react";

import { useAuth } from "../context/AuthContext.jsx";
import roomService from "../services/roomService.js";
import CreateRoomModal from "../components/CreateRoomModal.jsx";
import JoinRoomModal from "../components/JoinRoomModal.jsx";
import ConfirmationModal from "../components/ConfirmationModal.jsx";

import "../styles/dashboard.css";
import "../styles/room-management.css";

const formatLanguage = (language = "") => {
  const labels = {
    javascript: "JavaScript",
    typescript: "TypeScript",
    python: "Python",
    java: "Java",
    cpp: "C++",
    html: "HTML",
    css: "CSS",
  };

  return labels[language] || language;
};

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [rooms, setRooms] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState("");

  const [activeModal, setActiveModal] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [createdRoom, setCreatedRoom] = useState(null);
  const [pendingRoomAction, setPendingRoomAction] = useState(null);
  const [roomActionId, setRoomActionId] = useState(null);
  const [roomActionError, setRoomActionError] = useState("");

  const loadRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsError("");

    try {
      const response = await roomService.getRooms();
      setRooms(response.rooms || []);
    } catch (error) {
      setRoomsError(
        error.response?.data?.message || "Unable to load your rooms."
      );
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const openModal = (modal) => {
    setActionError("");
    setCreatedRoom(null);
    setActiveModal(modal);
  };

  const closeModal = () => {
    if (actionLoading) return;

    setActiveModal(null);
    setActionError("");
    setCreatedRoom(null);
  };

  const handleCreateRoom = async (roomData) => {
    setActionLoading(true);
    setActionError("");

    try {
      const response = await roomService.createRoom(roomData);

      setCreatedRoom(response.room);
      await loadRooms();
    } catch (error) {
      setActionError(
        error.response?.data?.message || "Unable to create the room."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinRoom = async (inviteCode) => {
    setActionLoading(true);
    setActionError("");

    try {
      const response = await roomService.joinRoom(inviteCode);

      await loadRooms();
      setActiveModal(null);
      navigate(`/room/${response.room._id}`);
    } catch (error) {
      setActionError(
        error.response?.data?.message || "Unable to join this room."
      );
    } finally {
      setActionLoading(false);
    }
  };


  const handleRoomLifecycle = (room, action) => {
    if (room.role !== "owner" || roomActionId) return;

    setRoomActionError("");
    setPendingRoomAction({ room, action });
  };

  const confirmRoomLifecycle = async () => {
    if (!pendingRoomAction || roomActionId) return;

    const { room, action } = pendingRoomAction;

    setRoomActionId(room._id);
    setRoomActionError("");

    try {
      if (action === "archive") {
        await roomService.archiveRoom(room._id);
      }

      if (action === "restore") {
        await roomService.restoreRoom(room._id);
      }

      if (action === "delete") {
        await roomService.permanentlyDeleteRoom(room._id);
      }

      setPendingRoomAction(null);
      await loadRooms();
    } catch (error) {
      setRoomActionError(
        error.response?.data?.message ||
        "Unable to update this room."
      );
    } finally {
      setRoomActionId(null);
    }
  };
  const closeRoomActionModal = () => {
    if (roomActionId) return;
    setPendingRoomAction(null);
  };
  const activeRooms = rooms.filter(
    (room) => room.status !== "archived" && !room.archivedAt
  );

  const archivedRooms = rooms.filter(
    (room) => room.status === "archived" || Boolean(room.archivedAt)
  );

  const firstName = user?.name?.trim().split(" ")[0] || "Developer";

  const initials =
    user?.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U";

  return (
    <div className="dashboard-layout">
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

          <button
            type="button"
            className="sidebar-link"
            onClick={() =>
              document
                .getElementById("recent-rooms")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            <FolderCode size={19} />
            <span>My Rooms</span>
          </button>
        </div>

        <div className="sidebar-section sidebar-bottom">
          <span className="sidebar-label">PREFERENCES</span>

          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >
            <Settings size={19} />
            <span>Settings</span>
          </NavLink>
        </div>
        <div className="sidebar-profile">
          <div className="profile-avatar">
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={`${user.name || "User"}'s profile`}
              />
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
      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="dashboard-breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Dashboard</strong>
          </div>

          <div className="dashboard-user">
            <span className="online-indicator" />
            <span>Personal Workspace</span>
          </div>
        </header>

        <div className="dashboard-content">
          {/* Welcome */}
          <section className="dashboard-welcome">
            <div>
              <div className="welcome-eyebrow">
                <Sparkles size={15} />
                YOUR DEVELOPMENT SPACE
              </div>

              <h1>
                Welcome back, <span>{firstName}.</span>
              </h1>

              <p>
                Your next great idea starts with collaboration. Get your
                workspace ready and start building together.
              </p>
            </div>

            <div className="welcome-decoration">
              <Code2 size={76} strokeWidth={1.1} />
            </div>
          </section>

          {/* Quick actions */}
          <section className="dashboard-section">
            <div className="section-heading">
              <div>
                <h2>Quick actions</h2>
                <p>Jump straight into your next coding session.</p>
              </div>
            </div>

            <div className="quick-actions-grid">
              <button
                type="button"
                className="quick-action-card create-action quick-action-button"
                onClick={() => openModal("create")}
              >
                <div className="quick-action-icon">
                  <Plus size={23} />
                </div>

                <div className="quick-action-info">
                  <h3>Create a room</h3>
                  <p>
                    Start a collaborative coding session and invite others.
                  </p>
                </div>

                <span className="action-status">Get started</span>
              </button>

              <button
                type="button"
                className="quick-action-card join-action quick-action-button"
                onClick={() => openModal("join")}
              >
                <div className="quick-action-icon">
                  <Users size={22} />
                </div>

                <div className="quick-action-info">
                  <h3>Join a room</h3>
                  <p>
                    Enter a room invitation code and start collaborating.
                  </p>
                </div>

                <span className="action-status">Enter code</span>
              </button>
            </div>
          </section>

          {/* Overview */}
          <section className="dashboard-section">
            <div className="section-heading">
              <div>
                <h2>Overview</h2>
                <p>Your workspace at a glance.</p>
              </div>
            </div>

            <div className="overview-grid">
              <div className="overview-card">
                <div className="overview-card-top">
                  <span>Total rooms</span>
                  <FolderCode size={19} />
                </div>

                <strong>{roomsLoading ? "—" : rooms.length}</strong>

                <p>
                  {roomsLoading
                    ? "Loading rooms..."
                    : rooms.length === 1
                      ? "1 room you're a member of"
                      : `${rooms.length} rooms you're a member of`}
                </p>
              </div>

              <div className="overview-card">
                <div className="overview-card-top">
                  <span>Collaborators</span>
                  <Users size={19} />
                </div>
                <strong>—</strong>
                <p>Collaboration stats coming soon</p>
              </div>

              <div className="overview-card">
                <div className="overview-card-top">
                  <span>Recent sessions</span>
                  <Clock3 size={19} />
                </div>
                <strong>—</strong>
                <p>Session tracking coming soon</p>
              </div>
            </div>
          </section>

          {/* Room management */}
          <section
            className="dashboard-section recent-rooms-section"
            id="recent-rooms"
          >
            <div className="section-heading">
              <div>
                <h2>My rooms</h2>
                <p>Open active workspaces or manage archived rooms.</p>
              </div>

              <span className="room-section-count">
                {roomsLoading
                  ? "Loading..."
                  : `${activeRooms.length} active · ${archivedRooms.length} archived`}
              </span>
            </div>

            {roomActionError && (
              <div className="rooms-feedback error" role="alert">
                {roomActionError}
              </div>
            )}

            {roomsLoading ? (
              <div className="rooms-feedback">Loading your rooms...</div>
            ) : roomsError ? (
              <div className="rooms-feedback error">
                {roomsError}
                <button type="button" onClick={loadRooms}>
                  Try again
                </button>
              </div>
            ) : (
              <>
                {/* Active rooms */}
                <div className="room-group-heading">
                  <h3>Active rooms</h3>
                  <span>{activeRooms.length}</span>
                </div>

                {activeRooms.length > 0 ? (
                  <div className="rooms-list">
                    {activeRooms.map((room) => (
                      <article
                        className="room-card room-card-managed"
                        key={room._id}
                      >
                        <button
                          type="button"
                          className="room-card-open"
                          onClick={() => navigate(`/room/${room._id}`)}
                        >
                          <span className="room-card-icon">
                            <Code2 size={23} />
                          </span>

                          <span className="room-card-info">
                            <strong className="room-card-title">
                              {room.name}
                            </strong>

                            <span className="room-card-description">
                              {room.description || "No description provided"}
                            </span>

                            <span className="room-card-meta">
                              <span className="room-language-tag">
                                {formatLanguage(room.language)}
                              </span>

                              <span className="room-role-tag">
                                {room.role}
                              </span>

                              <span className="room-status-tag active">
                                Active
                              </span>
                            </span>
                          </span>

                          <ChevronRight
                            size={20}
                            className="room-card-arrow"
                          />
                        </button>

                        {room.role === "owner" && (
                          <div className="room-management-actions">
                            <button
                              type="button"
                              disabled={roomActionId === room._id}
                              onClick={() =>
                                handleRoomLifecycle(room, "archive")
                              }
                            >
                              <Archive size={14} />
                              Archive
                            </button>
                            <button
                              type="button"
                              className="danger-action"
                              disabled={roomActionId === room._id}
                              onClick={() => handleRoomLifecycle(room, "delete")}
                            >
                              <Trash2 size={14} />
                              Delete permanently
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="empty-rooms compact-empty">
                    <div className="empty-rooms-icon">
                      <Code2 size={27} />
                    </div>
                    <h3>No active rooms</h3>
                    <p>
                      Create a room or restore one from your archived rooms.
                    </p>
                  </div>
                )}

                {/* Archived rooms */}
                <div className="room-group-heading archived-group-heading">
                  <h3>Archived rooms</h3>
                  <span>{archivedRooms.length}</span>
                </div>

                {archivedRooms.length > 0 ? (
                  <div className="rooms-list">
                    {archivedRooms.map((room) => (
                      <article
                        className="room-card room-card-managed archived-room-card"
                        key={room._id}
                      >
                        <button
                          type="button"
                          className="room-card-open"
                          onClick={() => navigate(`/room/${room._id}`)}
                        >
                          <span className="room-card-icon archived-icon">
                            <Archive size={22} />
                          </span>

                          <span className="room-card-info">
                            <strong className="room-card-title">
                              {room.name}
                            </strong>

                            <span className="room-card-description">
                              {room.description || "No description provided"}
                            </span>

                            <span className="room-card-meta">
                              <span className="room-language-tag">
                                {formatLanguage(room.language)}
                              </span>

                              <span className="room-role-tag">
                                {room.role}
                              </span>

                              <span className="room-status-tag archived">
                                Archived · Read only
                              </span>
                            </span>
                          </span>

                          <ChevronRight
                            size={20}
                            className="room-card-arrow"
                          />
                        </button>

                        {room.role === "owner" && (
                          <div className="room-management-actions">
                            <button
                              type="button"
                              disabled={roomActionId === room._id}
                              onClick={() =>
                                handleRoomLifecycle(room, "restore")
                              }
                            >
                              <RotateCcw size={14} />
                              Restore
                            </button>

                            <button
                              type="button"
                              className="danger-action"
                              disabled={roomActionId === room._id}
                              onClick={() =>
                                handleRoomLifecycle(room, "delete")
                              }
                            >
                              <Trash2 size={14} />
                              Delete permanently
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="archived-empty-state">
                    Archived rooms will appear here when you archive a
                    workspace.
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {/* Create room modal */}
      {activeModal === "create" && (
        <CreateRoomModal
          onClose={closeModal}
          onSubmit={handleCreateRoom}
          loading={actionLoading}
          error={actionError}
          createdRoom={createdRoom}
          onOpenRoom={(roomId) => navigate(`/room/${roomId}`)}
        />
      )}

      {/* Join room modal */}
      {activeModal === "join" && (
        <JoinRoomModal
          onClose={closeModal}
          onSubmit={handleJoinRoom}
          loading={actionLoading}
          error={actionError}
        />
      )}

      {pendingRoomAction && (
        <ConfirmationModal
          open={true}
          onClose={closeRoomActionModal}
          onConfirm={confirmRoomLifecycle}
          loading={Boolean(roomActionId)}
          variant={pendingRoomAction.action}
          title={
            pendingRoomAction.action === "archive"
              ? "Archive this room?"
              : pendingRoomAction.action === "restore"
                ? "Restore this room?"
                : "Delete this room?"
          }
          description={
            pendingRoomAction.action === "archive"
              ? `Archiving "${pendingRoomAction.room.name}" will make it read-only for all members. You can restore it later.`
              : pendingRoomAction.action === "restore"
                ? `Restore "${pendingRoomAction.room.name}"? Members will be able to edit and collaborate again.`
                : `This will permanently delete "${pendingRoomAction.room.name}" and its saved files and associated room data for everyone. This action cannot be undone.`
          }
          confirmLabel={
            pendingRoomAction.action === "archive"
              ? "Archive room"
              : pendingRoomAction.action === "restore"
                ? "Restore room"
                : "Delete permanently"
          }
          confirmationText={
            pendingRoomAction.action === "delete"
              ? pendingRoomAction.room.name
              : ""
          }
          confirmationPlaceholder="Enter room name"
        />
      )}

    </div>
  );
}

export default Dashboard;