import React, { useState, useEffect } from 'react';
import { ipamService } from './ipamService';
import {
  ClipboardList, PlusCircle, ArrowUpCircle,
  RefreshCw, Trash2, Download, Eye, Compass,
  Building, Link2, History, TrendingUp, TrendingDown, Layers
} from 'lucide-react';
import logoPlus from '../../logo-plus.png';
import './Ipam.css';

const Ipam = () => {
  // ESTADOS GENERALES
  const [activeTab, setActiveTab] = useState('inventory');
  const [inventory, setInventory] = useState([]);
  const [totalIps, setTotalIps] = useState(0);
  const [loadingInv, setLoadingInv] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  // LOG HISTÓRICO DE AUDITORÍA
  const [historyLog, setHistoryLog] = useState([]);
  const [selectedHistorySede, setSelectedHistorySede] = useState(null);

  // PESTAÑA 1: CREAR SUCURSAL
  const [soloNombreAgencia, setSoloNombreAgencia] = useState('');
  const [baseBranches, setBaseBranches] = useState([]);

  // PESTAÑA 2: ASIGNAR MULTI-IP
  const [regAgencia, setRegAgencia] = useState('');
  const [regIp, setRegIp] = useState('');
  const [regMask, setRegMask] = useState('');
  const [calcData, setCalcData] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // PESTAÑA 3: MODIFICACIONES
  const [selectedSede, setSelectedSede] = useState('');
  const [modBaseBranch, setModBaseBranch] = useState('');
  const [sedeDetails, setSedeDetails] = useState(null);
  const [modType, setModType] = useState('mask');
  const [nuevaMask, setNuevaMask] = useState('');
  const [nuevaIp, setNuevaIp] = useState('');
  const [compAnt, setCompAnt] = useState(null);
  const [compNue, setCompNue] = useState(null);
  const [tipoVariacion, setTipoVariacion] = useState('');
  const [upgradeGuardado, setUpgradeGuardado] = useState(false);

  // CONTROL DE MODALS
  const [viewSedeData, setViewSedeData] = useState(null);
  const [viewMultiIpsSede, setViewMultiIpsSede] = useState(null);

  const handleCancelUpgrade = () => {
    setCompAnt(null);
    setCompNue(null);
    setNuevaMask('');
    setNuevaIp('');
    setTipoVariacion('');
    setUpgradeGuardado(false);
  };

  const loadInventory = async () => {
    setLoadingInv(true);
    try {
      const data = await ipamService.getInventario();
      setInventory(data || []);

      if (data && data.length > 0) {
        if (!selectedSede) setSelectedSede(data[0].nombre);

        // Extraer nombres únicos para los selectores base
        const nombresUnicos = [...new Set(data.map(item => item.nombre.split(' - Rango')[0].trim()))];
        setBaseBranches(nombresUnicos);

        let ipSum = 0;
        const promises = data.map(item => {
          if (item.ip_cidr && item.ip_cidr !== "0.0.0.0/32") {
            return ipamService.calcular({ nombre: item.nombre, ip_cidr: item.ip_cidr })
              .then(res => { if (res) ipSum += res.hosts_net; })
              .catch(() => { });
          }
          return Promise.resolve();
        });
        await Promise.all(promises);
        setTotalIps(ipSum);
      } else {
        setTotalIps(0);
        setBaseBranches([]);
      }
    } catch (error) {
      showStatus("No se pudo cargar el inventario corporativo.", "error");
    } finally {
      setLoadingInv(false);
    }
  };

  const fetchHistory = async () => {
    try {
      const data = await ipamService.getHistorial();
      setHistoryLog(data || []);
    } catch (error) {
      console.error("Error al cargar historial:", error);
    }
  };

  useEffect(() => {
    loadInventory();
    fetchHistory();
  }, []);

  useEffect(() => {
    if (selectedSede && inventory.length > 0) {
      const match = inventory.find(n => n.nombre === selectedSede);
      if (match && match.ip_cidr && match.ip_cidr !== "0.0.0.0/32") {
        ipamService.calcular({ nombre: match.nombre, ip_cidr: match.ip_cidr })
          .then(res => setSedeDetails(res))
          .catch(() => setSedeDetails(null));
      } else {
        setSedeDetails(null);
      }
    } else {
      setSedeDetails(null);
    }
  }, [selectedSede, inventory]);

  const showStatus = (text, type = 'success') => {
    setStatusMsg({ text, type });
    setTimeout(() => { setStatusMsg(null); }, 5000);
  };

  // AGRUPACIÓN INTELIGENTE PARA EL INVENTARIO GLOBAL
  const getAggroupedInventory = () => {
    return inventory.reduce((acc, current) => {
      const nombreBase = current.nombre.split(' - Rango')[0].trim();
      if (!acc[nombreBase]) {
        acc[nombreBase] = {
          nombre: nombreBase,
          rangos: []
        };
      }
      if (current.ip_cidr !== "0.0.0.0/32") {
        acc[nombreBase].rangos.push({
          nombreCompleto: current.nombre,
          ip_cidr: current.ip_cidr
        });
      }
      return acc;
    }, {});
  };

  const getLogsForBaseSede = (baseSedeName) => {
    return historyLog.filter(log => {
      const logBase = log.sucursal.split(' - Rango')[0].trim();
      return logBase.toLowerCase() === baseSedeName.toLowerCase();
    });
  };

  // FASE 1: CREAR SUCURSAL SOLO
  const handleCreateBranchOnly = async (e) => {
    e.preventDefault();
    const nombreLimpio = soloNombreAgencia.trim();
    if (!nombreLimpio) {
      showStatus("Por favor ingrese un nombre de sucursal.", "error");
      return;
    }

    if (baseBranches.some(b => b.toLowerCase() === nombreLimpio.toLowerCase())) {
      showStatus(`La sucursal "${nombreLimpio}" ya existe.`, "error");
      return;
    }

    try {
      await ipamService.registrar({ nombre: `${nombreLimpio} - Rango 1`, ip_cidr: "0.0.0.0/32" });
      showStatus(`¡Sucursal "${nombreLimpio}" inicializada con éxito!`);
      setSoloNombreAgencia('');
      await loadInventory();
      setActiveTab('provision');
    } catch (error) {
      showStatus("Error al crear la sucursal.", "error");
    }
  };

  // FASE 2: CALCULAR MÉTRICAS
  const handleCalculate = async (e) => {
    e.preventDefault();
    if (!regAgencia || !regIp || !regMask) {
      showStatus("Por favor complete todos los campos.", "error");
      return;
    }
    const cleanMask = regMask.replace('/', '').trim();
    const cidr = `${regIp.trim()}/${cleanMask}`;
    try {
      const res = await ipamService.calcular({ nombre: regAgencia, ip_cidr: cidr });
      setCalcData(res);
      setSaveSuccess(false);
      showStatus("Métricas calculadas para el nuevo segmento.");
    } catch (error) {
      showStatus("Error al calcular. Revise el formato.", "error");
      setCalcData(null);
    }
  };

  // FASE 2: ASIGNAR IP ACUMULATIVA (CORREGIDA CON INDEXACIÓN DINÁMICA DE MENSAJE)
  const handleAcceptReg = async () => {
    if (!calcData) return;

    const cleanMask = regMask.replace('/', '').trim();
    const cidr = `${regIp.trim()}/${cleanMask}`;

    if (inventory.some(item => item.ip_cidr.split('/')[0] === calcData.network && item.ip_cidr !== "0.0.0.0/32")) {
      showStatus(`Error de Colisión: El segmento ${calcData.network} ya está en uso.`, "error");
      return;
    }

    try {
      const rangosExistentes = inventory.filter(item => item.nombre.split(' - Rango')[0].trim() === regAgencia.trim());
      let nombreDestino = `${regAgencia} - Rango 1`;

      if (rangosExistentes.length === 1 && rangosExistentes[0].ip_cidr === "0.0.0.0/32") {
        nombreDestino = rangosExistentes[0].nombre;
      } else {
        const numerosDeRango = rangosExistentes.map(item => {
          const partes = item.nombre.split(' - Rango ');
          return partes.length > 1 ? parseInt(partes[1], 10) : 1;
        });
        const maxRango = Math.max(...numerosDeRango, 0);
        nombreDestino = `${regAgencia} - Rango ${maxRango + 1}`;
      }

      await ipamService.registrar({ nombre: nombreDestino, ip_cidr: cidr });

      const nuevoLog = {
        fecha: new Date().toLocaleString(),
        sucursal: nombreDestino,
        movimiento: 'Nueva IP Añadida',
        segmento: cidr,
        hosts: calcData.hosts_net,
        detalle: `Se anexó un nuevo segmento independiente (${nombreDestino}) de forma limpia.`
      };

      try {
        await ipamService.guardarHistorial(nuevoLog);
      } catch (err) {
        console.error("Error al guardar log de auditoria:", err);
      }
      await fetchHistory();

      const rangoAmigable = nombreDestino.includes(' - Rango ') ? 'Rango ' + nombreDestino.split(' - Rango ')[1] : nombreDestino;
      showStatus(`¡Segmento indexado exitosamente como ${rangoAmigable}!`);

      setSaveSuccess(true);
      setRegIp('');
      setRegMask('');
      setCalcData(null);
      loadInventory();
    } catch (error) {
      showStatus("Error al registrar el segmento de red.", "error");
    }
  };

  const handleCancelReg = () => {
    setCalcData(null);
    setSaveSuccess(false);
    setRegAgencia('');
    setRegIp('');
    setRegMask('');
  };

  const handleDownloadRegPdf = async () => {
    if (!calcData) return;
    try {
      const cleanMask = regMask.replace('/', '').trim();
      const cidr = `${regIp.trim()}/${cleanMask}`;
      const rawData = await ipamService.generarPdfBlob({ nombre: regAgencia, ip_cidr: cidr });

      const blob = new Blob([rawData], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Reporte_${regAgencia.replace(/\s+/g, '_')}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      showStatus("Error al descargar el PDF.", "error");
    }
  };

  const handleOpenVisualizer = async (nombreCompleto) => {
    try {
      const match = inventory.find(n => n.nombre === nombreCompleto);
      if (match) {
        const res = await ipamService.calcular({ nombre: match.nombre, ip_cidr: match.ip_cidr });
        setViewSedeData({ nombre: match.nombre, ...res });
      }
    } catch (error) {
      showStatus("Error al abrir la ficha técnica.", "error");
    }
  };

  const handleDeleteSubRango = async (nombreCompleto) => {
    if (window.confirm(`¿Está seguro de eliminar permanentemente el sub-rango "${nombreCompleto}"?`)) {
      try {
        await ipamService.eliminar(nombreCompleto);
        showStatus(`Segmento eliminado con éxito.`);

        const logEliminacion = {
          fecha: new Date().toLocaleString(),
          sucursal: nombreCompleto,
          movimiento: 'Modificación de Rango',
          segmento: 'Eliminado',
          hosts: 0,
          detalle: `Se eliminó permanentemente el rango de la sucursal.`
        };
        try {
          await ipamService.guardarHistorial(logEliminacion);
        } catch (e) { }
        await fetchHistory();

        setViewMultiIpsSede(null);
        await loadInventory();
      } catch (error) {
        showStatus("Error al eliminar.", "error");
      }
    }
  };

  const handleDeleteSucursalBase = async (nombreBase) => {
    if (window.confirm(`ATENCIÓN: ¿Está seguro de eliminar permanentemente TODA la sucursal "${nombreBase}" y TODOS sus rangos asociados? Esta acción no se puede deshacer.`)) {
      try {
        await ipamService.eliminarRama(nombreBase);
        showStatus(`Sucursal eliminada con éxito.`);

        const logEliminacion = {
          fecha: new Date().toLocaleString(),
          sucursal: nombreBase,
          movimiento: 'Modificación de Rango',
          segmento: 'Eliminado',
          hosts: 0,
          detalle: `Se eliminó permanentemente la sucursal base y todos sus rangos asociados.`
        };
        try {
          await ipamService.guardarHistorial(logEliminacion);
        } catch (e) { }
        await fetchHistory();

        await loadInventory();
      } catch (error) {
        showStatus("Error al eliminar sucursal completa.", "error");
      }
    }
  };

  // FASE 3: EVALUAR MODIFICACIONES
  const handleEvaluateUpgrade = async (e) => {
    e.preventDefault();
    if (!selectedSede) { showStatus("Seleccione un segmento válido.", "error"); return; }
    const match = inventory.find(n => n.nombre === selectedSede);
    if (!match) return;

    let cidrNueva = "";
    if (modType === 'mask') {
      if (!nuevaMask) { showStatus("Ingrese la nueva máscara.", "error"); return; }
      const ipBase = match.ip_cidr.split('/')[0];
      cidrNueva = `${ipBase}/${nuevaMask.replace('/', '').trim()}`;
    } else {
      if (!nuevaIp) { showStatus("Ingrese la nueva dirección IP.", "error"); return; }
      cidrNueva = `${nuevaIp.trim()}/${match.ip_cidr.split('/')[1]}`;
    }

    try {
      const resAnt = await ipamService.calcular({ nombre: selectedSede, ip_cidr: match.ip_cidr });
      const resNue = await ipamService.calcular({ nombre: selectedSede, ip_cidr: cidrNueva });

      setCompAnt(resAnt);
      setCompNue(resNue);

      if (modType === 'mask') {
        setTipoVariacion('Modificación de Máscara');
      } else {
        setTipoVariacion('Modificación de IP');
      }

      setUpgradeGuardado(false);
      showStatus("Impacto calculado estructuralmente.");
    } catch (error) {
      showStatus("Error al evaluar el segmento.", "error");
    }
  };

  const handleAcceptUpgrade = async () => {
    if (!compNue || !compAnt) return;
    try {
      const nuevoCidr = compNue.network;
      await ipamService.registrar({ nombre: selectedSede, ip_cidr: nuevoCidr });

      const logVariacion = {
        fecha: new Date().toLocaleString(),
        sucursal: selectedSede,
        movimiento: tipoVariacion,
        segmento: nuevoCidr,
        hosts: compNue.hosts_net,
        detalle: `Modificación de subred. El sub-rango varió de ${compAnt.hosts_net} a ${compNue.hosts_net} hosts útiles.`
      };

      try {
        await ipamService.guardarHistorial(logVariacion);
      } catch (err) {
        console.error("Error al guardar log de upgrade:", err);
      }
      await fetchHistory();

      showStatus(`¡Historial actualizado! Variación de ${tipoVariacion} registrada.`);
      setUpgradeGuardado(true);
      loadInventory();
    } catch (error) {
      showStatus("Error al guardar la modificación.", "error");
    }
  };

  const handleDownloadUpgradePdf = async () => {
    if (!compNue) return;
    try {
      const nuevoCidr = compNue.network;
      const oldCidr = compAnt.network + "/" + compAnt.prefix;
      const rawData = await ipamService.generarPdfBlob({ nombre: selectedSede, ip_cidr: nuevoCidr, old_ip_cidr: oldCidr });

      const blob = new Blob([rawData], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Upgrade_${selectedSede.replace(/\s+/g, '_')}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      showStatus("Error al descargar el PDF de upgrade.", "error");
    }
  };

  const handleDownloadHistoryPdf = async () => {
    try {
      const rawData = await ipamService.descargarReporteHistorialPdf();

      const blob = new Blob([rawData], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Reporte_Historial_Auditoria.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      showStatus("Error al descargar el PDF de historial.", "error");
    }
  };

  // NUEVO: Descarga del PDF de Historial por Sucursal Seleccionada
  const handleDownloadSucursalHistoryPdf = async (nombreSucursal) => {
    try {
      const rawData = await ipamService.descargarReporteHistorialSucursalPdf(nombreSucursal);
      const blob = new Blob([rawData], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Historial_${nombreSucursal.replace(/\s+/g, '_')}.pdf`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      showStatus("Error al descargar el PDF de la sucursal.", "error");
    }
  };

  const aggroupedInventory = getAggroupedInventory();

  // Ramas para el historial (incluye eliminadas)
  const historyBranches = [...new Set([
    ...baseBranches,
    ...historyLog.map(log => log.sucursal.split(' - Rango')[0].trim())
  ])].sort();

  return (
    <div className="ipam-container" style={{ backgroundColor: '#f4f6fc', padding: '2rem', minHeight: '100vh' }}>

      {/* CABECERA */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '2rem', borderBottom: '2px solid #e2e8f0', paddingBottom: '1.5rem' }}>
        <img src={logoPlus} alt="Logo PLUS" style={{ height: '50px', width: 'auto', objectFit: 'contain' }} />
        <div>
          <h1 style={{ color: '#03144a', fontSize: '2.4rem', fontWeight: 800, margin: 0 }}>Panel de Control PLUS</h1>
          <p style={{ color: '#64748b', fontSize: '1rem', margin: '4px 0 0 0' }}>Módulo de Gestión de Direccionamiento de Red — PLUS Internet</p>
        </div>
      </div>

      {statusMsg && (
        <div style={{ padding: '1rem', borderRadius: '6px', marginBottom: '1.5rem', fontWeight: 500, backgroundColor: statusMsg.type === 'success' ? '#dcfce7' : '#fee2e2', color: statusMsg.type === 'success' ? '#15803d' : '#b91c1c' }}>
          {statusMsg.text}
        </div>
      )}

      {/* MENÚ DE PESTAÑAS */}
      <div style={{ display: 'flex', gap: '0.2rem', marginBottom: '2rem', borderBottom: '2px solid #cbd5e1', flexWrap: 'wrap' }}>
        <button onClick={() => setActiveTab('inventory')} style={{ cursor: 'pointer', padding: '0.75rem 1.2rem', fontSize: '1rem', fontWeight: 600, border: 'none', background: 'none', color: activeTab === 'inventory' ? '#0056ff' : '#64748b', borderBottom: activeTab === 'inventory' ? '3px solid #0056ff' : 'none' }}>
          <ClipboardList size={18} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> Inventario Global
        </button>
        <button onClick={() => setActiveTab('create-branch')} style={{ cursor: 'pointer', padding: '0.75rem 1.2rem', fontSize: '1rem', fontWeight: 600, border: 'none', background: 'none', color: activeTab === 'create-branch' ? '#0056ff' : '#64748b', borderBottom: activeTab === 'create-branch' ? '3px solid #0056ff' : 'none' }}>
          <Building size={18} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> 1. Crear Sucursal
        </button>
        <button onClick={() => setActiveTab('provision')} style={{ cursor: 'pointer', padding: '0.75rem 1.2rem', fontSize: '1rem', fontWeight: 600, border: 'none', background: 'none', color: activeTab === 'provision' ? '#0056ff' : '#64748b', borderBottom: activeTab === 'provision' ? '3px solid #0056ff' : 'none' }}>
          <Link2 size={18} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> 2. Asignar IP / Máscara
        </button>
        <button onClick={() => { setActiveTab('upgrade'); setModBaseBranch(''); setSelectedSede(''); handleCancelUpgrade(); }} style={{ cursor: 'pointer', padding: '0.75rem 1.2rem', fontSize: '1rem', fontWeight: 600, border: 'none', background: 'none', color: activeTab === 'upgrade' ? '#0056ff' : '#64748b', borderBottom: activeTab === 'upgrade' ? '3px solid #0056ff' : 'none' }}>
          <ArrowUpCircle size={18} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> 3. Upgrade / Modificación
        </button>
        <button onClick={() => { setActiveTab('history-logs'); setSelectedHistorySede(null); }} style={{ cursor: 'pointer', padding: '0.75rem 1.2rem', fontSize: '1rem', fontWeight: 600, border: 'none', background: 'none', color: activeTab === 'history-logs' ? '#10b981' : '#64748b', borderBottom: activeTab === 'history-logs' ? '3px solid #10b981' : 'none' }}>
          <History size={18} style={{ marginRight: '6px', verticalAlign: 'middle' }} /> 4. Historial de Cambios
        </button>
      </div>

      {/* PESTAÑA: INVENTARIO GLOBAL */}
      {activeTab === 'inventory' && (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '2rem', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px rgba(0,0,0,0.05)' }}>
          <div style={{ display: 'flex', gap: '1.5rem', marginBottom: '2rem' }}>
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.25rem', flex: 1 }}>
              <span style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600 }}>SUCURSALES REGISTRADAS</span>
              <h3 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', color: '#03144a' }}>{Object.keys(aggroupedInventory).length} Sedes</h3>
            </div>
            <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', padding: '1.25rem', flex: 1 }}>
              <span style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600 }}>IPS ASIGNADAS EN TODA LA RED</span>
              <h3 style={{ margin: '4px 0 0 0', fontSize: '1.5rem', color: '#03144a' }}>{totalIps.toLocaleString()} Direcciones</h3>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h3 style={{ color: '#03144a', margin: 0 }}>Planilla General de Infraestructura Agrupada — PLUS</h3>
            <button onClick={loadInventory} style={{ cursor: 'pointer', padding: '0.4rem 0.8rem', backgroundColor: '#e2e8f0', border: 'none', borderRadius: '6px' }}><RefreshCw size={14} /> Actualizar</button>
          </div>

          <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ backgroundColor: '#03144a', color: '#ffffff' }}>
                  <th style={{ padding: '1rem' }}>Agencia / Sucursal</th>
                  <th style={{ padding: '1rem' }}>Segmentos Indexados</th>
                  <th style={{ padding: '1rem', textAlign: 'center' }}>Direccionamiento IP</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(aggroupedInventory).length === 0 ? (
                  <tr><td colSpan="3" style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>No hay registros.</td></tr>
                ) : (
                  Object.values(aggroupedInventory).map((sede, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid #edf2f7' }}>
                      <td style={{ padding: '1rem', fontWeight: 700, color: '#03144a', fontSize: '1.1rem' }}>{sede.nombre}</td>
                      <td style={{ padding: '1rem', color: '#475569', fontWeight: 600 }}>
                        <span style={{ background: '#f1f5f9', padding: '0.2rem 0.6rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}>
                          {sede.rangos.length} {sede.rangos.length === 1 ? 'Rango' : 'Rangos'}
                        </span>
                      </td>
                      <td style={{ padding: '1rem', textAlign: 'center' }}>
                        {sede.rangos.length === 0 ? (
                          <span style={{ color: '#94a3b8', fontWeight: 600, fontSize: '0.9rem' }}>Sin Red Asignada</span>
                        ) : (
                          <button
                            onClick={() => setViewMultiIpsSede(sede)}
                            style={{ padding: '0.45rem 1.2rem', background: '#0056ff', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: '0 2px 4px rgba(0,86,255,0.2)' }}
                          >
                            <Layers size={14} /> Ver IPs Asignadas ({sede.rangos.length})
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteSucursalBase(sede.nombre)}
                          style={{ padding: '0.45rem 1rem', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: '0 2px 4px rgba(239,68,68,0.2)', marginLeft: '10px' }}
                          title="Eliminar Sucursal Completa"
                        >
                          <Trash2 size={14} /> Eliminar Sucursal
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL INTERACTIVO: VISOR DE IPS */}
      {viewMultiIpsSede && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999 }}>
          <div style={{ width: '100%', maxWidth: '650px', backgroundColor: '#ffffff', borderRadius: '12px', padding: '2rem', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <h3 style={{ color: '#03144a', borderBottom: '2px solid #e2e8f0', paddingBottom: '0.75rem', margin: '0 0 1.5rem 0', fontSize: '1.3rem' }}>
              Direccionamiento Completo: <span style={{ color: '#0056ff' }}>{viewMultiIpsSede.nombre}</span>
            </h3>

            <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', marginBottom: '1.5rem', maxHeight: '300px', overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                    <th style={{ padding: '0.75rem', color: '#475569' }}>Identificador</th>
                    <th style={{ padding: '0.75rem', color: '#475569' }}>Rango CIDR</th>
                    <th style={{ padding: '0.75rem', textAlign: 'center', color: '#475569' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {viewMultiIpsSede.rangos.map((rango, rIdx) => (
                    <tr key={rIdx} style={{ borderBottom: '1px solid #edf2f7' }}>
                      <td style={{ padding: '0.75rem', fontWeight: 600, color: '#334155' }}>
                        {rango.nombreCompleto.includes(' - Rango ')
                          ? 'Rango ' + rango.nombreCompleto.split(' - Rango ')[1]
                          : `Rango ${rIdx + 1}`}
                      </td>
                      <td style={{ padding: '0.75rem', fontFamily: 'monospace', color: '#0056ff', fontWeight: 700, fontSize: '0.95rem' }}>{rango.ip_cidr}</td>
                      <td style={{ padding: '0.75rem', textAlign: 'center', display: 'flex', gap: '6px', justifyContent: 'center' }}>
                        <button onClick={() => handleOpenVisualizer(rango.nombreCompleto)} style={{ padding: '0.3rem 0.6rem', background: '#e2e8f0', color: '#0f172a', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 600, fontSize: '0.8rem' }}>Métricas</button>
                        <button onClick={() => handleDeleteSubRango(rango.nombreCompleto)} style={{ padding: '0.3rem 0.6rem', background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 600, fontSize: '0.8rem' }}><Trash2 size={12} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button onClick={() => setViewMultiIpsSede(null)} style={{ background: '#334155', color: '#fff', border: 'none', padding: '0.6rem 1.5rem', borderRadius: '6px', cursor: 'pointer', width: '100%', fontWeight: 600 }}>Cerrar Visor de Red</button>
          </div>
        </div>
      )}

      {/* MODAL SECUNDARIO: FICHA TÉCNICA */}
      {viewSedeData && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000 }}>
          <div style={{ width: '100%', maxWidth: '450px', backgroundColor: '#ffffff', borderRadius: '12px', padding: '2rem', boxShadow: '0 20px 25px rgba(0,0,0,0.15)' }}>
            <h4 style={{ color: '#03144a', borderBottom: '2px solid #e2e8f0', paddingBottom: '0.5rem', margin: '0 0 1.5rem 0' }}>Análisis Lógico: {viewSedeData.nombre.includes(' - Rango ') ? 'Rango ' + viewSedeData.nombre.split(' - Rango ')[1] : viewSedeData.nombre}</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
              <div style={{ background: '#f8fafc', padding: '0.6rem 1rem', borderRadius: '6px' }}><span style={{ fontSize: '0.8rem', color: '#64748b' }}>Segmento Network</span><div style={{ fontWeight: 700 }}>{viewSedeData.network}</div></div>
              <div style={{ background: '#f8fafc', padding: '0.6rem 1rem', borderRadius: '6px' }}><span style={{ fontSize: '0.8rem', color: '#64748b' }}>Máscara Subred</span><div style={{ fontWeight: 700 }}>{viewSedeData.netmask}</div></div>
              <div style={{ background: '#f8fafc', padding: '0.6rem 1rem', borderRadius: '6px' }}><span style={{ fontSize: '0.8rem', color: '#64748b' }}>IP Inicial Útil</span><div style={{ fontWeight: 700, color: '#0056ff' }}>{viewSedeData.host_min}</div></div>
              <div style={{ background: '#f8fafc', padding: '0.6rem 1rem', borderRadius: '6px' }}><span style={{ fontSize: '0.8rem', color: '#64748b' }}>IP Final Útil</span><div style={{ fontWeight: 700, color: '#0056ff' }}>{viewSedeData.host_max}</div></div>
              <div style={{ background: '#f8fafc', padding: '0.6rem 1rem', borderRadius: '6px' }}><span style={{ fontSize: '0.8rem', color: '#64748b' }}>Hosts Utilizables</span><div style={{ fontWeight: 700, color: '#10b981' }}>{viewSedeData.hosts_net}</div></div>
            </div>
            <button onClick={() => setViewSedeData(null)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '6px', cursor: 'pointer', fontWeight: 600, width: '100%' }}>Volver al Visor</button>
          </div>
        </div>
      )}

      {/* PESTAÑA 1: CREAR SUCURSAL */}
      {activeTab === 'create-branch' && (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '2rem', border: '1px solid #e2e8f0' }}>
          <h3 style={{ color: '#03144a', margin: '0 0 1.5rem 0' }}>Creación Unificada de Sucursal</h3>
          <form onSubmit={handleCreateBranchOnly} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>Nombre de la Sucursal Base</label>
              <input type="text" value={soloNombreAgencia} onChange={e => setSoloNombreAgencia(e.target.value)} placeholder="Ej. Agencia Otavalo" style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} />
            </div>
            <button type="submit" style={{ padding: '0.7rem 2rem', background: '#03144a', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>Crear Sucursal</button>
          </form>
        </div>
      )}

      {/* PESTAÑA 2: ASIGNAR IP / MÁSCARA */}
      {activeTab === 'provision' && (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '2rem', border: '1px solid #e2e8f0' }}>
          <h3 style={{ color: '#03144a', margin: '0 0 1.5rem 0' }}>Asignación e Indexación de Rangos de Red Adicionales</h3>
          <form onSubmit={handleCalculate} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>Seleccionar Sucursal Corporativa</label>
              <select value={regAgencia} onChange={e => { setRegAgencia(e.target.value); setCalcData(null); }} style={{ width: '100%', padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#fff' }}>
                <option value="">-- Seleccionar --</option>
                {baseBranches.map((nombreBase, idx) => <option key={idx} value={nombreBase}>{nombreBase}</option>)}
              </select>
            </div>
            <div style={{ flex: 1 }}><label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>IP Base para este Rango</label><input type="text" value={regIp} onChange={e => setRegIp(e.target.value)} placeholder="Ej. 192.168.10.0" style={{ width: '100%', padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} /></div>
            <div style={{ flex: 1 }}><label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>Máscara</label><input type="text" value={regMask} onChange={e => setRegMask(e.target.value)} placeholder="Ej. 24" style={{ width: '100%', padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} /></div>
            <button type="submit" style={{ padding: '0.65rem 1.5rem', background: '#0056ff', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>🚀 CALCULAR</button>
          </form>

          {calcData && (
            <div style={{ marginTop: '2rem', background: '#f8fafc', padding: '1.5rem', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
              <h4 style={{ color: '#0056ff', margin: '0 0 1rem 0' }}>Matriz Desglosada para el nuevo Rango</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ background: '#fff', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}><div style={{ fontSize: '0.8rem', color: '#64748b' }}>Network</div><div style={{ color: '#03144a', fontWeight: 700 }}>{calcData.network}</div></div>
                <div style={{ background: '#fff', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}><div style={{ fontSize: '0.8rem', color: '#64748b' }}>Netmask</div><div style={{ color: '#03144a', fontWeight: 700 }}>{calcData.netmask}</div></div>
                <div style={{ background: '#fff', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}><div style={{ fontSize: '0.8rem', color: '#64748b' }}>IP Inicial</div><div style={{ color: '#0056ff', fontWeight: 700 }}>{calcData.host_min}</div></div>
                <div style={{ background: '#fff', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}><div style={{ fontSize: '0.8rem', color: '#64748b' }}>IP Final</div><div style={{ color: '#0056ff', fontWeight: 700 }}>{calcData.host_max}</div></div>
                <div style={{ background: '#fff', padding: '0.75rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}><div style={{ fontSize: '0.8rem', color: '#64748b' }}>Hosts Útiles</div><div style={{ color: '#10b981', fontWeight: 700 }}>{calcData.hosts_net}</div></div>
              </div>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <button onClick={handleAcceptReg} disabled={saveSuccess} style={{ padding: '0.6rem 1.2rem', background: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>Aceptar e Indexar Rango</button>
                {saveSuccess && <button onClick={handleDownloadRegPdf} style={{ padding: '0.6rem 1.2rem', background: '#0056ff', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>Descargar PDF</button>}
                <button onClick={handleCancelReg} style={{ padding: '0.6rem 1.2rem', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>Cancelar</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA 3: UPGRADE / MODIFICACIÓN */}
      {activeTab === 'upgrade' && (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '2rem', border: '1px solid #e2e8f0' }}>
          <h3 style={{ color: '#03144a', margin: '0 0 1.5rem 0' }}>Mantenimiento y Reestructuración de Sub-Rangos Activos</h3>

          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
            <button type="button" onClick={() => { setModType('mask'); handleCancelUpgrade(); }} style={{ flex: 1, padding: '0.6rem', fontWeight: 600, borderRadius: '6px', cursor: 'pointer', backgroundColor: modType === 'mask' ? '#0056ff' : '#ffffff', color: modType === 'mask' ? '#ffffff' : '#64748b', border: '1px solid #cbd5e1' }}>Cambiar Máscara</button>
            <button type="button" onClick={() => { setModType('ip'); handleCancelUpgrade(); }} style={{ flex: 1, padding: '0.6rem', fontWeight: 600, borderRadius: '6px', cursor: 'pointer', backgroundColor: modType === 'ip' ? '#0056ff' : '#ffffff', color: modType === 'ip' ? '#ffffff' : '#64748b', border: '1px solid #cbd5e1' }}>Cambiar IP Base</button>
          </div>

          <form onSubmit={handleEvaluateUpgrade} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', marginBottom: '1.5rem' }}>
            <div style={{ flex: 2, display: 'flex', gap: '1rem' }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>1. Seleccionar Sucursal</label>
                <select
                  value={modBaseBranch}
                  onChange={e => {
                    setModBaseBranch(e.target.value);
                    setSelectedSede('');
                    handleCancelUpgrade();
                  }}
                  style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#fff' }}
                >
                  <option value="">-- Seleccionar Sucursal --</option>
                  {baseBranches.map((branch, idx) => <option key={idx} value={branch}>{branch}</option>)}
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>2. Seleccionar Rango a Modificar</label>
                <select
                  value={selectedSede}
                  onChange={e => {
                    setSelectedSede(e.target.value);
                    handleCancelUpgrade();
                  }}
                  disabled={!modBaseBranch}
                  style={{ width: '100%', padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#fff' }}
                >
                  <option value="">-- Seleccione Rango --</option>
                  {inventory
                    .filter(item => {
                      const itemBaseName = item.nombre.split(' - Rango')[0].trim();
                      return itemBaseName.toLowerCase() === modBaseBranch.toLowerCase() && item.ip_cidr !== "0.0.0.0/32";
                    })
                    .map((row, idx) => {
                      const rangoText = row.nombre.includes(' - Rango ')
                        ? 'Rango ' + row.nombre.split(' - Rango ')[1]
                        : row.nombre;
                      return (
                        <option key={idx} value={row.nombre}>{rangoText} ({row.ip_cidr})</option>
                      );
                    })}
                </select>
              </div>
            </div>
            {modType === 'mask' ? (
              <div style={{ flex: 1 }}><label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>Nueva Máscara</label><input type="text" value={nuevaMask} onChange={e => setNuevaMask(e.target.value)} placeholder="Ej. 24" style={{ width: '100%', padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} /></div>
            ) : (
              <div style={{ flex: 1 }}><label style={{ display: 'block', fontSize: '0.85rem', color: '#03144a', fontWeight: 600, marginBottom: '6px' }}>Nueva Dirección IP</label><input type="text" value={nuevaIp} onChange={e => setNuevaIp(e.target.value)} placeholder="Ej. 172.17.10.0" style={{ width: '100%', padding: '0.6rem', border: '1px solid #cbd5e1', borderRadius: '6px' }} /></div>
            )}
            <button type="submit" style={{ padding: '0.65rem 1.5rem', background: '#0056ff', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>⚡ EVALUAR</button>
          </form>

          {sedeDetails && !compAnt && (
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1.5rem', marginTop: '1.5rem' }}>
              <div style={{ color: '#0056ff', fontWeight: 700, fontSize: '1.1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Compass size={20} /> <span>Estado Físico Actual de la Red</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div style={{ color: '#475569', fontWeight: 600 }}>Segmento Network: <span style={{ color: '#03144a', fontWeight: 700, fontFamily: 'monospace' }}>{sedeDetails.network}</span></div>
                <div style={{ color: '#475569', fontWeight: 600 }}>IP Inicial (HostMin): <span style={{ color: '#03144a', fontWeight: 700, fontFamily: 'monospace' }}>{sedeDetails.host_min}</span></div>
                <div style={{ color: '#475569', fontWeight: 600 }}>Máscara Masiva: <span style={{ color: '#03144a', fontWeight: 700, fontFamily: 'monospace' }}>{sedeDetails.netmask}</span></div>
                <div style={{ color: '#475569', fontWeight: 600 }}>Hosts Utilizables: <span style={{ color: '#10b981', fontWeight: 700 }}>{sedeDetails.hosts_net}</span></div>
              </div>
            </div>
          )}

          {compAnt && compNue && (
            <div style={{ marginTop: '2rem', background: '#f8fafc', padding: '1.5rem', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
              <h3 style={{ color: '#03144a', margin: '0 0 1.5rem 0', fontSize: '1.1rem' }}>📊 MATRIZ COMPARATIVA DE CAMBIOS</h3>

              <div style={{ padding: '1rem', borderRadius: '8px', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700, backgroundColor: tipoVariacion === 'Crecimiento' ? '#dcfce7' : tipoVariacion === 'Decremento' ? '#fee2e2' : '#f1f5f9', color: tipoVariacion === 'Crecimiento' ? '#15803d' : tipoVariacion === 'Decremento' ? '#b91c1c' : '#475569' }}>
                {tipoVariacion === 'Crecimiento' && <TrendingUp size={22} />}
                {tipoVariacion === 'Decremento' && <TrendingDown size={22} />}
                <span>Métricas: ¡Se ha detectado un {tipoVariacion.toUpperCase()} de hosts en este sub-rango! ({compAnt.hosts_net} ➜ {compNue.hosts_net} IPs útiles)</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                <div style={{ background: '#fff', padding: '1rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  <h4 style={{ color: '#64748b', margin: '0 0 0.5rem 0', fontSize: '0.9rem' }}>ESTADO ACTUAL</h4>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>Network: <strong>{compAnt.network}</strong></div>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>Netmask: <strong>{compAnt.netmask}</strong></div>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>IP Inicial: <strong>{compAnt.host_min}</strong></div>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>IP Final: <strong>{compAnt.host_max}</strong></div>
                  <div style={{ fontSize: '0.9rem' }}>Hosts Útiles: <strong>{compAnt.hosts_net}</strong></div>
                </div>

                <div style={{ background: '#fff', padding: '1rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                  <h4 style={{ color: '#0056ff', margin: '0 0 0.5rem 0', fontSize: '0.9rem' }}>NUEVA PROYECCIÓN</h4>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>Network: <strong>{compNue.network}</strong></div>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>Netmask: <strong>{compNue.netmask}</strong></div>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>IP Inicial: <strong style={{ color: '#0056ff' }}>{compNue.host_min}</strong></div>
                  <div style={{ fontSize: '0.9rem', marginBottom: '6px' }}>IP Final: <strong style={{ color: '#0056ff' }}>{compNue.host_max}</strong></div>
                  <div style={{ fontSize: '0.9rem', color: tipoVariacion === 'Crecimiento' ? '#10b981' : '#ef4444' }}>Hosts Útiles: <strong>{compNue.hosts_net}</strong></div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem' }}>
                <button onClick={handleAcceptUpgrade} disabled={upgradeGuardado} style={{ padding: '0.65rem 1.5rem', background: '#10b981', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>{upgradeGuardado ? '✓ HISTORIAL ACTUALIZADO' : 'APLICAR CAMBIOS'}</button>
                {upgradeGuardado && <button onClick={handleDownloadUpgradePdf} style={{ padding: '0.65rem 1.5rem', background: '#0056ff', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>REPORTE PDF</button>}
                <button onClick={handleCancelUpgrade} style={{ padding: '0.65rem 1.5rem', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}>CERRAR</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* PESTAÑA 4: HISTORIAL DE CAMBIOS */}
      {activeTab === 'history-logs' && (
        <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '2rem', border: '1px solid #e2e8f0' }}>
          {selectedHistorySede === null ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div>
                  <h3 style={{ color: '#03144a', margin: '0 0 0.5rem 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <History size={24} style={{ color: '#10b981' }} />
                    <span>Registro Histórico por Sucursal</span>
                  </h3>
                  <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>Seleccione una sucursal para visualizar sus modificaciones y variaciones de hosts.</p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button onClick={handleDownloadHistoryPdf} style={{ cursor: 'pointer', padding: '0.5rem 1rem', backgroundColor: '#03144a', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Download size={14} /> Reporte General PDF
                  </button>
                  <button onClick={fetchHistory} style={{ cursor: 'pointer', padding: '0.5rem 1rem', backgroundColor: '#e2e8f0', border: 'none', borderRadius: '6px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <RefreshCw size={14} /> Actualizar
                  </button>
                </div>
              </div>

              {historyBranches.length === 0 ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                  No hay sucursales registradas en el sistema.
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.5rem' }}>
                  {historyBranches.map((branch, idx) => {
                    const logs = getLogsForBaseSede(branch);
                    const lastLog = logs.length > 0 ? logs[0] : null;
                    return (
                      <div
                        key={idx}
                        onClick={() => setSelectedHistorySede(branch)}
                        style={{
                          border: '1px solid #e2e8f0',
                          borderRadius: '10px',
                          padding: '1.5rem',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          backgroundColor: '#f8fafc',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = '#0056ff';
                          e.currentTarget.style.transform = 'translateY(-2px)';
                          e.currentTarget.style.boxShadow = '0 8px 16px rgba(0,86,255,0.08)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = '#e2e8f0';
                          e.currentTarget.style.transform = 'none';
                          e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.02)';
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1rem' }}>
                          <div style={{ width: '40px', height: '40px', borderRadius: '8px', backgroundColor: '#e0ebff', display: 'flex', alignItems: 'center', justifycontent: 'center', color: '#0056ff' }}>
                            <Building size={20} />
                          </div>
                          <div>
                            <h4 style={{ margin: 0, color: '#03144a', fontSize: '1.1rem', fontWeight: 700 }}>{branch}</h4>
                            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>
                              {logs.length} {logs.length === 1 ? 'modificación' : 'modificaciones'}
                            </span>
                          </div>
                        </div>

                        {lastLog ? (
                          <div style={{ fontSize: '0.8rem', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
                            <div style={{ color: '#64748b', marginBottom: '4px' }}>Último cambio ({lastLog.fecha}):</div>
                            <div style={{ fontWeight: 600, color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {lastLog.detalle}
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', marginTop: '0.75rem' }}>
                            Sin modificaciones registradas.
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                <div>
                  <button
                    onClick={() => setSelectedHistorySede(null)}
                    style={{
                      cursor: 'pointer',
                      background: 'none',
                      border: 'none',
                      color: '#0056ff',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: 0,
                      marginBottom: '0.5rem'
                    }}
                  >
                    ← Volver a Sucursales
                  </button>
                  <h3 style={{ color: '#03144a', margin: 0 }}>Historial de Cambios: <span style={{ color: '#0056ff' }}>{selectedHistorySede}</span></h3>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  {/* NUEVO BOTÓN: Generar PDF Historial de la Sucursal en Vista */}
                  <button
                    onClick={() => handleDownloadSucursalHistoryPdf(selectedHistorySede)}
                    style={{
                      cursor: 'pointer',
                      padding: '0.5rem 1rem',
                      backgroundColor: '#d97706',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Download size={14} /> Generar PDF Sucursal
                  </button>

                  <button
                    onClick={fetchHistory}
                    style={{
                      cursor: 'pointer',
                      padding: '0.5rem 1rem',
                      backgroundColor: '#e2e8f0',
                      border: 'none',
                      borderRadius: '6px',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <RefreshCw size={14} /> Actualizar
                  </button>
                </div>
              </div>

              {getLogsForBaseSede(selectedHistorySede).length === 0 ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
                  No se han registrado modificaciones para la sucursal "{selectedHistorySede}".
                </div>
              ) : (
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                        <th style={{ padding: '1rem' }}>Fecha / Hora</th>
                        <th style={{ padding: '1rem' }}>Rango / Segmento</th>
                        <th style={{ padding: '1rem' }}>Tipo de Impacto</th>
                        <th style={{ padding: '1rem', textAlign: 'center' }}>Variación Hosts</th>
                        <th style={{ padding: '1rem' }}>Detalle Técnico</th>
                      </tr>
                    </thead>
                    <tbody>
                      {getLogsForBaseSede(selectedHistorySede).map((log, index) => {
                        let displayMov = log.movimiento;
                        if (displayMov === 'Crecimiento' || displayMov === 'Decremento') displayMov = 'Modificación de Máscara';
                        if (displayMov === 'Estable') displayMov = 'Modificación de IP';

                        let isCrecimiento = false;
                        let isDecremento = false;
                        if (displayMov === 'Modificación de Máscara' || displayMov === 'Modificación de IP') {
                          if (log.detalle.includes('varió de')) {
                            const parts = log.detalle.match(/varió de (\d+) a (\d+)/);
                            if (parts) {
                              const oldH = parseInt(parts[1]);
                              const newH = parseInt(parts[2]);
                              if (newH > oldH) isCrecimiento = true;
                              if (newH < oldH) isDecremento = true;
                            }
                          } else if (log.movimiento === 'Crecimiento') {
                            isCrecimiento = true;
                          } else if (log.movimiento === 'Decremento') {
                            isDecremento = true;
                          }
                        }
                        const isNueva = displayMov === 'Nueva IP Añadida';
                        const isEliminacion = log.movimiento === 'Modificación de Rango' || log.segmento === 'Eliminado';

                        return (
                          <tr
                            key={index}
                            style={{
                              borderBottom: '1px solid #edf2f7',
                              backgroundColor: isCrecimiento ? '#f0fdf4' : (isDecremento || isEliminacion) ? '#fef2f2' : '#fff'
                            }}
                          >
                            <td style={{ padding: '1rem', fontSize: '0.85rem', color: '#64748b' }}>{log.fecha}</td>
                            <td style={{ padding: '1rem', fontWeight: 600, fontFamily: 'monospace' }}>
                              {log.segmento}
                            </td>
                            <td style={{ padding: '1rem' }}>
                              <span style={{
                                padding: '0.25rem 0.6rem',
                                borderRadius: '4px',
                                fontSize: '0.8rem',
                                fontWeight: 700,
                                backgroundColor: isCrecimiento ? '#dcfce7' : (isDecremento || isEliminacion) ? '#fee2e2' : isNueva ? '#e0ebff' : '#e2e8f0',
                                color: isCrecimiento ? '#15803d' : (isDecremento || isEliminacion) ? '#b91c1c' : isNueva ? '#0056ff' : '#334155',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}>
                                {isCrecimiento && <TrendingUp size={12} />}
                                {(isDecremento || isEliminacion) && <TrendingDown size={12} />}
                                {displayMov}
                              </span>
                            </td>
                            <td style={{ padding: '1rem', textAlign: 'center', fontWeight: 700, color: isCrecimiento ? '#15803d' : (isDecremento || isEliminacion) ? '#b91c1c' : '#334155' }}>
                              {isCrecimiento && '+'}
                              {isDecremento && '-'}
                              {isEliminacion ? 'Eliminado' : `${(log.hosts || 0).toLocaleString()} hosts`}
                            </td>
                            <td style={{ padding: '1rem', fontSize: '0.85rem', color: '#475569' }}>{log.detalle}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Ipam;