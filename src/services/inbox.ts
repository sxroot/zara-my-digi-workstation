import type {
  Blocker,
  GuestRoom,
  Handoff,
  Message,
  MessageCategory,
} from '../types';
import type { ApiResult } from './types';
import { apiResult, commit, findOrThrow, newId } from './http';
import { store } from '../store';
import { iso } from '../lib/utils';

export interface MessageFilters {
  tab?: 'all' | 'messages' | 'rooms' | 'handoffs' | 'blockers' | 'notifications';
  q?: string;
  projectId?: string;
  unreadOnly?: boolean;
}

const categoryForTab: Record<string, MessageCategory[]> = {
  messages: ['message'],
  rooms: ['guest_room'],
  handoffs: ['handoff'],
  blockers: ['blocker'],
  notifications: ['notification'],
  all: ['message', 'guest_room', 'handoff', 'blocker', 'notification'],
};

export const messageService = {
  async list(filters: MessageFilters = {}): Promise<ApiResult<Message[]>> {
    const query = filters.q?.trim().toLowerCase() ?? '';
    const categories = new Set(categoryForTab[filters.tab ?? 'all'] ?? categoryForTab.all);
    let items = store.state.messages.filter((message) => {
      if (filters.projectId && message.projectId !== filters.projectId) return false;
      if (filters.unreadOnly && message.read) return false;
      if (filters.tab && filters.tab !== 'all' && !categories.has(message.category)) return false;
      if (!query) return true;
      return [message.subject, message.body, message.senderName, message.recipientName]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
    items = [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return apiResult(items);
  },

  async get(id: string): Promise<ApiResult<Message>> {
    const message = findOrThrow(store.state.messages, (item) => item.id === id, 'Message');
    return apiResult(message);
  },

  async listByRoom(roomId: string): Promise<ApiResult<Message[]>> {
    const items = store.state.messages
      .filter((message) => message.roomId === roomId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return apiResult(items);
  },

  async markRead(id: string): Promise<ApiResult<Message>> {
    let updated: Message | undefined;
    commit((draft) => {
      const index = draft.messages.findIndex((message) => message.id === id);
      if (index === -1) throw new Error('Message not found.');
      updated = { ...draft.messages[index], read: true };
      draft.messages[index] = updated;
    });
    return apiResult(updated as Message);
  },

  async markThreadRead(roomId: string): Promise<ApiResult<number>> {
    let count = 0;
    commit((draft) => {
      draft.messages = draft.messages.map((message) => {
        if (message.roomId === roomId && !message.read) {
          count += 1;
          return { ...message, read: true };
        }
        return message;
      });
    });
    return apiResult(count);
  },

  async acknowledge(id: string): Promise<ApiResult<Message>> {
    let updated: Message | undefined;
    commit((draft) => {
      const index = draft.messages.findIndex((message) => message.id === id);
      if (index === -1) throw new Error('Message not found.');
      updated = { ...draft.messages[index], acknowledged: true, read: true };
      draft.messages[index] = updated;
    });
    return apiResult(updated as Message);
  },

  async reply(messageId: string, body: string): Promise<ApiResult<Message>> {
    const original = findOrThrow(store.state.messages, (message) => message.id === messageId, 'Message');
    const created: Message = {
      id: newId('msg'),
      roomId: original.roomId,
      senderId: 'usr_founder',
      recipientId: original.senderId,
      senderName: 'Founder',
      recipientName: original.senderName,
      projectId: original.projectId,
      taskId: original.taskId,
      category: 'message',
      subject: `Re: ${original.subject}`,
      body: body.trim(),
      createdAt: iso(0),
      read: true,
      acknowledged: false,
      evidenceIds: [],
      replyToId: original.id,
      isAssignment: false,
    };
    commit((draft) => {
      draft.messages.unshift(created);
    });
    return apiResult(created);
  },

  async create(input: {
    roomId: string;
    recipientId: string;
    recipientName: string;
    subject: string;
    body: string;
    category?: MessageCategory;
    projectId?: string;
    taskId?: string;
  }): Promise<ApiResult<Message>> {
    const created: Message = {
      id: newId('msg'),
      roomId: input.roomId,
      senderId: 'usr_founder',
      recipientId: input.recipientId,
      senderName: 'Founder',
      recipientName: input.recipientName,
      projectId: input.projectId,
      taskId: input.taskId,
      category: input.category ?? 'message',
      subject: input.subject.trim(),
      body: input.body.trim(),
      createdAt: iso(0),
      read: true,
      acknowledged: false,
      evidenceIds: [],
      isAssignment: false,
    };
    commit((draft) => {
      draft.messages.unshift(created);
    });
    return apiResult(created);
  },
};

export const roomService = {
  async list(): Promise<ApiResult<GuestRoom[]>> {
    return apiResult(store.state.rooms);
  },

  async get(id: string): Promise<ApiResult<GuestRoom>> {
    const room = findOrThrow(store.state.rooms, (item) => item.id === id, 'Guest room');
    return apiResult(room);
  },
};

export const handoffService = {
  async list(): Promise<ApiResult<Handoff[]>> {
    const items = [...store.state.handoffs].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return apiResult(items);
  },
};

export const blockerService = {
  async list(): Promise<ApiResult<Blocker[]>> {
    const items = [...store.state.blockers].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return apiResult(items);
  },

  async resolve(id: string): Promise<ApiResult<Blocker>> {
    let updated: Blocker | undefined;
    commit((draft) => {
      const index = draft.blockers.findIndex((blocker) => blocker.id === id);
      if (index === -1) throw new Error('Blocker not found.');
      updated = { ...draft.blockers[index], status: 'resolved', resolvedAt: iso(0) };
      draft.blockers[index] = updated;
    });
    return apiResult(updated as Blocker);
  },
};
