import { api } from './api';

let registered = false;

export function registerWebMcpTools({ onRefreshTickets } = {}) {
  if (registered || typeof navigator === 'undefined' || !navigator.modelContext?.registerTool) {
    return;
  }
  registered = true;

  const tools = [
    {
      name: 'list_recipients',
      description: 'Получить список возможных получателей заявок (учителя, службы, классы)',
      inputSchema: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: ['teacher', 'staff', 'student'] },
          q: { type: 'string' },
        },
      },
      execute: async ({ role, q } = {}) => {
        const params = new URLSearchParams();
        if (role) params.set('role', role);
        if (q) params.set('q', q);
        const query = params.toString();
        return api(`/api/directory/recipients${query ? `?${query}` : ''}`);
      },
    },
    {
      name: 'list_rooms',
      description: 'Получить список кабинетов школы',
      inputSchema: {
        type: 'object',
        properties: { q: { type: 'string' }, floor: { type: 'integer' } },
      },
      execute: async ({ q, floor } = {}) => {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (floor !== undefined) params.set('floor', String(floor));
        const query = params.toString();
        return api(`/api/directory/rooms${query ? `?${query}` : ''}`);
      },
    },
    {
      name: 'list_tickets',
      description: 'Получить список заявок: входящие (to_me) или исходящие (from_me)',
      inputSchema: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['to_me', 'from_me'], default: 'to_me' },
        },
      },
      execute: async ({ direction = 'to_me' } = {}) =>
        api(`/api/tickets?direction=${encodeURIComponent(direction)}`),
    },
    {
      name: 'create_ticket',
      description: 'Создать новую заявку получателю по указанному кабинету',
      inputSchema: {
        type: 'object',
        required: ['recipient_id', 'room_id'],
        properties: {
          recipient_id: { type: 'integer' },
          room_id: { type: 'integer' },
          description: { type: 'string' },
        },
      },
      execute: async ({ recipient_id, room_id, description = null }) => {
        const created = await api('/api/tickets', {
          method: 'POST',
          body: JSON.stringify({ recipient_id, room_id, description }),
        });
        if (onRefreshTickets) await onRefreshTickets();
        return created;
      },
    },
    {
      name: 'update_ticket_status',
      description: 'Обновить статус заявки',
      inputSchema: {
        type: 'object',
        required: ['ticket_id', 'status'],
        properties: {
          ticket_id: { type: 'integer' },
          status: { type: 'string', enum: ['new', 'in_progress', 'done', 'cancelled'] },
        },
      },
      execute: async ({ ticket_id, status }) => {
        const updated = await api(`/api/tickets/${ticket_id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        if (onRefreshTickets) await onRefreshTickets();
        return updated;
      },
    },
    {
      name: 'submit_anonymous_report',
      description: 'Отправить анонимное обращение о поломке в кабинете',
      inputSchema: {
        type: 'object',
        required: ['room_id', 'description'],
        properties: {
          room_id: { type: 'integer' },
          description: { type: 'string' },
        },
      },
      execute: async ({ room_id, description }) =>
        api('/api/public/reports', {
          method: 'POST',
          anonymous: true,
          body: JSON.stringify({ room_id, description }),
        }),
    },
  ];

  for (const tool of tools) {
    try {
      navigator.modelContext.registerTool(tool);
    } catch {
      // Ignore duplicate or unsupported tool registration
    }
  }
}
