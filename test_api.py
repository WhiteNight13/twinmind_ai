"""Integration tests for FastAPI endpoints."""

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_api_fleet():
    response = client.get("/api/fleet")
    assert response.status_code == 200
    data = response.json()
    assert len(data["assets"]) == 8
    print("[PASS] GET /api/fleet passed (8 Assets Verified)")

def test_api_what_if():
    for aid in ["motor_01", "f1_engine_v6", "motorbike_engine_07", "water_purifier_05"]:
        payload = {
            "asset_id": aid,
            "rpm": 4500,
            "load_pct": 80,
            "cooling_pct": 85
        }
        response = client.post("/api/what-if/simulate", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert "deltas" in data
    print("[PASS] POST /api/what-if/simulate passed across multiple machine types")

def test_api_copilot():
    queries = [
        ("Why is Formula 1 engine overheating?", "f1_engine_v6"),
        ("What is the RUL of Water Purifier?", "water_purifier_05"),
        ("Diagnose Superbike clutch wear", "motorbike_engine_07")
    ]
    for q, expected_asset in queries:
        payload = {
            "query": q,
            "active_asset_id": expected_asset
        }
        response = client.post("/api/copilot/chat", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert "answer" in data
    print("[PASS] POST /api/copilot/chat passed for F1, Motorbike, and Water Purifier")

def test_api_report():
    response = client.get("/api/reports/executive")
    assert response.status_code == 200
    assert "TwinMind AI" in response.text
    assert "Formula 1" in response.text
    assert "Water Purifier" in response.text
    print("[PASS] GET /api/reports/executive passed")

if __name__ == "__main__":
    test_api_fleet()
    test_api_what_if()
    test_api_copilot()
    test_api_report()
    print("\nAll FastAPI Integration Tests Passed Successfully!")
