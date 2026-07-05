import ipaddress
import io
from datetime import datetime
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel
from fpdf import FPDF
from core.database import db

router = APIRouter()

from typing import Optional

class SedeRegistro(BaseModel):
    nombre: str
    ip_cidr: str
    old_ip_cidr: Optional[str] = None

# Esquema Pydantic para validar los payloads del historial de cambios
class LogHistorialSchema(BaseModel):
    sucursal: str
    movimiento: str
    segmento: str
    hosts: int
    detalle: str

def calcular_metricas_red(ip_con_mask: str):
    try:
        if "/" not in ip_con_mask:
            return None
        parts = ip_con_mask.split("/")
        ip_part = parts[0].strip()
        mask_part = parts[1].strip()

        iface = ipaddress.IPv4Interface(f"{ip_part}/{mask_part}")
        red = iface.network

        ip_base = str(red.network_address)
        netmask = str(red.netmask)
        wildcard = str(ipaddress.IPv4Address(int(red.netmask) ^ 0xFFFFFFFF))
        broadcast = str(red.broadcast_address)

        host_min = str(red.network_address + 1) if red.num_addresses > 2 else ip_base
        host_max = str(red.broadcast_address - 1) if red.num_addresses > 2 else broadcast
        hosts_net = red.num_addresses - 2 if red.num_addresses > 2 else red.num_addresses

        primer_octeto = int(ip_base.split(".")[0])
        clase = "Class A" if primer_octeto < 128 else "Class B" if primer_octeto < 192 else "Class C"
        tipo_red = "Private Internet" if iface.is_private else "Public Internet"

        return {
            "address": str(iface.ip),
            "netmask": netmask,
            "prefix": red.prefixlen,
            "wildcard": wildcard,
            "network": f"{ip_base}/{red.prefixlen}",
            "broadcast": broadcast,
            "host_min": host_min,
            "host_max": host_max,
            "hosts_net": hosts_net,
            "clase": clase,
            "tipo_red": tipo_red
        }
    except Exception:
        return None

@router.get("/inventario")
async def obtener_inventario():
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        rows = await db.fetch(
            "SELECT s.nombre, a.ip_base, a.mascara "
            "FROM sucursales s "
            "LEFT JOIN aprovisionamiento a ON s.id = a.sucursal_id "
            "ORDER BY s.nombre;"
        )
        result = []
        for r in rows:
            ip_base = r["ip_base"] if r["ip_base"] is not None else "0.0.0.0"
            mascara = r["mascara"] if r["mascara"] is not None else 32
            result.append({"nombre": r["nombre"], "ip_cidr": f"{ip_base}/{mascara}"})
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database query error: {str(e)}")

@router.get("/detalle/{nombre}")
async def obtener_detalle_sucursal(nombre: str):
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        row = await db.fetchrow(
            "SELECT s.nombre, a.ip_base, a.mascara "
            "FROM sucursales s "
            "LEFT JOIN aprovisionamiento a ON s.id = a.sucursal_id "
            "WHERE s.nombre = $1",
            nombre
        )
        if not row:
            raise HTTPException(status_code=404, detail="Sucursal no encontrada")
        ip_base = row["ip_base"] if row["ip_base"] is not None else "0.0.0.0"
        mascara = row["mascara"] if row["mascara"] is not None else 32
        ip_cidr = f"{ip_base}/{mascara}"
        metricas = calcular_metricas_red(ip_cidr)
        if not metricas:
            raise HTTPException(status_code=500, detail="Error calculando métricas")
        return {"nombre": row["nombre"], "ip_cidr": ip_cidr, **metricas}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database query error: {str(e)}")

@router.delete("/eliminar/{nombre}")
async def eliminar_sucursal(nombre: str):
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        base_name = nombre
        is_ranged = False
        if " - Rango " in nombre:
            base_name = nombre.split(" - Rango ")[0].strip()
            is_ranged = True

        row = await db.fetchrow("SELECT id FROM sucursales WHERE nombre = $1", nombre)
        if not row:
            raise HTTPException(status_code=404, detail="Sucursal no encontrada")
        await db.execute("DELETE FROM sucursales WHERE id = $1", row["id"])

        if is_ranged:
            rows = await db.fetch(
                "SELECT id, nombre FROM sucursales WHERE nombre LIKE $1 ORDER BY id ASC",
                f"{base_name} - Rango %"
            )
            def get_range_num(r):
                parts = r["nombre"].split(" - Rango ")
                try:
                    return int(parts[1])
                except (IndexError, ValueError):
                    return 999999
            
            sorted_rows = sorted(rows, key=get_range_num)
            for idx, r in enumerate(sorted_rows, start=1):
                new_name = f"{base_name} - Rango {idx}"
                if r["nombre"] != new_name:
                    await db.execute("UPDATE sucursales SET nombre = $1 WHERE id = $2", new_name, r["id"])

        return {"status": "success", "message": f"Sucursal '{nombre}' eliminada correctamente"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database delete error: {str(e)}")

@router.delete("/eliminar-rama/{nombre}")
async def eliminar_rama_completa(nombre: str):
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        base_name = nombre.strip()
        # Delete the base name itself if it exists (the 0.0.0.0/32 dummy)
        await db.execute("DELETE FROM sucursales WHERE nombre = $1", base_name)
        # Delete all ranges associated with this base name
        await db.execute("DELETE FROM sucursales WHERE nombre LIKE $1", f"{base_name} - Rango %")
        return {"status": "success", "message": f"Rama completa '{base_name}' eliminada."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database delete branch error: {str(e)}")

@router.post("/calcular")
def calcular_endpoint(data: SedeRegistro):
    m = calcular_metricas_red(data.ip_cidr)
    if not m:
        raise HTTPException(status_code=400, detail="Calculo invalido.")
    return m

@router.post("/registrar")
async def registrar_endpoint(data: SedeRegistro):
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")

    m = calcular_metricas_red(data.ip_cidr)
    if not m:
        raise HTTPException(status_code=400, detail="Calculo invalido.")

    try:
        row_s = await db.fetchrow("SELECT id FROM sucursales WHERE nombre = $1", data.nombre)
        if row_s:
            sid = row_s["id"]
            row_ap = await db.fetchrow("SELECT mascara, cantidad_ips FROM aprovisionamiento WHERE sucursal_id = $1", sid)
            if row_ap:
                mask_ant = row_ap["mascara"]
                ips_ant = row_ap["cantidad_ips"]
                if m["prefix"] != mask_ant:
                    await db.execute(
                        "INSERT INTO historial_upgrades (sucursal_id, mascara_anterior, mascara_nueva, ips_anteriores, ips_nuevas, fecha_cambio) "
                        "VALUES ($1, $2, $3, $4, $5, $6)",
                        sid, mask_ant, m["prefix"], ips_ant, m["hosts_net"], datetime.now()
                    )
                await db.execute(
                    "UPDATE aprovisionamiento SET ip_base = $1, mascara = $2, cantidad_ips = $3 WHERE sucursal_id = $4",
                    m["network"].split("/")[0], m["prefix"], m["hosts_net"], sid
                )
            else:
                await db.execute(
                    "INSERT INTO aprovisionamiento (sucursal_id, ip_base, mascara, cantidad_ips) VALUES ($1, $2, $3, $4)",
                    sid, m["network"].split("/")[0], m["prefix"], m["hosts_net"]
                )
        else:
            sid = await db.fetchval("INSERT INTO sucursales (nombre) VALUES ($1) RETURNING id", data.nombre)
            await db.execute(
                "INSERT INTO aprovisionamiento (sucursal_id, ip_base, mascara, cantidad_ips) VALUES ($1, $2, $3, $4)",
                sid, m["network"].split("/")[0], m["prefix"], m["hosts_net"]
            )
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database transaction error: {str(e)}")

@router.post("/reporte-pdf")
async def descargar_pdf_endpoint(data: SedeRegistro):
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")

    m = calcular_metricas_red(data.ip_cidr)
    if not m:
        raise HTTPException(status_code=400, detail="Calculo invalido")

    is_upgrade = False
    mask_ant = None
    ips_ant = None
    host_min_ant = "N/A"
    host_max_ant = "N/A"
    ip_base_ant = None

    try:
        row_s = await db.fetchrow("SELECT id FROM sucursales WHERE nombre = $1", data.nombre)
        if row_s:
            row_ap = await db.fetchrow("SELECT ip_base, mascara, cantidad_ips FROM aprovisionamiento WHERE sucursal_id = $1", row_s["id"])
            if row_ap:
                mask_ant = row_ap["mascara"]
                ips_ant = row_ap["cantidad_ips"]
                ip_base_ant = row_ap["ip_base"]
                
                if m["prefix"] != mask_ant:
                    is_upgrade = True
                
                cidr_ant = f"{ip_base_ant}/{mask_ant}"
                m_ant = calcular_metricas_red(cidr_ant)
                if m_ant:
                    host_min_ant = m_ant["host_min"]
                    host_max_ant = m_ant["host_max"]
    except Exception:
        pass

    # Override with frontend provided old data if available
    if data.old_ip_cidr:
        is_upgrade = True
        m_ant = calcular_metricas_red(data.old_ip_cidr)
        if m_ant:
            mask_ant = m_ant["prefix"]
            ips_ant = m_ant["hosts_net"]
            host_min_ant = m_ant["host_min"]
            host_max_ant = m_ant["host_max"]
            ip_base_ant = m_ant["network"].split("/")[0]

    nombre_seguro = data.nombre.encode('latin1', errors='replace').decode('latin1')
    pdf = FPDF()
    pdf.add_page()

    if is_upgrade:
        pdf.set_font("Helvetica", style="B", size=16)
        pdf.set_text_color(3, 20, 74)
        pdf.cell(190, 10, txt="REPORTE DETALLADO DE CAMBIO (UPGRADE)", ln=1, align="C")
        
        pdf.set_font("Helvetica", size=10)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(190, 6, txt=f"Fecha de Emisión: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}", ln=1, align="C")
        pdf.ln(10)
        
        diff = m["hosts_net"] - ips_ant
        
        if mask_ant != m["prefix"]:
            movimiento = "Modificación de Máscara"
        elif ip_base_ant != m["network"].split("/")[0]:
            movimiento = "Modificación de IP"
        else:
            movimiento = "Mantenimiento"

        if diff > 0:
            impacto_txt = f"Incremento de {diff} hosts"
            pdf.set_fill_color(220, 252, 231)
            pdf.set_text_color(21, 128, 61)
        elif diff < 0:
            impacto_txt = f"Decremento de {abs(diff)} hosts"
            pdf.set_fill_color(254, 226, 226)
            pdf.set_text_color(185, 28, 28)
        else:
            impacto_txt = "Mantiene la misma capacidad"
            pdf.set_fill_color(241, 245, 249)
            pdf.set_text_color(51, 65, 85)

        pdf.set_font("Helvetica", style="B", size=11)
        pdf.cell(190, 8, txt=f" Sucursal: {nombre_seguro.upper()}  |  Movimiento: {movimiento}", border=1, ln=1, fill=True)
        
        pdf.set_text_color(51, 65, 85)
        pdf.set_font("Helvetica", size=10)
        
        # Estado Anterior
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Estado Anterior:", border="L")
        pdf.set_font("Helvetica", size=10)
        pdf.cell(145, 7, txt=f"Segmento con máscara /{mask_ant} y {ips_ant} hosts útiles", border="R", ln=1)
        
        # Estado Actual
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Estado Actual:", border="L")
        pdf.set_font("Helvetica", size=10)
        pdf.cell(145, 7, txt=f"Segmento {m['network']} con {m['hosts_net']} hosts útiles", border="R", ln=1)
        
        # Impacto Generado
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Impacto Generado:", border="L")
        pdf.set_font("Helvetica", size=10)
        pdf.set_text_color(3, 20, 74)
        pdf.cell(145, 7, txt=impacto_txt, border="R", ln=1)
        
        # Detalle extra
        pdf.set_text_color(51, 65, 85)
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Rango Anterior:", border="L")
        pdf.set_font("Helvetica", size=10)
        pdf.cell(145, 7, txt=f"IP Min: {host_min_ant} - IP Max: {host_max_ant}", border="R", ln=1)
        
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Rango Actual:", border="LB")
        pdf.set_font("Helvetica", size=10)
        pdf.cell(145, 7, txt=f"IP Min: {m['host_min']} - IP Max: {m['host_max']}", border="RB", ln=1)

        pdf.ln(10)
        pdf.set_font("Helvetica", style="I", size=10)
        pdf.cell(190, 10, txt="Documento de modificación generado de manera automática por el sistema IPAM.", ln=1, align="C")

    else:
        pdf.set_font("Helvetica", style="B", size=16)
        pdf.set_text_color(3, 20, 74)
        pdf.cell(190, 10, txt="SISTEMA IPAM - REPORTE DE DIRECCIONAMIENTO", ln=1, align="C")
        
        pdf.set_font("Helvetica", size=10)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(190, 6, txt=f"Fecha: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}", ln=1, align="C")
        pdf.ln(10)

        pdf.set_fill_color(219, 234, 254)
        pdf.set_text_color(29, 78, 216)
        pdf.set_font("Helvetica", style="B", size=11)
        pdf.cell(190, 8, txt=f" Sucursal: {nombre_seguro.upper()}  |  Movimiento: Asignación Inicial", border=1, ln=1, fill=True)

        pdf.set_text_color(51, 65, 85)
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Estado Anterior:", border="L")
        pdf.set_font("Helvetica", size=10)
        pdf.cell(145, 7, txt="Ninguno (Creación de nuevo segmento)", border="R", ln=1)
        
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Estado Actual:", border="L")
        pdf.set_font("Helvetica", size=10)
        pdf.cell(145, 7, txt=f"Segmento {m['network']} con {m['hosts_net']} hosts útiles", border="R", ln=1)
        
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Impacto Generado:", border="L")
        pdf.set_font("Helvetica", size=10)
        pdf.set_text_color(3, 20, 74)
        pdf.cell(145, 7, txt=f"Asignación inicial de {m['hosts_net']} hosts", border="R", ln=1)
        
        pdf.set_text_color(51, 65, 85)
        pdf.set_font("Helvetica", style="B", size=10)
        pdf.cell(45, 7, txt="  Rango Asignado:", border="LB")
        pdf.set_font("Helvetica", size=10)
        pdf.cell(145, 7, txt=f"IP Min: {m['host_min']} - IP Max: {m['host_max']}", border="RB", ln=1)

        pdf.ln(10)
        pdf.set_font("Helvetica", style="I", size=10)
        pdf.cell(190, 10, txt="Documento generado de manera automática por el sistema de redes.", ln=1, align="C")

    try:
        pdf_output = pdf.output(dest='S')
        pdf_bytes = pdf_output.encode('latin1', errors='replace') if isinstance(pdf_output, str) else bytes(pdf_output)
        return Response(content=pdf_bytes, media_type="application/pdf")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Fallo en FPDF: {str(e)}")

# =========================================================================
# ENDPOINTS PERSISTENTES DE AUDITORÍA (HISTORIAL DE CAMBIOS)
# =========================================================================

@router.post("/historial")
async def guardar_log_auditoria(payload: LogHistorialSchema):
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        await db.execute(
            "CREATE TABLE IF NOT EXISTS historial_cambios ("
            "id SERIAL PRIMARY KEY, "
            "fecha VARCHAR(50), "
            "sucursal VARCHAR(100), "
            "movimiento VARCHAR(50), "
            "segmento VARCHAR(100), "
            "hosts INT, "
            "detalle TEXT"
            ");"
        )
        fecha_actual = datetime.now().strftime("%d/%m/%Y, %H:%M:%S")
        await db.execute(
            "INSERT INTO historial_cambios (fecha, sucursal, movimiento, segmento, hosts, detalle) "
            "VALUES ($1, $2, $3, $4, $5, $6)",
            fecha_actual, payload.sucursal, payload.movimiento, payload.segmento, payload.hosts, payload.detalle
        )
        return {"status": "success", "message": "Log guardado exitosamente"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database insert log error: {str(e)}")

@router.get("/historial")
async def obtener_historial_completo():
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        rows = await db.fetch("SELECT fecha, sucursal, movimiento, segmento, hosts, detalle FROM historial_cambios ORDER BY id DESC;")
        return [
            {
                "fecha": r["fecha"],
                "sucursal": r["sucursal"],
                "movimiento": r["movimiento"],
                "segmento": r["segmento"],
                "hosts": r["hosts"],
                "detalle": r["detalle"]
            }
            for r in rows
        ]
    except Exception:
        return []

@router.get("/reporte-historial-pdf")
async def generar_pdf_global_auditoria():
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        rows = await db.fetch("SELECT fecha, sucursal, movimiento, segmento, hosts, detalle FROM historial_cambios ORDER BY id ASC;")
        
        pdf = FPDF()
        pdf.add_page()
        
        pdf.set_font("Helvetica", style="B", size=15)
        pdf.set_text_color(3, 20, 74)
        pdf.cell(190, 10, txt="PLUS INTERNET - CONTROL MASIVO DE AUDITORIA", ln=1, align="L")
        
        pdf.set_font("Helvetica", size=9)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(190, 5, txt="Sabana General de Variacion de Direccionamiento e Infraestructura IPAM", ln=1, align="L")
        pdf.ln(10)
        
        pdf.set_font("Helvetica", style="B", size=9)
        pdf.set_text_color(255, 255, 255)
        pdf.set_fill_color(15, 23, 42)
        
        pdf.cell(32, 8, "Fecha / Hora", border=1, fill=True)
        pdf.cell(28, 8, "Sucursal", border=1, fill=True)
        pdf.cell(30, 8, "Movimiento", border=1, fill=True)
        pdf.cell(32, 8, "Segmento / CIDR", border=1, fill=True)
        pdf.cell(18, 8, "Hosts", border=1, fill=True)
        pdf.cell(50, 8, "Detalle Tecnico", border=1, fill=True)
        pdf.ln()
        
        pdf.set_font("Helvetica", size=8)
        pdf.set_text_color(51, 65, 85)
        
        for r in rows:
            mov = r["movimiento"]
            seg = r["segmento"]
            if mov == 'Nueva IP Añadida':
                pdf.set_fill_color(240, 249, 255)
            elif mov == 'Modificación de Rango' or seg == 'Eliminado':
                pdf.set_fill_color(254, 242, 242)
            else:
                # Rewrite legacy strings to new format for display
                if mov == 'Crecimiento' or mov == 'Decremento':
                    mov = 'Modificación de Máscara'
                elif mov == 'Estable':
                    mov = 'Modificación de IP'

                # Modificación de IP, Máscara, Crecimiento, Decremento
                det = str(r["detalle"] or "")
                import re
                match = re.search(r"varió de (\d+) a (\d+)", det)
                diff = 0
                if match:
                    diff = int(match.group(2)) - int(match.group(1))
                elif mov == 'Crecimiento':
                    diff = 1
                elif mov == 'Decremento':
                    diff = -1
                
                if diff > 0:
                    pdf.set_fill_color(240, 253, 244)
                elif diff < 0:
                    pdf.set_fill_color(254, 242, 242)
                else:
                    pdf.set_fill_color(255, 255, 255)
                
            fecha_str = str(r["fecha"]).encode('latin1', 'replace').decode('latin1')
            suc_str = str(r["sucursal"]).encode('latin1', 'replace').decode('latin1')
            mov_str = str(mov).encode('latin1', 'replace').decode('latin1')
            seg_str = str(r["segmento"]).encode('latin1', 'replace').decode('latin1')
            
            det_raw = str(r["detalle"] or "")
            if len(det_raw) > 34:
                det_raw = det_raw[:31] + "..."
            det_str = det_raw.encode('latin1', 'replace').decode('latin1')
                
            pdf.cell(32, 7, fecha_str, border=1, fill=True)
            pdf.cell(28, 7, suc_str, border=1, fill=True)
            pdf.cell(30, 7, mov_str, border=1, fill=True)
            pdf.cell(32, 7, seg_str, border=1, fill=True)
            pdf.cell(18, 7, f"{r['hosts']:,}" if r["hosts"] else "0", border=1, fill=True, align="C")
            pdf.cell(50, 7, det_str, border=1, fill=True)
            pdf.ln()
            
        pdf_output = pdf.output(dest='S')
        pdf_bytes = pdf_output.encode('latin1', errors='replace') if isinstance(pdf_output, str) else bytes(pdf_output)
        return Response(content=pdf_bytes, media_type="application/pdf")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Fallo generando reporte consolidado: {str(e)}")

# =========================================================================
# NUEVO ENDPOINT: HISTORIAL FILTRADO POR SUCURSAL CON AUTO-WRAP (MULTI_CELL)
# =========================================================================

@router.get("/reporte-historial-sucursal-pdf/{nombre}")
async def generar_pdf_historial_sucursal(nombre: str):
    if db.pool is None:
        raise HTTPException(status_code=500, detail="Database not initialized")
    try:
        # Consulta filtrando por la sucursal exacta o sus rangos asociados
        rows = await db.fetch(
            "SELECT fecha, movimiento, segmento, hosts, detalle "
            "FROM historial_cambios "
            "WHERE sucursal = $1 OR sucursal LIKE $2 "
            "ORDER BY id DESC;", 
            nombre,
            f"{nombre} - Rango %"
        )
        
        import re
        
        pdf = FPDF()
        pdf.add_page()
        
        nombre_seguro = nombre.encode('latin1', 'replace').decode('latin1')
        
        # Título Ejecutivo
        pdf.set_font("Helvetica", style="B", size=16)
        pdf.set_text_color(3, 20, 74)
        pdf.cell(190, 10, txt=f"REPORTE DETALLADO DE CAMBIOS - SUCURSAL: {nombre_seguro.upper()}", ln=1, align="C")
        
        pdf.set_font("Helvetica", size=10)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(190, 6, txt=f"Generado: {datetime.now().strftime('%d/%m/%Y %H:%M:%S')}", ln=1, align="C")
        pdf.ln(10)
        
        if not rows:
            pdf.set_font("Helvetica", style="I", size=11)
            pdf.set_text_color(51, 65, 85)
            pdf.cell(190, 10, txt="No se encontraron registros de modificaciones para esta sucursal.", ln=1, align="C")
        else:
            for r in rows:
                fecha = str(r["fecha"]).encode('latin1', 'replace').decode('latin1')
                mov = str(r["movimiento"]).encode('latin1', 'replace').decode('latin1')
                seg = str(r["segmento"]).encode('latin1', 'replace').decode('latin1')
                # Fix duplicated mask like /25/25
                seg = re.sub(r'/(\d+)/\d+$', r'/\1', seg)
                det = str(r["detalle"] or "").encode('latin1', 'replace').decode('latin1')
                hosts = r["hosts"] if r["hosts"] else 0
                
                # Extraer información de anterior vs actual
                dato_anterior = "N/A"
                impacto_txt = "Sin impacto calculable"
                
                diff = 0
                if mov == 'Nueva IP Añadida':
                    dato_anterior = "Ninguno (Creación de nuevo segmento)"
                    impacto_txt = f"Asignación inicial de {hosts} hosts"
                elif mov == 'Modificación de Rango' or seg == 'Eliminado':
                    dato_anterior = "Rango Activo"
                    impacto_txt = "Eliminación permanente"
                    diff = -1
                else:
                    # Rewrite legacy strings to new format for display
                    if mov == 'Crecimiento' or mov == 'Decremento':
                        mov = 'Modificación de Máscara'
                    elif mov == 'Estable':
                        mov = 'Modificación de IP'
                    
                    # Intentar extraer de "varió de X a Y hosts útiles"
                    match = re.search(r"varió de (\d+) a (\d+)", det)
                    if match:
                        old_h = int(match.group(1))
                        new_h = int(match.group(2))
                        dato_anterior = f"Segmento con {old_h} hosts útiles"
                        diff = new_h - old_h
                        if diff > 0:
                            impacto_txt = f"Incremento de {diff} hosts"
                        elif diff < 0:
                            impacto_txt = f"Decremento de {abs(diff)} hosts"
                        else:
                            impacto_txt = "Mantiene la misma capacidad"
                    else:
                        dato_anterior = "Desconocido (Modificación manual)"
                        impacto_txt = "Cambio de configuración aplicado"

                # Pintar Bloque del Cambio
                if mov == 'Nueva IP Añadida':
                    pdf.set_fill_color(219, 234, 254)  # Azul muy claro
                    pdf.set_text_color(29, 78, 216)
                elif mov == 'Modificación de Rango' or seg == 'Eliminado':
                    pdf.set_fill_color(254, 226, 226)  # Rojo muy claro
                    pdf.set_text_color(185, 28, 28)
                else:
                    if diff > 0:
                        pdf.set_fill_color(220, 252, 231)
                        pdf.set_text_color(21, 128, 61)
                    elif diff < 0:
                        pdf.set_fill_color(254, 226, 226)
                        pdf.set_text_color(185, 28, 28)
                    else:
                        # Legacy Crecimiento/Decremento fallbacks just in case
                        if mov == 'Crecimiento':
                            pdf.set_fill_color(220, 252, 231)
                            pdf.set_text_color(21, 128, 61)
                        elif mov == 'Decremento':
                            pdf.set_fill_color(254, 226, 226)
                            pdf.set_text_color(185, 28, 28)
                        else:
                            pdf.set_fill_color(241, 245, 249)
                            pdf.set_text_color(51, 65, 85)

                pdf.set_font("Helvetica", style="B", size=11)
                pdf.cell(190, 8, txt=f" Fecha del Cambio: {fecha}  |  Movimiento: {mov}", border=1, ln=1, fill=True)
                
                pdf.set_text_color(51, 65, 85)
                pdf.set_font("Helvetica", size=10)
                
                # Fila: Dato Anterior
                pdf.set_font("Helvetica", style="B", size=10)
                pdf.cell(45, 7, txt="  Estado Anterior:", border="L")
                pdf.set_font("Helvetica", size=10)
                pdf.cell(145, 7, txt=dato_anterior, border="R", ln=1)
                
                # Fila: Dato Actual
                pdf.set_font("Helvetica", style="B", size=10)
                pdf.cell(45, 7, txt="  Estado Actual:", border="L")
                pdf.set_font("Helvetica", size=10)
                pdf.cell(145, 7, txt=f"Segmento {seg} con {hosts} hosts útiles", border="R", ln=1)
                
                # Fila: Impacto
                pdf.set_font("Helvetica", style="B", size=10)
                pdf.cell(45, 7, txt="  Impacto Generado:", border="L")
                pdf.set_font("Helvetica", size=10)
                pdf.set_text_color(3, 20, 74)
                pdf.cell(145, 7, txt=impacto_txt, border="R", ln=1)
                
                # Fila: Detalle
                pdf.set_text_color(51, 65, 85)
                pdf.set_font("Helvetica", style="B", size=10)
                pdf.cell(45, 7, txt="  Detalle Técnico:", border="LB")
                pdf.set_font("Helvetica", size=9)
                # Acortar un poco si es muy largo para que no rompa la celda simple, o usar multi_cell
                if len(det) > 85:
                    det = det[:82] + "..."
                pdf.cell(145, 7, txt=det, border="RB", ln=1)
                
                pdf.ln(5) # Espacio entre bloques
            
        pdf_output = pdf.output(dest='S')
        pdf_bytes = pdf_output.encode('latin1', errors='replace') if isinstance(pdf_output, str) else bytes(pdf_output)
        return Response(content=pdf_bytes, media_type="application/pdf")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generando reporte de sucursal: {str(e)}")