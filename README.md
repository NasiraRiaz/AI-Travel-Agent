# SmartTrip AI — Intelligent Travel Planner

SmartTrip AI is a responsive, feature-rich travel planning application built with Flask, LangChain, and a dynamic modern UI. It provides a seamless user experience for searching, generating, and viewing personalized travel itineraries fetched from live APIs. The project showcases a clean architecture, modern UI/UX principles, and efficient multi-agent state management.

## Key Features & Screenshots

### 1. Dynamic Homepage & Hero Search
A clean, welcoming landing page that immediately allows users to input their destination, budget, duration, and preferences to start planning.
![Homepage Screenshot](screenshots/homepage.png)

### 2. Day-by-Day Itinerary
A structured, day-by-day plan with activity cards, timelines, and descriptive highlights generated dynamically by the AI agent.
![Itinerary Screenshot](screenshots/itinerary.png)

### 3. Live Weather Widget
Real-time weather reports for the destination, including temperature, conditions, icons, and automated packing tips based on the weather forecast.
![Weather Screenshot](screenshots/weather.png)

### 4. Hotel Recommendations
Curated lodging recommendations showing stars, pricing, amenities, and locations fetched from live map databases.
![Hotels Screenshot](screenshots/hotels.png)

### 5. Transport Options
Structured travel options with estimated costs, duration, and route breakdowns.
![Transport Screenshot](screenshots/transport.png)

### 6. Flight Search Results
Real-time flight search details or intelligent empty states (e.g., road-access only recommendations) based on the destination's location.
![Flights Screenshot](screenshots/flights.png)

### 7. Interactive Packing Checklist
A dynamic, categorized checklist (clothing, essentials, tech, documents) tailored specifically to the destination and weather conditions.
![Packing Checklist Screenshot](screenshots/packing_checklist.png)

### 8. Interactive Agent Reasoning Log
A live execution panel that shows the step-by-step logic, active API calls, and decision-making flow of the LangChain AI agent.
![Agent Log Screenshot](screenshots/agent_log.png)

### 9. Trip Summary & Budget Analysis
A detailed summary page that provides cost breakdowns, budget analyses, and travel statistics for the planned trip.
![Trip Summary Screenshot](screenshots/summary.png)


## What I Have Done (Technical Implementation)

This project was built from the ground up to be a full-featured, modern web application. Here's a detailed breakdown of the implementation:

- **AI-Powered Trip Synthesis**: Built a deliberation agent using **LangChain** and **Groq (LLaMA 3.1)** / **OpenAI** to analyze user travel inputs and synthesize highly tailored itineraries, hotel recommendations, and packing lists in a single agentic loop.
- **Dynamic Flask Backend**: Developed a structured Flask backend in Python, implementing server-side logic and routing to serve static assets, process requests, and store generated trips.
- **Live API Integrations**: Integrated multiple live APIs using custom Python tools:
  - **OpenWeatherMap** (with Open-Meteo fallback) for live weather reports and packing suggestions.
  - **Geoapify Places** (with Nominatim fallback) for finding nearby hotels and tourist attractions.
  - **SerpAPI Google Flights** for retrieving active flight options.
- **State & Memory Management**: Implemented persistent memory storage (`memory.json` and `trips.json`) to keep track of user conversation history and log previously planned trips for easy playback.
- **Modern Glassmorphic Frontend**: Created an interactive and visually stunning user interface using HTML5, modern CSS3 (featuring glassmorphism, responsive grids, and transitions), and Vanilla JavaScript for smooth, tabbed component rendering without page reloads.
- **Robust Fallback Mechanism**: Designed fallback routines for API tools so that the system remains functional even if secondary API limits are reached, ensuring high uptime and user satisfaction.
- **Clean Configuration Design**: Managed API credentials securely through a `.env` configuration file, preventing hardcoded secrets in the repository.

## How To Run Locally

### 1. Clone the repository:
```bash
git clone https://github.com/NasiraRiaz/AI-Travel-Agent.git
```

### 2. Navigate to the project directory:
```bash
cd AI-Travel-Agent
```

### 3. Create and activate a virtual environment:
```bash
# Windows
python -m venv .venv
.venv\Scripts\activate
```

### 4. Install dependencies:
```bash
pip install -r requirements.txt
```

### 5. Configure API Keys:
Create a `.env` file in the root of the project and add your API keys:
```env
OPENAI_API_KEY="your_openai_or_groq_api_key"
OPENWEATHER_API_KEY="your_openweather_api_key"
GEOAPIFY_API_KEY="your_geoapify_api_key"
SERPAPI_API_KEY="your_serpapi_key_here"  # Optional, for flight search
```

### 6. Start the application:
```bash
python app.py
```
The application will run locally and open automatically in your browser at **http://127.0.0.1:5000**.