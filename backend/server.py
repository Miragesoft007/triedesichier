from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone
import openpyxl
import io
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.units import mm
from arabic_reshaper import reshape
from bidi.algorithm import get_display
import tempfile
import shutil


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Models
class Book(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    numero: Optional[int] = None
    isbn: Optional[str] = None
    titre: Optional[str] = None
    auteur: Optional[str] = None
    maison_edition: Optional[str] = None
    nb_exemplaires: Optional[int] = None
    prix: Optional[float] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class BookCreate(BaseModel):
    numero: Optional[int] = None
    isbn: Optional[str] = None
    titre: Optional[str] = None
    auteur: Optional[str] = None
    maison_edition: Optional[str] = None
    nb_exemplaires: Optional[int] = None
    prix: Optional[float] = None

class FieldsConfig(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    numero: bool = True
    isbn: bool = True
    titre: bool = True
    auteur: bool = True
    maison_edition: bool = True
    nb_exemplaires: bool = True
    prix: bool = True
    language: str = "ar"  # ar or fr
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ExportRequest(BaseModel):
    book_ids: List[str]
    fields: Dict[str, bool]
    language: str = "ar"


def parse_excel_file(file_content: bytes) -> List[Dict[str, Any]]:
    """Parse Excel file and extract book data"""
    try:
        workbook = openpyxl.load_workbook(io.BytesIO(file_content))
        sheet = workbook.active
        
        books = []
        numero = 1
        
        for row_idx, row in enumerate(sheet.iter_rows(min_row=2, values_only=True), start=1):
            if not any(row):  # Skip empty rows
                continue
                
            # Try to extract data from the row
            # The structure seems to be: Title and Publisher in Arabic
            book_data = {}
            
            # Extract text from cells
            row_text = [str(cell) if cell else "" for cell in row]
            combined_text = " ".join(row_text).strip()
            
            if combined_text and combined_text != "None":
                book_data = {
                    "numero": numero,
                    "titre": combined_text[:200] if len(combined_text) > 200 else combined_text,
                    "maison_edition": "",
                    "auteur": "",
                    "isbn": "",
                    "prix": None,
                    "nb_exemplaires": 1
                }
                books.append(book_data)
                numero += 1
        
        return books
    except Exception as e:
        logging.error(f"Error parsing Excel: {str(e)}")
        raise HTTPException(status_code=400, detail=f"Error parsing Excel file: {str(e)}")


def get_arabic_text(text: str) -> str:
    """Reshape and reorder Arabic text for proper display in PDF"""
    if not text:
        return ""
    reshaped = reshape(text)
    return get_display(reshaped)


def generate_pdf(books: List[Book], fields: Dict[str, bool], language: str = "ar", publisher_name: str = None) -> str:
    """Generate PDF with selected fields"""
    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
    pdf_path = temp_file.name
    temp_file.close()
    
    c = canvas.Canvas(pdf_path, pagesize=A4)
    width, height = A4
    
    # Set title
    c.setFont("Helvetica-Bold", 16)
    if publisher_name:
        title_text = f"{publisher_name}" if language == "ar" else f"Livres - {publisher_name}"
    else:
        title_text = "قائمة الكتب" if language == "ar" else "Liste des Livres"
    c.drawString(width/2 - 100, height - 40, title_text)
    
    # Draw table
    y_position = height - 80
    line_height = 25
    x_start = 50
    col_width = 80
    
    # Headers
    headers = []
    if fields.get("numero", True):
        headers.append("الرقم" if language == "ar" else "N°")
    if fields.get("isbn", True):
        headers.append("ISBN")
    if fields.get("titre", True):
        headers.append("العنوان" if language == "ar" else "Titre")
    if fields.get("auteur", True):
        headers.append("المؤلف" if language == "ar" else "Auteur")
    if fields.get("maison_edition", True):
        headers.append("دار النشر" if language == "ar" else "Éditeur")
    if fields.get("nb_exemplaires", True):
        headers.append("العدد" if language == "ar" else "Qté")
    if fields.get("prix", True):
        headers.append("السعر" if language == "ar" else "Prix")
    
    c.setFont("Helvetica-Bold", 10)
    x = x_start
    for header in headers:
        c.drawString(x, y_position, header)
        x += col_width
    
    y_position -= line_height
    
    # Draw books
    c.setFont("Helvetica", 9)
    for book in books:
        if y_position < 50:
            c.showPage()
            y_position = height - 40
        
        x = x_start
        if fields.get("numero", True):
            c.drawString(x, y_position, str(book.numero or ""))
            x += col_width
        if fields.get("isbn", True):
            c.drawString(x, y_position, book.isbn or "")
            x += col_width
        if fields.get("titre", True):
            titre = book.titre or ""
            if len(titre) > 30:
                titre = titre[:27] + "..."
            c.drawString(x, y_position, titre)
            x += col_width
        if fields.get("auteur", True):
            c.drawString(x, y_position, book.auteur or "")
            x += col_width
        if fields.get("maison_edition", True):
            c.drawString(x, y_position, book.maison_edition or "")
            x += col_width
        if fields.get("nb_exemplaires", True):
            c.drawString(x, y_position, str(book.nb_exemplaires or ""))
            x += col_width
        if fields.get("prix", True):
            prix_text = f"{book.prix:.2f}" if book.prix else ""
            c.drawString(x, y_position, prix_text)
            x += col_width
        
        y_position -= line_height
    
    c.save()
    return pdf_path


# Routes
@api_router.get("/")
async def root():
    return {"message": "Excel Book Formatter API"}


@api_router.post("/upload-excel")
async def upload_excel(file: UploadFile = File(...)):
    """Upload and parse Excel file"""
    if not file.filename.endswith(('.xls', '.xlsx')):
        raise HTTPException(status_code=400, detail="File must be .xls or .xlsx")
    
    content = await file.read()
    books_data = parse_excel_file(content)
    
    # Save to database
    saved_books = []
    for book_data in books_data:
        book = Book(**book_data)
        doc = book.model_dump()
        doc['created_at'] = doc['created_at'].isoformat()
        await db.books.insert_one(doc)
        saved_books.append(book)
    
    return {
        "message": f"Successfully imported {len(saved_books)} books",
        "count": len(saved_books),
        "books": saved_books
    }


@api_router.get("/books", response_model=List[Book])
async def get_books():
    """Get all books"""
    books = await db.books.find({}, {"_id": 0}).sort("numero", 1).to_list(10000)
    
    for book in books:
        if isinstance(book.get('created_at'), str):
            book['created_at'] = datetime.fromisoformat(book['created_at'])
    
    return books


@api_router.delete("/books/{book_id}")
async def delete_book(book_id: str):
    """Delete a book"""
    result = await db.books.delete_one({"id": book_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Book not found")
    return {"message": "Book deleted successfully"}


@api_router.delete("/books")
async def delete_all_books():
    """Delete all books"""
    result = await db.books.delete_many({})
    return {"message": f"Deleted {result.deleted_count} books"}


@api_router.put("/books/{book_id}", response_model=Book)
async def update_book(book_id: str, book_update: BookCreate):
    """Update a book"""
    update_data = {k: v for k, v in book_update.model_dump().items() if v is not None}
    
    result = await db.books.update_one(
        {"id": book_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Book not found")
    
    book_doc = await db.books.find_one({"id": book_id}, {"_id": 0})
    if isinstance(book_doc.get('created_at'), str):
        book_doc['created_at'] = datetime.fromisoformat(book_doc['created_at'])
    
    return Book(**book_doc)


@api_router.post("/config", response_model=FieldsConfig)
async def save_config(config: FieldsConfig):
    """Save fields configuration"""
    doc = config.model_dump()
    doc['updated_at'] = doc['updated_at'].isoformat()
    
    # Delete old config and insert new one
    await db.config.delete_many({})
    await db.config.insert_one(doc)
    
    return config


@api_router.get("/config", response_model=FieldsConfig)
async def get_config():
    """Get fields configuration"""
    config_doc = await db.config.find_one({}, {"_id": 0})
    
    if not config_doc:
        # Return default config
        return FieldsConfig()
    
    if isinstance(config_doc.get('updated_at'), str):
        config_doc['updated_at'] = datetime.fromisoformat(config_doc['updated_at'])
    
    return FieldsConfig(**config_doc)


@api_router.get("/books-by-publisher")
async def get_books_by_publisher():
    """Get books grouped by publisher"""
    books = await db.books.find({}, {"_id": 0}).sort("maison_edition", 1).to_list(10000)
    
    # Group by publisher
    grouped = {}
    for book_doc in books:
        if isinstance(book_doc.get('created_at'), str):
            book_doc['created_at'] = datetime.fromisoformat(book_doc['created_at'])
        
        publisher = book_doc.get('maison_edition') or "Non spécifié"
        if publisher not in grouped:
            grouped[publisher] = []
        grouped[publisher].append(Book(**book_doc))
    
    return grouped


@api_router.post("/export-pdf")
async def export_pdf(request: ExportRequest):
    """Export books to PDF"""
    # Get books by IDs
    books_docs = await db.books.find(
        {"id": {"$in": request.book_ids}},
        {"_id": 0}
    ).sort("numero", 1).to_list(10000)
    
    books = []
    for doc in books_docs:
        if isinstance(doc.get('created_at'), str):
            doc['created_at'] = datetime.fromisoformat(doc['created_at'])
        books.append(Book(**doc))
    
    if not books:
        raise HTTPException(status_code=404, detail="No books found")
    
    # Generate PDF
    pdf_path = generate_pdf(books, request.fields, request.language)
    
    return FileResponse(
        pdf_path,
        media_type="application/pdf",
        filename="books_list.pdf"
    )


@api_router.post("/export-pdf-by-publisher")
async def export_pdf_by_publisher(request: ExportRequest):
    """Export books to PDF grouped by publisher (one PDF per publisher)"""
    import zipfile
    
    # Get books by IDs
    books_docs = await db.books.find(
        {"id": {"$in": request.book_ids}},
        {"_id": 0}
    ).sort("maison_edition", 1).to_list(10000)
    
    # Group by publisher
    grouped = {}
    for doc in books_docs:
        if isinstance(doc.get('created_at'), str):
            doc['created_at'] = datetime.fromisoformat(doc['created_at'])
        book = Book(**doc)
        publisher = book.maison_edition or "Non_specifie"
        if publisher not in grouped:
            grouped[publisher] = []
        grouped[publisher].append(book)
    
    if not grouped:
        raise HTTPException(status_code=404, detail="No books found")
    
    # Create a temporary directory for PDFs
    temp_dir = tempfile.mkdtemp()
    pdf_files = []
    
    try:
        # Generate a PDF for each publisher
        for publisher, books in grouped.items():
            # Clean publisher name for filename
            safe_publisher = "".join(c if c.isalnum() or c in (' ', '_', '-') else '_' for c in publisher)
            safe_publisher = safe_publisher[:50]  # Limit length
            
            pdf_path = generate_pdf(books, request.fields, request.language, publisher)
            
            # Move to temp directory with publisher name
            new_path = os.path.join(temp_dir, f"{safe_publisher}.pdf")
            shutil.move(pdf_path, new_path)
            pdf_files.append(new_path)
        
        # Create ZIP file
        zip_path = tempfile.NamedTemporaryFile(delete=False, suffix=".zip").name
        with zipfile.ZipFile(zip_path, 'w') as zipf:
            for pdf_file in pdf_files:
                zipf.write(pdf_file, os.path.basename(pdf_file))
        
        return FileResponse(
            zip_path,
            media_type="application/zip",
            filename="books_by_publisher.zip"
        )
    finally:
        # Cleanup temp directory
        shutil.rmtree(temp_dir, ignore_errors=True)


# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
