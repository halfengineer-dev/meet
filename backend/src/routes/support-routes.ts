import { Router } from 'express';
import { requireAuth, AuthenticatedRequest } from '../auth/middleware';
import { adminStore } from '../db/repositories/admin-store';

export const supportRouter = Router();

supportRouter.use(requireAuth);

const SLA_HOURS_BY_PRIORITY: Record<string, number> = {
  urgent: 2,
  high: 8,
  medium: 24,
  low: 72,
};

function sanitizeTicket(t: any) {
  return {
    id: t.id,
    ticketNumber: t.ticket_number,
    subject: t.subject,
    description: t.description,
    category: t.category,
    priority: t.priority,
    status: t.status,
    createdAt: t.created_at instanceof Date ? t.created_at.toISOString() : new Date(t.created_at).toISOString(),
    updatedAt: t.updated_at instanceof Date ? t.updated_at.toISOString() : new Date(t.updated_at).toISOString(),
  };
}

// GET /api/support/tickets - List authenticated user's own support tickets
supportRouter.get('/tickets', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const all = await adminStore.listSupportTickets(null);
    const mine = all.filter(
      (t) => t.user_id === user.id || (t.user_email && t.user_email.toLowerCase() === user.email.toLowerCase())
    );
    res.json({ tickets: mine.map(sanitizeTicket) });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load support tickets' });
  }
});

// POST /api/support/tickets - Create a support ticket for the authenticated user
supportRouter.post('/tickets', async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const { subject, description, category, priority, meetingId } = req.body || {};
    const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
    const cleanDescription = typeof description === 'string' ? description.trim() : '';

    if (!cleanSubject || !cleanDescription) {
      res.status(400).json({ error: 'Subject and description are required' });
      return;
    }

    const safePriority = ['low', 'medium', 'high', 'urgent'].includes(priority) ? priority : 'medium';
    const slaDueAt = new Date(Date.now() + (SLA_HOURS_BY_PRIORITY[safePriority] || 24) * 3600 * 1000);

    const ticket = await adminStore.createSupportTicket({
      subject: cleanSubject.slice(0, 255),
      description: cleanDescription.slice(0, 4000),
      user_id: user.id,
      user_email: user.email,
      organization_id: user.organization_id || null,
      meeting_id: typeof meetingId === 'string' ? meetingId : null,
      category: typeof category === 'string' ? category : 'technical',
      priority: safePriority,
      status: 'open',
      assigned_admin_id: null,
      sla_due_at: slaDueAt,
      first_response_at: null,
      resolved_at: null,
      resolution_notes: null,
      csat_rating: null,
    });

    await adminStore.createNotification({
      category: 'support',
      severity: safePriority === 'urgent' ? 'critical' : 'info',
      title: `New support ticket ${ticket.ticket_number}`,
      message: `${ticket.subject} (${safePriority.toUpperCase()})`,
      target_permission: 'support:view',
      metadata: { ticketId: ticket.id },
    }).catch(() => {});

    res.status(201).json({ ticket: sanitizeTicket(ticket) });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to submit support ticket' });
  }
});
