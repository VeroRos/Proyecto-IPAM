import api from '../../core/api';

export const systemService = {
  getMessage: async () => {
    try {
      const response = await api.get('/system/message');
      return response.data;
    } catch (error) {
      console.error("Error fetching message:", error);
      throw error;
    }
  },

  getDbStatus: async () => {
    try {
      const response = await api.get('/system/db-status');
      return response.data;
    } catch (error) {
      console.error("Error fetching db status:", error);
      throw error;
    }
  }
};
