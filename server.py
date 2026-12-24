#!/usr/bin/env python3
"""RightTrauma — Zero-Dependency Python Backend & Static File Server (Loga).

Endpoints:
  GET  /api/health           -> server status, hospital count, UTC ISO timestamp
  GET  /api/hospitals        -> live hospital states with freshnessTier & stalenessPenalty
  POST /api/hospitals/reset  -> reset hospitals back to data/hospitals.json seed
  POST /api/sms/inbound      -> parse raw HB|... or ACK|... SMS, update hospital/dispatch state
  POST /api/sms/outbound     -> validate (<=160 chars) & log outbound RT1|... SMS
  POST /api/sms/ack          -> confirm or escalate an outbound dispatch #ref
  GET  /api/sms/log          -> chronological audit log of inbound, outbound & ACK SMS
  POST /api/state/sync       -> flush queued Dead-Zone outbound SMS messages on 2G/4G restore

Static assets are served from the repository root (index.html, styles.css, *.js, data/*.json).
Run: python server.py [--port 8080] [--host 127.0.0.1]
"""

from __future__ import annotations

import argparse
import copy
import datetime as dt
import json
import mimetypes
import re
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parent
SEED_FILE = ROOT_DIR / "data" / "hospitals.json"
MAX_SMS_CHARS = 160

TOKEN_PATTERNS = [
    ("ct", re.compile(r"^CT([01])$")),
    ("neuro", re.compile(r"^NS([01])$")),
    ("blood", re.compile(r"^BLD([0-9])$")),
    ("icuBeds", re.compile(r"^ICU([0-9]{1,2})$")),
    ("picu", re.compile(r"^PICU([01])$")),
    ("obReady", re.compile(r"^OB([01])$")),
    ("erWaitMin", re.compile(r"^W([0-9]{1,3})$")),
]


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def to_iso_z(ts: dt.datetime) -> str:
    return ts.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def parse_iso(ts_str: Optional[str]) -> Optional[dt.datetime]:
    if not ts_str:
        return None
    try:
        cleaned = ts_str.replace("Z", "+00:00")
        parsed = dt.datetime.fromisoformat(cleaned)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed
    except ValueError:
        return None


def compute_freshness(last_heartbeat_ts: Optional[str], now: Optional[dt.datetime] = None) -> Dict[str, Any]:
    ref = now or utc_now()
    parsed = parse_iso(last_heartbeat_ts)
    if parsed is None:
        return {
            "freshnessTier": "STALE",
            "freshnessLabel": "Stale",
            "freshnessColor": "#dc2626",
            "stalenessPenalty": 15,
            "heartbeatAgeHours": None,
            "heartbeatAgeText": "unknown",
        }
    age_sec = max(0.0, (ref - parsed).total_seconds())
    age_hours = round(age_sec / 3600.0, 1)
    if age_hours < 2.0:
        tier, label, color, penalty = "FRESH", "Fresh", "#16a34a", 0
    elif age_hours <= 6.0:
        tier, label, color, penalty = "AGING", "Aging", "#d97706", 6
    else:
        tier, label, color, penalty = "STALE", "Stale", "#dc2626", 15

    if age_hours < 1.0:
        age_text = f"{max(1, round(age_sec / 60.0))}m"
    else:
        age_text = f"{age_hours:.1f}".rstrip("0").rstrip(".") + "h"

    return {
        "freshnessTier": tier,
        "freshnessLabel": label,
        "freshnessColor": color,
        "stalenessPenalty": penalty,
        "heartbeatAgeHours": age_hours,
        "heartbeatAgeText": age_text,
    }


def enrich_hospital(hosp: Dict[str, Any], now: Optional[dt.datetime] = None) -> Dict[str, Any]:
    copy_h = copy.deepcopy(hosp)
    copy_h.update(compute_freshness(copy_h.get("lastHeartbeatTs"), now))
    return copy_h


def load_seed_hospitals(now: Optional[dt.datetime] = None) -> List[Dict[str, Any]]:
    ref = now or utc_now()
    raw = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    hydrated: List[Dict[str, Any]] = []
    for item in raw:
        h = copy.deepcopy(item)
        if not h.get("lastHeartbeatTs"):
            offset_h = float(h.get("heartbeatOffsetHours", 1.0))
            h["lastHeartbeatTs"] = to_iso_z(ref - dt.timedelta(hours=offset_h))
        hydrated.append(h)
    return hydrated


class RightTraumaState:
    """Thread-safe in-memory state store mirroring RightTrauma's locked JSON contract."""

    def __init__(self, seed_loader=load_seed_hospitals) -> None:
        self._lock = threading.Lock()
        self._seed_loader = seed_loader
        self.hospitals: List[Dict[str, Any]] = self._seed_loader()
        self.sms_log: List[Dict[str, Any]] = []
        self.dispatches: Dict[str, Dict[str, Any]] = {}

    def get_hospitals(self) -> List[Dict[str, Any]]:
        now = utc_now()
        with self._lock:
            return [enrich_hospital(h, now) for h in self.hospitals]

    def reset_hospitals(self) -> List[Dict[str, Any]]:
        now = utc_now()
        with self._lock:
            self.hospitals = self._seed_loader(now)
            self.sms_log.clear()
            self.dispatches.clear()
            return [enrich_hospital(h, now) for h in self.hospitals]

    def _append_log(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        entry.setdefault("timestamp", to_iso_z(utc_now()))
        self.sms_log.append(entry)
        if len(self.sms_log) > 200:
            self.sms_log = self.sms_log[-200:]
        return entry

    def get_sms_log(self) -> List[Dict[str, Any]]:
        with self._lock:
            return copy.deepcopy(self.sms_log)

    def record_outbound(self, payload: Dict[str, Any]) -> Tuple[bool, Dict[str, Any]]:
        sms_text = str(payload.get("smsText", "")).strip()
        if not sms_text:
            return False, {"ok": False, "error": "smsText is required."}
        if len(sms_text) > MAX_SMS_CHARS:
            return False, {
                "ok": False,
                "error": f"Outbound SMS exceeds {MAX_SMS_CHARS} chars ({len(sms_text)} chars).",
            }
        ref_id = str(payload.get("refId", "")).lstrip("#").strip() or "000"
        hospital_id = str(payload.get("hospitalId", "")).upper().strip() or "UNKNOWN"
        now_iso = to_iso_z(utc_now())

        with self._lock:
            dispatch_rec = {
                "refId": ref_id,
                "hospitalId": hospital_id,
                "backupId": str(payload.get("backupId", "")).upper().strip() or None,
                "smsText": sms_text,
                "status": "SENT_UNCONFIRMED",
                "sentAt": now_iso,
                "flushedFromQueue": bool(payload.get("flushedFromQueue", False)),
            }
            self.dispatches[ref_id] = dispatch_rec
            self._append_log(
                {
                    "direction": "OUTBOUND",
                    "type": "RT1",
                    "refId": ref_id,
                    "hospitalId": hospital_id,
                    "raw": sms_text,
                    "chars": len(sms_text),
                    "status": "SENT_UNCONFIRMED",
                    "flushedFromQueue": dispatch_rec["flushedFromQueue"],
                    "timestamp": now_iso,
                }
            )
            return True, {"ok": True, "dispatch": copy.deepcopy(dispatch_rec)}

    def apply_inbound_sms(self, raw_text: str) -> Tuple[bool, Dict[str, Any]]:
        raw = str(raw_text or "").strip()
        if not raw:
            return False, {
                "ok": False,
                "error": "Empty SMS string. Expected HB|AIIMS|CT0|ICU1|W40 or ACK|AIIMS|BAY2|CT-OK|#482",
            }
        parts = [p.strip() for p in raw.split("|") if p.strip()]
        if not parts:
            return False, {"ok": False, "error": "Malformed SMS payload."}

        prefix = parts[0].upper()
        if prefix == "ACK":
            return self._handle_ack_sms(parts, raw)
        if prefix == "HB":
            return self._handle_heartbeat_sms(parts, raw)
        return False, {
            "ok": False,
            "error": f"Unknown SMS prefix '{prefix}'. Expected 'HB' or 'ACK'.",
        }

    def _handle_heartbeat_sms(self, parts: List[str], raw: str) -> Tuple[bool, Dict[str, Any]]:
        if len(parts) < 3:
            return False, {
                "ok": False,
                "error": "Invalid format. Expected HB|<HOSP_ID>|<TOKENS...> (e.g. HB|AIIMS|CT0|ICU1|W40).",
            }
        hospital_id = parts[1].upper()
        now = utc_now()
        now_iso = to_iso_z(now)

        with self._lock:
            target = next((h for h in self.hospitals if str(h["id"]).upper() == hospital_id), None)
            if target is None:
                known = ", ".join(h["id"] for h in self.hospitals)
                return False, {
                    "ok": False,
                    "error": f"Unknown hospital ID '{hospital_id}'. Known IDs: {known}",
                }

            updates: Dict[str, Any] = {}
            changes: List[str] = []
            unknown_tokens: List[str] = []
            label_map = {
                "ct": "CT",
                "neuro": "NS",
                "blood": "BLD",
                "icuBeds": "ICU",
                "picu": "PICU",
                "obReady": "OB",
                "erWaitMin": "WAIT",
            }

            for raw_tok in parts[2:]:
                tok = raw_tok.upper()
                matched = False
                for field, pat in TOKEN_PATTERNS:
                    m = pat.match(tok)
                    if m:
                        val = int(m.group(1))
                        prev = target.get(field, 0)
                        updates[field] = val
                        suffix = "m" if field == "erWaitMin" else ""
                        changes.append(f"{label_map[field]}:{prev}{suffix}->{val}{suffix}")
                        matched = True
                        break
                if not matched:
                    unknown_tokens.append(tok)

            if unknown_tokens:
                return False, {
                    "ok": False,
                    "error": f"Unrecognized token(s): {', '.join(unknown_tokens)}. "
                             "Allowed: CT0/1, NS0/1, BLD0-9, ICU<n>, PICU0/1, OB0/1, W<min>.",
                }
            if not updates:
                return False, {"ok": False, "error": "No valid status tokens found after hospital ID."}

            target.update(updates)
            target["lastHeartbeatTs"] = now_iso
            target["lastRawSms"] = raw
            enriched = enrich_hospital(target, now)
            summary = f"{target.get('shortName', target['id'])} updated via SMS ({', '.join(changes)})"

            self._append_log(
                {
                    "direction": "INBOUND",
                    "type": "HB",
                    "hospitalId": target["id"],
                    "raw": raw,
                    "changes": changes,
                    "summary": summary,
                    "timestamp": now_iso,
                }
            )
            return True, {
                "ok": True,
                "type": "HB",
                "hospitalId": target["id"],
                "raw": raw,
                "updates": updates,
                "changes": changes,
                "summary": summary,
                "updatedHospital": enriched,
                "hospitals": [enrich_hospital(h, now) for h in self.hospitals],
            }

    def _handle_ack_sms(self, parts: List[str], raw: str) -> Tuple[bool, Dict[str, Any]]:
        if len(parts) < 4:
            return False, {
                "ok": False,
                "error": "Invalid ACK format. Expected ACK|<HOSP_ID>|<BAY>|<STATUS>|#<REF>.",
            }
        hospital_id = parts[1].upper()
        bay = parts[2].upper()
        status = parts[3].upper()
        ref_id = parts[4].lstrip("#") if len(parts) >= 5 else None
        now_iso = to_iso_z(utc_now())

        with self._lock:
            dispatch_rec = None
            if ref_id and ref_id in self.dispatches:
                dispatch_rec = self.dispatches[ref_id]
                dispatch_rec["status"] = "CONFIRMED"
                dispatch_rec["confirmedAt"] = now_iso
                dispatch_rec["ackBay"] = bay
                dispatch_rec["ackStatus"] = status
                dispatch_rec["ackRaw"] = raw

            summary = f"ACK from {hospital_id} ({bay}, {status}" + (f", #{ref_id})" if ref_id else ")")
            self._append_log(
                {
                    "direction": "INBOUND",
                    "type": "ACK",
                    "hospitalId": hospital_id,
                    "refId": ref_id,
                    "bay": bay,
                    "status": status,
                    "raw": raw,
                    "summary": summary,
                    "timestamp": now_iso,
                }
            )
            return True, {
                "ok": True,
                "type": "ACK",
                "hospitalId": hospital_id,
                "bay": bay,
                "status": status,
                "refId": ref_id,
                "raw": raw,
                "summary": summary,
                "dispatch": copy.deepcopy(dispatch_rec) if dispatch_rec else None,
            }

    def update_ack_status(self, payload: Dict[str, Any]) -> Tuple[bool, Dict[str, Any]]:
        ref_id = str(payload.get("refId", "")).lstrip("#").strip()
        action = str(payload.get("action", "confirm")).lower().strip()
        now_iso = to_iso_z(utc_now())

        if not ref_id:
            return False, {"ok": False, "error": "refId is required."}

        if action == "confirm":
            raw = payload.get("raw") or f"ACK|{str(payload.get('hospitalId', 'HOSP')).upper()}|BAY2|CT-OK|#{ref_id}"
            return self.apply_inbound_sms(raw)

        if action == "escalate":
            with self._lock:
                rec = self.dispatches.get(ref_id)
                if rec:
                    rec["status"] = "ESCALATED_UNCONFIRMED"
                    rec["escalatedAt"] = now_iso
                self._append_log(
                    {
                        "direction": "SYSTEM",
                        "type": "ESCALATION",
                        "refId": ref_id,
                        "hospitalId": payload.get("hospitalId") or (rec["hospitalId"] if rec else None),
                        "backupId": payload.get("backupId") or (rec.get("backupId") if rec else None),
                        "summary": f"No ACK for #{ref_id} — re-pinged backup phone & kept Hospital #2 warm.",
                        "timestamp": now_iso,
                    }
                )
                return True, {
                    "ok": True,
                    "status": "ESCALATED_UNCONFIRMED",
                    "refId": ref_id,
                    "dispatch": copy.deepcopy(rec) if rec else None,
                }

        return False, {"ok": False, "error": f"Unknown action '{action}'. Use 'confirm' or 'escalate'."}

    def sync_queued_messages(self, messages: List[Dict[str, Any]]) -> Dict[str, Any]:
        flushed = []
        rejected = []
        for msg in messages or []:
            item = dict(msg)
            item["flushedFromQueue"] = True
            ok, res = self.record_outbound(item)
            if ok:
                flushed.append(res["dispatch"])
            else:
                rejected.append({"item": item, "error": res.get("error")})
        return {
            "ok": True,
            "flushedCount": len(flushed),
            "rejectedCount": len(rejected),
            "flushed": flushed,
            "rejected": rejected,
        }


def make_handler(state: RightTraumaState):
    class RightTraumaHandler(BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args: Any) -> None:  # quiet test output when needed
            if not getattr(self.server, "quiet_logs", False):
                super().log_message(fmt, *args)

        def _send_json(self, code: int, data: Dict[str, Any]) -> None:
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> Tuple[bool, Dict[str, Any]]:
            length = int(self.headers.get("Content-Length") or "0")
            if length == 0:
                return True, {}
            raw = self.rfile.read(length)
            try:
                data = json.loads(raw.decode("utf-8"))
                if not isinstance(data, dict):
                    return False, {"error": "JSON body must be an object."}
                return True, data
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                return False, {"error": f"Invalid JSON body: {exc}"}

        def _serve_static(self, path: str) -> None:
            rel = "index.html" if path in ("", "/") else path.lstrip("/")
            if ".." in Path(rel).parts:
                self._send_json(HTTPStatus.FORBIDDEN, {"ok": False, "error": "Forbidden path."})
                return
            candidate = (ROOT_DIR / rel).resolve()
            if not str(candidate).startswith(str(ROOT_DIR)) or not candidate.is_file():
                self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": f"Not found: {path}"})
                return
            mime, _ = mimetypes.guess_type(str(candidate))
            if candidate.suffix == ".js":
                mime = "application/javascript; charset=utf-8"
            elif candidate.suffix in (".html", ".css", ".json", ".svg", ".md"):
                mime = f"{mime or 'text/plain'}; charset=utf-8"
            data = candidate.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", mime or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            route = parsed.path
            if route == "/api/health":
                hospitals = state.get_hospitals()
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "ok": True,
                        "service": "RightTrauma PoC Server",
                        "hospitalCount": len(hospitals),
                        "timestamp": to_iso_z(utc_now()),
                    },
                )
            elif route == "/api/hospitals":
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "ok": True,
                        "hospitals": state.get_hospitals(),
                        "timestamp": to_iso_z(utc_now()),
                    },
                )
            elif route == "/api/sms/log":
                self._send_json(HTTPStatus.OK, {"ok": True, "log": state.get_sms_log()})
            else:
                self._serve_static(route)

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            route = parsed.path
            ok_json, body = self._read_json()
            if not ok_json:
                self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, **body})
                return

            if route == "/api/hospitals/reset":
                hospitals = state.reset_hospitals()
                self._send_json(
                    HTTPStatus.OK,
                    {"ok": True, "hospitals": hospitals, "timestamp": to_iso_z(utc_now())},
                )
            elif route == "/api/sms/inbound":
                raw = body.get("raw") or body.get("sms") or ""
                ok, res = state.apply_inbound_sms(raw)
                self._send_json(HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST, res)
            elif route == "/api/sms/outbound":
                ok, res = state.record_outbound(body)
                self._send_json(HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST, res)
            elif route == "/api/sms/ack":
                ok, res = state.update_ack_status(body)
                self._send_json(HTTPStatus.OK if ok else HTTPStatus.BAD_REQUEST, res)
            elif route == "/api/state/sync":
                msgs = body.get("messages")
                if not isinstance(msgs, list):
                    self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "'messages' list required."})
                    return
                res = state.sync_queued_messages(msgs)
                self._send_json(HTTPStatus.OK, res)
            else:
                self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "error": f"Unknown API endpoint: {route}"})

    return RightTraumaHandler


def create_server(host: str = "127.0.0.1", port: int = 8080, quiet_logs: bool = False) -> ThreadingHTTPServer:
    state = RightTraumaState()
    server = ThreadingHTTPServer((host, port), make_handler(state))
    server.rt_state = state  # type: ignore[attr-defined]
    server.quiet_logs = quiet_logs  # type: ignore[attr-defined]
    return server


def main() -> None:
    parser = argparse.ArgumentParser(description="RightTrauma PoC HTTP & SMS Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    server = create_server(args.host, args.port)
    print(f"RightTrauma server running at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down RightTrauma server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
