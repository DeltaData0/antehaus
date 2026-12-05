import secrets
import uuid

_CODE_ALPHABET = "23456789TJQKA"


def generate_room_code() -> str:
    """Generate a unique 5-character room code using playing-card ranks (2-9, T, J, Q, K, A)."""
    return "".join(secrets.choice(_CODE_ALPHABET) for _ in range(5))


def generate_player_id() -> str:
    """Generate a persistent player UUID decoupled from WebSocket connections."""
    return str(uuid.uuid4())


def generate_session_token() -> str:
    """Generate a cryptographically random token for session:resume."""
    return secrets.token_urlsafe(32)

