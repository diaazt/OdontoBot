import pytest


@pytest.mark.parametrize("path", [
    "/patients/", "/appointments/", "/professionals/", "/services/",
    "/availability/professionals/1/working-hours",
])
def test_clinical_routes_require_login(anonymous_client, path):
    assert anonymous_client.get(path).status_code == 401
