import api from "./api";

const getRooms = async () => {
  const response = await api.get("/rooms");
  return response.data;
};

const createRoom = async (roomData) => {
  const response = await api.post("/rooms", roomData);
  return response.data;
};

const joinRoom = async (inviteCode) => {
  const response = await api.post("/rooms/join", { inviteCode });
  return response.data;
};

const getRoomById = async (roomId) => {
  const response = await api.get(`/rooms/${roomId}`);
  return response.data;
};

// Room lifecycle methods
const archiveRoom = async (roomId) => {
  const response = await api.patch(`/rooms/${roomId}/archive`);
  return response.data;
};

const restoreRoom = async (roomId) => {
  const response = await api.patch(`/rooms/${roomId}/restore`);
  return response.data;
};

const permanentlyDeleteRoom = async (roomId) => {
  const response = await api.delete(`/rooms/${roomId}/permanent`);
  return response.data;
};

// Room file methods
const getRoomFiles = async (roomId) => {
  const response = await api.get(`/rooms/${roomId}/files`);
  return response.data;
};

const createRoomFile = async (roomId, fileData) => {
  const response = await api.post(`/rooms/${roomId}/files`, fileData);
  return response.data;
};

const updateRoomFile = async (roomId, fileId, fileData) => {
  const response = await api.patch(
    `/rooms/${roomId}/files/${fileId}`,
    fileData
  );
  return response.data;
};

const deleteRoomFile = async (roomId, fileId) => {
  const response = await api.delete(`/rooms/${roomId}/files/${fileId}`);
  return response.data;
};

// Real-time collaboration
const getCollaborationToken = async (roomId, fileId) => {
  const response = await api.post(
    `/rooms/${roomId}/files/${fileId}/collaboration-token`
  );
  return response.data;
};

// Persisted code contribution history
const getFileContributions = async (roomId, fileId) => {
  const response = await api.get(
    `/rooms/${roomId}/files/${fileId}/contributions`
  );
  return response.data;
};

const getRoomPresenceToken = async (roomId) => {
  const response = await api.post(
    `/rooms/${roomId}/presence-token`
  );

  return response.data;
};

// Room chat methods
const getRoomMessages = async (roomId, page = 1, limit = 50) => {
  const response = await api.get(
    `/rooms/${roomId}/messages`,
    {
      params: { page, limit },
    }
  );

  return response.data;
};
const downloadRoomProject = async (roomId) => {
  const response = await api.get(
    `/rooms/${roomId}/download`,
    {
      responseType: "blob",
    }
  );

  return response.data;
};

const sendRoomMessage = async (roomId, content) => {
  const response = await api.post(
    `/rooms/${roomId}/messages`,
    { content }
  );

  return response.data;
};
const roomService = {
  getRooms,
  createRoom,
  joinRoom,
  getRoomById,
  archiveRoom,
  restoreRoom,
  permanentlyDeleteRoom,
  getRoomFiles,
  createRoomFile,
  updateRoomFile,
  deleteRoomFile,
  getCollaborationToken,
  getFileContributions,
  getRoomPresenceToken,
  getRoomMessages, sendRoomMessage
  ,downloadRoomProject
};

export default roomService;