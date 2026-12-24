#!/usr/bin/env python3
"""Automated API Tests for RightTrauma server.py (Loga).

Run: python -m unittest tests/test_server.py -v
"""

from __future__ import annotations

import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import server as rt_server  # noqa: E402


class TestRightTraumaServer(unittest.TestCase):
    def setUp(self) -> None:
        self.httpd = rt_server.create_server(host="127.0.0.1", port=0, quiet_logs=True)
        self.port = self.httpd.server_address[1]
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        self.thread.start()

    def tearDown(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join(timeout=2)

    def _get(self, path: str):
        with self.opener.open(f"{self.base_url}{path}") as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def _post(self, path: str, payload: dict):
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with self.opener.open(req) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def test_health_and_seed_freshness(self) -> None:
        code, health = self._get("/api/health")
        self.assertEqual(code, 200)
        self.assertTrue(health["ok"])
        self.assertGreaterEqual(health["hospitalCount"], 6)

        code, body = self._get("/api/hospitals")
        self.assertEqual(code, 200)
        tiers = {h["id"]: h["freshnessTier"] for h in body["hospitals"]}
        self.assertEqual(tiers["AIIMS"], "FRESH")
        self.assertEqual(tiers["CAPITAL"], "AGING")
        self.assertEqual(tiers["KHORDHA"], "STALE")

    def test_inbound_hb_partial_and_full_and_invalid(self) -> None:
        code, res = self._post("/api/sms/inbound", {"raw": "HB|AIIMS|CT0|ICU1|W40"})
        self.assertEqual(code, 200)
        self.assertTrue(res["ok"])
        self.assertEqual(res["updatedHospital"]["ct"], 0)
        self.assertEqual(res["updatedHospital"]["icuBeds"], 1)
        self.assertEqual(res["updatedHospital"]["erWaitMin"], 40)
        self.assertEqual(res["updatedHospital"]["neuro"], 1)  # preserved

        code_full, res_full = self._post("/api/sms/inbound", {"raw": "HB|KHORDHA|CT1|NS0|BLD2|ICU3|W11"})
        self.assertEqual(code_full, 200)
        self.assertEqual(res_full["updatedHospital"]["freshnessTier"], "FRESH")
        self.assertEqual(res_full["updatedHospital"]["stalenessPenalty"], 0)

        code_bad, res_bad = self._post("/api/sms/inbound", {"raw": "HB|AIIMS|BADTOK"})
        self.assertEqual(code_bad, 400)
        self.assertFalse(res_bad["ok"])

    def test_outbound_ack_escalation_and_length_guard(self) -> None:
        code_too_long, _ = self._post(
            "/api/sms/outbound",
            {"refId": "999", "hospitalId": "AIIMS", "smsText": "X" * 161},
        )
        self.assertEqual(code_too_long, 400)

        code_out, res_out = self._post(
            "/api/sms/outbound",
            {
                "refId": "482",
                "hospitalId": "AIIMS",
                "backupId": "SCB",
                "smsText": "RT1|L1|20.21,85.70|36m|TO|CT,NS,BLD,ICU|#482",
            },
        )
        self.assertEqual(code_out, 200)
        self.assertEqual(res_out["dispatch"]["status"], "SENT_UNCONFIRMED")

        code_ack, res_ack = self._post(
            "/api/sms/inbound",
            {"raw": "ACK|AIIMS|BAY2|CT-OK|#482"},
        )
        self.assertEqual(code_ack, 200)
        self.assertEqual(res_ack["dispatch"]["status"], "CONFIRMED")

        code_esc, res_esc = self._post(
            "/api/sms/ack",
            {"refId": "482", "hospitalId": "AIIMS", "backupId": "SCB", "action": "escalate"},
        )
        self.assertEqual(code_esc, 200)
        self.assertEqual(res_esc["status"], "ESCALATED_UNCONFIRMED")

    def test_state_sync_and_reset(self) -> None:
        code_sync, sync_res = self._post(
            "/api/state/sync",
            {
                "messages": [
                    {"refId": "601", "hospitalId": "AIIMS", "smsText": "RT1|L1|20.21,85.70|28m|TO|CT,BLD|#601"},
                    {"refId": "602", "hospitalId": "SCB", "smsText": "RT1|L2|20.21,85.70|38m|TO|CT,BLD|#602"},
                ]
            },
        )
        self.assertEqual(code_sync, 200)
        self.assertEqual(sync_res["flushedCount"], 2)

        _, log_res = self._get("/api/sms/log")
        self.assertEqual(len(log_res["log"]), 2)

        code_rst, _ = self._post("/api/hospitals/reset", {})
        self.assertEqual(code_rst, 200)
        _, log_after = self._get("/api/sms/log")
        self.assertEqual(len(log_after["log"]), 0)

    def test_serves_static_index(self) -> None:
        with self.opener.open(f"{self.base_url}/") as resp:
            html = resp.read().decode("utf-8")
            self.assertEqual(resp.status, 200)
            self.assertIn("RightTrauma", html)


if __name__ == "__main__":
    unittest.main()
