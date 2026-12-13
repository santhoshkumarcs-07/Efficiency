"""FastAPI entrypoint when Vercel's project root is the backend directory."""
import sys
import types
from pathlib import Path

# Preserve the same backend.* imports when the repository parent is not bundled.
if not __package__:
    package=types.ModuleType('backend')
    package.__path__=[str(Path(__file__).resolve().parent)]
    sys.modules['backend']=package

from backend.main import app

__all__=['app']
