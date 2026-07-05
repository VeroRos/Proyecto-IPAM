import React, { useState } from 'react';
import Ipam from './modules/ipam/Ipam';
import SystemStatus from './modules/system/SystemStatus';
import { Activity } from 'lucide-react';
// Importamos el logo de la empresa desde la raíz de src
import logoPlusInternet from './logo-plus.png'; 
import './App.css';

function App() {
  const [showStatus, setShowStatus] = useState(false);

  return (
    <div className="app-container"style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: '#f4f6fc' }}>
      
      {/* BARRA SUPERIOR CORPORATIVA - PLUS INTERNET */}
      <div 
        className="dashboard-top-bar" 
        style={{ 
          backgroundColor: '#03144a', 
          color: '#ffffff', 
          padding: '0.6rem 2rem', 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          boxShadow: '0 4px 6px rgba(0,0,0,0.1)' 
        }}
      >
        {/* Sección de la Marca Oficial */}
        <div className="db-brand" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          
          {/* Renderizado del Logotipo Oficial */}
          <img 
            src={logoPlusInternet} 
            alt="Plus Internet Logo" 
            style={{ 
              height: '42px', 
              width: 'auto', 
              objectFit: 'contain',
              display: 'block'
            }} 
          />
          
          {/* Separador e Identificador del Sistema */}
          <span 
            style={{ 
              color: '#94a3b8', 
              fontSize: '14px', 
              borderLeft: '1px solid #334155', 
              paddingLeft: '16px', 
              fontWeight: '500',
              letterSpacing: '0.5px'
            }}
          >
            PANEL DE CONTROL PLUS
          </span>
        </div>
        
        {/* Botón de Conectividad / Estado */}
        <button 
          className={`status-toggle-btn ${showStatus ? 'active' : ''}`}
          onClick={() => setShowStatus(!showStatus)}
          style={{ 
            backgroundColor: showStatus ? '#0056ff' : 'transparent', 
            border: '1px solid #0056ff', 
            color: '#ffffff', 
            padding: '0.5rem 1.2rem', 
            borderRadius: '6px', 
            cursor: 'pointer', 
            fontWeight: '600', 
            fontSize: '0.9rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            transition: 'all 0.2s ease-in-out' 
          }}
        >
          <Activity size={16} />
          {showStatus ? 'Ocultar Estado de Red' : 'Verificar Conectividad'}
        </button>
      </div>

      {/* CONTENIDO PRINCIPAL DE LA APLICACIÓN */}
      <div className="main-content" style={{ flex: 1, padding: '1rem' }}>
        {showStatus ? (
          <div className="fade-in">
            <SystemStatus />
          </div>
        ) : (
          <div className="fade-in">
            <Ipam />
          </div>
        )}
      </div>

    </div>
  );
}

export default App;