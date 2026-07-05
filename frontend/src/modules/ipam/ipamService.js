import api from '../../core/api';

export const ipamService = {
  getInventario: async () => {
    try {
      const response = await api.get('/ipam/inventario');
      return response.data;
    } catch (error) {
      console.error("Error al obtener el inventario desde el backend:", error);
      throw error;
    }
  },

  getDetalle: async (nombre) => {
    try {
      const response = await api.get(`/ipam/detalle/${encodeURIComponent(nombre)}`);
      return response.data;
    } catch (error) {
      console.error("Error al obtener detalle de la sucursal:", error);
      throw error;
    }
  },

  calcular: async (payload) => {
    try {
      const response = await api.post('/ipam/calcular', payload);
      return response.data;
    } catch (error) {
      console.error("Error al calcular subred:", error);
      throw error;
    }
  },

  registrar: async (payload) => {
    try {
      const response = await api.post('/ipam/registrar', payload);
      return response.data;
    } catch (error) {
      console.error("Error en el registro de red:", error);
      throw error;
    }
  },

  eliminar: async (nombre) => {
    try {
      const response = await api.delete(`/ipam/eliminar/${encodeURIComponent(nombre)}`);
      return response.data;
    } catch (error) {
      console.error("Error al eliminar sucursal:", error);
      throw error;
    }
  },

  eliminarRama: async (nombre) => {
    try {
      const response = await api.delete(`/ipam/eliminar-rama/${encodeURIComponent(nombre)}`);
      return response.data;
    } catch (error) {
      console.error("Error al eliminar rama completa:", error);
      throw error;
    }
  },

  guardarHistorial: async (logData) => {
    try {
      const response = await api.post('/ipam/historial', logData);
      return response.data;
    } catch (error) {
      console.error("Error al guardar log de auditoría:", error);
      throw error;
    }
  },

  getHistorial: async () => {
    try {
      const response = await api.get('/ipam/historial');
      return response.data;
    } catch (error) {
      console.error("Error al consultar historial persistente:", error);
      throw error;
    }
  },

  generarPdfBlob: async (payload) => {
    try {
      const response = await api.post('/ipam/reporte-pdf', payload, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error("Error al generar PDF:", error);
      throw error;
    }
  },

  descargarReporteHistorialPdf: async () => {
    try {
      const response = await api.get('/ipam/reporte-historial-pdf', {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error("Error al descargar reporte de historial:", error);
      throw error;
    }
  },

  descargarReporteHistorialSucursalPdf: async (nombreSucursal) => {
    try {
      const response = await api.get(`/ipam/reporte-historial-sucursal-pdf/${encodeURIComponent(nombreSucursal)}`, {
        responseType: 'blob'
      });
      return response.data;
    } catch (error) {
      console.error("Error al descargar reporte de historial por sucursal:", error);
      throw error;
    }
  }
};