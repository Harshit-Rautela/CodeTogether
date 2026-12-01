
import { useState } from "react";
import { Copy, Check, X, Code2 } from "lucide-react";

const LANGUAGES = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
];

function CreateRoomModal({
  onClose,
  onSubmit,
  loading,
  error,
  createdRoom,
  onOpenRoom,
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();

    onSubmit({
      name: name.trim(),
      description: description.trim(),
      language,
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(createdRoom.inviteCode);
      setCopied(true);
      setCopyError("");

      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError("Unable to copy automatically. Please copy the code manually.");
    }
  };

  return (
    <div
      className="room-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
    >
      <section
        className="room-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-room-title"
      >
        <button
          className="room-modal-close"
          type="button"
          onClick={onClose}
          aria-label="Close modal"
        >
          <X size={19} />
        </button>

        {createdRoom ? (
          <div className="room-success-content">
            <div className="room-modal-icon success-icon">
              <Check size={25} />
            </div>

            <span className="room-modal-eyebrow">ROOM CREATED</span>
            <h2 id="create-room-title">You're ready to collaborate.</h2>
            <p>
              Share this invitation code with others so they can join
              <strong> {createdRoom.name}</strong>.
            </p>

            <div className="invite-code-box">
              <span>{createdRoom.inviteCode}</span>

              <button type="button" onClick={handleCopy}>
                {copied ? <Check size={17} /> : <Copy size={17} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            {copyError && (
              <p className="room-form-error">{copyError}</p>
            )}

            <button
              className="room-primary-button"
              type="button"
              onClick={() => onOpenRoom(createdRoom._id)}
            >
              Open coding room
            </button>

            <button
              className="room-secondary-button"
              type="button"
              onClick={onClose}
            >
              Back to dashboard
            </button>
          </div>
        ) : (
          <>
            <div className="room-modal-icon">
              <Code2 size={25} />
            </div>

            <span className="room-modal-eyebrow">NEW WORKSPACE</span>
            <h2 id="create-room-title">Create a room</h2>
            <p className="room-modal-description">
              Set up a shared coding space and invite your collaborators.
            </p>

            <form onSubmit={handleSubmit} className="room-modal-form">
              <label htmlFor="room-name">Room name</label>
              <input
                id="room-name"
                type="text"
                placeholder="e.g. Portfolio Website"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={3}
                maxLength={60}
                required
                autoFocus
              />

              <label htmlFor="room-description">
                Description <span>(optional)</span>
              </label>
              <textarea
                id="room-description"
                placeholder="What are you building together?"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={300}
                rows={3}
              />

              <label htmlFor="room-language">Programming language</label>
              <select
                id="room-language"
                value={language}
                onChange={(event) => setLanguage(event.target.value)}
              >
                {LANGUAGES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>

              {error && <p className="room-form-error">{error}</p>}

              <button
                className="room-primary-button"
                type="submit"
                disabled={loading || name.trim().length < 3}
              >
                {loading ? "Creating room..." : "Create room"}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

export default CreateRoomModal;
