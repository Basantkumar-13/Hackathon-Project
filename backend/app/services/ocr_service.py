import os
import io
from typing import List, Optional
from pypdf import PdfReader

OCR_AVAILABLE = False
try:
    from PIL import Image
    import pytesseract
    from pdf2image import convert_from_path
    OCR_AVAILABLE = True
except ImportError:
    pass


class OCRService:
    @staticmethod
    def extract_text_from_pdf(file_path: str) -> tuple[str, int]:
        reader = PdfReader(file_path)
        pages = []
        for page in reader.pages:
            text = page.extract_text() or ""
            pages.append(text)

        full_text = "\n\n".join(pages)
        page_count = len(reader.pages)

        if len(full_text.strip()) < 100 and OCR_AVAILABLE:
            full_text, page_count = OCRService.ocr_pdf(file_path)

        return full_text, page_count

    @staticmethod
    def ocr_pdf(file_path: str) -> tuple[str, int]:
        if not OCR_AVAILABLE:
            return "", 0
        images = convert_from_path(file_path, dpi=300)
        pages = []
        for img in images:
            text = pytesseract.image_to_string(img)
            pages.append(text)
        return "\n\n".join(pages), len(images)

    @staticmethod
    def extract_text_from_image(file_path: str) -> str:
        if not OCR_AVAILABLE:
            return ""
        img = Image.open(file_path)
        return pytesseract.image_to_string(img)

    @staticmethod
    def extract_text_from_docx(file_path: str) -> str:
        from docx import Document
        doc = Document(file_path)
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        return "\n\n".join(paragraphs)

    @staticmethod
    def extract_text_from_txt(file_path: str) -> str:
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            return f.read()

    @staticmethod
    def extract_text_from_csv(file_path: str) -> str:
        import csv
        rows = []
        with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
            reader = csv.reader(f)
            for row in reader:
                rows.append(" | ".join(row))
        return "\n".join(rows)

    @staticmethod
    def extract_text_from_xlsx(file_path: str) -> str:
        from openpyxl import load_workbook
        wb = load_workbook(file_path, read_only=True)
        text_parts = []
        for sheet in wb.worksheets:
            text_parts.append(f"Sheet: {sheet.title}")
            for row in sheet.iter_rows(values_only=True):
                cells = [str(c) if c is not None else "" for c in row]
                text_parts.append(" | ".join(cells))
        return "\n".join(text_parts)

    @staticmethod
    def extract_text(file_path: str, file_type: str) -> tuple[str, int]:
        page_count = 1
        if file_type == "pdf":
            text, page_count = OCRService.extract_text_from_pdf(file_path)
        elif file_type in ("png", "jpg", "jpeg", "tiff", "bmp"):
            text = OCRService.extract_text_from_image(file_path)
        elif file_type == "docx":
            text = OCRService.extract_text_from_docx(file_path)
        elif file_type == "txt":
            text = OCRService.extract_text_from_txt(file_path)
        elif file_type == "csv":
            text = OCRService.extract_text_from_csv(file_path)
        elif file_type in ("xlsx", "xls"):
            text = OCRService.extract_text_from_xlsx(file_path)
        else:
            text = ""
        return text, page_count
