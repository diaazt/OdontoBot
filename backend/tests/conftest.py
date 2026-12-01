from security import create_access_token
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import URL, create_engine
from sqlalchemy.orm import Session

import models
from config import settings
from database import Base, get_db
from main import app


TEST_DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username=settings.database_user,
    password=settings.database_password,
    host=settings.database_host,
    port=settings.database_port,
    database="odontobot_test",
)


test_engine = create_engine(
    TEST_DATABASE_URL,
    pool_pre_ping=True
)


@pytest.fixture(scope="session", autouse=True)
def prepare_test_database():
    with test_engine.connect() as connection:
        connection.exec_driver_sql("CREATE TEMP TABLE test_session_marker (id integer)")
        connection.exec_driver_sql("SET search_path TO pg_temp")
        Base.metadata.create_all(connection)
        connection.commit()
        yield connection
    test_engine.dispose()


@pytest.fixture
def db(prepare_test_database):
    connection = prepare_test_database
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()


@pytest.fixture
def anonymous_client(db):
    def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()

@pytest.fixture
def client(anonymous_client, db):
    user = models.User(email="staff@example.com", password_hash="unused", role="secretary", active=True)
    db.add(user)
    db.flush()
    anonymous_client.headers["Authorization"] = f"Bearer {create_access_token(user.id)}"
    return anonymous_client


@pytest.fixture
def admin_client(client, db):
    user = db.query(models.User).filter_by(email="staff@example.com").one()
    user.role = "admin"
    db.flush()
    return client
