import React, { useState, useEffect } from 'react';
import { Activity, Server, Radio, CheckCircle } from 'lucide-react';
// Importamos el logo subiendo dos niveles para llegar a la raíz de src
import logoPlus from '../../logo-plus.png'; 

const SystemStatus = () => {
  const [pingStatus, setPingStatus] = useState(null);
  const [loading, setLoading] = useState(false);

  const checkConnectivity = () => {
    setLoading(true);
    setTimeout(() => {
      setPingStatus({
        gateway: '192.168.1.1',
        status: 'online',
        latency: '12ms',
        dns: '8.8.8.8',
        lastCheck: new Date().toLocaleTimeString()
      });
      setLoading(false);
    }, 1500);
  };

  useEffect(() => {
    checkConnectivity();
  }, []);

  return (
    <div 
      className="status-container" 
      style={{ 
        backgroundColor: '#ffffff', 
        borderRadius: '8px', 
        padding: '2rem', 
        boxShadow: '0 4px 6px rgba(0,0,0,0.05)', 
        border: '1px solid #e2e8f0',
        fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif"
      }}
    >
      {/* ENCABEZADO: LOGO + PANEL DE CONTROL PLUS */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          borderBottom: '2px solid #e2e8f0', 
          paddingBottom: '1rem', 
          marginBottom: '2rem' 
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <img 
            src={logoPlus} 
            alt="Plus Internet Logo" 
            style={{ height: '38px', width: 'auto', objectFit: 'contain' }} 
          />
          <h2 style={{ color: '#03144a', fontSize: '1.6rem', fontWeight: 800, margin: 0, letterSpacing: '0.5px' }}>
            PANEL DE CONTROL PLUS
          </h2>
        </div>
        
        <button 
          onClick={checkConnectivity} 
          disabled={loading}
          style={{ 
            backgroundColor: '#0056ff', 
            color: '#ffffff', 
            border: 'none', 
            padding: '0.6rem 1.2rem', 
            borderRadius: '6px', 
            fontWeight: '600', 
            cursor: 'pointer',
            opacity: loading ? 0.7 : 1
          }}
        >
          {loading ? 'Verificando...' : 'Reescanear Enlaces'}
        </button>
      </div>

      {/* TARJETAS DE MONITOREO CON TEXTOS OSCUROS LEGIBLES */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem' }}>
        
        <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <Server style={{ color: '#03144a' }} size={20} />
            <span style={{ color: '#475569', fontWeight: 600, fontSize: '0.9rem', textTransform: 'uppercase' }}>
              Core Gateway PLUS
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ color: '#03144a', fontWeight: 700, fontSize: '1.1rem', fontFamily: 'monospace' }}>
              {pingStatus?.gateway || '192.168.1.1'}
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#10b981', fontWeight: 700, fontSize: '0.9rem' }}>
              <CheckCircle size={16} /> OPERATIVO
            </span>
          </div>
        </div>

        <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <Radio style={{ color: '#0056ff' }} size={20} />
            <span style={{ color: '#475569', fontWeight: 600, fontSize: '0.9rem', textTransform: 'uppercase' }}>
              Latencia promedio
            </span>
          </div>
          <div>
            <span style={{ color: '#03144a', fontWeight: 700, fontSize: '1.4rem' }}>
              {loading ? '...' : pingStatus?.latency || '12ms'}
            </span>
            <span style={{ color: '#64748b', fontSize: '0.85rem', marginLeft: '6px' }}>
              (Estable)
            </span>
          </div>
        </div>

        <div style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <Activity style={{ color: '#10b981' }} size={20} />
            <span style={{ color: '#475569', fontWeight: 600, fontSize: '0.9rem', textTransform: 'uppercase' }}>
              Servidor DNS Asignado
            </span>
          </div>
          <div>
            <span style={{ color: '#03144a', fontWeight: 700, fontSize: '1.2rem', fontFamily: 'monospace' }}>
              {pingStatus?.dns || '8.8.8.8'}
            </span>
          </div>
        </div>

      </div>

      {pingStatus && (
        <div style={{ marginTop: '2rem', padding: '1rem', backgroundColor: '#edf2f7', borderRadius: '6px', fontSize: '0.9rem', color: '#475569', fontWeight: 500, textAlign: 'right' }}>
          Último chequeo general del sistema: <span style={{ color: '#03144a', fontWeight: 700 }}>{pingStatus.lastCheck}</span>
        </div>
      )}

    </div>
  );
};

export default SystemStatus;