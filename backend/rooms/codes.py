import secrets
import uuid

_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_room_code() -> str:
    """Generate a unique XXX-YYY private room code without ambiguous characters."""
    part1 = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(3))
    part2 = "".join(secrets.choice(_CODE_ALPHABET) for _ in range(3))
    return f"{part1}-{part2}"


def generate_player_id() -> str:
    """Generate a persistent player UUID decoupled from WebSocket connections."""
    return str(uuid.uuid4())


def generate_session_token() -> str:
    """Generate a cryptographically random token for session:resume."""
    return secrets.token_urlsafe(32)

