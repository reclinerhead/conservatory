"""The Garden planner's painting (#136): the prompt, the request, the reply
parser, the worklist, a picture end to end with the model faked, the v14
migration over a v13 database, and the idle tick's order. The gateway itself
is never called here."""

import base64
import io
import json
import logging
from datetime import datetime, timezone

import pytest
from PIL import Image

from fern import care, db, enrich, health, llm, paint, worker
from fern.queue import iso

NOW = datetime(2026, 12, 3, 15, 0, tzinfo=timezone.utc)
CFG = llm.Config(key="test-key", model="google/gemini-3-pro-image")
DESCRIPTION = "The narrow strip between the sidewalk and the garage wall. There are two wooden trellises on the wall."
CONEFLOWER = {"name": "Purple coneflower", "scientific": "Echinacea purpurea", "kind": "perennial", "height": "2 to 4 ft tall", "note": "At the back, against the wall"}
GLORY = {"name": "Morning glory", "scientific": "Ipomoea purpurea", "kind": "annual vine", "height": "climbs 6 to 10 ft", "note": None}
TYPED = {"name": "Grandma's pink rose", "scientific": None, "kind": None, "height": None, "note": "by the door"}
PLAN = {"spot": "Garage side", "description": DESCRIPTION, "plants": [CONEFLOWER, GLORY, TYPED]}


def _image(kind="PNG", size=(64, 48)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, (90, 140, 80)).save(buf, kind)
    return buf.getvalue()


def _reply(*images: bytes, content="Here is the bed in bloom.", usage=None) -> dict:
    return {
        "choices": [
            {
                "message": {
                    "role": "assistant",
                    "content": content,
                    "images": [{"type": "image_url", "image_url": {"url": "data:image/png;base64," + base64.b64encode(i).decode()}} for i in images],
                }
            }
        ],
        "usage": {"prompt_tokens": 1500, "completion_tokens": 1300, "cost": 0.134} if usage is None else usage,
    }


# --- the prompt ----------------------------------------------------------------


def test_the_prompt_file_has_a_version_and_presses_on_keeping_the_view():
    version, text = care.load_prompt(paint.PROMPT_PATH)
    assert version >= 1
    for words in ("camera position", "angle", "Every building stays", "pavement", "mature midsummer size", "wherever suits it", "no plant that is not in it"):
        assert words in text


def test_build_prompt_quotes_the_description_as_the_owners_and_lists_each_plant():
    prompt = paint.build_prompt("Keep the view.", PLAN)
    assert prompt.startswith("Keep the view.\n\n")  # the instructions lead, and are still there
    assert "in the owner's words (between the marks):\n<<<\n" + DESCRIPTION + "\n>>>" in prompt
    lines = prompt.split("What to plant there:\n")[1].split("\n")
    assert lines == [
        "- Purple coneflower (Echinacea purpurea): perennial, 2 to 4 ft tall. The owner says: At the back, against the wall",
        "- Morning glory (Ipomoea purpurea): annual vine, climbs 6 to 10 ft. No note: put it wherever suits it.",
        "- Grandma's pink rose: the owner's own name for it; paint the plant usually sold under that name. The owner says: by the door",
    ]


def test_build_prompt_keeps_a_note_on_one_line_and_skips_a_nameless_entry():
    plan = {"description": "  The bed\nby the  mailbox. ", "plants": [{"name": " Zinnia ", "note": "red\nand  orange"}, {"name": ""}, "nonsense"]}
    prompt = paint.build_prompt("x", plan)
    assert "<<<\nThe bed by the mailbox.\n>>>" in prompt
    assert prompt.endswith("- Zinnia: the owner's own name for it; paint the plant usually sold under that name. The owner says: red and orange")


@pytest.mark.parametrize(
    "plan, words",
    [
        (None, "not an object"),
        ({"description": " ", "plants": [CONEFLOWER]}, "where the bed is"),
        ({"description": DESCRIPTION, "plants": []}, "no plants"),
        ({"description": DESCRIPTION, "plants": [{"name": ""}]}, "no plants"),
        ({"description": DESCRIPTION}, "no plants"),
    ],
)
def test_build_prompt_refuses_a_plan_with_nothing_to_paint(plan, words):
    with pytest.raises(ValueError, match=words):
        paint.build_prompt("x", plan)


# --- what leaves the box, and what comes back ----------------------------------


def test_the_request_asks_for_an_image_and_carries_the_photo_as_a_data_uri():
    body = paint.payload("google/gemini-3-pro-image", "the prompt", b"\xff\xd8\xffjpeg")
    assert set(body) == {"model", "modalities", "stream", "messages"}
    assert (body["model"], body["modalities"], body["stream"]) == ("google/gemini-3-pro-image", ["text", "image"], False)
    [message] = body["messages"]
    assert message["role"] == "user" and [b["type"] for b in message["content"]] == ["text", "image_url"]
    assert message["content"][0]["text"] == "the prompt"
    uri = message["content"][1]["image_url"]["url"]
    assert uri.startswith("data:image/jpeg;base64,") and base64.b64decode(uri.split(",", 1)[1]) == b"\xff\xd8\xffjpeg"


def test_config_reads_its_own_model_variable_and_needs_the_key():
    assert paint.config({}) is None and paint.config({"AI_GATEWAY_API_KEY": "  "}) is None
    assert paint.config({"AI_GATEWAY_API_KEY": "k"}) == llm.Config("k", "google/gemini-3-pro-image")
    env = {"AI_GATEWAY_API_KEY": "k", "CONSERVATORY_GARDEN_MODEL": " google/gemini-nano-banana-2.1 ", "CONSERVATORY_LLM": "anthropic/claude-sonnet-5.5"}
    assert paint.config(env).model == "google/gemini-nano-banana-2.1"


def test_parse_reply_takes_the_image_and_the_cost():
    png = _image()
    p = paint.parse_reply(_reply(png))
    assert (p.image, p.cost, p.images) == (png, 0.134, 1)


def test_parse_reply_keeps_the_last_of_several_images():
    first, last = _image(size=(10, 10)), _image(size=(64, 48))
    p = paint.parse_reply(_reply(first, last))
    assert p.image == last and p.images == 2


def test_parse_reply_reads_the_cost_wherever_the_gateway_puts_it_and_goes_without():
    png = _image()
    assert paint.parse_reply(_reply(png, usage={"total_cost": "0.034"})).cost == 0.034
    assert paint.parse_reply(_reply(png, usage={"prompt_tokens": 9})).cost is None
    assert paint.parse_reply(_reply(png, usage={"cost": True})).cost is None
    body = _reply(png, usage={})
    body["providerMetadata"] = {"gateway": {"cost": 0.2}}
    assert paint.parse_reply(body).cost == 0.2


@pytest.mark.parametrize(
    "body, words",
    [
        (_reply(content="I can't edit photos of private homes."), "no picture, only words: I can't edit photos of private homes."),
        (_reply(content=None), "the model sent no picture$"),
        ({"choices": []}, "no message"),
        ({"error": "nope"}, "no message"),
        ("oops", "not a completion"),
        ({"choices": [{"message": {"images": [{"image_url": {"url": "https://example.com/a.png"}}]}}]}, "no picture"),
    ],
)
def test_parse_reply_says_why_there_is_no_picture(body, words):
    with pytest.raises(paint.PaintError, match=words):
        paint.parse_reply(body)


def test_a_missing_model_names_the_planners_own_variable():
    assert paint.status_line(404) == "the gateway knows no such model (CONSERVATORY_GARDEN_MODEL) (404)"
    assert paint.status_line(402) == llm.status_line(402)
    assert paint.picture_path(NOW, "abc") == "garden/2026/12/abc.jpg" and paint.thumb_path("garden/2026/12/abc.jpg") == "garden/2026/12/abc.thumb.jpg"
    assert paint.cost_words(0.134) == "$0.134" and paint.cost_words(None) == "cost not reported"


# --- the worklist and one picture ----------------------------------------------


def _spot(tmp_path, photo_size=(3000, 2000)):
    """A database with one spot, its chosen photo on disk, and nothing queued."""
    conn = db.connect(tmp_path / "c.db")
    data = tmp_path / "data"
    rel = "garden/2026/12/now.jpg"
    (data / "garden/2026/12").mkdir(parents=True)
    Image.new("RGB", photo_size, (120, 110, 100)).save(data / rel, "JPEG")
    conn.execute("INSERT INTO garden_spots (id, name, description) VALUES (2, 'Garage side', ?)", (DESCRIPTION,))
    conn.execute("INSERT INTO garden_photos (id, spot_id, file, width, height) VALUES (5, 2, ?, ?, ?)", (rel, *photo_size))
    conn.execute("UPDATE garden_spots SET photo_id = 5 WHERE id = 2")
    conn.commit()
    return conn, data


def _queue(conn, plan=PLAN, spot=2, photo=5) -> int:
    cur = conn.execute("INSERT INTO garden_pictures (spot_id, photo_id, plan) VALUES (?, ?, ?)", (spot, photo, json.dumps(plan)))
    conn.commit()
    return cur.lastrowid


def _fake(painting, calls):
    def generate(cfg, prompt, photo):
        calls.append({"model": cfg.model, "prompt": prompt, "photo": photo})
        return painting

    return generate


def _explode(*_a, **_k):
    raise AssertionError("the model must not be called")


def test_the_worklist_is_the_oldest_queued_picture_one_at_a_time(tmp_path):
    conn, _data = _spot(tmp_path)
    assert paint.worklist(conn) == []
    first, second = _queue(conn), _queue(conn)
    conn.execute("UPDATE garden_pictures SET state = 'failed' WHERE id = ?", (first,))
    third = _queue(conn)
    assert [r["id"] for r in paint.worklist(conn)] == [second]
    assert [r["id"] for r in paint.worklist(conn, limit=5)] == [second, third]


def test_run_once_paints_once_and_writes_the_file_the_model_and_the_cost(tmp_path, caplog):
    conn, data = _spot(tmp_path)
    picture = _queue(conn)
    calls = []
    with caplog.at_level(logging.INFO, logger="fern"):
        assert paint.run_once(conn, data, CFG, NOW, _fake(paint.Painting(_image(size=(1536, 1024)), 0.134, 1), calls)) is True
    [call] = calls
    assert call["model"] == CFG.model and DESCRIPTION in call["prompt"] and "Keep the view." in call["prompt"]
    # The photo goes at 1536 px on its long side, and the stored one is as it was.
    with Image.open(io.BytesIO(call["photo"])) as sent:
        assert sent.format == "JPEG" and sent.size == (1536, 1024)
    with Image.open(data / "garden/2026/12/now.jpg") as stored:
        assert stored.size == (3000, 2000)

    row = conn.execute("SELECT * FROM garden_pictures WHERE id = ?", (picture,)).fetchone()
    assert (row["state"], row["error"], row["finished_at"], row["model"], row["cost"]) == ("done", None, iso(NOW), CFG.model, 0.134)
    assert row["prompt_version"] == care.load_prompt(paint.PROMPT_PATH)[0]
    assert row["file"].startswith("garden/2026/12/") and row["file"].endswith(".jpg") and row["file"] != "garden/2026/12/now.jpg"
    with Image.open(data / row["file"]) as stored:
        assert stored.format == "JPEG" and stored.size == (1536, 1024)
    with Image.open(data / paint.thumb_path(row["file"])) as thumb:
        assert max(thumb.size) == 320
    [line] = [r.getMessage() for r in caplog.records]
    assert line.startswith(f"garden picture {picture} (spot 2, Garage side): 3 plants, by google/gemini-3-pro-image, prompt v{row['prompt_version']}, $0.134, ")
    # Done: off the list, and the next tick has nothing to do.
    assert paint.run_once(conn, data, CFG, NOW, _explode) is False


def test_a_reply_with_two_images_and_no_cost_says_so_in_the_journal(tmp_path, caplog):
    conn, data = _spot(tmp_path)
    picture = _queue(conn)
    with caplog.at_level(logging.INFO, logger="fern"):
        paint.run_once(conn, data, CFG, NOW, _fake(paint.Painting(_image("JPEG"), None, 2), []))
    assert conn.execute("SELECT state, cost FROM garden_pictures WHERE id = ?", (picture,)).fetchone()[:] == ("done", None)
    assert "cost not reported" in caplog.records[0].getMessage() and caplog.records[0].getMessage().endswith(", the last of 2 images kept")


def test_a_failed_call_fails_the_picture_for_good_and_a_new_one_runs(tmp_path, caplog):
    conn, data = _spot(tmp_path)
    picture = _queue(conn)

    def refuse(*_a):
        raise paint.PaintError("the gateway has no credits to bill (402)")

    with caplog.at_level(logging.INFO, logger="fern"):
        assert paint.run_once(conn, data, CFG, NOW, refuse) is True
    row = conn.execute("SELECT state, error, file, model, finished_at FROM garden_pictures WHERE id = ?", (picture,)).fetchone()
    assert row[:] == ("failed", "PaintError: the gateway has no credits to bill (402)", None, CFG.model, iso(NOW))
    assert [r.getMessage() for r in caplog.records] == [f"garden picture {picture} (spot 2) FAILED: PaintError: the gateway has no credits to bill (402)"]
    assert paint.run_once(conn, data, CFG, NOW, _explode) is False  # not retried
    again = _queue(conn)
    assert paint.run_once(conn, data, CFG, NOW, _fake(paint.Painting(_image(), 0.134, 1), [])) is True
    assert conn.execute("SELECT state FROM garden_pictures WHERE id = ?", (again,)).fetchone()[0] == "done"


def test_bytes_that_are_not_a_picture_fail_it_and_leave_no_file(tmp_path):
    conn, data = _spot(tmp_path)
    picture = _queue(conn)
    paint.run_once(conn, data, CFG, NOW, _fake(paint.Painting(b"not a picture", 0.134, 1), []))
    row = conn.execute("SELECT state, error, file FROM garden_pictures WHERE id = ?", (picture,)).fetchone()
    assert row["state"] == "failed" and row["error"].startswith("PaintError: the model's picture could not be read") and row["file"] is None
    assert sorted(p.name for p in (data / "garden/2026/12").iterdir()) == ["now.jpg"]


def test_a_photo_removed_or_unreadable_fails_without_a_call(tmp_path):
    conn, data = _spot(tmp_path)
    gone = _queue(conn)
    conn.execute("DELETE FROM garden_photos WHERE id = 5")
    conn.commit()
    assert conn.execute("SELECT photo_id FROM garden_pictures WHERE id = ?", (gone,)).fetchone()[0] is None  # SET NULL
    paint.run_once(conn, data, CFG, NOW, _explode)
    assert conn.execute("SELECT error FROM garden_pictures WHERE id = ?", (gone,)).fetchone()[0].startswith("LookupError: the photo this picture was to be painted on")

    conn.execute("INSERT INTO garden_photos (id, spot_id, file) VALUES (6, 2, 'garden/2026/12/bad.jpg')")
    (data / "garden/2026/12/bad.jpg").write_bytes(b"not a picture")
    bad = _queue(conn, photo=6)
    paint.run_once(conn, data, CFG, NOW, _explode)
    assert conn.execute("SELECT error FROM garden_pictures WHERE id = ?", (bad,)).fetchone()[0].startswith("LookupError: the photo could not be read")


def test_a_plan_that_cannot_be_read_fails_without_a_call(tmp_path):
    conn, data = _spot(tmp_path)
    picture = _queue(conn)
    conn.execute("UPDATE garden_pictures SET plan = 'not json' WHERE id = ?", (picture,))
    conn.commit()
    paint.run_once(conn, data, CFG, NOW, _explode)
    assert conn.execute("SELECT state, error FROM garden_pictures WHERE id = ?", (picture,)).fetchone()[:] == ("failed", "ValueError: the plan is not an object")


def test_with_no_model_a_queued_picture_fails_with_the_reason(tmp_path):
    conn, data = _spot(tmp_path)
    picture = _queue(conn)
    assert paint.run_once(conn, data, None, NOW, _explode) is True
    row = conn.execute("SELECT state, error, model FROM garden_pictures WHERE id = ?", (picture,)).fetchone()
    assert row[:] == ("failed", "Off: Fern has no AI_GATEWAY_API_KEY, so the planner's painting is off", None)


def test_a_picture_interrupted_by_a_stop_is_failed_at_the_next_start(tmp_path):
    conn, _data = _spot(tmp_path)
    running, queued = _queue(conn), _queue(conn)
    conn.execute("UPDATE garden_pictures SET state = 'running' WHERE id = ?", (running,))
    conn.commit()
    assert paint.fail_interrupted(conn, NOW) == 1
    assert conn.execute("SELECT state, error, finished_at FROM garden_pictures WHERE id = ?", (running,)).fetchone()[:] == (
        "failed",
        "Interrupted: Fern stopped while this picture was being painted",
        iso(NOW),
    )
    assert conn.execute("SELECT state FROM garden_pictures WHERE id = ?", (queued,)).fetchone()[0] == "queued"
    assert paint.fail_interrupted(conn, NOW) == 0


# --- the idle tick -------------------------------------------------------------


def test_idle_tick_paints_after_a_health_check_and_ahead_of_everything_else(tmp_path, monkeypatch):
    conn, data = _spot(tmp_path)
    _queue(conn)
    calls = []
    health_has_work = [True]
    monkeypatch.setattr(health, "run_once", lambda *a, **k: calls.append("health") or health_has_work[0])
    monkeypatch.setattr(paint, "run_picture", lambda *a, **k: calls.append("paint") or "line")
    monkeypatch.setattr(worker, "sweep_once", lambda *a, **k: calls.append("sweep") or True)
    monkeypatch.setattr(enrich, "run_once", lambda *a, **k: calls.append("enrich") or True)
    monkeypatch.setattr(care, "run_once", lambda *a, **k: calls.append("care") or True)
    assert worker.idle_tick(conn, data, NOW, CFG, "6a", CFG, CFG) is True
    assert calls == ["health"]  # a health check leads
    health_has_work[0] = False
    calls.clear()
    assert worker.idle_tick(conn, data, NOW, CFG, "6a", CFG, CFG) is True
    assert calls == ["health", "paint"]  # then the picture, before the sweep, enrichment and care sheets
    calls.clear()
    assert worker.idle_tick(conn, data, NOW, CFG, "6a", CFG, CFG) is True
    assert calls == ["health", "sweep"]  # nothing left to paint


# --- the migration -------------------------------------------------------------


def test_v14_adds_the_planners_tables_over_a_v13_database_and_everything_goes_with_its_spot(tmp_path, monkeypatch):
    steps = db.MIGRATIONS
    monkeypatch.setattr(db, "MIGRATIONS", [s for s in steps if s[0] <= 13])
    conn = db.connect(tmp_path / "c.db")
    assert db.current_version(conn) == 13
    conn.execute("INSERT INTO species (id, scientific_name) VALUES (1, 'Ficus elastica')")
    conn.execute("INSERT INTO specimens (id, species_id, location) VALUES (3, 1, 'Shelf 2')")
    conn.execute("INSERT INTO photos (id, path, specimen_id) VALUES (7, 'photos/2026/11/a.jpg', 3)")
    conn.commit()
    monkeypatch.setattr(db, "MIGRATIONS", steps)
    assert db.apply_schema(conn) == db.LATEST_VERSION >= 14

    def cols(table):
        return {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}

    assert cols("garden_spots") - {"sun"} == {"id", "name", "description", "photo_id", "created_at"}  # sun is v15's
    assert cols("garden_photos") == {"id", "spot_id", "file", "width", "height", "taken_at", "uploaded_at"}
    assert cols("garden_plants") == {"id", "spot_id", "plant_key", "name", "note", "position"}
    assert cols("garden_pictures") == {"id", "spot_id", "photo_id", "state", "plan", "file", "model", "prompt_version", "cost", "error", "created_at", "finished_at"}
    # What was there is untouched, and a planner photo is no plant's photo.
    assert tuple(conn.execute("SELECT id, location FROM specimens").fetchone()) == (3, "Shelf 2")
    assert conn.execute("SELECT COUNT(*) FROM photos").fetchone()[0] == 1

    # Rows as the web app inserts them.
    conn.execute("INSERT INTO garden_spots (id) VALUES (1)")
    assert conn.execute("SELECT name, description, photo_id FROM garden_spots").fetchone()[:] == ("", "", None)
    conn.execute("INSERT INTO garden_photos (id, spot_id, file) VALUES (1, 1, 'garden/2026/12/a.jpg')")
    conn.execute("INSERT INTO garden_photos (id, spot_id, file) VALUES (2, 1, 'garden/2026/12/b.jpg')")
    conn.execute("UPDATE garden_spots SET photo_id = 1")
    conn.execute("INSERT INTO garden_plants (spot_id, plant_key, name, position) VALUES (1, 'zinnia', 'Zinnia', 0)")
    conn.execute("INSERT INTO garden_plants (spot_id, name, position) VALUES (1, 'Bla', 1)")
    conn.execute("INSERT INTO garden_pictures (spot_id, photo_id, plan) VALUES (1, 1, '{}')")
    assert conn.execute("SELECT state, created_at IS NOT NULL FROM garden_pictures").fetchone()[:] == ("queued", 1)
    with pytest.raises(Exception, match="CHECK"):
        conn.execute("UPDATE garden_pictures SET state = 'pending'")
    # Removing the chosen photo leaves the spot and its pictures, each without it.
    conn.execute("DELETE FROM garden_photos WHERE id = 1")
    assert conn.execute("SELECT photo_id FROM garden_spots").fetchone()[0] is None
    assert conn.execute("SELECT photo_id FROM garden_pictures").fetchone()[0] is None
    # Removing the spot takes its photos, plants and pictures.
    conn.execute("DELETE FROM garden_spots WHERE id = 1")
    for table in ("garden_photos", "garden_plants", "garden_pictures"):
        assert conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 0
    # A second apply is a no-op: the CREATEs would fail if they ran again.
    assert db.apply_schema(conn) == db.LATEST_VERSION
