from fastapi import APIRouter, HTTPException
from core.database import db

router = APIRouter()

@router.get('/message')
async def get_message():
    return {'status': 'success', 'message': 'Conectado al backend'}

@router.get('/db-status')
async def get_db_status():
    try:
        if db.pool is None:
            return {'status': 'error', 'message': 'Database not initialized'}
        async with db.pool.acquire() as conn:
            await conn.execute('SELECT 1')
        return {'status': 'success', 'message': 'Conexión a PostgreSQL exitosa'}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
