
import { useState } from "react";
import { Users, X } from "lucide-react";

function JoinRoomModal({ onClose, onSubmit, loading, error }) {
  const [inviteCode, setInviteCode] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit(inviteCode.trim().toUpperCase());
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
        aria-labelledby="join-room-title"
      >
        <button
          className="room-modal-close"
          type="button"
          onClick={onClose}
          aria-label="Close modal"
        >
          <X size={19} />
        </button>

        <div className="room-modal-icon">
          <Users size={25} />
        </div>

        <span className="room-modal-eyebrow">JOIN WORKSPACE</span>
        <h2 id="join-room-title">Join a room</h2>
        <p className="room-modal-description">
          Enter the invitation code shared by the room owner.
        </p>

        <form onSubmit={handleSubmit} className="room-modal-form">
          <label htmlFor="invite-code">Invitation code</label>
          <input
            id="invite-code"
            type="text"
            placeholder="e.g. CT-A1B2C3D4"
            value={inviteCode}
            onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
            maxLength={30}
            required
            autoFocus
          />

          {error && <p className="room-form-error">{error}</p>}

          <button
            className="room-primary-button"
            type="submit"
            disabled={loading || !inviteCode.trim()}
          >
            {loading ? "Joining room..." : "Join room"}
          </button>
        </form>
      </section>
    </div>
  );
}

export default JoinRoomModal;
