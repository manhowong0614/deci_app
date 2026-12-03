"""Save all six visual variants and verify account-scoped restoration through real APIs."""
from test_animal_games import app, Player
from test_map_pages import run


def test_three_theme_preferences_and_relogin(app, tmp_path):
    run(app, tmp_path, "themes", {"other_token": Player(app, 2).token}, script="theme-pages.cjs")
