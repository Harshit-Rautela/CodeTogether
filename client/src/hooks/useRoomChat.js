
import {
    useCallback,
    useEffect,
    useState,
} from "react";

import roomService from "../services/roomService.js";
import socketService from "../services/socket.js";

const mergeMessages = (currentMessages, incomingMessages) => {
    const messageMap = new Map();

    [...currentMessages, ...incomingMessages].forEach((message) => {
        if (message?._id) {
            messageMap.set(message._id, message);
        }
    });

    return Array.from(messageMap.values()).sort((a, b) => {
        const timeDifference =
            new Date(a.createdAt).getTime() -
            new Date(b.createdAt).getTime();

        if (timeDifference !== 0) return timeDifference;

        return String(a._id).localeCompare(String(b._id));
    });
};

const useRoomChat = (roomId) => {
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [connectionStatus, setConnectionStatus] =
        useState("disconnected");

    const updateMessages = useCallback((incomingMessages) => {
        setMessages((currentMessages) =>
            mergeMessages(currentMessages, incomingMessages)
        );
    }, []);

    const fetchMessages = useCallback(async () => {
        if (!roomId) return;

        try {
            const response = await roomService.getRoomMessages(
                roomId,
                1,
                50
            );

            updateMessages(response.messages || []);
            setError("");
        } catch (requestError) {
            setError(
                requestError.response?.data?.message ||
                "Unable to load chat messages."
            );
        } finally {
            setLoading(false);
        }
    }, [roomId, updateMessages]);

    useEffect(() => {
        if (!roomId) {
            setLoading(false);
            return undefined;
        }

        let cancelled = false;
        let joinedRoom = false;

        setMessages([]);
        setLoading(true);
        setSending(false);
        setError("");
        setConnectionStatus("connecting");

        const socket = socketService.connectSocket();

        const loadHistory = async () => {
            try {
                const response = await roomService.getRoomMessages(
                    roomId,
                    1,
                    50
                );

                if (cancelled) return;

                updateMessages(response.messages || []);
                setError("");
            } catch (requestError) {
                if (cancelled) return;

                setError(
                    requestError.response?.data?.message ||
                    "Unable to load chat messages."
                );
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        const joinRoom = () => {
            if (cancelled || joinedRoom || !socket.connected) return;

            socket.emit("room:join", { roomId }, async (response) => {
                if (cancelled) {
                    if (response?.success && socket.connected) {
                        socket.emit("room:leave", { roomId });
                    }

                    return;
                }

                if (!response?.success) {
                    joinedRoom = false;
                    setError(
                        response?.message || "Unable to join the chat room."
                    );
                    return;
                }

                joinedRoom = true;
                setError("");

                // Recover messages that may have arrived while disconnected.
                await loadHistory();
            });
        };

        const handleIncomingMessage = (message) => {
            if (cancelled) return;

            const messageRoomId = String(
                message?.roomId?._id || message?.roomId
            );

            if (messageRoomId !== String(roomId)) return;

            updateMessages([message]);
        };

        const handleConnect = () => {
            if (cancelled) return;

            joinedRoom = false;
            setConnectionStatus("connected");
            joinRoom();
        };

        const handleDisconnect = () => {
            joinedRoom = false;

            if (!cancelled) {
                setConnectionStatus("disconnected");
            }
        };

        const handleConnectError = (socketError) => {
            if (cancelled) return;

            setConnectionStatus("error");
            setError(
                socketError.message ||
                "Unable to connect to the chat server."
            );
        };

        socket.on("connect", handleConnect);
        socket.on("disconnect", handleDisconnect);
        socket.on("connect_error", handleConnectError);
        socket.on("chat:message", handleIncomingMessage);

        // Load history independently of Socket.IO availability.
        loadHistory();

        if (socket.connected) {
            setConnectionStatus("connected");
            joinRoom();
        } else {
            socket.connect();
        }

        return () => {
            cancelled = true;

            if (joinedRoom && socket.connected) {
                socket.emit("room:leave", { roomId });
            }

            socket.off("connect", handleConnect);
            socket.off("disconnect", handleDisconnect);
            socket.off("connect_error", handleConnectError);
            socket.off("chat:message", handleIncomingMessage);
        };
    }, [roomId, updateMessages]);

    const sendMessage = useCallback(
        async (content) => {
            const trimmedContent = content.trim();

            if (!roomId || !trimmedContent || sending) {
                return false;
            }

            setSending(true);
            setError("");

            try {
                const response = await roomService.sendRoomMessage(
                    roomId,
                    trimmedContent
                );

                if (response.data) {
                    updateMessages([response.data]);
                }

                return true;
            } catch (requestError) {
                setError(
                    requestError.response?.data?.message ||
                    "Unable to send your message."
                );

                return false;
            } finally {
                setSending(false);
            }
        },
        [roomId, sending, updateMessages]
    );

    return {
        messages,
        loading,
        sending,
        error,
        connectionStatus,
        sendMessage,
        clearChatError: () => setError(""),
        refreshMessages: fetchMessages,
    };
};

export default useRoomChat;
