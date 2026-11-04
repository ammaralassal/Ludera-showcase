"""CAP-57: legacy plain-text passwords are hashed, and seed accounts can log in."""

from sqlalchemy import text

from core.security import is_password_hash, verify_password
from db.migrations import hash_plaintext_passwords
from seed import SEED_PASSWORD, seed_admin_user, seed_homepage_data, upgrade_legacy_seed_passwords


def insert_raw_user(db, username, password_hash):
    db.execute(
        text(
            "INSERT INTO users (user_id, username, email, password_hash, is_active) "
            "VALUES (gen_random_uuid(), :u, :e, :p, true)"
        ),
        {"u": username, "e": f"{username}@test.dev", "p": password_hash},
    )
    db.commit()


def stored_hash(db, username):
    return db.execute(
        text("SELECT password_hash FROM users WHERE username = :u"), {"u": username}
    ).scalar_one()


def test_migration_hashes_plain_text_passwords(db):
    insert_raw_user(db, "legacy", "hunter22")

    updated = hash_plaintext_passwords(db)

    assert updated == 1
    new_value = stored_hash(db, "legacy")
    assert is_password_hash(new_value)
    assert verify_password("hunter22", new_value)


def test_migration_twice_changes_nothing(db, make_user):
    insert_raw_user(db, "legacy", "hunter22")
    make_user("already_hashed")
    hash_plaintext_passwords(db)
    before = {u: stored_hash(db, u) for u in ("legacy", "already_hashed")}

    updated = hash_plaintext_passwords(db)

    assert updated == 0
    assert {u: stored_hash(db, u) for u in before} == before


def test_legacy_user_can_log_in_after_migration(client, db):
    insert_raw_user(db, "legacy", "hunter22")
    hash_plaintext_passwords(db)

    response = client.post("/auth/login", json={"email": "legacy@test.dev", "password": "hunter22"})

    assert response.status_code == 200


def test_seed_accounts_have_hashed_passwords_and_can_log_in(client, db):
    seed_admin_user(db)
    seed_homepage_data(db)

    admin = client.post("/auth/login", json={"email": "admin@ludera.dev", "password": SEED_PASSWORD})
    dev = client.post("/auth/login", json={"email": "aurora@ludera.dev", "password": SEED_PASSWORD})

    assert is_password_hash(stored_hash(db, "ludera_admin"))
    assert admin.status_code == 200 and admin.json()["user"]["role"] == "admin"
    assert dev.status_code == 200 and dev.json()["user"]["role"] == "developer"


def test_old_local_seed_accounts_get_the_documented_password(client, db):
    insert_raw_user(db, "ludera_admin", "seed")

    upgrade_legacy_seed_passwords(db)
    hash_plaintext_passwords(db)

    assert verify_password(SEED_PASSWORD, stored_hash(db, "ludera_admin"))


def test_legacy_demo_player_gets_the_documented_password(db, make_user):
    viewer = make_user("demo_player")
    viewer.password_hash = "seed"
    db.commit()

    upgrade_legacy_seed_passwords(db)

    db.refresh(viewer)
    assert verify_password(SEED_PASSWORD, viewer.password_hash)
