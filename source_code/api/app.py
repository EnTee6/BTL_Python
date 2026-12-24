"""
app.py - Flask REST API chuẩn hoá cho tra cứu cầu thủ & tổng quan dataset EPL 2024-2025.
"""

from __future__ import annotations

import os
import sys

from flask import Flask, jsonify, request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from api.analytics import analytics
from config import FLASK_DEBUG, FLASK_HOST, FLASK_PORT
from database.db_manager import DatabaseManager

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 15 * 1024 * 1024
app.register_blueprint(analytics)


@app.after_request
def add_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response


@app.route("/")
def index():
    return jsonify(
        {
            "message": "EPL 2024-2025 Player Stats API",
            "endpoints": {
                "/api/players": "Danh sách cầu thủ (hỗ trợ ?name=, ?club=, ?position=)",
                "/api/clubs?club=<tên CLB>": "Tra cứu chỉ số theo câu lạc bộ",
                "/api/teams": "Danh sách tất cả các đội",
                "/api/analysis/{teams,valuation,clustering,simulation}": "Phân tích dữ liệu (POST)",
                "/api/dataset/summary": "Tổng quan chất lượng dataset hiện tại",
            },
        }
    )


@app.route("/api/players", methods=["GET"])
def get_players():
    name = request.args.get("name", "").strip()
    club = request.args.get("club", "").strip()
    position = request.args.get("position", "").strip().upper()

    with DatabaseManager() as db:
        if name:
            results = db.get_player_by_name(name, normalized=True)
        elif club:
            results = db.get_players_by_club(club, normalized=True)
        else:
            results = db.get_all_players(normalized=True)

    if club and name:
        results = [r for r in results if club.lower() in r.get("club", "").lower()]
    if position:
        results = [r for r in results if position in r.get("position", "").upper()]

    if (name or club) and not results:
        return jsonify({"message": "Không tìm thấy kết quả phù hợp", "count": 0, "data": []}), 404

    return jsonify({"count": len(results), "data": results})


@app.route("/api/clubs", methods=["GET"])
def get_players_by_club():
    club = request.args.get("club", "").strip()
    if not club:
        return jsonify({"error": "Thiếu tham số 'club'. Ví dụ: /api/clubs?club=Liverpool"}), 400

    with DatabaseManager() as db:
        results = db.get_players_by_club(club, normalized=True)

    if not results:
        return jsonify({"message": f"Không tìm thấy câu lạc bộ '{club}'", "count": 0, "data": []}), 404

    return jsonify(
        {
            "message": f"Tìm thấy {len(results)} cầu thủ thuộc '{club}'",
            "count": len(results),
            "data": results,
        }
    )


@app.route("/api/teams", methods=["GET"])
def get_teams():
    with DatabaseManager() as db:
        teams = db.get_all_teams()
    return jsonify({"count": len(teams), "teams": teams})


@app.route("/api/dataset/summary", methods=["GET"])
def get_dataset_summary():
    with DatabaseManager() as db:
        summary = db.get_dataset_summary()
    return jsonify(summary)


if __name__ == "__main__":
    app.run(host=FLASK_HOST, port=FLASK_PORT, debug=FLASK_DEBUG)
