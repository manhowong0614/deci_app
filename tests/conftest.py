"""Use the adjacent backend without installing or copying its source."""
import os
from pathlib import Path
import sys

backend = Path(os.environ.get("DECI_BACKEND", Path(__file__).resolve().parents[2] / "deci_manage"))
sys.path.insert(0, str(backend))
sys.path.insert(0, str(backend / "tests"))
