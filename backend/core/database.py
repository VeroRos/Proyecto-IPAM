import os
import asyncpg
from asyncpg import Pool

class Database:
    """Wrapper around asyncpg Pool that exposes helper methods."""

    def __init__(self):
        self.pool: Pool | None = None

    async def connect(self):
        if self.pool is not None:
            return
        from dotenv import load_dotenv
        # Load .env relative to this file's location so it works regardless of cwd
        env_path = os.path.join(os.path.dirname(__file__), '..', '.env')
        load_dotenv(dotenv_path=env_path)
        database_url = os.getenv('DATABASE_URL')
        if not database_url:
            raise RuntimeError('DATABASE_URL not set in environment')
        self.pool = await asyncpg.create_pool(dsn=database_url)
        await self._initialize_tables()

    async def disconnect(self):
        if self.pool is not None:
            await self.pool.close()
            self.pool = None

    async def fetch(self, query: str, *args):
        async with self.pool.acquire() as conn:
            return await conn.fetch(query, *args)

    async def fetchrow(self, query: str, *args):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(query, *args)

    async def fetchval(self, query: str, *args):
        async with self.pool.acquire() as conn:
            return await conn.fetchval(query, *args)

    async def execute(self, query: str, *args):
        async with self.pool.acquire() as conn:
            return await conn.execute(query, *args)

    async def _initialize_tables(self):
        """Create required tables if they do not exist."""
        if self.pool is None:
            raise RuntimeError('Database pool not initialized')
        async with self.pool.acquire() as conn:
            await conn.execute('''
                CREATE TABLE IF NOT EXISTS sucursales (
                    id SERIAL PRIMARY KEY,
                    nombre VARCHAR(255) NOT NULL UNIQUE
                );
            ''')
            await conn.execute('''
                CREATE TABLE IF NOT EXISTS aprovisionamiento (
                    id SERIAL PRIMARY KEY,
                    sucursal_id INTEGER REFERENCES sucursales(id) ON DELETE CASCADE,
                    ip_base VARCHAR(255) NOT NULL,
                    mascara INTEGER NOT NULL,
                    cantidad_ips INTEGER NOT NULL
                );
            ''')
            await conn.execute('''
                CREATE TABLE IF NOT EXISTS historial_upgrades (
                    id SERIAL PRIMARY KEY,
                    sucursal_id INTEGER REFERENCES sucursales(id) ON DELETE CASCADE,
                    mascara_anterior INTEGER NOT NULL,
                    mascara_nueva INTEGER NOT NULL,
                    ips_anteriores INTEGER NOT NULL,
                    ips_nuevas INTEGER NOT NULL,
                    fecha_cambio TIMESTAMP NOT NULL
                );
            ''')
            await conn.execute('''
                CREATE TABLE IF NOT EXISTS historial_cambios (
                    id SERIAL PRIMARY KEY,
                    fecha VARCHAR(50) NOT NULL,
                    sucursal VARCHAR(100) NOT NULL,
                    movimiento VARCHAR(50) NOT NULL,
                    segmento VARCHAR(100) NOT NULL,
                    hosts INTEGER NOT NULL,
                    detalle TEXT
                );
            ''')

# Singleton instance used across the application
db = Database()

# Legacy aliases for backward compatibility
async def connect_to_postgres():
    await db.connect()

async def close_postgres_connection():
    await db.disconnect()

pool = None  # kept for import compatibility; use db.pool at runtime

__all__ = ['db', 'connect_to_postgres', 'close_postgres_connection']
