
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useNavigate, useParams } from "react-router-dom";

import Editor from "@monaco-editor/react";

import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { MonacoBinding } from "y-monaco";
import useRoomChat from "../hooks/useRoomChat.js";
import { runJavaScript, runTypeScript } from "../utils/javascriptRunner.js";
import executionService from "../services/executionService.js";
import ConfirmationModal from "../components/ConfirmationModal.jsx";
import { useEditorSettings } from "../context/EditorSettingsContext.jsx";
import {
  ArrowLeft,
  Play, Square,
  Code2,
  Copy,
  Check,
  FileCode2,
  Folder,
  Users,
  Terminal,
  PanelRight,
  PanelLeft,
  Settings,
  Plus,
  Pencil,
  Trash2,
  X,
  FilePlus2,
  Archive,
  RotateCcw,
  Crown,
  Cloud,
  CloudOff,

  MessageCircle,
  Send,
  Wifi,
  WifiOff,
  LoaderCircle,
  Download
} from "lucide-react";

import roomService from "../services/roomService.js";
import socketService from "../services/socket.js";
import "../styles/workspace.css";

const LANGUAGE_LABELS = {
  javascript: "JavaScript",
  typescript: "TypeScript",
  python: "Python",
  java: "Java",
  cpp: "C++",
  html: "HTML",
  css: "CSS",
};

const EXTENSION_LANGUAGES = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  java: "java",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  h: "cpp",
  html: "html",
  htm: "html",
  css: "css",
};

const STARTER_CODE = {
  javascript: `// Welcome to CodeTogether!

function greet(name) {
  return \`Hello, \${name}!\`;
}

console.log(greet("Developer"));
`,

  typescript: `// Welcome to CodeTogether!

function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

console.log(greet("Developer"));
`,

  python: `# Welcome to CodeTogether!

def greet(name):
    return f"Hello, {name}!"

print(greet("Developer"))
`,

  java: `// Welcome to CodeTogether!

public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, Developer!");
    }
}
`,

  cpp: `// Welcome to CodeTogether!

#include <iostream>
using namespace std;

int main() {
    cout << "Hello, Developer!" << endl;
    return 0;
}
`,

  html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CodeTogether</title>
</head>
<body>
  <h1>Hello, Developer!</h1>
</body>
</html>
`,

  css: `/* Welcome to CodeTogether! */

body {
  margin: 0;
  padding: 0;
  font-family: sans-serif;
  background: #0d0d12;
  color: #f4f4f8;
}
`,
};

const getLanguageFromFilename = (filename) => {
  const extension = filename.split(".").pop()?.toLowerCase();

  return EXTENSION_LANGUAGES[extension] || null;
};

const PARTICIPANT_COLORS = [
  "#A78BFA",
  "#38BDF8",
  "#34D399",
  "#FBBF24",
  "#FB7185",
  "#F472B6",
  "#818CF8",
  "#2DD4BF",
];

const getParticipantColor = (id = "") => {
  let hash = 0;

  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) | 0;
  }

  return PARTICIPANT_COLORS[
    Math.abs(hash) % PARTICIPANT_COLORS.length
  ];
};

const getInitials = (name = "") => {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
};

const getInitialFileDetails = (language) => {
  const extensions = {
    javascript: "js",
    typescript: "ts",
    python: "py",
    java: "java",
    cpp: "cpp",
    html: "html",
    css: "css",
  };

  const extension = extensions[language] || "js";

  return {
    name: `main.${extension}`,
    language,
    content: STARTER_CODE[language] || STARTER_CODE.javascript,
  };
};

const getCollaborationUrl = () => {
  return (
    import.meta.env.VITE_COLLAB_URL ||
    "ws://localhost:1234"
  );
};

const LAYOUT_KEY = "codetogether.workspace.layout.v1";
const readWorkspaceLayout = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch { return {}; }
};
const savedDimension = (value, fallback, min, max) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

function Workspace() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  // Room chat
  const {
    messages,
    loading: chatLoading,
    sending: chatSending,
    error: chatError,
    connectionStatus: chatConnectionStatus,
    sendMessage,
    clearChatError,
  } = useRoomChat(roomId);


  const [activeSidebarTab, setActiveSidebarTab] =
    useState("participants");

  const [chatDraft, setChatDraft] = useState("");

  const chatMessagesRef = useRef(null);
  const [room, setRoom] = useState(null);
  const roomRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [lifecycleLoading, setLifecycleLoading] = useState(false);
  const [lifecycleError, setLifecycleError] = useState("");
  // Project download
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const downloadInProgressRef = useRef(false);
  const [files, setFiles] = useState([]);
  const [activeFileId, setActiveFileId] = useState(null);
  const [openFileIds, setOpenFileIds] = useState([]);
  const [copied, setCopied] = useState(false);
  const [activePanel, setActivePanel] = useState("terminal");
  const [initialLayout] = useState(readWorkspaceLayout);
  const [bottomPanelHeight, setBottomPanelHeight] = useState(() =>
    savedDimension(initialLayout.bottomPanelHeight, 155, 80, 10000));
  const [isResizingPanel, setIsResizingPanel] = useState(false);

  const workspaceEditorRef = useRef(null);
  const bottomPanelRef = useRef(null);
  const panelResizeRef = useRef(null);
  const [leftSidebarWidth, setLeftSidebarWidth] = useState(() => savedDimension(initialLayout.leftSidebarWidth, 230, 150, 500));
  const [rightSidebarWidth, setRightSidebarWidth] = useState(() => savedDimension(initialLayout.rightSidebarWidth, 360, 240, 650));
  const [resizingSidebar, setResizingSidebar] = useState(null);
  const workspaceBodyRef = useRef(null);
  const leftSidebarRef = useRef(null);
  const rightSidebarRef = useRef(null);
  const sidebarResizeRef = useRef(null);
  const [leftSidebarVisible, setLeftSidebarVisible] = useState(() => initialLayout.leftSidebarVisible !== false);
  const [rightSidebarVisible, setRightSidebarVisible] = useState(() => initialLayout.rightSidebarVisible !== false);

  useEffect(() => {
    if (resizingSidebar || isResizingPanel) return;
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({
        leftSidebarWidth, rightSidebarWidth, bottomPanelHeight,
        leftSidebarVisible, rightSidebarVisible,
      }));
    } catch { /* Layout remains usable when storage is unavailable. */ }
  }, [leftSidebarWidth, rightSidebarWidth, bottomPanelHeight,
    leftSidebarVisible, rightSidebarVisible, resizingSidebar, isResizingPanel]);

  const [executionOutput, setExecutionOutput] = useState([]);
  const [executionStatus, setExecutionStatus] = useState("idle");
  const [executionInput, setExecutionInput] = useState("");
  const executionStopRef = useRef(null);
  const executionIdRef = useRef(null);
  const [participants, setParticipants] = useState([]);
  const roomPresenceRef = useRef(null);
  const activityTimerRef = useRef(null);

  const [fileModal, setFileModal] = useState(null);
  const [filenameInput, setFilenameInput] = useState("");
  const [fileError, setFileError] = useState("");
  const [pendingFileDelete, setPendingFileDelete] = useState(null);
  const [fileDeleteLoading, setFileDeleteLoading] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);

  const [collaborationStatus, setCollaborationStatus] = useState(
    "disconnected"
  );

  const [editorMountedFileId, setEditorMountedFileId] = useState(null);

  const filesRef = useRef([]);
  const mountedRef = useRef(false);
  const { settings: editorSettings } = useEditorSettings();
  const editorRef = useRef(null);
  const editorApiRef = useRef(null);

  const collaborationRef = useRef(null);
  const handleDownloadProject = async () => {
    if (!roomId || !room || downloadInProgressRef.current) {
      return;
    }

    downloadInProgressRef.current = true;
    setDownloadLoading(true);
    setDownloadError("");

    let downloadUrl = null;
    let downloadLink = null;

    try {
      const blob = await roomService.downloadRoomProject(roomId);

      // Match the backend's filename sanitization.
      const safeName = String(room.name || "project")
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "");

      const filename = `${safeName || "project"}.zip`;

      // Create a temporary browser URL for the ZIP.
      downloadUrl = URL.createObjectURL(blob);

      // Trigger the browser download.
      downloadLink = document.createElement("a");

      downloadLink.href = downloadUrl;
      downloadLink.download = filename;

      document.body.appendChild(downloadLink);

      downloadLink.click();
    } catch (error) {
      console.error("Project download failed:", error);

      let message = "Unable to download the project. Please try again.";

      const responseData = error.response?.data;

      // Axios also returns error responses as blobs.
      if (responseData instanceof Blob) {
        try {
          const errorData = JSON.parse(await responseData.text());

          message = errorData.message || message;
        } catch {
          // Retain the default error message.
        }
      } else if (responseData?.message) {
        message = responseData.message;
      }

      setDownloadError(message);
    } finally {
      downloadLink?.remove();

      if (downloadUrl) {
        const url = downloadUrl;

        window.setTimeout(() => {
          URL.revokeObjectURL(url);
        }, 1000);
      }

      downloadInProgressRef.current = false;
      setDownloadLoading(false);
    }
  };

  const publishActivity = useCallback((status, fileId, fileName) => {
    const presence = roomPresenceRef.current;
    if (!presence?.provider) return;

    presence.provider.awareness.setLocalStateField("activity", {
      status,
      fileId: fileId || null,
      fileName: fileName || "",
      updatedAt: Date.now(),
    });
  }, []);

  const markEditing = useCallback((fileId, fileName) => {
    publishActivity("editing", fileId, fileName);
    if (activityTimerRef.current) {
      window.clearTimeout(activityTimerRef.current);
    }
    activityTimerRef.current = window.setTimeout(() => {
      publishActivity("viewing", fileId, fileName);
      activityTimerRef.current = null;
    }, 2000);
  }, [publishActivity]);

  const updateFiles = useCallback((updater) => {
    setFiles((currentFiles) => {
      const nextFiles =
        typeof updater === "function"
          ? updater(currentFiles)
          : updater;

      filesRef.current = nextFiles;

      return nextFiles;
    });
  }, []);

  // Synchronize file explorer changes across room participants.
  useEffect(() => {
    if (!roomId) return;

    const socket = socketService.connectSocket();

    const handleFileCreated = (data) => {
      const file = data?.file;

      if (!file || String(file.roomId) !== String(roomId)) return;

      const newFile = {
        id: String(file._id),
        name: file.name,
        language: file.language,
        content: file.content || "",
      };

      updateFiles((currentFiles) => {
        // Prevent duplicate files, including the creator's own broadcast.
        if (currentFiles.some((item) => item.id === newFile.id)) {
          return currentFiles;
        }

        return [...currentFiles, newFile];
      });
    };

    const handleFileUpdated = (data) => {
      const file = data?.file;

      if (!file || String(file.roomId) !== String(roomId)) return;

      updateFiles((currentFiles) =>
        currentFiles.map((item) =>
          item.id === String(file._id)
            ? {
              ...item,
              name: file.name,
              language: file.language,
            }
            : item
        )
      );
    };

    const handleFileDeleted = (data) => {
      if (String(data?.roomId) !== String(roomId) || !data?.fileId) {
        return;
      }

      const deletedFileId = String(data.fileId);

      updateFiles((currentFiles) => {
        const remainingFiles = currentFiles.filter(
          (item) => item.id !== deletedFileId
        );

        if (activeFileId === deletedFileId) {
          setActiveFileId(remainingFiles[0]?.id || null);
        }

        return remainingFiles;
      });
    };

    socket.on("file:created", handleFileCreated);
    socket.on("file:updated", handleFileUpdated);
    socket.on("file:deleted", handleFileDeleted);

    return () => {
      socket.off("file:created", handleFileCreated);
      socket.off("file:updated", handleFileUpdated);
      socket.off("file:deleted", handleFileDeleted);
    };
  }, [roomId, updateFiles, activeFileId]);

  // Load room and files.
  useEffect(() => {
    mountedRef.current = true;

    const loadWorkspace = async () => {
      setLoading(true);
      setError("");

      try {
        const [roomResponse, filesResponse] = await Promise.all([
          roomService.getRoomById(roomId),
          roomService.getRoomFiles(roomId),
        ]);

        if (!mountedRef.current) return;

        const loadedRoom = roomResponse.room;

        let loadedFiles = (filesResponse.files || []).map((file) => ({
          id: file._id,
          name: file.name,
          language: file.language,
          content: file.content || "",
        }));

        const roomIsArchived =
          loadedRoom.status === "archived" ||
          Boolean(loadedRoom.archivedAt);

        /*
         * A new file must exist in MongoDB before we request
         * a collaboration token for it.
         *
         * Therefore, create the starter file through the REST
         * API instead of keeping a temporary local-only file.
         */
        if (loadedFiles.length === 0 && !roomIsArchived) {
          const starterFile = getInitialFileDetails(
            loadedRoom.language || "javascript"
          );

          const response = await roomService.createRoomFile(
            roomId,
            starterFile
          );

          if (!mountedRef.current) return;

          loadedFiles = [
            {
              id: response.file._id,
              name: response.file.name,
              language: response.file.language,
              content: response.file.content || "",
            },
          ];
        }

        filesRef.current = loadedFiles;
        roomRef.current = loadedRoom;

        setRoom(loadedRoom);
        setFiles(loadedFiles);

        const firstFileId = loadedFiles[0]?.id ?? null;

        setActiveFileId(firstFileId);
        setOpenFileIds(firstFileId ? [firstFileId] : []);

        setCollaborationStatus(
          roomIsArchived ? "read-only" : "disconnected"
        );
      } catch (requestError) {
        if (!mountedRef.current) return;

        setError(
          requestError.response?.data?.message ||
          "Unable to load your workspace."
        );
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    loadWorkspace();

    return () => {
      mountedRef.current = false;
    };
  }, [roomId]);

  const activeFile = files.find(
    (file) => file.id === activeFileId
  );
  const handleOpenFile = (fileId) => {
    setOpenFileIds((current) =>
      current.includes(fileId) ? current : [...current, fileId]
    );

    setActiveFileId(fileId);
    setError("");
  };

  const handleCloseFileTab = (fileId) => {
    const tabIndex = openFileIds.indexOf(fileId);

    if (tabIndex === -1) return;

    const remainingTabs = openFileIds.filter(
      (id) => id !== fileId
    );

    setOpenFileIds(remainingTabs);

    if (activeFileId === fileId) {
      const nextActiveId =
        remainingTabs[Math.min(tabIndex, remainingTabs.length - 1)] || null;

      setActiveFileId(nextActiveId);
    }
  };
  const isArchived = Boolean(
    room &&
    (room.status === "archived" || room.archivedAt)
  );

  const isOwner = room?.role === "owner";

  // Room-wide presence is separate from file collaboration so members
  // remain visible even when they are editing different files.
  useEffect(() => {
    if (!room || !roomId) return undefined;

    let cancelled = false;
    let provider = null;
    let ydoc = null;
    let awarenessHandler = null;

    const connectRoomPresence = async () => {
      try {
        const response = await roomService.getRoomPresenceToken(roomId);
        if (cancelled) return;

        const { token, documentName, participant } = response;
        if (!token || !documentName || !participant?.id) {
          throw new Error("The server did not return valid room presence credentials.");
        }

        ydoc = new Y.Doc();
        provider = new HocuspocusProvider({
          url: getCollaborationUrl(),
          name: documentName,
          document: ydoc,
          token,
        });

        roomPresenceRef.current = { provider, ydoc };
        provider.awareness.setLocalStateField("user", {
          ...participant,
          color: getParticipantColor(participant.id),
        });
        provider.awareness.setLocalStateField("activity", {
          status: "viewing",
          fileId: activeFileId || null,
          fileName: filesRef.current.find((file) => file.id === activeFileId)?.name || "",
          updatedAt: Date.now(),
        });

        awarenessHandler = () => {
          if (cancelled) return;
          const next = [];
          provider.awareness.getStates().forEach((state, clientId) => {
            if (!state.user?.id) return;
            next.push({
              ...state.user,
              clientId,
              activity: state.activity || { status: "viewing", fileName: "" },
              color: state.user.color || getParticipantColor(state.user.id),
              isSelf: clientId === ydoc.clientID,
              isOnline: true,
            });
          });
          next.sort((a, b) => {
            if (a.isSelf) return -1;
            if (b.isSelf) return 1;
            if (a.role === "owner") return -1;
            if (b.role === "owner") return 1;
            return (a.name || "").localeCompare(b.name || "");
          });
          setParticipants(next);
        };

        provider.awareness.on("change", awarenessHandler);
        awarenessHandler();
      } catch (requestError) {
        if (!cancelled) {
          console.error("Room presence connection failed:", requestError);
        }
      }
    };

    connectRoomPresence();

    return () => {
      cancelled = true;
      if (activityTimerRef.current) {
        window.clearTimeout(activityTimerRef.current);
        activityTimerRef.current = null;
      }
      if (provider && awarenessHandler) {
        provider.awareness.off("change", awarenessHandler);
      }
      if (provider) {
        provider.awareness.setLocalState(null);
        provider.destroy();
      }
      if (ydoc) ydoc.destroy();
      if (roomPresenceRef.current?.provider === provider) {
        roomPresenceRef.current = null;
      }
      setParticipants([]);
    };
  }, [roomId, room]);

  // Keep the room-wide activity label in sync when the active file changes.
  useEffect(() => {
    if (!roomPresenceRef.current) return;
    if (activityTimerRef.current) {
      window.clearTimeout(activityTimerRef.current);
      activityTimerRef.current = null;
    }
    publishActivity("viewing", activeFileId, activeFile?.name || "");
  }, [activeFileId, activeFile?.name, publishActivity]);

  const displayParticipants = participants;

  // Keep the editor read-only when the room is archived.
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.updateOptions({
        readOnly: isArchived,
        domReadOnly: isArchived,
      });
    }

    if (isArchived) {
      setCollaborationStatus("read-only");
    }
  }, [isArchived]);

  // Close file modal if the room becomes archived.
  useEffect(() => {
    if (isArchived && fileModal) {
      setFileModal(null);
      setFilenameInput("");
      setFileError("");
    }
  }, [isArchived, fileModal]);

  // Open the shared confirmation modal before restoring the room.
  const handleRestoreRoom = () => {
    if (!isOwner || !isArchived || lifecycleLoading) return;
    setLifecycleError("");
    setShowRestoreModal(true);
  };

  const confirmRestoreRoom = async () => {
    if (!isOwner || !isArchived || lifecycleLoading) return;

    setLifecycleLoading(true);
    setLifecycleError("");

    try {
      const response = await roomService.restoreRoom(roomId);

      const restoredRoom = response.room || {
        ...room,
        status: "active",
        archivedAt: null,
      };

      roomRef.current = restoredRoom;
      setRoom(restoredRoom);
      setCollaborationStatus("disconnected");
      setShowRestoreModal(false);
    } catch (requestError) {
      setLifecycleError(
        requestError.response?.data?.message ||
        "Unable to restore this room."
      );
    } finally {
      setLifecycleLoading(false);
    }
  };

  const addExecutionOutput = (entry) => {
    setExecutionOutput((current) => [
      ...current,
      {
        id: `${Date.now()}-${Math.random()}`,
        level: entry.level || "log",
        text: entry.text,
      },
    ]);
  };

  const handleStopExecution = () => {
    if (executionStopRef.current) {
      executionStopRef.current();
      executionStopRef.current = null;

      addExecutionOutput({
        level: "info",
        text: "Execution stopped by user.",
      });

      setExecutionStatus("idle");
    }
  };


  const handleRunCode = async () => {
    if (
      !activeFile ||
      !["javascript", "typescript", "python", "cpp", "java"].includes(
        activeFile.language
      )
    ) {
      setActivePanel("output");

      setExecutionOutput([
        {
          id: `${Date.now()}`,
          level: "error",
          text: "The runner currently supports JavaScript, TypeScript,CPP , Java and Python.",
        },
      ]);

      return;
    }

    const code = editorRef.current?.getValue();

    if (typeof code !== "string") return;

    // Stop any previous execution.
    if (executionStopRef.current) {
      executionStopRef.current();
      executionStopRef.current = null;
    }

    // Prevent an older asynchronous execution from updating the UI.
    const executionId = `${Date.now()}-${Math.random()}`;
    executionStopRef.current = () => {
      if (executionId === executionIdRef.current) {
        executionIdRef.current = null;
      }
    };
    executionIdRef.current = executionId;

    setActivePanel("output");
    setExecutionOutput([]);
    setExecutionStatus("running");

    addExecutionOutput({
      level: "info",
      text: `Running ${activeFile.name}...`,
    });

    const handleComplete = () => {
      if (executionIdRef.current !== executionId) return;

      executionIdRef.current = null;
      executionStopRef.current = null;
      setExecutionStatus("idle");
    };

    if (["python", "cpp", "java"].includes(activeFile.language)) {
      try {
        const response = await executionService.executeCode(
          roomId,
          activeFile.language,
          code,
          executionInput
        );

        if (executionIdRef.current !== executionId) return;

        const result = response.result;

        if (result.output) {
          addExecutionOutput({
            level: "log",
            text: result.output,
          });
        }

        if (result.error) {
          addExecutionOutput({
            level: "error",
            text: result.error,
          });
        }

        addExecutionOutput({
          level: "info",
          text: `Execution finished. Exit code: ${result.exitCode ?? "Unknown"}`,
        });

        if (result.time != null) {
          addExecutionOutput({
            level: "info",
            text: `Execution time: ${result.time}s`,
          });
        }

        if (result.memory != null) {
          addExecutionOutput({
            level: "info",
            text: `Memory used: ${result.memory}`,
          });
        }

        if (result.truncated) {
          addExecutionOutput({
            level: "warning",
            text: "The execution output was truncated.",
          });
        }
      } catch (error) {
        if (executionIdRef.current !== executionId) return;

        addExecutionOutput({
          level: "error",
          text:
            error.response?.data?.message ||
            error.message ||
            `${activeFile.language} execution failed.`,
        });
      } finally {
        handleComplete();
      }

      return;
    }

    const runner =
      activeFile.language === "typescript"
        ? runTypeScript
        : runJavaScript;

    executionStopRef.current = runner(
      code,
      {
        onOutput: addExecutionOutput,

        onClear: () => {
          setExecutionOutput([]);
        },

        onComplete: handleComplete,

        onError: (message) => {
          addExecutionOutput({
            level: "error",
            text: message,
          });
        },
      },
      10000
    );
  };


  // Stop any running worker when the workspace unmounts.
  useEffect(() => {
    return () => {
      executionStopRef.current?.();
      executionStopRef.current = null;
    };
  }, []);

  // Monaco editor mount.
  // Bottom panel resizing.

  const getSidebarWidth = (side) => {
    const ref = side === "left" ? leftSidebarRef : rightSidebarRef;
    return ref.current?.getBoundingClientRect().width ||
      (side === "left" ? leftSidebarWidth : rightSidebarWidth);
  };

  const updateSidebarWidth = (side, width) => {
    const total = workspaceBodyRef.current?.clientWidth || window.innerWidth;
    const opposite = side === "left" ? rightSidebarRef : leftSidebarRef;
    const oppositeWidth = opposite.current?.getBoundingClientRect().width || 0;
    const minimum = side === "left" ? 150 : 240;
    const maximum = Math.max(minimum, Math.min(
      side === "left" ? 500 : 650,
      total - oppositeWidth - 280 - (oppositeWidth ? 10 : 5)
    ));
    const next = Math.max(minimum, Math.min(maximum, width));
    (side === "left" ? setLeftSidebarWidth : setRightSidebarWidth)(next);
  };

  const handleSidebarResizeStart = (event, side) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    sidebarResizeRef.current = {
      side, pointerId: event.pointerId,
      startX: event.clientX, startWidth: getSidebarWidth(side),
    };
    setResizingSidebar(side);
  };

  const handleSidebarResizeMove = (event) => {
    const drag = sidebarResizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = event.clientX - drag.startX;
    updateSidebarWidth(drag.side, drag.startWidth +
      (drag.side === "left" ? delta : -delta));
  };

  const handleSidebarResizeEnd = (event) => {
    if (sidebarResizeRef.current?.pointerId !== event.pointerId) return;
    sidebarResizeRef.current = null;
    setResizingSidebar(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const sidebarResizerProps = (side) => ({
    className: `workspace-sidebar-resizer workspace-${side}-resizer ${resizingSidebar === side ? "is-active" : ""}`,
    role: "separator",
    "aria-label": side === "left" ? "Resize file explorer" : "Resize collaboration sidebar",
    "aria-orientation": "vertical",
    tabIndex: 0,
    onPointerDown: (event) => handleSidebarResizeStart(event, side),
    onPointerMove: handleSidebarResizeMove,
    onPointerUp: handleSidebarResizeEnd,
    onPointerCancel: handleSidebarResizeEnd,
    onLostPointerCapture: handleSidebarResizeEnd,
    onDoubleClick: () => updateSidebarWidth(side, side === "left" ? 230 : 360),
    onKeyDown: (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 20 : -20;
      updateSidebarWidth(side, getSidebarWidth(side) + (side === "left" ? delta : -delta));
    },
  });

  const clampPanelHeight = (height) => {
    const workspaceHeight =
      workspaceEditorRef.current?.clientHeight || 500;

    const minHeight = 80;
    const maxHeight = Math.max(
      minHeight,
      workspaceHeight - 100
    );

    return Math.min(
      maxHeight,
      Math.max(minHeight, height)
    );
  };

  const handlePanelResizeStart = (event) => {
    if (event.button !== 0 || !event.isPrimary) return;

    event.preventDefault();

    panelResizeRef.current = {
      startY: event.clientY,
      startHeight:
        bottomPanelRef.current?.getBoundingClientRect().height ||
        bottomPanelHeight,
      pointerId: event.pointerId,
    };

    event.currentTarget.setPointerCapture(event.pointerId);

    setIsResizingPanel(true);
  };

  const handlePanelResizeMove = (event) => {
    const resize = panelResizeRef.current;

    if (!resize || resize.pointerId !== event.pointerId) {
      return;
    }

    const deltaY = resize.startY - event.clientY;

    const nextHeight = resize.startHeight + deltaY;

    setBottomPanelHeight(clampPanelHeight(nextHeight));
  };

  const handlePanelResizeEnd = (event) => {
    if (panelResizeRef.current?.pointerId !== event.pointerId) {
      return;
    }

    panelResizeRef.current = null;

    setIsResizingPanel(false);

    if (
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    }
  };

  const handleEditorMount = (editor, monaco) => {
    editorRef.current = editor;
    editorApiRef.current = monaco;

    editor.updateOptions({
      readOnly: isArchived,
      domReadOnly: isArchived,
    });

    setEditorMountedFileId(activeFileId);

    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS,
      () => {
        /*
         * Yjs synchronizes changes automatically.
         * Ctrl + S is intentionally not connected to REST
         * content saving anymore.
         */
      }
    );

    // -----------------------------------------
    // Remote collaborator hover name labels
    // -----------------------------------------

    const labelElement = document.createElement("div");

    labelElement.className = "remote-cursor-name-label";
    labelElement.style.display = "none";

    let labelPosition = null;

    const contentWidget = {
      getId: () => "codetogether.remote-cursor-name",

      getDomNode: () => labelElement,

      getPosition: () => {
        if (!labelPosition) return null;

        return {
          position: labelPosition,
          preference: [
            monaco.editor.ContentWidgetPositionPreference.ABOVE,
            monaco.editor.ContentWidgetPositionPreference.BELOW,
          ],
        };
      },
    };

    editor.addContentWidget(contentWidget);

    const hideLabel = () => {
      labelElement.style.display = "none";
      labelPosition = null;
      editor.layoutContentWidget(contentWidget);
    };

    const handleMouseMove = (event) => {
      const position = event.target.position;
      const collaboration = collaborationRef.current;

      if (!position || !collaboration?.provider?.awareness) {
        hideLabel();
        return;
      }

      const awareness = collaboration.provider.awareness;
      const model = editor.getModel();

      if (!model) {
        hideLabel();
        return;
      }

      const mouseOffset = model.getOffsetAt(position);

      const decorations = model.getAllDecorations() || [];
      const remoteDecorations = decorations.filter((decoration) => {
        const classNames = [
          decoration.options.className,
          decoration.options.afterContentClassName,
          decoration.options.beforeContentClassName,
        ]
          .filter(Boolean)
          .join(" ");

        return classNames.includes("yRemoteSelection");
      });

      console.log("REMOTE HOVER DEBUG", {
        mousePosition: position,
        mouseOffset,

        targetElement: event.target.element,

        targetClassName: event.target.element?.className,

        remoteDecorations: remoteDecorations.map((decoration) => ({
          className: decoration.options.className,
          afterContentClassName:
            decoration.options.afterContentClassName,
          beforeContentClassName:
            decoration.options.beforeContentClassName,
          range: decoration.range.toString(),
          startOffset: model.getOffsetAt(
            decoration.range.getStartPosition()
          ),
          endOffset: model.getOffsetAt(
            decoration.range.getEndPosition()
          ),
        })),

        awarenessStates: Array.from(
          awareness.getStates().entries()
        ),
      });
      let hoveredClientId = null;
      let hoveredDecoration = null;

      for (const decoration of decorations) {
        const classNames = [
          decoration.options.className,
          decoration.options.afterContentClassName,
          decoration.options.beforeContentClassName,
        ].filter(Boolean).join(" ");

        const clientMatch = classNames.match(
          /yRemoteSelection(?:Head)?-(\d+)/
        );
        if (!clientMatch) continue;

        const startOffset = model.getOffsetAt(
          decoration.range.getStartPosition()
        );

        const endOffset = model.getOffsetAt(
          decoration.range.getEndPosition()
        );

        // Detect hovering over the selected text or cursor.
        if (
          mouseOffset >= startOffset &&
          mouseOffset <= endOffset
        ) {
          hoveredClientId = Number(clientMatch[1]);
          hoveredDecoration = decoration;
          break;
        }
      }

      if (hoveredClientId === null || !hoveredDecoration) {
        hideLabel();
        return;
      }

      const participantState = awareness.getStates().get(
        hoveredClientId
      );

      const participant = participantState?.user;

      if (!participant) {
        hideLabel();
        return;
      }

      const participantName =
        participant.name || participant.email || "Collaborator";

      const participantColor = participant.color || "#A78BFA";

      // Anchor the label above the remote cursor position.
      const isHeadAfter = Boolean(
        hoveredDecoration.options.afterContentClassName
      );

      labelPosition = isHeadAfter
        ? hoveredDecoration.range.getEndPosition()
        : hoveredDecoration.range.getStartPosition();

      labelElement.textContent = participantName;
      labelElement.style.backgroundColor = participantColor;
      labelElement.style.display = "block";

      editor.layoutContentWidget(contentWidget);
    };

    const mouseMoveDisposable = editor.onMouseMove(handleMouseMove);

    const mouseLeaveDisposable = editor.onMouseLeave(hideLabel);

    editor.onDidDispose(() => {
      mouseMoveDisposable.dispose();
      mouseLeaveDisposable.dispose();
      editor.removeContentWidget(contentWidget);
    });
  };


  /*
   * REAL-TIME COLLABORATION
   *
   * One Y.Doc and one HocuspocusProvider are created for
   * the active file.
   *
   * MonacoBinding connects the Y.Text named "content"
   * to the Monaco model.
   *
   * The backend also uses document.getText("content"),
   * so the shared text name must match exactly.
   */
  useEffect(() => {
    if (
      !room ||
      !activeFile ||
      !activeFile.id ||
      isArchived ||
      editorMountedFileId !== activeFile.id ||
      !editorRef.current
    ) {
      return undefined;
    }

    let cancelled = false;

    let provider = null;
    let ydoc = null;
    let binding = null;

    let localActivityHandler = null;
    let cursorStyleElement = null;
    let cursorAwarenessHandler = null;

    const connectToCollaboration = async () => {
      setCollaborationStatus("connecting");
      setError("");

      try {
        const tokenResponse =
          await roomService.getCollaborationToken(
            roomId,
            activeFile.id
          );

        if (cancelled) return;

        const {
          token,
          documentName,
          participant,
        } = tokenResponse;

        if (!token || !documentName || !participant?.id) {
          throw new Error(
            "The server did not return valid collaboration credentials and participant information."
          );
        }

        const currentParticipant = {
          ...participant,
          color: getParticipantColor(participant.id),
        };

        ydoc = new Y.Doc();

        provider = new HocuspocusProvider({
          url: getCollaborationUrl(),
          name: documentName,
          document: ydoc,
          token,
        });

        // Only local Yjs transactions count as this user's editing activity;
        // remote transactions must not make the receiving user appear active.
        // Only transactions originating from this editor's MonacoBinding
        // count as actual editing activity.
        localActivityHandler = (transaction) => {
          if (
            cancelled ||
            !binding ||
            !transaction.local ||
            transaction.origin !== binding
          ) {
            return;
          }

          markEditing(activeFile.id, activeFile.name);
        };

        ydoc.on("afterTransaction", localActivityHandler);

        collaborationRef.current = {
          provider,
          ydoc,
          binding: null,
          fileId: activeFile.id,
        };

        // Publish server-verified identity to other connected clients.
        provider.awareness.setLocalStateField(
          "user",
          currentParticipant
        );
        // Create dynamic styles for remote participants.
        cursorStyleElement = document.createElement("style");

        cursorStyleElement.setAttribute(
          "data-codetogether-cursor-styles",
          activeFile.id
        );

        document.head.appendChild(cursorStyleElement);

        cursorAwarenessHandler = () => {
          if (cancelled) return;

          const rules = [];

          provider.awareness.getStates().forEach(
            (state, clientId) => {
              // Skip the local participant.
              if (clientId === ydoc.clientID) return;

              if (!state.user?.id) return;

              const color = getParticipantColor(state.user.id);

              rules.push(`
        .monaco-editor .yRemoteSelection-${clientId} {
          background-color: ${color}40;
        }

        .monaco-editor .yRemoteSelectionHead-${clientId} {
          border-color: ${color};
        }
      `);
            }
          );

          const nextStyles = rules.join("\n");

          if (cursorStyleElement.textContent !== nextStyles) {
            cursorStyleElement.textContent = nextStyles;
          }
        };

        // Update styles when participants join, leave,
        // or change their Awareness state.
        provider.awareness.on(
          "change",
          cursorAwarenessHandler
        );

        // Generate styles for existing participants.
        cursorAwarenessHandler();


        provider.on("status", ({ status }) => {
          if (cancelled) return;

          setCollaborationStatus(
            status === "connected"
              ? "connected"
              : "disconnected"
          );
        });

        provider.on("synced", ({ state }) => {
          if (cancelled || !state) return;

          const editor = editorRef.current;
          const model = editor?.getModel();

          if (!editor || !model) {
            setCollaborationStatus("error");
            setError(
              "The code editor is not ready for collaboration."
            );
            return;
          }

          if (binding) return;

          const sharedText = ydoc.getText("content");

          binding = new MonacoBinding(
            sharedText,
            model,
            new Set([editor]),
            provider.awareness
          );

          if (collaborationRef.current) {
            collaborationRef.current.binding = binding;
          }

          setCollaborationStatus("connected");
        });
      } catch (requestError) {
        if (cancelled) return;

        setCollaborationStatus("error");

        setError(
          requestError.response?.data?.message ||
          requestError.message ||
          "Unable to connect to real-time collaboration."
        );
      }
    };

    connectToCollaboration();

    return () => {
      cancelled = true;

      // Remove the cursor styling listener.
      if (provider && cursorAwarenessHandler) {
        provider.awareness.off(
          "change",
          cursorAwarenessHandler
        );

        cursorAwarenessHandler = null;
      }

      // Remove dynamically generated CSS.
      if (cursorStyleElement) {
        cursorStyleElement.remove();
        cursorStyleElement = null;
      }

      if (provider) {
        provider.awareness.setLocalState(null);
      }

      if (binding) {
        binding.destroy();
        binding = null;
      }

      if (provider) {
        provider.destroy();
        provider = null;
      }

      if (ydoc && localActivityHandler) {
        ydoc.off("afterTransaction", localActivityHandler);
      }

      if (ydoc) {
        ydoc.destroy();
        ydoc = null;
      }

      collaborationRef.current = null;

      if (mountedRef.current) {
        setCollaborationStatus(
          roomRef.current?.status === "archived" ||
            roomRef.current?.archivedAt
            ? "read-only"
            : "disconnected"
        );
      }
    };
  }, [
    roomId,
    room,
    activeFile,
    activeFileId,
    editorMountedFileId,
    isArchived,
    markEditing,
  ]);

  // Copy invitation code.
  const handleCopyInviteCode = async () => {
    if (isArchived || !room?.inviteCode) return;

    try {
      await navigator.clipboard.writeText(room.inviteCode);

      setCopied(true);

      window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setError("Unable to copy the invitation code.");
    }
  };

  // File modal handlers.
  const openCreateModal = () => {
    if (isArchived) return;

    setFilenameInput("");
    setFileError("");
    setFileModal({ type: "create" });
  };

  const openRenameModal = (file) => {
    if (isArchived) return;

    setFilenameInput(file.name);
    setFileError("");

    setFileModal({
      type: "rename",
      fileId: file.id,
    });
  };

  const closeFileModal = () => {
    setFileModal(null);
    setFilenameInput("");
    setFileError("");
  };

  // Create or rename a file.
  const handleFileSubmit = async (event) => {
    event.preventDefault();

    if (isArchived || !fileModal) return;

    const filename = filenameInput.trim();

    if (
      !filename ||
      filename.length > 60 ||
      /[<>:"/\\|?*\x00-\x1F]/.test(filename) ||
      filename.endsWith(".") ||
      filename.endsWith(" ")
    ) {
      setFileError(
        "Enter a valid filename (maximum 60 characters)."
      );

      return;
    }

    const language = getLanguageFromFilename(filename);

    if (!language) {
      setFileError("Unsupported file extension.");
      return;
    }

    const duplicate = files.some((file) => {
      const isRenameTarget =
        fileModal.type === "rename" &&
        file.id === fileModal.fileId;

      return (
        !isRenameTarget &&
        file.name.toLowerCase() === filename.toLowerCase()
      );
    });

    if (duplicate) {
      setFileError("A file with this name already exists.");
      return;
    }

    try {
      if (fileModal.type === "create") {
        const response = await roomService.createRoomFile(
          roomId,
          {
            name: filename,
            language,
            content: "",
          }
        );

        const newFile = {
          id: response.file._id,
          name: response.file.name,
          language: response.file.language,
          content: response.file.content || "",
        };

        updateFiles((current) => {
          if (current.some((file) => file.id === newFile.id)) {
            return current;
          }

          return [...current, newFile];
        });

        setOpenFileIds((current) =>
          current.includes(newFile.id)
            ? current
            : [...current, newFile.id]
        );

        setActiveFileId(newFile.id);
      } else {
        const targetFile = files.find(
          (file) => file.id === fileModal.fileId
        );

        if (!targetFile) return;

        const response = await roomService.updateRoomFile(
          roomId,
          targetFile.id,
          {
            name: filename,
            language,
          }
        );

        updateFiles((current) =>
          current.map((file) =>
            file.id === targetFile.id
              ? {
                ...file,
                name: response.file.name,
                language: response.file.language,
              }
              : file
          )
        );
      }

      closeFileModal();
    } catch (requestError) {
      setFileError(
        requestError.response?.data?.message ||
        "Unable to complete the file operation."
      );
    }
  };

  // Open the shared confirmation modal before deleting a file.
  const handleDeleteFile = (file) => {
    if (isArchived || fileDeleteLoading) return;

    if (files.length === 1) {
      setFileError("A workspace must contain at least one file.");
      return;
    }

    setFileError("");
    setPendingFileDelete(file);
  };

  const closeFileDeleteModal = () => {
    if (fileDeleteLoading) return;
    setPendingFileDelete(null);
  };

  const confirmDeleteFile = async () => {
    if (!pendingFileDelete || isArchived || fileDeleteLoading) return;

    const file = pendingFileDelete;
    setFileDeleteLoading(true);
    setFileError("");

    try {
      await roomService.deleteRoomFile(roomId, file.id);

      updateFiles((current) =>
        current.filter((item) => item.id !== file.id)
      );

      if (activeFileId === file.id) {
        const nextFile = files.find(
          (item) => item.id !== file.id
        );

        setActiveFileId(nextFile?.id || null);
      }

      setPendingFileDelete(null);
    } catch (requestError) {
      setFileError(
        requestError.response?.data?.message ||
        "Unable to delete this file."
      );
    } finally {
      setFileDeleteLoading(false);
    }
  };
  // Scroll to the latest message whenever the message list changes.
  useEffect(() => {
    const container = chatMessagesRef.current;

    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, activeSidebarTab]);

  const handleSendChatMessage = async (event) => {
    event.preventDefault();

    const content = chatDraft.trim();

    if (!content || chatSending || isArchived) return;

    const sent = await sendMessage(content);

    if (sent) {
      setChatDraft("");
    }
  };

  const formatChatTime = (date) => {
    if (!date) return "";

    return new Date(date).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const getChatConnectionLabel = () => {
    switch (chatConnectionStatus) {
      case "connected":
        return "Connected";

      case "connecting":
        return "Connecting...";

      case "error":
        return "Connection error";

      default:
        return "Disconnected";
    }
  };

  // Loading state.
  if (loading) {
    return (
      <main className="workspace-state">
        <div className="workspace-state-content">
          <div className="workspace-loader" />

          <h2>Opening your workspace...</h2>

          <p>Loading your saved files.</p>
        </div>
      </main>
    );
  }

  // Error state.
  if (error && !room) {
    return (
      <main className="workspace-state">
        <div className="workspace-state-content">
          <div className="workspace-state-icon">
            <Code2 size={30} />
          </div>

          <h2>Unable to open workspace</h2>

          <p>{error}</p>

          <button
            className="workspace-back-button"
            onClick={() => navigate("/dashboard")}
          >
            <ArrowLeft size={17} />
            Back to dashboard
          </button>
        </div>
      </main>
    );
  }

  const language = room.language || "javascript";

  const getCollaborationLabel = () => {
    switch (collaborationStatus) {
      case "connecting":
        return "Connecting...";

      case "connected":
        return "Live collaboration";

      case "disconnected":
        return "Disconnected";

      case "error":
        return "Connection failed";

      case "read-only":
        return "Read only";

      default:
        return "Waiting...";
    }
  };

  const getCollaborationIcon = () => {
    if (collaborationStatus === "connecting") {
      return (
        <LoaderCircle
          size={14}
          className="save-spinner"
        />
      );
    }

    if (
      collaborationStatus === "error" ||
      collaborationStatus === "disconnected"
    ) {
      return <CloudOff size={14} />;
    }

    return <Cloud size={14} />;
  };

  return (
    <>
      <style>{`
      .participant-activity { display: flex; align-items: center; gap: 6px; }
      .participant-activity-dot { width: 7px; height: 7px; border-radius: 50%; background: #64748b; flex: 0 0 auto; }
      .participant-activity-dot.editing { background: #34d399; animation: participant-pulse 1.2s ease-in-out infinite; }
      @keyframes participant-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.72); } }
    `}</style>
      <main className="workspace-layout">
        <header className="workspace-header">
          <div className="workspace-header-left">
            <button
              className="workspace-back-icon"
              onClick={() => navigate("/dashboard")}
              title="Back to dashboard"
              aria-label="Back to dashboard"
            >
              <ArrowLeft size={19} />
            </button>

            <div className="workspace-brand">
              <span className="workspace-brand-icon">
                <Code2 size={20} />
              </span>

              <span>CodeTogether</span>
            </div>

            <span className="workspace-header-divider" />

            <div className="workspace-room-title">
              <strong>{room.name}</strong>

              <span>
                {LANGUAGE_LABELS[language] || language}
              </span>
            </div>
          </div>

          <div className="workspace-header-right">
            <button type="button" className="workspace-sidebar-toggle workspace-toggle-left"
              aria-label={leftSidebarVisible ? "Hide explorer" : "Show explorer"}
              aria-pressed={leftSidebarVisible} title={leftSidebarVisible ? "Hide explorer" : "Show explorer"}
              onClick={() => setLeftSidebarVisible(value => !value)}>
              <PanelLeft size={18} />
            </button>
            <button type="button" className="workspace-sidebar-toggle workspace-toggle-right"
              aria-label={rightSidebarVisible ? "Hide collaboration" : "Show collaboration"}
              aria-pressed={rightSidebarVisible} title={rightSidebarVisible ? "Hide collaboration" : "Show collaboration"}
              onClick={() => setRightSidebarVisible(value => !value)}>
              <PanelRight size={18} />
            </button>
            {!isArchived && (
              <button
                className="workspace-invite-button"
                onClick={handleCopyInviteCode}
              >
                {copied ? (
                  <Check size={16} />
                ) : (
                  <Copy size={16} />
                )}

                <span>
                  {copied ? "Copied" : "Invite"}
                </span>
              </button>
            )}

            {isArchived && isOwner && (
              <button
                type="button"
                className="workspace-restore-button"
                onClick={handleRestoreRoom}
                disabled={lifecycleLoading}
              >
                <RotateCcw size={15} />

                {lifecycleLoading
                  ? "Restoring..."
                  : "Restore room"}
              </button>
            )}

            <button
              className="workspace-dashboard-button"
              onClick={() => navigate("/dashboard")}
            >
              Back to dashboard
            </button>
          </div>
        </header>

        {isArchived && (
          <section
            className="workspace-archived-banner"
            role="status"
          >
            <div className="workspace-archived-message">
              <Archive size={19} />

              <div>
                <strong>This room is archived</strong>

                <span>
                  It is read-only. You can view saved files, but
                  editing and file management are disabled.
                </span>
              </div>
            </div>

            {isOwner && (
              <span className="workspace-archived-owner-note">
                Only the owner can restore this room.
              </span>
            )}
          </section>
        )}

        {lifecycleError && (
          <div
            className="workspace-lifecycle-error"
            role="alert"
          >
            {lifecycleError}
          </div>
        )}

        {error && room && (
          <div
            className="workspace-lifecycle-error"
            role="alert"
          >
            {error}
          </div>
        )}

        <div
          ref={workspaceBodyRef}
          className={`workspace-body ${resizingSidebar ? "is-resizing-sidebar" : ""} ${leftSidebarVisible ? "" : "is-left-collapsed"} ${rightSidebarVisible ? "" : "is-right-collapsed"}`}
          style={{
            "--left-sidebar-width": `${leftSidebarWidth}px`,
            "--right-sidebar-width": `${rightSidebarWidth}px`,
          }}
        >

          <aside ref={leftSidebarRef} className="workspace-explorer">
            <div className="workspace-panel-heading">
              <span>EXPLORER</span>

              <div className="workspace-explorer-actions">
                {!isArchived && (
                  <button
                    type="button"
                    className="workspace-explorer-add"
                    onClick={openCreateModal}
                    title="Create new file"
                    aria-label="Create new file"
                  >
                    <Plus size={17} />
                  </button>
                )}

                <button
                  type="button"
                  className="workspace-download-button"
                  onClick={handleDownloadProject}
                  disabled={downloadLoading}
                  aria-busy={downloadLoading}
                  title={
                    downloadLoading
                      ? "Preparing download..."
                      : "Download project as ZIP"
                  }
                  aria-label={
                    downloadLoading
                      ? "Preparing project download"
                      : "Download project as ZIP"
                  }
                >
                  {downloadLoading ? (
                    <LoaderCircle
                      size={16}
                      className="workspace-download-spinner"
                    />
                  ) : (
                    <Download size={16} />
                  )}
                </button>
              </div>
            </div>

            {downloadError && (
              <div
                className="workspace-file-feedback"
                role="alert"
              >
                {downloadError}
              </div>
            )}


            <div className="workspace-project-name">
              <Folder size={15} />

              <span>{room.name}</span>
            </div>

            <div className="workspace-file-list">
              {files.map((file) => {
                const isActive = file.id === activeFileId;

                return (
                  <div
                    key={file.id}
                    className={`workspace-file-row ${isActive ? "active" : ""
                      }`}
                  >
                    <button
                      className="workspace-file"
                      type="button"
                      onClick={() => handleOpenFile(file.id)}
                      title={file.name}
                    >
                      <FileCode2 size={16} />

                      <span className="workspace-file-name">
                        {file.name}
                      </span>
                    </button>

                    {
                      !isArchived && (
                        <div className="workspace-file-actions">
                          <button
                            type="button"
                            onClick={() => openRenameModal(file)}
                            title={`Rename ${file.name}`}
                            aria-label={`Rename ${file.name}`}
                          >
                            <Pencil size={13} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteFile(file)}
                            title={`Delete ${file.name}`}
                            aria-label={`Delete ${file.name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )
                    }
                  </div>
                );
              })}
            </div>

            {fileError && !fileModal && (
              <div
                className="workspace-file-feedback"
                role="alert"
              >
                {fileError}
              </div>
            )}

            <div className="workspace-explorer-note">
              <p>Project files</p>

              <span>Saved to your CodeTogether room.</span>
            </div>
          </aside>

          <div {...sidebarResizerProps("left")} />

          <section
            ref={workspaceEditorRef}
            className={`workspace-editor ${isResizingPanel ? "is-resizing-panel" : ""
              }`}
          >
            <div className="workspace-editor-tabs">
              <div className="workspace-open-tabs">
                {openFileIds.map((fileId) => {
                  const file = files.find((item) => item.id === fileId);

                  if (!file) return null;

                  const isActive = file.id === activeFileId;

                  return (
                    <div
                      key={file.id}
                      className={`workspace-editor-tab ${isActive ? "active" : ""}`}
                    >
                      <button
                        type="button"
                        className="workspace-editor-tab-select"
                        onClick={() => handleOpenFile(file.id)}
                        title={file.name}
                      >
                        <FileCode2 size={15} />
                        <span>{file.name}</span>
                      </button>

                      <button
                        type="button"
                        className="workspace-editor-tab-close"
                        onClick={() => handleCloseFileTab(file.id)}
                        title={`Close ${file.name}`}
                        aria-label={`Close ${file.name}`}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="workspace-editor-status">
                <span>
                  {activeFile
                    ? LANGUAGE_LABELS[activeFile.language] || activeFile.language
                    : ""}
                </span>

                <span>UTF-8</span>
              </div>
            </div>

            <div className="workspace-monaco-container">
              {activeFile ? (
                <Editor
                  key={activeFile.id}
                  height="100%"
                  language={activeFile.language}
                  theme="vs-dark"
                  defaultValue={
                    isArchived ? activeFile.content : ""
                  }
                  onMount={handleEditorMount}
                  options={{
                    readOnly: isArchived,
                    domReadOnly: isArchived,
                    automaticLayout: true,

                    fontSize: editorSettings.fontSize,
                    fontFamily: editorSettings.fontFamily,

                    minimap: {
                      enabled: editorSettings.minimap,
                    },

                    padding: { top: 18, bottom: 18 },
                    scrollBeyondLastLine: false,
                    smoothScrolling: true,
                    cursorBlinking: "smooth",
                    cursorSmoothCaretAnimation: "on",

                    wordWrap: editorSettings.wordWrap,
                    tabSize: editorSettings.tabSize,

                    formatOnPaste: true,
                    formatOnType: true,
                    suggestOnTriggerCharacters: true,

                    lineNumbers: editorSettings.lineNumbers ? "on" : "off",

                    renderLineHighlight: "all",

                    bracketPairColorization: {
                      enabled: true,
                    },
                  }}
                  loading={
                    <div className="editor-loading">
                      Loading code editor...
                    </div>
                  }
                />
              ) : (
                <div className="editor-loading">
                  {isArchived
                    ? "This archived room has no saved files."
                    : "No file selected."}
                </div>
              )}
            </div>

            <div
              className="workspace-panel-resizer"
              role="separator"
              aria-label="Resize terminal and output panel"
              aria-orientation="horizontal"
              tabIndex={0}
              onPointerDown={handlePanelResizeStart}
              onPointerMove={handlePanelResizeMove}
              onPointerUp={handlePanelResizeEnd}
              onPointerCancel={handlePanelResizeEnd}
              onLostPointerCapture={handlePanelResizeEnd}
              onDoubleClick={() =>
                setBottomPanelHeight(clampPanelHeight(155))
              }
              onKeyDown={(event) => {
                if (
                  event.key === "ArrowUp" ||
                  event.key === "ArrowDown"
                ) {
                  event.preventDefault();

                  setBottomPanelHeight((current) =>
                    clampPanelHeight(
                      current + (event.key === "ArrowUp" ? 20 : -20)
                    )
                  );
                }
              }}
            />

            <div
              ref={bottomPanelRef}
              className="workspace-bottom-panel"
              style={{ height: `${bottomPanelHeight}px` }}
            >
              <div className="workspace-bottom-tabs">
                <button
                  type="button"
                  className={activePanel === "terminal" ? "active" : ""}
                  onClick={() => setActivePanel("terminal")}
                >
                  <Terminal size={15} />
                  Terminal
                </button>

                <button
                  type="button"
                  className={activePanel === "output" ? "active" : ""}
                  onClick={() => setActivePanel("output")}
                >
                  Output
                </button>

                {activePanel === "output" && (
                  <div className="workspace-output-actions">
                    {["javascript", "typescript", "python", "cpp", "java"].includes(activeFile?.language) && (
                      <>
                        <button
                          type="button"
                          className="workspace-run-button"
                          onClick={handleRunCode}
                          disabled={executionStatus === "running"}
                        >
                          <Play size={13} />
                          Run
                        </button>

                        <button
                          type="button"
                          className="workspace-stop-button"
                          onClick={handleStopExecution}
                          disabled={executionStatus !== "running"}
                        >
                          <Square size={12} />
                          Stop
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      className="workspace-clear-button"
                      onClick={() => setExecutionOutput([])}
                      disabled={executionOutput.length === 0}
                      title="Clear output"
                    >
                      <Trash2 size={14} />
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <div className="workspace-bottom-content">
                {activePanel === "terminal" ? (
                  <div className="workspace-terminal-placeholder">
                    <Terminal size={18} />
                    <p>
                      Terminal integration will be added in a later phase.
                    </p>
                  </div>
                ) : (
                  <div className="workspace-output-panel">
                    {["python", "cpp", "java"].includes(activeFile?.language) && (
                      <div className="workspace-stdin">
                        <div className="workspace-stdin-header">
                          <div>
                            <strong>Program Input</strong>
                            <span>Standard Input (stdin)</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => setExecutionInput("")}
                            disabled={!executionInput}
                          >
                            Clear
                          </button>
                        </div>

                        <textarea
                          value={executionInput}
                          onChange={(event) => setExecutionInput(event.target.value)}
                          placeholder={"Enter input values here, one per line...\nExample:\nHarshit\n25"}
                          rows={3}
                          spellCheck={false}
                          disabled={executionStatus === "running"}
                        />
                      </div>
                    )}
                    {executionOutput.length === 0 ? (
                      <div className="workspace-output-empty">
                        <Code2 size={19} />
                        <p>
                          Your program output will appear here.
                        </p>
                        <span>
                          Open a JavaScript or a Tpyescript file and click Run to execute it.
                        </span>
                      </div>
                    ) : (
                      <div className="workspace-output-list">
                        {executionOutput.map((entry) => (
                          <div
                            key={entry.id}
                            className={`workspace-output-entry ${entry.level}`}
                          >
                            <span className="workspace-output-level">
                              {entry.level}
                            </span>

                            <pre>{entry.text}</pre>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

          </section>


          <div {...sidebarResizerProps("right")} />

          <aside ref={rightSidebarRef} className="workspace-participants">
            <div className="workspace-panel-heading">
              <span>COLLABORATION</span>
              <PanelRight size={16} />
            </div>

            {/* Sidebar tabs */}
            <div className="workspace-sidebar-tabs">
              <button
                type="button"
                className={
                  activeSidebarTab === "participants" ? "active" : ""
                }
                onClick={() => setActiveSidebarTab("participants")}
              >
                <Users size={15} />
                Participants
                <span className="sidebar-tab-count">
                  {displayParticipants.length}
                </span>
              </button>

              <button
                type="button"
                className={
                  activeSidebarTab === "chat" ? "active" : ""
                }
                onClick={() => setActiveSidebarTab("chat")}
              >
                <MessageCircle size={15} />
                Chat
                {messages.length > 0 && (
                  <span className="sidebar-tab-count">
                    {messages.length}
                  </span>
                )}
              </button>
            </div>

            {/* Participants tab */}
            {activeSidebarTab === "participants" && (
              <>
                <div className="participants-section-heading">
                  <Users size={17} />
                  <span>Participants</span>

                  <span className="participants-count">
                    {displayParticipants.length}
                  </span>
                </div>

                <div className="participants-list">
                  {displayParticipants.length === 0 ? (
                    <div className="participants-no-users">
                      <Users size={21} />

                      <p>
                        {collaborationStatus === "connecting"
                          ? "Connecting to participants..."
                          : "No participants are currently connected."}
                      </p>
                    </div>
                  ) : (
                    displayParticipants.map((participant) => {
                      const isEditing =
                        participant.activity?.status === "editing";

                      const activityFile =
                        participant.activity?.fileName;

                      return (
                        <div
                          key={participant.clientId}
                          className="participant-card"
                          style={{
                            "--participant-color": participant.color,
                          }}
                          title={`${participant.name}: ${isEditing ? "Editing" : "Viewing"
                            } ${activityFile || "workspace"}`}
                        >
                          <span className="participant-avatar">
                            {participant.avatarUrl ? (
                              <img
                                src={participant.avatarUrl}
                                alt=""
                              />
                            ) : (
                              getInitials(participant.name)
                            )}

                            {participant.isOnline !== false && (
                              <span className="participant-online-dot" />
                            )}
                          </span>

                          <span className="participant-card-info">
                            <strong>
                              {participant.name}

                              {participant.isSelf && (
                                <span className="participant-you">
                                  You
                                </span>
                              )}
                            </strong>

                            <small className="participant-activity">
                              <span
                                className={`participant-activity-dot ${isEditing ? "editing" : ""
                                  }`}
                              />

                              {isEditing ? "Editing" : "Viewing"}
                              {activityFile
                                ? ` ${activityFile}`
                                : " workspace"}
                            </small>
                          </span>

                          <span className="participant-card-badges">
                            {participant.role === "owner" && (
                              <span
                                className="participant-owner-badge"
                                title="Room owner"
                              >
                                <Crown size={11} />
                                Owner
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="workspace-room-info">
                  <span>ROOM DETAILS</span>

                  <div>
                    <small>Room name</small>
                    <strong>{room.name}</strong>
                  </div>

                  <div>
                    <small>Language</small>
                    <strong>
                      {LANGUAGE_LABELS[language] || language}
                    </strong>
                  </div>

                  <div>
                    <small>Your role</small>
                    <strong className="workspace-role">
                      {room.role || "member"}
                    </strong>
                  </div>
                </div>
              </>
            )}

            {/* Chat tab */}
            {activeSidebarTab === "chat" && (
              <div className="workspace-chat">
                <div className="workspace-chat-status">
                  <span
                    className={`chat-connection-indicator ${chatConnectionStatus === "connected"
                      ? "connected"
                      : ""
                      }`}
                  />

                  <span>{getChatConnectionLabel()}</span>

                  {chatConnectionStatus === "connected" ? (
                    <Wifi size={14} />
                  ) : (
                    <WifiOff size={14} />
                  )}
                </div>

                {/* Messages */}
                <div
                  className="workspace-chat-messages"
                  ref={chatMessagesRef}
                >
                  {chatLoading ? (
                    <div className="chat-state">
                      <LoaderCircle size={21} className="chat-spinner" />
                      <p>Loading messages...</p>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="chat-state">
                      <MessageCircle size={27} />
                      <strong>No messages yet</strong>
                      <p>
                        Start a conversation with your collaborators.
                      </p>
                    </div>
                  ) : (
                    messages.map((message) => {
                      const currentParticipant =
                        displayParticipants.find(
                          (participant) => participant.isSelf
                        );

                      const currentUserId = currentParticipant?.id;

                      const senderId = String(
                        message.senderId?._id || message.senderId
                      );

                      const isOwnMessage =
                        currentUserId &&
                        senderId === String(currentUserId);

                      return (
                        <div
                          key={message._id}
                          className={`chat-message ${isOwnMessage ? "own-message" : ""
                            }`}
                        >
                          <div className="chat-message-avatar">
                            {message.senderAvatarUrl ? (
                              <img
                                src={message.senderAvatarUrl}
                                alt=""
                              />
                            ) : (
                              getInitials(message.senderName)
                            )}
                          </div>

                          <div className="chat-message-body">
                            <div className="chat-message-meta">
                              <strong>
                                {message.senderName}
                                {isOwnMessage && (
                                  <span className="chat-you-label">
                                    You
                                  </span>
                                )}
                              </strong>

                              <time>
                                {formatChatTime(message.createdAt)}
                              </time>
                            </div>

                            <div className="chat-message-content">
                              {message.content}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Error feedback */}
                {chatError && (
                  <div className="chat-error">
                    <span>{chatError}</span>

                    <button
                      type="button"
                      onClick={clearChatError}
                      aria-label="Dismiss chat error"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Composer */}
                {isArchived ? (
                  <div className="chat-archived-notice">
                    <Archive size={16} />
                    <span>
                      This room is archived. Chat is read-only.
                    </span>
                  </div>
                ) : (
                  <form
                    className="workspace-chat-composer"
                    onSubmit={handleSendChatMessage}
                  >
                    <textarea
                      value={chatDraft}
                      onChange={(event) =>
                        setChatDraft(event.target.value.slice(0, 2000))
                      }
                      placeholder="Message your team..."
                      maxLength={2000}
                      rows={2}
                      disabled={chatSending}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          !event.shiftKey &&
                          !event.nativeEvent.isComposing
                        ) {
                          event.preventDefault();
                          event.currentTarget.form?.requestSubmit();
                        }
                      }}
                    />

                    <div className="chat-composer-footer">
                      <span>
                        {chatDraft.length}/2000
                        <small> · Enter to send</small>
                      </span>

                      <button
                        type="submit"
                        disabled={!chatDraft.trim() || chatSending}
                        aria-label="Send message"
                        title="Send message"
                      >
                        {chatSending ? (
                          <LoaderCircle
                            size={17}
                            className="chat-spinner"
                          />
                        ) : (
                          <Send size={17} />
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </aside>

        </div >

        <footer className="workspace-statusbar">
          <div>
            <span className="workspace-status-dot" />

            <span>
              {isArchived
                ? "Archived · Read only"
                : getCollaborationLabel()}
            </span>
          </div>

          <div className="workspace-save-status">
            {getCollaborationIcon()}

            <span>
              {isArchived
                ? "Read only"
                : getCollaborationLabel()}
            </span>

            <span>{activeFile?.language || ""}</span>

            <Settings size={14} />
          </div>
        </footer>

        {
          !isArchived && fileModal && (
            <div
              className="workspace-modal-overlay"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  closeFileModal();
                }
              }}
            >
              <section
                className="workspace-file-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="workspace-file-modal-title"
              >
                <div className="workspace-file-modal-header">
                  <div className="workspace-file-modal-title">
                    <span>
                      {fileModal.type === "create" ? (
                        <FilePlus2 size={19} />
                      ) : (
                        <Pencil size={18} />
                      )}
                    </span>

                    <div>
                      <h2 id="workspace-file-modal-title">
                        {fileModal.type === "create"
                          ? "Create new file"
                          : "Rename file"}
                      </h2>

                      <p>
                        {fileModal.type === "create"
                          ? "Add a new file to your workspace."
                          : "Choose a new name and file extension."}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="workspace-modal-close"
                    onClick={closeFileModal}
                    aria-label="Close dialog"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleFileSubmit}>
                  <label htmlFor="workspace-filename">
                    File name
                  </label>

                  <input
                    id="workspace-filename"
                    type="text"
                    value={filenameInput}
                    onChange={(event) => {
                      setFilenameInput(event.target.value);
                      setFileError("");
                    }}
                    placeholder="e.g. app.js"
                    autoFocus
                    maxLength={60}
                  />

                  <p className="workspace-file-extension-hint">
                    Supported: JS, JSX, TS, TSX, Python, Java, C++,
                    HTML, CSS
                  </p>

                  {fileError && (
                    <p
                      className="workspace-modal-error"
                      role="alert"
                    >
                      {fileError}
                    </p>
                  )}

                  <div className="workspace-file-modal-actions">
                    <button
                      type="button"
                      className="workspace-modal-cancel"
                      onClick={closeFileModal}
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      className="workspace-modal-submit"
                    >
                      {fileModal.type === "create"
                        ? "Create file"
                        : "Save changes"}
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )
        }

        <ConfirmationModal
          open={Boolean(pendingFileDelete)}
          onClose={closeFileDeleteModal}
          onConfirm={confirmDeleteFile}
          loading={fileDeleteLoading}
          variant="delete"
          title="Delete this file?"
          description={
            pendingFileDelete
              ? `Are you sure you want to permanently delete "${pendingFileDelete.name}" from this room? This action cannot be undone.`
              : ""
          }
          confirmLabel="Delete file"
        />

        <ConfirmationModal
          open={showRestoreModal}
          onClose={() => {
            if (!lifecycleLoading) setShowRestoreModal(false);
          }}
          onConfirm={confirmRestoreRoom}
          loading={lifecycleLoading}
          variant="restore"
          title="Restore this room?"
          description="Restoring this room will enable editing and file management for all members again."
          confirmLabel="Restore room"
        />
      </main >
    </>
  );
}

export default Workspace;