import json
import re
from typing import List, Dict, Any, Optional
from app.config import settings

GEMINI_AVAILABLE = False
genai = None
try:
    import google.generativeai as google_genai
    genai = google_genai
    GEMINI_AVAILABLE = True
except ImportError:
    pass


class EntityExtractor:
    ENTITY_TYPES = [
        "asset_id", "equipment", "department", "person", "date",
        "maintenance_event", "failure_mode", "temperature", "pressure",
        "safety_reference", "inspection_reference", "regulatory_clause",
        "numeric_reading", "location", "chemical", "procedure",
        "work_order", "part_number", "manufacturer"
    ]

    @staticmethod
    def extract_with_gemini(text: str) -> List[Dict[str, Any]]:
        if not GEMINI_AVAILABLE or not settings.gemini_api_key:
            return EntityExtractor.extract_with_regex(text)

        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel("gemini-2.5-flash")

        prompt = f"""Extract all industrial entities from this text. Return a JSON array where each object has:
- "entity_type": one of {EntityExtractor.ENTITY_TYPES}
- "entity_value": the exact value found
- "confidence": 0.0 to 1.0
- "context": brief surrounding context (max 100 chars)

Text:
{text[:4000]}

Return ONLY valid JSON array, no markdown formatting."""

        try:
            response = model.generate_content(prompt)
            raw = response.text.strip()
            raw = re.sub(r'^```json\s*', '', raw)
            raw = re.sub(r'\s*```$', '', raw)
            entities = json.loads(raw)
            if isinstance(entities, list):
                return entities
        except Exception:
            pass

        return EntityExtractor.extract_with_regex(text)

    @staticmethod
    def extract_with_regex(text: str) -> List[Dict[str, Any]]:
        entities = []

        equipment_patterns = [
            r'\b([A-Z]{1,4}[-\s]?\d{2,5}[A-Z]?)\b',
            r'\b(pump|valve|motor|compressor|turbine|boiler|exchanger|reactor|vessel|tank|generator|transformer|conveyor)\s+([A-Z0-9-]+)\b',
        ]
        for pattern in equipment_patterns:
            for match in re.finditer(pattern, text, re.IGNORECASE):
                entities.append({
                    "entity_type": "equipment",
                    "entity_value": match.group(0).strip(),
                    "confidence": 0.7,
                    "context": text[max(0, match.start()-50):match.end()+50]
                })

        date_patterns = [
            r'\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b',
            r'\b(\d{4}[-/]\d{1,2}[-/]\d{1,2})\b',
            r'\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})\b',
        ]
        for pattern in date_patterns:
            for match in re.finditer(pattern, text, re.IGNORECASE):
                entities.append({
                    "entity_type": "date",
                    "entity_value": match.group(0),
                    "confidence": 0.9,
                    "context": text[max(0, match.start()-30):match.end()+30]
                })

        temp_pattern = r'(\d+\.?\d*)\s*°?\s*[CF]\b'
        for match in re.finditer(temp_pattern, text):
            entities.append({
                "entity_type": "temperature",
                "entity_value": match.group(0),
                "confidence": 0.85,
                "context": text[max(0, match.start()-30):match.end()+30]
            })

        pressure_pattern = r'(\d+\.?\d*)\s*(psi|bar|kPa|MPa|atm|kg\/cm2)\b'
        for match in re.finditer(pressure_pattern, text, re.IGNORECASE):
            entities.append({
                "entity_type": "pressure",
                "entity_value": match.group(0),
                "confidence": 0.85,
                "context": text[max(0, match.start()-30):match.end()+30]
            })

        failure_keywords = [
            "leak", "crack", "corrosion", "vibration", "overheating",
            "misalignment", "cavitation", "erosion", "fatigue", "seizure",
            "breakdown", "malfunction", "failure", "rupture", "blockage"
        ]
        for keyword in failure_keywords:
            for match in re.finditer(rf'\b{keyword}\w*\b', text, re.IGNORECASE):
                entities.append({
                    "entity_type": "failure_mode",
                    "entity_value": match.group(0),
                    "confidence": 0.75,
                    "context": text[max(0, match.start()-50):match.end()+50]
                })

        dept_patterns = [
            r'\b(maintenance|operations|safety|quality|production|engineering|inspection|electrical|mechanical|instrumentation)\s*(?:department|dept|team|division)?\b'
        ]
        for pattern in dept_patterns:
            for match in re.finditer(pattern, text, re.IGNORECASE):
                entities.append({
                    "entity_type": "department",
                    "entity_value": match.group(0).strip(),
                    "confidence": 0.7,
                    "context": text[max(0, match.start()-30):match.end()+30]
                })

        regulation_patterns = [
            r'\b(OISD[-\s]?\d+)\b',
            r'\b(IS[-\s]?\d+)\b',
            r'\b(PESO[-\s]?\w+)\b',
            r'\b(Factory\s+Act[\w\s,]*)\b',
        ]
        for pattern in regulation_patterns:
            for match in re.finditer(pattern, text):
                entities.append({
                    "entity_type": "regulatory_clause",
                    "entity_value": match.group(0).strip(),
                    "confidence": 0.8,
                    "context": text[max(0, match.start()-30):match.end()+30]
                })

        seen = set()
        unique = []
        for e in entities:
            key = f"{e['entity_type']}:{e['entity_value'].lower()}"
            if key not in seen:
                seen.add(key)
                unique.append(e)

        return unique
