"""
Materials API endpoints for uploading course materials.
"""

import os

from fastapi import APIRouter, BackgroundTasks, UploadFile, File, Form, HTTPException, Depends
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import Optional
from loguru import logger

from app.core.access import owned_section
from app.core.security import require_professor
from app.db.session import get_db
from app.models import Material, Section, User
from app.services.chat_sync import chat_document_name, push_material
from app.services.document_processor import document_processor
from app.services.vector_store import vector_store_service
from app.utils.file_handler import file_handler
from app.models.material import MaterialType


router = APIRouter()


@router.get("/catalog")
async def list_all_materials_catalog(db: Session = Depends(get_db)):
    """All section materials for browsing (e.g. Docs page in AI-Tutor)."""
    materials = (
        db.query(Material)
        .join(Section, Material.section_id == Section.id)
        .order_by(Section.id, Material.id)
        .all()
    )
    return {
        "materials": [
            {
                "id": m.id,
                "title": m.title,
                "description": m.description,
                "file_name": m.file_name,
                "section_id": m.section_id,
                "section_code": m.section.section_code if m.section else None,
                "material_type": m.material_type.value,
                "file_size": m.file_size,
                "chunk_count": m.chunk_count,
                "is_indexed": bool(m.is_indexed),
                "chat_document": chat_document_name(m),
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in materials
        ]
    }


@router.get("/{material_id}/file")
async def download_material_file(material_id: int, db: Session = Depends(get_db)):
    """Serve the original uploaded file for a material."""
    m = db.query(Material).filter(Material.id == material_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Material not found")
    if not m.file_path or not os.path.isfile(m.file_path):
        raise HTTPException(status_code=404, detail="File not found on server")
    return FileResponse(
        m.file_path,
        media_type=m.mime_type or "application/pdf",
        filename=m.file_name,
        content_disposition_type="inline",
    )


@router.post("/upload")
def upload_material(
    file: UploadFile = File(...),
    section_id: int = Form(...),
    title: str = Form(...),
    description: Optional[str] = Form(None),
    material_type: str = Form("pdf"),
    background_tasks: BackgroundTasks = None,
    user: User = Depends(require_professor),
    db: Session = Depends(get_db)
):
    """
    Upload course material (professor's study materials).
    
    This endpoint:
    1. Saves the file to disk
    2. Extracts text and creates chunks
    3. Stores chunks in section's vector store (ChromaDB)
    4. Creates database record
    """
    try:
        logger.info(f"Uploading material: {file.filename} for section {section_id}")
        
        section = owned_section(db, user, section_id)
        
        # Validate file type
        if not file.filename.lower().endswith('.pdf'):
            raise HTTPException(status_code=400, detail="Only PDF files are supported")
        
        # Read file content
        file_content = file.file.read()
        
        # Save file to disk
        file_path, saved_filename, file_size = file_handler.save_material(
            file_content=file_content,
            filename=file.filename,
            section_id=section_id
        )
        
        # Process PDF: extract text and create chunks
        processing_result = document_processor.process_pdf_bytes(
            pdf_bytes=file_content,
            filename=file.filename,
            metadata={
                "section_id": section_id,
                "title": title,
                "material_type": material_type
            }
        )
        
        # Create material record first (to get ID)
        material = Material(
            section_id=section_id,
            title=title,
            description=description,
            material_type=MaterialType(material_type.lower()),
            file_name=saved_filename,
            file_path=file_path,
            file_size=file_size,
            mime_type=file_handler.get_mime_type(file.filename),
            is_indexed=0,  # Not yet indexed
            chunk_count=0
        )
        
        db.add(material)
        db.flush()  # Get the ID
        
        # Store in vector store
        vector_store_collection_id = section.vector_store_collection_id
        if not vector_store_collection_id:
            # Generate collection ID if not exists
            vector_store_collection_id = f"section_{section_id}_materials"
            section.vector_store_collection_id = vector_store_collection_id
        
        document_ids = vector_store_service.add_documents(
            collection_name=vector_store_collection_id,
            chunks=processing_result['chunks'],
            material_id=material.id,
            section_id=section_id
        )
        
        # Update material record
        material.vector_store_document_ids = str(document_ids)  # Store as JSON string
        material.is_indexed = 1
        material.chunk_count = len(processing_result['chunks'])
        
        db.commit()
        db.refresh(material)
        
        logger.info(f"Material uploaded successfully: {material.id}")
        # Make it askable in the chatbot too (runs after the response is sent)
        background_tasks.add_task(push_material, material.id, material.file_path, chat_document_name(material))
        
        return {
            "success": True,
            "message": "Material uploaded and indexed successfully",
            "material": {
                "id": material.id,
                "title": material.title,
                "file_name": material.file_name,
                "section_id": section_id,
                "statistics": processing_result['statistics'],
                "vector_store_collection": vector_store_collection_id,
                "is_indexed": True
            }
        }
    
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        logger.exception("Error uploading material")
        raise HTTPException(status_code=500, detail=f"Error uploading material: {type(e).__name__}: {str(e)[:300]}")


@router.get("/section/{section_id}")
def list_materials(
    section_id: int,
    user: User = Depends(require_professor),
    db: Session = Depends(get_db),
):
    """List all materials for one of the professor's sections, newest first."""
    section = owned_section(db, user, section_id)
    materials = (
        db.query(Material)
        .filter(Material.section_id == section_id)
        .order_by(Material.created_at.desc())
        .all()
    )
    
    return {
        "section_id": section_id,
        "section_code": section.section_code,
        "total_materials": len(materials),
        "materials": [
            {
                "id": m.id,
                "title": m.title,
                "description": m.description,
                "file_name": m.file_name,
                "material_type": m.material_type.value,
                "file_size": m.file_size,
                "chunk_count": m.chunk_count,
                "is_indexed": bool(m.is_indexed),
                "created_at": m.created_at
            }
            for m in materials
        ]
    }


@router.get("/vector-store/stats/{section_id}")
def get_vector_store_stats(
    section_id: int,
    user: User = Depends(require_professor),
    db: Session = Depends(get_db),
):
    """Get vector store statistics for one of the professor's sections."""
    section = owned_section(db, user, section_id)
    
    if not section.vector_store_collection_id:
        return {
            "section_id": section_id,
            "vector_store_collection": None,
            "document_count": 0,
            "message": "No vector store collection created yet"
        }
    
    stats = vector_store_service.get_collection_stats(section.vector_store_collection_id)
    
    return {
        "section_id": section_id,
        "section_code": section.section_code,
        "vector_store_collection": section.vector_store_collection_id,
        **stats
    }
