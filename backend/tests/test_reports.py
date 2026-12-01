def test_activity_report_roles(anonymous_client, client):
    response = client.get("/reports/activity?start=2026-12-01&end=2026-12-31")
    assert response.status_code == 403


def test_activity_report_groups_by_clinic_date(anonymous_client, db):
    from datetime import datetime, timezone
    from models import Appointment, Patient, Professional, User
    from security import create_access_token

    admin = User(email="owner@example.com", password_hash="unused", role="admin")
    patient = Patient(first_name="Ana", last_name="Test", phone="+5491112345678")
    professional = Professional(first_name="Eva", last_name="Test")
    db.add_all([admin, patient, professional])
    db.flush()
    for hour, status in [(1, "completed"), (2, "no_show"), (4, "cancelled")]:
        db.add(Appointment(patient_id=patient.id, professional_id=professional.id,
                           start_at=datetime(2026, 12, 2, hour, tzinfo=timezone.utc),
                           end_at=datetime(2026, 12, 2, hour, 30, tzinfo=timezone.utc), status=status))
    db.flush()
    headers = {"Authorization": f"Bearer {create_access_token(admin.id)}"}
    result = anonymous_client.get("/reports/activity?start=2026-12-01&end=2026-12-01", headers=headers)
    assert result.status_code == 200
    assert result.json()["days"] == [{"date":"2026-12-01","scheduled":0,"confirmed":0,
                                    "completed":1,"cancelled":0,"no_show":1,"recovered":0,"recovered_attended":0}]
    assert anonymous_client.get("/reports/activity?start=2026-12-02&end=2026-12-01", headers=headers).status_code == 422
