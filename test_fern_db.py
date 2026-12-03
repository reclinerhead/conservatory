"""The schema applies cleanly, twice, and migration steps run once each."""

import sqlite3

from fern import db


def test_connect_creates_schema_at_latest_version(tmp_path):
    conn = db.connect(tmp_path / "nested" / "c.db")
    assert db.current_version(conn) == db.LATEST_VERSION >= db.BASELINE_VERSION
    tables = {r["name"] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"photos", "jobs", "candidates", "species", "specimens", "confirmations"} <= tables
    assert conn.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    assert db.queued_jobs(conn) == 0


def test_apply_schema_is_idempotent(tmp_path):
    conn = db.connect(tmp_path / "c.db")
    conn.execute("INSERT INTO jobs DEFAULT VALUES")
    conn.commit()
    assert db.apply_schema(conn) == db.LATEST_VERSION
    assert db.apply_schema(conn) == db.LATEST_VERSION
    assert db.queued_jobs(conn) == 1
    assert conn.execute("SELECT COUNT(*) FROM schema_version").fetchone()[0] == len(db.MIGRATIONS) + 1


def test_migration_steps_run_once_in_order(tmp_path, monkeypatch):
    monkeypatch.setattr(
        db,
        "MIGRATIONS",
        [
            (2, "ALTER TABLE specimens ADD COLUMN parent_specimen_id INTEGER REFERENCES specimens(id)"),
            (3, "CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY)"),
        ],
    )
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == 3
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(specimens)")}
    assert "parent_specimen_id" in cols
    # A second apply is a no-op: the ALTER would fail if it ran again.
    assert db.apply_schema(conn) == 3
    assert [r["version"] for r in conn.execute("SELECT version FROM schema_version ORDER BY version")] == [1, 2, 3]


def test_v4_adds_thumb_at_over_a_v3_database_once(tmp_path, monkeypatch):
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:2])
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == 3
    conn.execute("INSERT INTO photos (path) VALUES ('photos/2026/10/abc.jpg')")
    conn.commit()
    monkeypatch.setattr(db, "MIGRATIONS", steps[:3])
    assert db.apply_schema(conn) == 4
    cols = {r["name"] for r in conn.execute("PRAGMA table_info(photos)")}
    assert "thumb_at" in cols
    assert tuple(conn.execute("SELECT path, thumb_at FROM photos").fetchone()) == ("photos/2026/10/abc.jpg", None)
    # A second apply is a no-op: the ALTER would fail if it ran again.
    assert db.apply_schema(conn) == 4
    assert [r["version"] for r in conn.execute("SELECT version FROM schema_version ORDER BY version")] == [1, 2, 3, 4]


def test_job_status_is_constrained(tmp_path):
    conn = db.connect(tmp_path / "c.db")
    try:
        conn.execute("INSERT INTO jobs (status) VALUES ('bogus')")
        raise AssertionError("CHECK constraint did not fire")
    except sqlite3.IntegrityError:
        pass


def _v4_database_with_plants(path, monkeypatch):
    """A v4 database with three plants (ids 1, 2 and 5), their photos and naming records."""
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:3])
    conn = db.connect(path)
    assert db.current_version(conn) == 4
    conn.execute("INSERT INTO species (id, scientific_name) VALUES (1, 'Ficus elastica')")
    for sid, nick in [(1, "Granddaddy"), (2, None), (5, "Shelf baby")]:
        conn.execute("INSERT INTO specimens (id, species_id, nickname, location) VALUES (?, 1, ?, 'Shelf 2')", (sid, nick))
        conn.execute("INSERT INTO jobs (id, status) VALUES (?, 'identified')", (sid,))
        conn.execute("INSERT INTO photos (path, job_id, specimen_id) VALUES (?, ?, ?)", (f"photos/2026/10/{sid}.jpg", sid, sid))
        conn.execute("INSERT INTO confirmations (job_id, specimen_id, chosen_rank) VALUES (?, ?, 1)", (sid, sid))
    conn.commit()
    monkeypatch.setattr(db, "MIGRATIONS", steps)
    return conn


def test_v5_rebuilds_specimens_keeping_every_id_and_link(tmp_path, monkeypatch):
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    monkeypatch.setattr(db, "MIGRATIONS", db.MIGRATIONS[:4])  # up to v5
    assert db.apply_schema(conn) == 5

    assert [tuple(r) for r in conn.execute("SELECT id, nickname, location, tagged_at FROM specimens ORDER BY id")] == [
        (1, "Granddaddy", "Shelf 2", None),
        (2, None, "Shelf 2", None),
        (5, "Shelf baby", "Shelf 2", None),
    ]
    # With foreign keys on, DROP TABLE would have cascaded the confirmations
    # away and nulled the photos' links; both survive.
    assert [tuple(r) for r in conn.execute("SELECT path, specimen_id FROM photos ORDER BY id")] == [
        ("photos/2026/10/1.jpg", 1),
        ("photos/2026/10/2.jpg", 2),
        ("photos/2026/10/5.jpg", 5),
    ]
    assert [tuple(r) for r in conn.execute("SELECT job_id, specimen_id FROM confirmations ORDER BY job_id")] == [(1, 1), (2, 2), (5, 5)]

    indexes = {r["name"] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'specimens'")}
    assert {"specimens_location", "specimens_species"} <= indexes
    assert "AUTOINCREMENT" in conn.execute("SELECT sql FROM sqlite_master WHERE name = 'specimens'").fetchone()[0]
    assert conn.execute("SELECT seq FROM sqlite_sequence WHERE name = 'specimens'").fetchone()[0] == 5
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    # A second apply is a no-op.
    assert db.apply_schema(conn) == 5
    assert [r["version"] for r in conn.execute("SELECT version FROM schema_version ORDER BY version")] == [1, 2, 3, 4, 5]


def test_after_v5_a_removed_plants_id_is_never_reused(tmp_path, monkeypatch):
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    db.apply_schema(conn)
    conn.execute("DELETE FROM specimens WHERE id = 5")  # the newest plant, removed
    conn.commit()
    new_id = conn.execute("INSERT INTO specimens (species_id) VALUES (1)").lastrowid
    assert new_id == 6


def test_a_rebuild_that_breaks_a_link_rolls_back_with_foreign_keys_on(tmp_path, monkeypatch):
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    # A rebuild that forgets plant 5: its photo and confirmation would point at nothing.
    broken = db.MIGRATIONS[3][1].replace("FROM specimens;", "FROM specimens WHERE id < 5;")
    monkeypatch.setattr(db, "MIGRATIONS", [*db.MIGRATIONS[:3], (5, broken, db.FOREIGN_KEYS_OFF)])
    try:
        db.apply_schema(conn)
        raise AssertionError("foreign_key_check did not stop the step")
    except sqlite3.IntegrityError as err:
        assert "foreign_key_check" in str(err)
    assert db.current_version(conn) == 4
    assert conn.execute("SELECT COUNT(*) FROM specimens").fetchone()[0] == 3
    assert "tagged_at" not in {r["name"] for r in conn.execute("PRAGMA table_info(specimens)")}
    assert conn.execute("PRAGMA foreign_keys").fetchone()[0] == 1


def test_v6_adds_hero_photo_id_over_a_v5_database_once(tmp_path, monkeypatch):
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:4])
    assert db.apply_schema(conn) == 5
    monkeypatch.setattr(db, "MIGRATIONS", steps[:5])
    assert db.apply_schema(conn) == 6
    # Every plant keeps its rows and has no main photo chosen: newest first, as before.
    assert [tuple(r) for r in conn.execute("SELECT id, nickname, hero_photo_id FROM specimens ORDER BY id")] == [
        (1, "Granddaddy", None),
        (2, None, None),
        (5, "Shelf baby", None),
    ]
    # A second apply is a no-op: the ALTER would fail if it ran again.
    assert db.apply_schema(conn) == 6
    assert [r["version"] for r in conn.execute("SELECT version FROM schema_version ORDER BY version")] == [1, 2, 3, 4, 5, 6]


def test_v7_drops_the_nickname_keeping_every_plant(tmp_path, monkeypatch):
    # The fixture's plants carry nicknames, as a box's real rows might.
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:5])
    assert db.apply_schema(conn) == 6
    photo = conn.execute("SELECT id FROM photos WHERE specimen_id = 5").fetchone()[0]
    conn.execute("UPDATE specimens SET tagged_at = '2026-10-30T12:00:00Z', hero_photo_id = ?, status = 'gifted' WHERE id = 5", (photo,))
    conn.commit()
    monkeypatch.setattr(db, "MIGRATIONS", steps[:6])  # up to v7
    assert db.apply_schema(conn) == 7

    assert "nickname" not in {r["name"] for r in conn.execute("PRAGMA table_info(specimens)")}
    assert [tuple(r) for r in conn.execute("SELECT id, location, status, tagged_at, hero_photo_id FROM specimens ORDER BY id")] == [
        (1, "Shelf 2", "alive", None, None),
        (2, "Shelf 2", "alive", None, None),
        (5, "Shelf 2", "gifted", "2026-10-30T12:00:00Z", photo),
    ]
    assert [tuple(r) for r in conn.execute("SELECT job_id, specimen_id FROM confirmations ORDER BY job_id")] == [(1, 1), (2, 2), (5, 5)]
    indexes = {r["name"] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'specimens'")}
    assert {"specimens_location", "specimens_species"} <= indexes
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    # A second apply is a no-op: the DROP would fail if it ran again.
    assert db.apply_schema(conn) == 7
    assert [r["version"] for r in conn.execute("SELECT version FROM schema_version ORDER BY version")] == [1, 2, 3, 4, 5, 6, 7]


def test_a_fresh_database_has_no_nickname(tmp_path):
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == db.LATEST_VERSION == 14
    assert "nickname" not in {r["name"] for r in conn.execute("PRAGMA table_info(specimens)")}


def test_removing_a_plants_main_photo_puts_it_back_on_its_newest(tmp_path, monkeypatch):
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    db.apply_schema(conn)
    photo = conn.execute("SELECT id FROM photos WHERE specimen_id = 1").fetchone()[0]
    conn.execute("UPDATE specimens SET hero_photo_id = ? WHERE id = 1", (photo,))
    conn.commit()
    conn.execute("DELETE FROM photos WHERE id = ?", (photo,))
    conn.commit()
    assert conn.execute("SELECT hero_photo_id FROM specimens WHERE id = 1").fetchone()[0] is None
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


def test_v8_fills_a_species_common_name_from_the_candidate_that_named_it(tmp_path, monkeypatch):
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:6])  # up to v7
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == 7
    species = [
        (1, "Peperomia ferreyrae", None),  # named from a pill: takes the pill's name
        (2, "Ficus elastica", None),  # a typed name that matches a candidate: takes that candidate's
        (3, "Echeveria agavoides", "Lipstick"),  # GBIF already gave one: kept
        (4, "Sedum", None),  # a genus pill with no common names: stays empty
        (5, "Hoya carnosa", None),  # typed, no candidate by that name: stays empty
        (6, "Aloe vera", None),  # the candidate's common_names is not JSON: stays empty
        (7, "Pilea peperomioides", None),  # two plants: the earliest confirmation wins
    ]
    for sid, name, common in species:
        conn.execute("INSERT INTO species (id, scientific_name, common_name) VALUES (?, ?, ?)", (sid, name, common))
    named = [
        # job, species, chosen_rank, typed_name, confirmed_at, candidates (kind, rank, name, common_names)
        (10, 1, 1, None, "2026-11-04T10:00:00Z", [("species", 1, "Peperomia ferreyrae", '["Happy bean", "Pincushion peperomia"]'), ("species", 2, "Kleinia barbertonica", '["Lemon Bean"]')]),
        (11, 2, None, "ficus elastica", "2026-11-04T10:00:00Z", [("species", 2, "Ficus elastica", '["  Rubber fig "]'), ("genus", 1, "Ficus", '["Fig"]')]),
        (12, 3, 1, None, "2026-11-04T10:00:00Z", [("species", 1, "Echeveria agavoides", '["Molded wax agave"]')]),
        (13, 4, 1, None, "2026-11-04T10:00:00Z", [("genus", 1, "Sedum", "[]")]),
        (14, 5, None, "Hoya carnosa", "2026-11-04T10:00:00Z", [("species", 1, "Hoya kerrii", '["Sweetheart plant"]')]),
        (15, 6, 1, None, "2026-11-04T10:00:00Z", [("species", 1, "Aloe vera", "not json")]),
        (16, 7, 1, None, "2026-11-04T12:00:00Z", [("species", 1, "Pilea peperomioides", '["Pancake plant"]')]),
        (17, 7, 1, None, "2026-11-04T09:00:00Z", [("species", 1, "Pilea peperomioides", '["Chinese money plant"]')]),
    ]
    for job, sid, rank, typed, when, cands in named:
        conn.execute("INSERT INTO jobs (id, status) VALUES (?, 'identified')", (job,))
        conn.execute("INSERT INTO specimens (id, species_id) VALUES (?, ?)", (job, sid))
        for kind, crank, cname, commons in cands:
            conn.execute(
                "INSERT INTO candidates (job_id, kind, rank, scientific_name, score, common_names) VALUES (?, ?, ?, ?, 0.5, ?)",
                (job, kind, crank, cname, commons),
            )
        conn.execute(
            "INSERT INTO confirmations (job_id, specimen_id, chosen_rank, typed_name, confirmed_at) VALUES (?, ?, ?, ?, ?)",
            (job, job, rank, typed, when),
        )
    conn.commit()

    monkeypatch.setattr(db, "MIGRATIONS", steps[:7])  # up to v8
    assert db.apply_schema(conn) == 8
    assert dict(conn.execute("SELECT id, common_name FROM species ORDER BY id").fetchall()) == {
        1: "Happy bean",
        2: "Rubber fig",
        3: "Lipstick",
        4: None,
        5: None,
        6: None,
        7: "Chinese money plant",
    }
    # A second apply is a no-op.
    assert db.apply_schema(conn) == 8
    assert [r["version"] for r in conn.execute("SELECT version FROM schema_version ORDER BY version")] == [1, 2, 3, 4, 5, 6, 7, 8]


def test_v9_adds_a_species_hero_photo_id_over_a_v8_database_once(tmp_path, monkeypatch):
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:7])
    assert db.apply_schema(conn) == 8
    conn.execute("INSERT INTO species (id, scientific_name, common_name) VALUES (2, 'Hoya carnosa', 'Wax plant')")
    conn.commit()
    monkeypatch.setattr(db, "MIGRATIONS", steps[:8])
    assert db.apply_schema(conn) == 9
    # Every species keeps its row and has no photo chosen: the newest of its plants' main photos, as before.
    assert [tuple(r) for r in conn.execute("SELECT id, scientific_name, common_name, hero_photo_id FROM species ORDER BY id")] == [
        (1, "Ficus elastica", None, None),
        (2, "Hoya carnosa", "Wax plant", None),
    ]
    assert conn.execute("SELECT COUNT(*) FROM specimens").fetchone()[0] == 3
    # A second apply is a no-op: the ALTER would fail if it ran again.
    assert db.apply_schema(conn) == 9
    assert [r["version"] for r in conn.execute("SELECT version FROM schema_version ORDER BY version")] == [1, 2, 3, 4, 5, 6, 7, 8, 9]


def test_removing_a_species_chosen_photo_puts_it_back_on_the_default(tmp_path, monkeypatch):
    conn = _v4_database_with_plants(tmp_path / "c.db", monkeypatch)
    db.apply_schema(conn)
    photo = conn.execute("SELECT id FROM photos WHERE specimen_id = 2").fetchone()[0]
    conn.execute("UPDATE species SET hero_photo_id = ? WHERE id = 1", (photo,))
    conn.commit()
    conn.execute("DELETE FROM photos WHERE id = ?", (photo,))
    conn.commit()
    assert conn.execute("SELECT hero_photo_id FROM species WHERE id = 1").fetchone()[0] is None
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


def _plant_with_a_check(conn):
    """One species, one plant (id 1) and one finished health check (id 1) on it."""
    conn.execute("INSERT INTO species (id, scientific_name) VALUES (1, 'Kalanchoe daigremontiana')")
    conn.execute("INSERT INTO specimens (id, species_id) VALUES (1, 1)")
    conn.execute("INSERT INTO health_checks (id, specimen_id, state, photo_ids) VALUES (1, 1, 'done', '[1]')")
    conn.commit()


_TODO = "INSERT INTO todos (specimen_id, health_check_id, finding_index, seen, remedy, likelihood) VALUES (1, ?, ?, 'Pebbles', 'Lift them out', 'possible')"


def test_v12_adds_todos_over_a_v11_database_once(tmp_path, monkeypatch):
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:10])
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == 11
    _plant_with_a_check(conn)
    monkeypatch.setattr(db, "MIGRATIONS", steps[:11])
    assert db.apply_schema(conn) == 12
    # The plant and its check are as they were, and the list starts empty.
    assert conn.execute("SELECT COUNT(*) FROM health_checks").fetchone()[0] == 1
    assert conn.execute("SELECT COUNT(*) FROM todos").fetchone()[0] == 0
    conn.execute(_TODO, (1, 0))
    row = conn.execute("SELECT created_at, completed_at FROM todos").fetchone()
    assert row["created_at"] and row["completed_at"] is None
    # A second apply is a no-op: the CREATE would fail if it ran again.
    assert db.apply_schema(conn) == 12


def test_v13_adds_not_applicable_to_a_check_already_there(tmp_path, monkeypatch):
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:11])
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == 12
    _plant_with_a_check(conn)
    monkeypatch.setattr(db, "MIGRATIONS", steps[:12])
    assert db.apply_schema(conn) == 13
    # The check is as it was, with nothing marked.
    assert conn.execute("SELECT not_applicable FROM health_checks").fetchone()[0] is None
    conn.execute("UPDATE health_checks SET not_applicable = '[0,2]'")
    # A second apply is a no-op: the ALTER would fail if it ran again.
    assert db.apply_schema(conn) == 13
    assert conn.execute("SELECT not_applicable FROM health_checks").fetchone()[0] == "[0,2]"


def test_a_finding_makes_at_most_one_todo(tmp_path):
    conn = db.connect(tmp_path / "c.db")
    _plant_with_a_check(conn)
    conn.execute(_TODO, (1, 0))
    conn.execute(_TODO, (1, 1))  # another finding of the same check
    try:
        conn.execute(_TODO, (1, 0))
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError("the same finding was added twice")
    # To-dos with no check behind them are not held to it.
    conn.execute(_TODO, (None, None))
    conn.execute(_TODO, (None, None))
    try:
        conn.execute("INSERT INTO todos (specimen_id, seen, remedy, likelihood) VALUES (1, 'a', 'b', 'certain')")
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError("a likelihood outside likely and possible was stored")


def test_a_deleted_check_leaves_its_todos_and_a_deleted_plant_takes_them(tmp_path):
    conn = db.connect(tmp_path / "c.db")
    conn.execute("PRAGMA foreign_keys = ON")
    _plant_with_a_check(conn)
    conn.execute(_TODO, (1, 0))
    conn.commit()
    conn.execute("DELETE FROM health_checks WHERE id = 1")
    assert [tuple(r) for r in conn.execute("SELECT specimen_id, health_check_id, finding_index, seen FROM todos")] == [(1, None, 0, "Pebbles")]
    conn.execute("DELETE FROM specimens WHERE id = 1")
    assert conn.execute("SELECT COUNT(*) FROM todos").fetchone()[0] == 0


def test_v14_adds_a_photos_source_over_a_v13_database_once(tmp_path, monkeypatch):
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", steps[:12])
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == 13
    conn.execute("INSERT INTO photos (path) VALUES ('photos/2026/11/a.jpg')")
    conn.commit()
    monkeypatch.setattr(db, "MIGRATIONS", steps[:13])
    assert db.apply_schema(conn) == 14
    # A photo uploaded before the step has no source: it came from this app.
    assert tuple(conn.execute("SELECT source, source_ref FROM photos").fetchone()) == (None, None)
    index = conn.execute("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'photos_source_ref'").fetchone()
    assert index is not None and "UNIQUE" in index["sql"]
    # A second apply is a no-op: the ALTER would fail if it ran again.
    assert db.apply_schema(conn) == 14


def test_an_immich_asset_is_one_photo(tmp_path):
    conn = db.connect(tmp_path / "c.db")
    sent = "INSERT INTO photos (path, source, source_ref) VALUES (?, ?, ?)"
    conn.execute(sent, ("photos/2026/11/a.jpg", "immich", "asset-1"))
    conn.execute(sent, ("photos/2026/11/b.jpg", "immich", "asset-2"))  # another asset
    try:
        conn.execute(sent, ("photos/2026/11/c.jpg", "immich", "asset-1"))
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError("the same Immich asset was stored twice")
    # Uploads carry no source and are not held to it.
    conn.execute("INSERT INTO photos (path) VALUES ('photos/2026/11/d.jpg')")
    conn.execute("INSERT INTO photos (path) VALUES ('photos/2026/11/e.jpg')")
    assert conn.execute("SELECT COUNT(*) FROM photos").fetchone()[0] == 4
