
import api from "./api.js";

const executeCode = async (roomId, language, code, input = "") => {
  const response = await api.post(`/rooms/${roomId}/execute`, {
    language,
    code,
    input,
  });

  return response.data;
};

const executePython = (roomId, code, input = "") =>
  executeCode(roomId, "python", code, input);

const executeCpp = (roomId, code, input = "") =>
  executeCode(roomId, "cpp", code, input);

const executeJava = (roomId, code, input = "") =>
  executeCode(roomId, "java", code, input);

const executionService = {
  executeCode,
  executePython,
  executeCpp,
  executeJava,
};

export default executionService;
