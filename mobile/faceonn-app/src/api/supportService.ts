import { apiClient } from './client';
import { SupportTicket } from './types';

export const supportService = {
  async listMyTickets(): Promise<SupportTicket[]> {
    const { data } = await apiClient.get<{ tickets: SupportTicket[] }>('/api/support/tickets');
    return data.tickets;
  },

  async createTicket(payload: {
    subject: string;
    description: string;
    category?: 'technical' | 'billing' | 'account' | 'meeting' | 'abuse' | 'other';
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    meetingId?: string;
  }): Promise<SupportTicket> {
    const { data } = await apiClient.post<{ ticket: SupportTicket }>('/api/support/tickets', payload);
    return data.ticket;
  },
};
