"""Native mini-program page controls against the isolated daily contest API."""
import os
from pathlib import Path
import subprocess
from threading import Thread

from test_daily import contest, sample, DEC
from deci.api import signer
from werkzeug.serving import make_server


def test_daily_contest_pages(contest):
    app, now, jump, publish, close = contest
    result = publish(sample(DEC))
    assert result.exit_code == 0, (result.output, result.exception)
    with app.app_context():
        tokens = [signer().dumps(dict(role="learner", id=i)) for i in (1, 2)]
    server = make_server("127.0.0.1", 0, app, threaded=True)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        env = dict(os.environ, DECI_TEST_BASE=f"http://127.0.0.1:{server.server_port}/deci/v1",
                   DECI_TEST_TOKEN=tokens[0], DECI_TEST_TOKEN_TWO=tokens[1])
        subprocess.run(["node", str(Path(__file__).with_name("daily-pages.cjs"))], env=env, check=True, timeout=90)
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
