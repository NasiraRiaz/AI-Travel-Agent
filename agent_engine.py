import json
import time
import re
import operator
from typing import TypedDict, Annotated, Any, Optional, List, Dict
from datetime import datetime
from functools import partial

from langchain.chat_models import init_chat_model
from langgraph.graph import StateGraph, START, END

# AGENT STATE

class AgentState(TypedDict):
    # Core request parameters
    origin: str
    destination: str
    budget: float
    days: int
    api_key: str

    # LangGraph execution state
    memory_context: str            # Retrieved from MemoryStore before planning
    plan_step: str                 # Raw JSON response from planner
    current_tool: str              # Tool name selected by Planner
    current_tool_input: str        # Input string for the tool
    tool_observation: str          # Raw output of the last tool call
    tool_execution_time: int       # Execution time of last tool call in ms
    reflection: str                # Reflection text from reflection_node
    sufficient_information: bool   # Flag from reflection_node to stop the loop

    # Accumulated state across iterations
    completed_tools: Annotated[List[str], operator.add]   # Names of tools already called
    observations: Dict[str, Any]                          # tool_name → parsed observation dict
    reasoning_steps: Annotated[List[dict], operator.add]  # Ordered list for the UI reasoning log
    iteration: int                                        # Current loop count

    # Final output
    final_plan: Optional[dict]     # Assembled by synthesizer_node
    error: Optional[str]           # Set if a node encounters a fatal error

# CONSTANTS

MAX_ITERATIONS = 5

PREFERRED_TOOL_ORDER = [
    "memory_tool",
    "weather_tool",
    "attraction_tool",
    "hotel_tool",
    "transport_tool",
    "flight_tool",
    "cost_tool",
]

ALL_TOOLS = set(PREFERRED_TOOL_ORDER)

JSON_KEYS_HINT = (
    'destination,days,budget,currency,estimated_cost,status,'
    'itinerary(day,title,details[],image),'
    'hotels(name,area,price,price_val,currency,stars,amenities[],image,price_status,rating_status,image_status,source),'
    'selected_hotel(same as hotel),'
    'transport(to_destination{type,details,fare,recommended,classification},local{...},return_trip{...}),'
    'packing_list(clothing[],essentials[],accessories[],others[]),'
    'weather(temp,description,humidity,wind_speed,icon,recommendation),'
    'flights(airline,flight_number,price,departure_time,arrival_time,duration,stops,booking_link,source,badge),'
    'summary(total_budget,total_days,estimated_cost,currency,status_text,cost_breakdown{transport,hotels,food,total})'
)


# LLM FACTORY

def _make_llm(api_key: str, max_tokens: int = 2000):
    """Construct a LangChain LLM from API key (Groq or OpenAI)."""
    if api_key.startswith("gsk_"):
        return init_chat_model(
            model="llama-3.1-8b-instant",
            model_provider="openai",
            openai_api_key=api_key,
            base_url="https://api.groq.com/openai/v1",
            temperature=0.2,
            max_tokens=max_tokens,
        )
    else:
        return init_chat_model(
            model="gpt-4o-mini",
            model_provider="openai",
            openai_api_key=api_key,
            temperature=0.2,
            max_tokens=max_tokens,
        )


def _invoke_llm_with_retry(llm, messages, max_retries=3, initial_delay=2.0):
    """Invoke LLM with exponential backoff on rate limit errors."""
    delay = initial_delay
    for attempt in range(max_retries):
        try:
            return llm.invoke(messages)
        except Exception as e:
            err = str(e)
            is_transient = any(x in err.lower() for x in ["429", "rate limit", "rate_limit", "connection", "timeout"])
            if is_transient and attempt < max_retries - 1:
                retry_match = re.search(r"try again in (\d+\.?\d*)\s*s", err.lower())
                if retry_match:
                    delay = max(delay, float(retry_match.group(1)) + 0.5)
                print(f"[AGENT] LLM transient error (attempt {attempt+1}/{max_retries}). Retrying in {delay:.1f}s...")
                time.sleep(delay)
                delay *= 2
            else:
                raise


# HELPER: Safe JSON parse

def _safe_parse(text: str) -> Any:
    """Best-effort JSON parse of a string; return the string on failure."""
    text = text.strip()
    text = re.sub(r'^```(?:json)?\s*', '', text)
    text = re.sub(r'\s*```$', '', text)
    try:
        return json.loads(text)
    except Exception:
        pass
    start = text.find('{')
    end = text.rfind('}')
    if start != -1 and end != -1 and end > start:
        try:
            return json.loads(text[start:end+1])
        except Exception:
            pass
    return text


def _repair_loose_json(text: str) -> str:
    text = re.sub(r'([\{,\s])([A-Za-z0-9_]+)\s*:', r'\1"\2":', text)
    text = re.sub(r"'([^']*)'", r'"\1"', text)
    text = text.replace('None', 'null').replace('True', 'true').replace('False', 'false')
    return text


def _extract_json_text(text: str) -> str:
    text = re.sub(r"^```(?:json)?\s*", "", text.strip())
    text = re.sub(r"\s*```$", "", text).strip()
    start = text.find('{')
    end = text.rfind('}')
    if start == -1 or end == -1 or end <= start:
        raise ValueError("No JSON object found in model response.")
    candidate = text[start:end+1].strip()
    try:
        json.loads(candidate)
        return candidate
    except json.JSONDecodeError:
        return _repair_loose_json(candidate)


# GRAPH NODES

# NODE 1: Memory Node
def memory_node(state: AgentState, memory_store=None) -> Dict[str, Any]:
    """Load context from prior user history in MemoryStore."""
    print(f"[AGENT][MemoryNode] Loading memory context...")
    memory_context = ""
    num_entries = 0
    if memory_store:
        try:
            num_entries = len(memory_store.memory.get("history", []))
            print(f"[MEMORY] Loaded history entries: {num_entries}")
            history = memory_store.get_history_text()
            memory_context = history[-800:] if history else "No previous interactions."
        except Exception as e:
            memory_context = f"Memory unavailable: {e}"
    else:
        memory_context = "No memory store connected."

    step = {
        "node": "MemoryNode",
        "thought": f"Gathering historical user preference details to guide planning. Loaded {num_entries} history entries.",
        "action": "memory_tool",
        "action_input": "retrieve history",
        "observation": f"Loaded context: {memory_context[:300]}",
        "source": "Local Memory Store",
        "classification": "REAL",
        "confidence": 1.0,
        "timestamp": datetime.now().isoformat()
    }

    return {
        "memory_context": memory_context,
        "reasoning_steps": [step],
        "completed_tools": ["memory_tool"],
        "observations": {**state.get("observations", {}), "memory_tool": memory_context},
        "iteration": 0,
        "sufficient_information": False
    }


# NODE 2: Planner Node
def planner_node(state: AgentState) -> Dict[str, Any]:
    """LLM decodes user query, memory context, and decides which action to execute."""
    start_time = time.time()
    origin = state.get("origin", "Islamabad, Pakistan")
    destination = state["destination"]
    budget = state["budget"]
    days = state["days"]
    completed = state.get("completed_tools", [])
    observations_summary = ""

    # Compact observations summary
    for tool, obs in state.get("observations", {}).items():
        if isinstance(obs, dict):
            obs_str = json.dumps(obs.get("data", obs))[:300]
        else:
            obs_str = str(obs)[:300]
        observations_summary += f"\n  [{tool}]: {obs_str}"

    remaining_tools = [t for t in PREFERRED_TOOL_ORDER if t not in completed]

    system_prompt = f"""You are the Planner of SmartTrip AI, a ReAct-style travel planning agent.
Your job is to decide which tool to call NEXT based on what you know.

AVAILABLE TOOLS: {', '.join(PREFERRED_TOOL_ORDER)}
COMPLETED TOOLS: {', '.join(completed) if completed else 'None yet'}
REMAINING TOOLS: {', '.join(remaining_tools) if remaining_tools else 'All tools completed'}

RULES:
1. NEVER call a tool that is already in COMPLETED TOOLS unless absolutely necessary.
2. Call tools in a logical order (memory → weather → attractions → hotels → transport → flights → cost).
3. If all important tools are done (at minimum: weather, attractions, hotels, transport, cost), select DONE.
4. When calling flight_tool, you MUST pass "Origin|Destination" (e.g. "{origin}|{destination}") or as a JSON object with origin and destination keys.
5. When calling transport_tool, pass the destination city name.
6. You MUST output your reasoning and selection in the following JSON format ONLY:
{{
  "thought": "your explanation of what data is collected and what is needed next",
  "action": "tool_name_or_DONE",
  "action_input": "input details for the tool as specified in rules",
  "reason": "short explanation of this choice"
}}

Do not output any other text or markdown code blocks. Output ONLY valid JSON."""

    user_prompt = f"""USER REQUEST:
- Departure City (Origin): {origin}
- Destination: {destination}
- Budget: {budget} PKR
- Days: {days}
- Iteration: {state.get('iteration', 0) + 1} / {MAX_ITERATIONS}

PRIOR USER PREFERENCES & HISTORY (MEMORIES):
{state.get('memory_context', 'None')}

OBSERVATIONS SO FAR:{observations_summary if observations_summary else ' None yet.'}

REFLECTION FROM LAST STEP:
{state.get('reflection', 'No reflection yet.')}

What should the agent do next? Output JSON:"""

    print(f"[AGENT][PlannerNode] Deciding next tool (Iteration {state.get('iteration', 0)+1})...")

    try:
        llm = _make_llm(state["api_key"], max_tokens=500)
        resp = _invoke_llm_with_retry(llm, [("system", system_prompt), ("user", user_prompt)])
        raw = resp.content.strip()
        if not raw.rstrip().endswith('}'):
            raise ValueError("LLM response appears truncated (no closing brace).")
        jtext = _extract_json_text(raw)
        plan_data = json.loads(jtext)
    except Exception as e:
        print(f"[AGENT][PlannerNode] Error parsing LLM response: {e}. Falling back.")
        # Fallback
        if remaining_tools:
            plan_data = {
                "thought": f"LLM output parsing failed or was truncated. Calling the next preferred tool {remaining_tools[0]} in sequence.",
                "action": remaining_tools[0],
                "action_input": destination,
                "reason": "Defaulting to tool schedule."
            }
        else:
            plan_data = {
                "thought": "All tools completed. Finishing execution.",
                "action": "DONE",
                "action_input": "",
                "reason": "Finished."
            }

    thought = plan_data.get("thought", "Thinking about next step.")
    action = plan_data.get("action", "DONE")
    action_input = plan_data.get("action_input", destination)
    reason = plan_data.get("reason", "")

    # Clean action
    if action not in ALL_TOOLS and action != "DONE":
        if remaining_tools:
            action = remaining_tools[0]
            thought = f"Recovered from invalid tool name. Calling {action}."
        else:
            action = "DONE"

    # Completed tool guard
    if action in completed and action != "DONE":
        next_remaining = [t for t in PREFERRED_TOOL_ORDER if t not in completed]
        if next_remaining:
            thought = f"Tool {action} already executed. Automatically moving to {next_remaining[0]}."
            action = next_remaining[0]
            action_input = destination
        else:
            action = "DONE"

    elapsed_ms = int((time.time() - start_time) * 1000)

    step = {
        "node": "PlannerNode",
        "thought": f"{thought} (Reason: {reason})",
        "action": action,
        "action_input": action_input,
        "observation": f"Planner node selected action: {action}.",
        "source": "Planner Engine",
        "classification": "REAL",
        "confidence": 1.0,
        "timestamp": datetime.now().isoformat(),
        "execution_time": elapsed_ms
    }

    print(f"[AGENT][PlannerNode] Selected action: {action} | Input: {action_input[:80]} | Time: {elapsed_ms}ms")

    return {
        "plan_step": json.dumps(plan_data),
        "current_tool": action,
        "current_tool_input": action_input,
        "reasoning_steps": [step],
    }


# NODE 3: Tool Execution Node
def tool_node(state: AgentState, tool_registry: dict) -> Dict[str, Any]:
    """Execute the selected tool dynamically using the registry."""
    start_time = time.time()
    tool_name = state["current_tool"]
    tool_input = state["current_tool_input"]
    destination = state["destination"]
    budget = state["budget"]

    print(f"[AGENT][ToolNode] Executing tool: {tool_name} with input: {tool_input[:80]}")

    observation_raw = ""
    if tool_name not in tool_registry:
        observation_raw = json.dumps({"error": f"Tool '{tool_name}' not found."})
    else:
        try:
            tool_fn = tool_registry[tool_name]
            
            # Normalize arguments
            if tool_name == "hotel_tool":
                inp = f"{destination}|{budget}"
            elif tool_name == "flight_tool":
                dest_name = destination.split(",")[0].strip()
                inp = f"Islamabad|{dest_name}"
            elif tool_name == "cost_tool":
                # Find hotel pricing from prior hotel observation
                hotel_price = None
                if "hotel_tool" in state.get("observations", {}):
                    h_obs = state["observations"]["hotel_tool"]
                    if isinstance(h_obs, dict):
                        h_list = h_obs.get("data", {}).get("hotels", [])
                        if h_list and isinstance(h_list[0], dict):
                            hotel_price = h_list[0].get("price_val")
                
                # Check for flights pricing
                flight_price = None
                if "flight_tool" in state.get("observations", {}):
                    f_obs = state["observations"]["flight_tool"]
                    if isinstance(f_obs, dict):
                        f_list = f_obs.get("data", {}).get("flights", [])
                        if f_list and isinstance(f_list[0], dict):
                            flight_price = f_list[0].get("price_value")

                # Find transport pricing from prior transport observation if available
                transport_price = None
                if "transport_tool" in state.get("observations", {}):
                    t_obs = state["observations"]["transport_tool"]
                    if isinstance(t_obs, dict):
                        to_dest = t_obs.get("data", {}).get("to_destination", {})
                        if to_dest:
                            transport_price = to_dest.get("price_value") or to_dest.get("fare_value")

                inp = json.dumps({
                    "destination": destination,
                    "days": state["days"],
                    "hotel_price": hotel_price,
                    "flight_price": flight_price,
                    "transport_price": transport_price,
                    "budget": budget
                })
            else:
                inp = tool_input if tool_input else destination

            observation_raw = tool_fn(inp)
        except Exception as e:
            observation_raw = json.dumps({"error": f"Execution exception: {e}"})

    elapsed_ms = int((time.time() - start_time) * 1000)
    print(f"[AGENT][ToolNode] Completed: {tool_name} in {elapsed_ms}ms")
    return {
        "tool_observation": observation_raw,
        "tool_execution_time": elapsed_ms
    }


# NODE 4: Observation Node
def observation_node(state: AgentState) -> Dict[str, Any]:
    """Parse tool output, validate reality classification, and record observations."""
    tool_name = state["current_tool"]
    raw_obs = state["tool_observation"]
    elapsed_ms = state.get("tool_execution_time", 0)

    print(f"[AGENT][ObservationNode] Parsing and classifying tool: {tool_name}")

    parsed_obs = _safe_parse(raw_obs)
    if not isinstance(parsed_obs, dict):
        parsed_obs = {"data": {"raw": str(raw_obs)[:500]}}

    # Classifications validation mapping for honesty
    tool_class_map = {
        "weather_tool":   {"class": "REAL",      "source": "OpenWeatherMap/Open-Meteo", "confidence": 0.95},
        "attraction_tool": {"class": "REAL",      "source": "Geoapify/Nominatim Places", "confidence": 0.90},
        "hotel_tool":      {"class": "REAL",      "source": "Geoapify/Nominatim Places (Estimated details)", "confidence": 0.85},
        "flight_tool":     {"class": "REAL" if "SerpAPI" in str(parsed_obs.get("source", "")) else "HEURISTIC", 
                            "source": parsed_obs.get("source", "Estimated Routing Database"), "confidence": 0.75},
        "transport_tool":  {"class": "HEURISTIC", "source": "Curated Transport Database", "confidence": 0.60},
        "cost_tool":       {"class": "HEURISTIC", "source": "Real Cost Estimator", "confidence": 0.90},
        "memory_tool":     {"class": "REAL",      "source": "Local Memory Store", "confidence": 1.0},
    }

    meta = tool_class_map.get(tool_name, {"class": "Unknown", "source": "Unknown", "confidence": 0.0})

    # Log in backend console
    print(f"[AUDIT LOG] Tool executed: {tool_name} | Classification: {meta['class']} | Source: {meta['source']} | Confidence: {meta['confidence']}")

    step = {
        "node": "ObservationNode",
        "thought": f"Parsing and logging response for {tool_name}.",
        "action": tool_name,
        "action_input": state["current_tool_input"][:200],
        "observation": str(raw_obs)[:800],
        "source": meta["source"],
        "classification": meta["class"],
        "confidence": meta["confidence"],
        "timestamp": datetime.now().isoformat(),
        "execution_time": elapsed_ms
    }

    new_observations = {**state.get("observations", {}), tool_name: parsed_obs}

    return {
        "completed_tools": [tool_name],
        "observations": new_observations,
        "reasoning_steps": [step],
        "iteration": state.get("iteration", 0) + 1,
    }


# NODE 5: Reflection Node
def reflection_node(state: AgentState) -> Dict[str, Any]:
    """LLM reflects on all gathered observations and decides if we have sufficient info to plan."""
    start_time = time.time()
    destination = state["destination"]
    completed = state.get("completed_tools", [])
    iteration = state.get("iteration", 0)

    # Compile observations summary
    obs_summary = ""
    for tool, obs in state.get("observations", {}).items():
        if isinstance(obs, dict):
            obs_str = json.dumps(obs.get("data", obs))[:300]
        else:
            obs_str = str(obs)[:300]
        obs_summary += f"\n  [{tool}]: {obs_str}"

    system_prompt = """You are the Reflection component of a travel planning agent.
Your job is to evaluate whether the accumulated tool observations are sufficient to produce a high-quality travel plan.
You must output your evaluation in the following JSON format ONLY:
{
  "reflection": "detailed analysis of what data we have and if anything critical is missing",
  "sufficient_information": true
}
Set "sufficient_information" to true if we have all necessary details (weather, attractions, hotels, transport, cost), OR if we have run out of logical tools to call. Otherwise, set it to false.

Do not output any other text or markdown code blocks. Output ONLY valid JSON."""

    user_prompt = f"""Destination: {destination}
Completed Tools: {', '.join(completed)}
Iteration: {iteration} / {MAX_ITERATIONS}

USER PREFERENCE HISTORIES (MEMORIES):
{state.get('memory_context', 'None')}

ACCUMULATED OBSERVATIONS:{obs_summary if obs_summary else ' None yet.'}

Output JSON evaluation:"""

    print(f"[AGENT][ReflectionNode] Running reflection on gathered data...")

    sufficient_info = True
    reflection_text = ""

    # Don't call LLM if max iterations hit
    if iteration >= MAX_ITERATIONS:
        reflection_text = "Max iterations reached. Stopping loop and proceeding to synthesis."
        sufficient_info = True
    else:
        try:
            llm = _make_llm(state["api_key"], max_tokens=300)
            resp = _invoke_llm_with_retry(llm, [("system", system_prompt), ("user", user_prompt)])
            raw = resp.content.strip()
            if not raw.rstrip().endswith('}'):
                raise ValueError("LLM response appears truncated (no closing brace).")
            jtext = _extract_json_text(raw)
            ref_data = json.loads(jtext)
            reflection_text = ref_data.get("reflection", "No reflection parsed.")
            sufficient_info = bool(ref_data.get("sufficient_information", True))
        except Exception as e:
            print(f"[AGENT][ReflectionNode] Reflection LLM error: {e}. Defaulting.")
            reflection_text = "Error running reflection or response was truncated. Defaulting to loop termination."
            sufficient_info = True

    elapsed_ms = int((time.time() - start_time) * 1000)

    step = {
        "node": "ReflectionNode",
        "thought": reflection_text,
        "action": "reflect",
        "action_input": f"Evaluate iteration {iteration}",
        "observation": f"Sufficient Information: {sufficient_info}",
        "source": "Reflection Engine",
        "classification": "REAL",
        "confidence": 1.0,
        "timestamp": datetime.now().isoformat(),
        "execution_time": elapsed_ms
    }

    print(f"[AGENT][ReflectionNode] Reflection complete. Sufficient info = {sufficient_info} | Time: {elapsed_ms}ms")

    return {
        "reflection": reflection_text,
        "sufficient_information": sufficient_info,
        "reasoning_steps": [step]
    }


# NODE 6: Synthesizer Node
def synthesizer_node(state: AgentState) -> Dict[str, Any]:
    """LLM compiles the final JSON plan using user preferences and all gathered observations."""
    start_time = time.time()
    destination = state["destination"]
    budget = state["budget"]
    days = state["days"]
    observations = state.get("observations", {})

    print(f"[AGENT][SynthesizerNode] Compiling final trip plan for {destination}...")

    # Unpack observations helper
    def _get_data(key: str) -> Any:
        obs = observations.get(key, {})
        if isinstance(obs, dict):
            return obs.get("data", obs)
        return obs

    weather_data = _get_data("weather_tool")
    hotel_data = _get_data("hotel_tool")
    attraction_data = _get_data("attraction_tool")
    transport_data = _get_data("transport_tool")
    flight_data = _get_data("flight_tool")
    cost_data = _get_data("cost_tool")

    # Format hotels
    hotels_list = []
    if isinstance(hotel_data, dict):
        hotels_list = hotel_data.get("hotels", [])
    hotels_json = json.dumps(hotels_list[:5]) if hotels_list else "[]"

    # Attractions
    attractions_list = []
    if isinstance(attraction_data, dict):
        attractions_list = attraction_data.get("attractions", [])
    attractions_for_prompt = json.dumps([
        {"name": a["name"], "type": a.get("type", ""), "address": a.get("address", "")}
        for a in attractions_list[:6]
    ]) if attractions_list else "[]"

    # Weather
    weather_brief = ""
    if isinstance(weather_data, dict):
        weather_brief = json.dumps(weather_data)
    else:
        weather_brief = str(weather_data)[:200]

    # Transport — handle both old list format and new dict format
    transport_brief = ""
    if isinstance(transport_data, dict):
        # Extract meaningful summary for the LLM
        to_dest = transport_data.get("to_destination")
        local_t = transport_data.get("local")
        return_t = transport_data.get("return_trip")
        classification_note = transport_data.get("classification_note", "Estimates with transparency metadata.")
        transport_brief = json.dumps({
            "to_destination": to_dest,
            "local": local_t,
            "return_trip": return_t,
            "classification_note": classification_note
        })
    else:
        transport_brief = json.dumps(transport_data) if transport_data else "null"

    # Flights
    flight_info = json.dumps(flight_data)

    # Cost breakdown summary
    cost_summary_str = json.dumps(cost_data)

    synth_system = (
        "You are an academic-honesty-compliant travel planning synthesizer.\n"
        "Your task is to compile all provided details into a structured travel plan JSON.\n"
        "CRITICAL: Your entire response must be a single valid JSON object. "
        "Do NOT start with ```json. Do NOT add any explanation before or after the JSON. "
        "Your response must start with { and end with }.\n\n"
        "IMPORTANT RULES:\n"
        "1. For hotel recommendations: Use the exact hotels list provided in the prompt. "
        "Ensure each hotel keeps its price, price_val, stars, image and honesty metadata fields (rating_source, price_source, image_source, classification) exactly as provided.\n"
        "2. For transport: Set transport classification badge based on the provided transport details (e.g. Heuristic or Live).\n"
        "3. For flights: If destination has no commercial airport, output flights as []. "
        "If flight data list is empty, output flights as []. Never invent flight numbers or prices.\n"
        "4. For budget/cost breakdown: Use the estimated costs returned by the cost tool. "
        "Keep the classification field in cost/summary matching what is returned by the cost tool.\n"
        "5. Conform strictly to the user preferences/memories. If user prefers cheap/budget hotels, choose the cheapest hotel as selected_hotel. "
        "If user prefers luxury, choose the highest stars."
    )

    origin = state.get("origin", "Islamabad, Pakistan")
    synth_user = (
        f"Trip details: {days} days from {origin} to {destination}, budget {budget} PKR.\n"
        f"USER PREFERENCE MEMORIES:\n{state.get('memory_context', 'None')}\n\n"
        f"Weather details: {weather_brief}\n"
        f"Hotel options: {hotels_json}\n"
        f"Attractions: {attractions_for_prompt}\n"
        f"Transport options: {transport_brief}\n"
        f"Flight options: {flight_info}\n"
        f"Cost details: {cost_summary_str}\n\n"
        f"JSON keys required: {JSON_KEYS_HINT}\n\n"
        f"Output JSON:"
    )

    final_plan = None
    try:
        llm = _make_llm(state["api_key"], max_tokens=4000)
        resp = _invoke_llm_with_retry(llm, [("system", synth_system), ("user", synth_user)])
        raw = resp.content.strip()
        if not raw.rstrip().endswith('}'):
            raise ValueError("LLM response appears truncated (no closing brace).")
        jtext = _extract_json_text(raw)
        final_plan = json.loads(jtext)
    except Exception as e:
        print(f"[AGENT][SynthesizerNode] Synthesis execution failed: {e}")
        return {
            "error": f"Synthesis failure: {str(e)[:200]}",
            "final_plan": None
        }

    elapsed_ms = int((time.time() - start_time) * 1000)

    step = {
        "node": "SynthesizerNode",
        "thought": "Successfully compiled final travel plan from live/fallback observations while adhering to academic honesty guidelines.",
        "action": "synthesize",
        "action_input": f"{destination} | {days} days | {budget} PKR",
        "observation": "Plan assembled.",
        "source": "Synthesizer Engine",
        "classification": "REAL",
        "confidence": 1.0,
        "timestamp": datetime.now().isoformat(),
        "execution_time": elapsed_ms
    }

    return {
        "final_plan": final_plan,
        "reasoning_steps": [step]
    }


# ROUTING LOGIC

def should_run_tool(state: AgentState) -> str:
    """Decide if we should execute a tool or proceed to synthesize based on planner output."""
    tool = state.get("current_tool", "DONE")
    if tool == "DONE":
        return "synthesize"
    return "continue"


def should_loop(state: AgentState) -> str:
    """Decide if the ReAct loop should continue or finish based on reflection state."""
    suff = state.get("sufficient_information", True)
    iteration = state.get("iteration", 0)

    if suff or iteration >= MAX_ITERATIONS:
        return "synthesize"
    return "continue"


# MAIN LANGGRAPH EXECUTION

def run_agent(
    destination: str,
    budget: float,
    days: int,
    api_key: str,
    tool_registry: dict,
    memory_store=None,
    origin: str = "Islamabad, Pakistan",
) -> AgentState:
    """
    Orchestrate agent nodes using the official LangGraph StateGraph compiled workflow.
    """
    print(f"\n{'='*60}")
    print(f"[LANGGRAPH] Compiling SmartTrip AI ReAct Workflow")
    print(f"[LANGGRAPH] Departure: {origin} | Destination: {destination} | Budget: {budget} | Days: {days}")
    print(f"{'='*60}")

    # Build the StateGraph workflow
    workflow = StateGraph(AgentState)

    # Add nodes (utilizing partial bounds to pass dependencies)
    mem_node_bound = partial(memory_node, memory_store=memory_store)
    tool_node_bound = partial(tool_node, tool_registry=tool_registry)

    workflow.add_node("memory_node", mem_node_bound)
    workflow.add_node("planner_node", planner_node)
    workflow.add_node("tool_node", tool_node_bound)
    workflow.add_node("observation_node", observation_node)
    workflow.add_node("reflection_node", reflection_node)
    workflow.add_node("synthesizer_node", synthesizer_node)

    # Configure graph edges
    workflow.add_edge(START, "memory_node")
    workflow.add_edge("memory_node", "planner_node")

    # Conditional routing after Planner Node (Tool Call vs Done)
    workflow.add_conditional_edges(
        "planner_node",
        should_run_tool,
        {
            "continue": "tool_node",
            "synthesize": "synthesizer_node"
        }
    )

    workflow.add_edge("tool_node", "observation_node")
    workflow.add_edge("observation_node", "reflection_node")

    # Conditional routing after Reflection Node (Loop back vs Finish)
    workflow.add_conditional_edges(
        "reflection_node",
        should_loop,
        {
            "continue": "planner_node",
            "synthesize": "synthesizer_node"
        }
    )

    workflow.add_edge("synthesizer_node", END)

    # Compile the graph
    app_graph = workflow.compile()
    print("[LANGGRAPH] Workflow compiled successfully.")

    # Initialize State Inputs
    inputs = {
        "origin": origin,
        "destination": destination,
        "budget": budget,
        "days": days,
        "api_key": api_key,
        "memory_context": "",
        "plan_step": "",
        "current_tool": "",
        "current_tool_input": "",
        "tool_observation": "",
        "tool_execution_time": 0,        # Populated by tool_node after each tool call
        "reflection": "",
        "sufficient_information": False,
        "completed_tools": [],
        "observations": {},
        "reasoning_steps": [],
        "iteration": 0,
        "final_plan": None,
        "error": None,
    }

    # Execute workflow graph using invoke
    print("[LANGGRAPH] Executing graph workflow...")
    result = app_graph.invoke(inputs)
    print(f"[LANGGRAPH] Execution complete. Steps logged: {len(result.get('reasoning_steps', []))}")
    
    return result
