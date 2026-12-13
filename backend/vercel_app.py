"""FastAPI entrypoint when Vercel's project root is the backend directory."""
import sys
import types
from pathlib import Path

# Preserve the same backend.* imports when the repository parent is not bundled.
if not __package__:
    backend_root=Path(__file__).resolve().parent
    package=types.ModuleType('backend')
    package.__path__=[str(backend_root)]
    sys.modules['backend']=package
    # Keep platform.py scoped to backend.platform, never the stdlib platform.
    sys.path[:]=[entry for entry in sys.path if Path(entry or '.').resolve()!=backend_root]

from backend.main import app

__all__=['app']
