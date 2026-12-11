"""Run the 1.0 WeChat page and resume regression with isolated mock contracts."""

from pathlib import Path
import subprocess


def test_v1_training_clarity():
    subprocess.run(['node', '--test', str(Path(__file__).with_name('v1-training-clarity.cjs'))],
                   check=True, timeout=60)
