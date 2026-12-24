"""会議室予約の練習用API（Yggdrasill -テストスキル教育サイト-）

使い方:
    python practice_api.py          正しい版
    python practice_api.py --bugs   わざと不具合を入れた版

自分のPCの中だけで動きます（http://127.0.0.1:8765）。止めるときは Ctrl+C を押します。
データはメモリの中だけにあり、止めると消えます。Python 3.9以上。追加の部品は要りません。
"""
import argparse
import json
import re
import secrets
import threading
import time
import xml.etree.ElementTree as ET
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit
from xml.sax.saxutils import escape

USERS = {"tanaka": ("pass1", "user"), "sato": ("pass2", "user"), "admin": ("admin", "admin")}
ROOMS = {"A": 6, "B": 12}
FIELDS = ("room", "day", "start", "end", "people")
NS = "http://example.com/reservation"
SOAP = "http://schemas.xmlsoap.org/soap/envelope/"
WSDL = f"""<?xml version="1.0" encoding="UTF-8"?>
<definitions name="Reservation" targetNamespace="{NS}" xmlns="http://schemas.xmlsoap.org/wsdl/" xmlns:soap="http://schemas.xmlsoap.org/wsdl/soap/" xmlns:tns="{NS}" xmlns:xsd="http://www.w3.org/2001/XMLSchema">
  <types><xsd:schema targetNamespace="{NS}" elementFormDefault="qualified">
    <xsd:element name="Reserve"><xsd:complexType><xsd:sequence>
      <xsd:element name="room" type="xsd:string"/><xsd:element name="day" type="xsd:date"/>
      <xsd:element name="start" type="xsd:int"/><xsd:element name="end" type="xsd:int"/><xsd:element name="people" type="xsd:int"/>
    </xsd:sequence></xsd:complexType></xsd:element>
    <xsd:element name="ReserveResponse"><xsd:complexType><xsd:sequence>
      <xsd:element name="id" type="xsd:int"/><xsd:element name="people" type="xsd:int"/>
    </xsd:sequence></xsd:complexType></xsd:element>
  </xsd:schema></types>
  <message name="ReserveIn"><part name="body" element="tns:Reserve"/></message>
  <message name="ReserveOut"><part name="body" element="tns:ReserveResponse"/></message>
  <portType name="ReservationPort"><operation name="Reserve"><input message="tns:ReserveIn"/><output message="tns:ReserveOut"/></operation></portType>
  <binding name="ReservationBinding" type="tns:ReservationPort"><soap:binding transport="http://schemas.xmlsoap.org/soap/http"/>
    <operation name="Reserve"><soap:operation soapAction="{NS}/Reserve"/><input><soap:body use="literal"/></input><output><soap:body use="literal"/></output></operation></binding>
  <service name="ReservationService"><port name="ReservationPort" binding="tns:ReservationBinding"><soap:address location="http://127.0.0.1:8765/soap"/></port></service>
</definitions>"""


class ApiError(Exception):
    def __init__(self, status, message, field=None):
        super().__init__(message)
        self.status, self.message, self.field = status, message, field


class Store:
    def __init__(self, bugs=False):
        self.bugs = bugs
        self.lock = threading.Lock()
        self.workers = threading.Semaphore(5)  # /slow を同時に処理できる数
        self.clear()

    def clear(self):
        self.items, self.tokens, self.keys, self.next_id = {}, {}, {}, 1

    def people(self, value, room):
        limit = 13 if self.bugs else 12
        if type(value) is not int or not 2 <= value <= limit:
            raise ApiError(400, "2〜12の整数で指定してください", "people")
        if value > ROOMS[room] and value <= 12:
            raise ApiError(400, f"会議室{room}は{ROOMS[room]}人までです", "people")

    def check(self, d):
        if not isinstance(d, dict):
            raise ApiError(400, "JSONのオブジェクトを送ってください")
        for f in FIELDS:
            if f not in d:
                if self.bugs:
                    raise KeyError(f)
                raise ApiError(400, "必須の項目です", f)
        if not isinstance(d["room"], str) or d["room"] not in ROOMS:
            raise ApiError(400, "会議室はAかBです", "room")
        try:
            if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", d["day"]):
                raise ValueError
            date.fromisoformat(d["day"])
        except (TypeError, ValueError):
            raise ApiError(400, "日付は 2027-01-12 の形で指定してください", "day") from None
        for f in ("start", "end"):
            if type(d[f]) is not int or not 9 <= d[f] <= 18:
                raise ApiError(400, "9〜18の整数で指定してください", f)
        if d["end"] <= d["start"]:
            raise ApiError(400, "終了は開始より後にしてください", "end")
        self.people(d["people"], d["room"])

    def create(self, owner, d, key=None):
        self.check(d)
        with self.lock:
            if key and not self.bugs and (owner, key) in self.keys:
                return self.keys[owner, key]
            for x in self.items.values():
                if x["room"] == d["room"] and x["day"] == d["day"] and d["start"] < x["end"] and x["start"] < d["end"]:
                    raise ApiError(409, "その時間は予約済みです")
            item = {"id": self.next_id, "owner": owner, **{f: d[f] for f in FIELDS}}
            self.items[self.next_id] = item
            self.next_id += 1
            if key:
                self.keys[owner, key] = dict(item)
            return dict(item)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "PracticeAPI/1.0"

    def log_message(self, *args):
        if self.server.verbose:
            super().log_message(*args)

    def reply(self, status, data=None, headers=None, kind="application/json; charset=utf-8"):
        body = b"" if data is None else (data if isinstance(data, str) else json.dumps(data, ensure_ascii=False)).encode("utf-8")
        self.send_response(status)
        if data is not None:
            self.send_header("Content-Type", kind)
        if status != 204:
            self.send_header("Content-Length", str(len(body)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def user(self):
        kind, _, token = self.headers.get("Authorization", "").partition(" ")
        name = self.server.store.tokens.get(token) if kind == "Bearer" else None
        if not name:
            raise ApiError(401, "ログインしてください")
        return name, USERS[name][1]

    def body_json(self):
        try:
            return json.loads(self.raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError(400, "JSONの形が正しくありません") from None

    def handle_any(self):
        self.raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))  # 先に読み切り、次の要求と混ざらないようにする
        url = urlsplit(self.path)
        try:
            if url.path == "/soap":
                return self.soap(url)
            self.route(url)
        except ApiError as e:
            data = {"error": e.message}
            if e.field:
                data["field"] = e.field
            self.reply(e.status, data)
        except Exception as e:  # 想定外の誤り
            self.reply(500, {"error": f"内部エラー: {type(e).__name__}"})

    do_GET = do_POST = do_PATCH = do_DELETE = handle_any

    def route(self, url):
        s, m, q = self.server.store, self.command, parse_qs(url.query)
        if (m, url.path) == ("GET", "/rooms"):
            return self.reply(200, [{"room": k, "capacity": v} for k, v in ROOMS.items()])
        if (m, url.path) == ("GET", "/slow"):
            with s.workers:
                time.sleep(0.2)
            return self.reply(200, {"status": "ok"})
        if (m, url.path) == ("POST", "/reset"):
            with s.lock:
                s.clear()
            return self.reply(204)
        if (m, url.path) == ("POST", "/login"):
            d = self.body_json()
            name = d.get("user") if isinstance(d, dict) else None
            if not isinstance(name, str) or name not in USERS or USERS[name][0] != d.get("password"):
                raise ApiError(401, "ユーザー名またはパスワードが違います")
            token = secrets.token_hex(16)
            s.tokens[token] = name
            return self.reply(200, {"token": token})
        if url.path == "/reservations" and m in ("GET", "POST"):
            name, role = self.user()
            if m == "POST":
                item = s.create(name, self.body_json(), self.headers.get("Idempotency-Key"))
                return self.reply(200 if s.bugs else 201, item, {"Location": f"/reservations/{item['id']}"})
            with s.lock:
                items = [x for x in s.items.values() if role == "admin" or x["owner"] == name]
            if "day" in q:
                items = [x for x in items if x["day"] == q["day"][0]]
            return self.reply(200, sorted(items, key=lambda x: (x["day"], x["start"], x["room"])))
        hit = re.fullmatch(r"/reservations/([0-9]+)", url.path)
        if hit and m in ("GET", "PATCH", "DELETE"):
            name, role = self.user()
            key = int(hit[1])
            if key not in s.items:
                if s.bugs and m == "DELETE":
                    raise KeyError(key)
                raise ApiError(404, "予約が見つかりません")
            item = s.items[key]
            if item["owner"] != name and role != "admin" and not (s.bugs and m == "GET"):
                raise ApiError(403, "この予約を扱う権限がありません")
            if m == "DELETE":
                with s.lock:
                    s.items.pop(key, None)
                return self.reply(204)
            if m == "PATCH":
                d = self.body_json()
                if not isinstance(d, dict) or set(d) != {"people"}:
                    raise ApiError(400, "変更できるのは people だけです")
                if not s.bugs:
                    s.people(d["people"], item["room"])
                item["people"] = d["people"]
            return self.reply(200, {**item, "owner_password": USERS[item["owner"]][0]} if s.bugs else item)
        known = {"/rooms": "GET", "/slow": "GET", "/reset": "POST", "/login": "POST", "/reservations": "GET, POST"}
        allow = known.get(url.path) or ("GET, PATCH, DELETE" if hit else None)
        if allow:
            return self.reply(405, {"error": "この方法では呼び出せません"}, {"Allow": allow})
        raise ApiError(404, "この場所には何もありません")

    def soap(self, url):
        xml = "text/xml; charset=utf-8"
        if self.command == "GET":
            return self.reply(200, WSDL, kind=xml)
        wrap = lambda inner: f'<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="{SOAP}"><soapenv:Body>{inner}</soapenv:Body></soapenv:Envelope>'
        try:
            if b"<!DOCTYPE" in self.raw:
                raise ApiError(400, "DOCTYPEは使えません")
            node = ET.fromstring(self.raw).find(f"{{{SOAP}}}Body/{{{NS}}}Reserve")
            if node is None:
                raise ApiError(400, "Reserve がありません")
            d = {f: node.findtext(f"{{{NS}}}{f}") for f in FIELDS if node.find(f"{{{NS}}}{f}") is not None}
            for f in ("start", "end", "people"):
                if re.fullmatch(r"-?[0-9]+", d.get(f) or ""):
                    d[f] = int(d[f])
            item = self.server.store.create("soap", d)
        except (ApiError, ET.ParseError, KeyError) as e:
            text = e.message if isinstance(e, ApiError) else "XMLの形が正しくありません"
            return self.reply(500, wrap(f"<soapenv:Fault><faultcode>soapenv:Client</faultcode><faultstring>{escape(text)}</faultstring></soapenv:Fault>"), kind=xml)
        self.reply(200, wrap(f'<r:ReserveResponse xmlns:r="{NS}"><r:id>{item["id"]}</r:id><r:people>{item["people"]}</r:people></r:ReserveResponse>'), kind=xml)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256


def make_server(port=8765, bugs=False, verbose=False):
    server = Server(("127.0.0.1", port), Handler)
    server.store, server.verbose = Store(bugs), verbose
    return server


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="会議室予約の練習用API")
    ap.add_argument("--bugs", action="store_true", help="わざと不具合を入れた版で動かす")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--quiet", action="store_true", help="要求の記録を表示しない（性能テスト用）")
    a = ap.parse_args()
    server = make_server(a.port, a.bugs, not a.quiet)
    print(f"練習用API（{'不具合入りの版' if a.bugs else '正しい版'}） http://127.0.0.1:{a.port}  止めるには Ctrl+C", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("止めました")
