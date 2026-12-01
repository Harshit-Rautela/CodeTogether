import api from "./api.js";

const executePython = async (roomId, code, input = "") => {
  const response = await api.post(`/rooms/${roomId}/execute`, {
    language: "python",
    code,
    input,
  });

  return response.data;
};

const executionService = {
  executePython,
};

export default executionService;