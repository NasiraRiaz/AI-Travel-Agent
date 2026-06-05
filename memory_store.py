import json
import os

class MemoryStore:
    def __init__(self, file_path="memory.json"):
        self.file_path = file_path
        self.memory = {"history": []}
        self._load()

    def _load(self):
        if os.path.exists(self.file_path):
            try:
                with open(self.file_path, "r", encoding="utf-8") as file:
                    self.memory = json.load(file)
                print(f"[MEMORY] Loaded history entries: {len(self.memory.get('history', []))}")
            except (json.JSONDecodeError, IOError):
                self.memory = {"history": []}
        else:
            self._save()

    def _save(self):
        with open(self.file_path, "w", encoding="utf-8") as file:
            json.dump(self.memory, file, indent=2, ensure_ascii=False)

    def add_user_message(self, message: str):
        self.memory["history"].append({"role": "user", "content": message})
        MAX_HISTORY = 20
        if len(self.memory["history"]) > MAX_HISTORY:
            self.memory["history"] = self.memory["history"][-MAX_HISTORY:]
        self._save()

    def add_agent_message(self, message: str):
        self.memory["history"].append({"role": "assistant", "content": message})
        MAX_HISTORY = 20
        if len(self.memory["history"]) > MAX_HISTORY:
            self.memory["history"] = self.memory["history"][-MAX_HISTORY:]
        self._save()

    def get_history_text(self) -> str:
        lines = []
        for entry in self.memory.get("history", []):
            role = "User" if entry["role"] == "user" else "Assistant"
            lines.append(f"{role}: {entry['content']}")
        return "\n".join(lines)

    def clear(self):
        self.memory = {"history": []}
        self._save()
