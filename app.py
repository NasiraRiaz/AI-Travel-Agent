import os
import re
import json
import webbrowser
from threading import Timer
from flask import Flask, request, jsonify, send_from_directory
from dotenv import load_dotenv
from datetime import datetime
import uuid
import time

# Load environment variables from .env file
load_dotenv()

import external_tools
from memory_store import MemoryStore
from agent_engine import run_agent

# Initialize Flask app
app = Flask(__name__, static_folder='static', static_url_path='')

# Global Config
memory = MemoryStore("memory.json")
TRIPS_FILE = "trips.json"


def _load_trips():
    if os.path.exists(TRIPS_FILE):
        try:
            with open(TRIPS_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []
    return []


def _save_trip(plan: dict, user_email: str = None, user_name: str = None):
    trips = _load_trips()
    trip_entry = {
        "id": str(uuid.uuid4()),
        "user_email": user_email or "guest@local",
        "user_name": user_name or "Guest User",
        "created_at": datetime.utcnow().isoformat() + "Z",
        "destination": plan.get("destination"),
        "days": plan.get("days"),
        "budget": plan.get("budget"),
        "estimated_cost": plan.get("estimated_cost"),
        "summary": plan.get("summary", {}),
        "plan": plan
    }
    trips.insert(0, trip_entry)
    try:
        with open(TRIPS_FILE, "w", encoding="utf-8") as f:
            json.dump(trips, f, indent=2, ensure_ascii=False)
    except Exception:
        pass
    return trip_entry


def _validate_plan(plan: dict) -> bool:
    required_keys = [
        "destination", "days", "budget", "currency", "estimated_cost",
        "status", "itinerary", "hotels", "selected_hotel", "transport",
        "packing_list", "summary", "weather", "flights"
    ]
    if not isinstance(plan, dict):
        return False
    for key in required_keys:
        if key not in plan:
            return False
    if not isinstance(plan.get("itinerary"), list):
        return False
    if not isinstance(plan.get("hotels"), list):
        return False
    if not isinstance(plan.get("summary"), dict):
        return False
    return True


# Web Server Routes 

@app.route('/')
def index():
    return app.send_static_file('index.html')


@app.route('/<path:path>')
def serve_static(path):
    if path.startswith('api/'):
        return jsonify({"error": "Not Found"}), 404
    return send_from_directory('static', path)


@app.route('/api/config', methods=['GET', 'POST'])
def api_config():
    global memory
    api_key = os.environ.get("OPENAI_API_KEY", "") or os.environ.get("GROQ_API_KEY", "")
    if request.method == 'POST':
        data = request.json or {}
        if 'api_key' in data:
            api_key = data['api_key']
    is_groq = api_key.startswith("gsk_") if api_key else False
    env_key_loaded = bool(os.environ.get("OPENAI_API_KEY", "") or os.environ.get("GROQ_API_KEY", ""))
    return jsonify({
        "mode": "live",
        "has_key": bool(api_key),
        "is_groq": is_groq,
        "env_key_loaded": env_key_loaded
    })


@app.route('/api/plan', methods=['POST'])
def api_plan():
    data = request.json or {}

    origin = data.get("origin", "Islamabad, Pakistan")
    destination = data.get("destination", "Murree, Pakistan")
    budget = float(data.get("budget", 20000))
    days = int(data.get("days", 3))
    api_key = data.get("api_key") or os.environ.get("OPENAI_API_KEY", "") or os.environ.get("GROQ_API_KEY", "")

    if not api_key:
        return jsonify({"error": "API Key is required. Please provide an OpenAI or Groq API key."}), 400

    # Log the request to memory
    memory.add_user_message(f"Plan a {days}-day trip from {origin} to {destination} with a budget of {budget} PKR.")

    print(f"\n[APP] /api/plan -> departure={origin}, destination={destination}, budget={budget}, days={days}")

    try:
        # Get tool registry
        tool_registry = external_tools.get_tool_registry(memory)

        #  Run the full ReAct Agent 
        agent_state = run_agent(
            destination=destination,
            budget=budget,
            days=days,
            api_key=api_key,
            tool_registry=tool_registry,
            memory_store=memory,
            origin=origin,
        )

        # Check for agent error
        if agent_state.get("error"):
            error_msg = agent_state["error"]
            memory.add_agent_message(f"Agent failed for {destination}: {error_msg}")
            return jsonify({"error": error_msg}), 500

        final_plan = agent_state.get("final_plan")
        if not final_plan:
            return jsonify({"error": "Agent produced no plan."}), 500

        # Validate plan structure
        if not _validate_plan(final_plan):
            return jsonify({"error": "Agent plan failed schema validation."}), 422

        # Attach real reasoning log to plan (from agent state)
        final_plan["reasoning"] = agent_state.get("reasoning_steps", [])

        # Attach agent metadata for UI display
        final_plan["agent_meta"] = {
            "completed_tools": agent_state.get("completed_tools", []),
            "iterations": agent_state.get("iteration", 0),
            "reflection": agent_state.get("reflection", ""),
            "total_steps": len(agent_state.get("reasoning_steps", [])),
        }

        # Log success
        memory.add_agent_message(
            f"ReAct agent completed plan for {destination}. "
            f"Tools: {len(agent_state.get('completed_tools', []))}. "
            f"Estimated cost: {final_plan.get('estimated_cost', 'N/A')}."
        )

        # Persist trip
        try:
            _save_trip(final_plan, data.get('user_email'), data.get('user_name'))
        except Exception:
            pass

        return jsonify(final_plan)

    except Exception as e:
        error_msg = f"Agent exception: {str(e)[:200]}"
        print(f"[APP] ERROR: {error_msg}")
        memory.add_agent_message(f"Agent exception for {destination}: {error_msg}")
        return jsonify({"error": error_msg}), 500


@app.route('/api/clear', methods=['POST'])
def api_clear():
    memory.clear()
    return jsonify({"status": "success", "message": "Memory cleared."})


@app.route('/api/mytrips', methods=['GET'])
def api_mytrips():
    user_email = request.args.get('user_email')
    trips = _load_trips()
    if user_email:
        trips = [t for t in trips if t.get('user_email') == user_email]
    return jsonify({"trips": trips})


# Browser Auto-Open 

def open_browser():
    webbrowser.open_new("http://127.0.0.1:5000/")


if __name__ == '__main__':
    print("--------------------------------------------------")
    print("Starting SmartTrip AI — Agentic ReAct System")
    print("URL: http://127.0.0.1:5000/")
    print("Architecture: Memory -> Planner -> Tools -> Reflection -> Synthesizer")
    print("--------------------------------------------------")
    Timer(1.5, open_browser).start()
    app.run(port=5000, debug=False)
